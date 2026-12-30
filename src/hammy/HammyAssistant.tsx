import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  History,
  Inbox,
  Loader2,
  Maximize2,
  MessageSquareHeart,
  Mic,
  MicOff,
  Minimize2,
  Paperclip,
  PhoneOff,
  Plus,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { auth } from "../lib/firebase";
import { ViewState } from "../types";
import { HammyMascot3D } from "./HammyMascot3D";
import {
  AdminSuggestionsInboxView,
  UserDeveloperFeedbackView,
} from "./DeveloperFeedbackPanel";
import {
  FeedbackThread,
  subscribeAllFeedbackThreadsForAdmin,
  subscribeUserFeedbackThread,
} from "./developerFeedbackStore";
import {
  DEFAULT_HAMMY_PREFERENCES,
  deleteHammyConversation,
  loadHammyConversations,
  loadHammyPreferences,
  loadLocalAuditLog,
  loadLocalTaskContext,
  recordHammyAuditEntry,
  saveHammyConversation,
  saveHammyPreferences,
  saveLocalTaskContext,
} from "./hammyMemory";
import {
  buildPlatformContextSnapshot,
  executeHammyClientTool,
  HammyBridgeContext,
} from "./hammyClientBridge";
import { HammyLiveToolCallEvent, useHammyVoice } from "./useHammyVoice";
import {
  HammyAttachment,
  HammyAuditEntry,
  HammyConversation,
  HammyDepartment,
  HammyMascotState,
  HammyMessage,
  HammyPendingApproval,
  HammyPlanStep,
  HammyPreferences,
  HammyQuizArtifact,
  HammyTaskContext,
} from "./types";

const HEAVY_3D_VIEWS = new Set<ViewState>([
  "sumo",
  "push-wars",
  "bubble-pop",
  "roller-coaster-quiz",
  "hamster-paintball",
  "treasure-go",
  "hamscan",
  "ai-3d-character-studio",
]);

const VIEW_LABELS: Partial<Record<ViewState, string>> = {
  home: "Home",
  games: "My Games",
  "public-dashboard": "Community Games",
  "universal-creator": "Create Game",
  generator: "AI Generator",
  "my-slides": "My Slides",
  homework: "Homework",
  "class-rewards": "Class Rewards",
  "class-record": "Class Rewards",
  "admin-dashboard": "Admin Dashboard",
  sumo: "Hamster Combat",
  "mystery-box": "Mystery Box",
  "bubble-pop": "Bubble Pop",
  "magic-ball": "Magic Ball",
  "listen-up": "ListenUp!",
  "flashcards-match": "Flashcards",
  "roller-coaster-quiz": "Roller Coaster Quiz",
  "push-wars": "Push Wars",
  "phao-dat": "Pháo Đất",
  "nem-con": "Ném Còn",
  "family-house": "Where Is Everyone in the House?",
  "yoga-quiz": "Yoga Quiz",
  "shark-attack": "Shark Attack",
  "family-feud": "Family Feud",
};

const DEPARTMENT_LABELS: Record<HammyDepartment, string> = {
  core: "Core",
  content_creator: "Content Creator",
  game_developer: "Game Developer",
  classroom_manager: "Classroom Manager",
  presentation_maker: "Presentation Maker",
  data_analyst: "Data Analyst",
  website_manager: "Website Manager",
};

function getContextualSuggestions(view: ViewState, isAdmin: boolean): string[] {
  if (view === "class-rewards" || view === "class-record") {
    return [
      "Summarize my classes and top students",
      "Award +5 Class Dollars to a student",
      "Create a 6-question review quiz for my class",
    ];
  }
  if (view === "homework") {
    return [
      "List my homework assignments",
      "Create an 8-question Movers quiz to assign as homework",
      "Show my saved games",
    ];
  }
  if (view === "games" || view === "universal-creator") {
    return [
      "Create an 8-question Cambridge Starters quiz for Hamster Combat",
      "Search my saved games",
      "Analyze my most played games",
    ];
  }
  if (view === "admin-dashboard" && isAdmin) {
    return [
      "Show published vs hidden apps",
      "Analyze my platform stats",
      "Create a 6-question quiz for Magic Ball",
    ];
  }
  if (isAdmin) {
    return [
      "Create an 8-question Movers quiz for Hamster Combat",
      "Show published vs hidden apps",
      "Summarize my classes and Class Dollars",
    ];
  }
  return [
    "Create an 8-question Movers quiz for Hamster Combat",
    "Show my saved games",
    "Summarize my classes and Class Dollars",
  ];
}

// Safe inline markdown-lite renderer (bold + line breaks + bullets; zero raw HTML)
function renderFormattedText(text: string): React.ReactNode {
  const lines = String(text || "").split("\n");
  return lines.map((line, lineIdx) => {
    const isBullet = /^\s*[-•*]\s+/.test(line);
    const cleanedLine = isBullet ? line.replace(/^\s*[-•*]\s+/, "") : line;
    const segments = cleanedLine.split(/(\*\*[^*]+\*\*)/g).map((seg, i) => {
      if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
        return (
          <strong key={i} className="font-semibold text-slate-900 dark:text-white">
            {seg.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={i}>{seg}</React.Fragment>;
    });

    if (isBullet) {
      return (
        <div key={lineIdx} className="flex items-start gap-2 my-0.5">
          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
          <span className="flex-1">{segments}</span>
        </div>
      );
    }
    if (!line.trim()) {
      return <div key={lineIdx} className="h-2" />;
    }
    return (
      <p key={lineIdx} className="leading-relaxed">
        {segments}
      </p>
    );
  });
}

interface HammyAssistantProps {
  currentView: ViewState;
  selectedGame?: any;
  isAdmin: boolean;
  publishedGames: Record<string, boolean>;
  isFullscreenGame: boolean;
  onViewChange: (view: ViewState, data?: any) => void;
  openAuthModal: () => void;
}

export const HammyAssistant: React.FC<HammyAssistantProps> = ({
  currentView,
  selectedGame,
  isAdmin,
  publishedGames,
  isFullscreenGame,
  onViewChange,
  openAuthModal,
}) => {
  const { user } = useAuth();
  const isSignedInTeacher = Boolean(user && !user.isAnonymous);
  const uid = user?.uid || "";

  const [isOpen, setIsOpen] = useState(false);
  const [isWide, setIsWide] = useState(false);
  const [adminTab, setAdminTab] = useState<"ai" | "inbox">("ai");
  const [activeDrawer, setActiveDrawer] = useState<"none" | "history" | "settings" | "audit">("none");

  const [adminThreads, setAdminThreads] = useState<FeedbackThread[]>([]);
  const [userFeedbackThread, setUserFeedbackThread] = useState<FeedbackThread | null>(null);

  const [conversations, setConversations] = useState<HammyConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>("");
  const [preferences, setPreferences] = useState<HammyPreferences>(DEFAULT_HAMMY_PREFERENCES);
  const [taskContext, setTaskContext] = useState<HammyTaskContext>({});
  const [auditEntries, setAuditEntries] = useState<HammyAuditEntry[]>([]);

  const [inputText, setInputText] = useState("");
  const [attachments, setAttachments] = useState<HammyAttachment[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mascotPulse, setMascotPulse] = useState<"none" | "greeting" | "success">("none");
  const [expandedQuizIds, setExpandedQuizIds] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const greetingTimerRef = useRef<number | null>(null);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );
  const messages = activeConversation?.messages || [];

  const bridgeCtx: HammyBridgeContext = useMemo(
    () => ({
      user,
      isAdmin,
      currentView,
      publishedGames,
      onViewChange,
    }),
    [user, isAdmin, currentView, publishedGames, onViewChange]
  );

  // Real-time subscription to Talk to Teacher Jan / Developer Suggestions
  useEffect(() => {
    if (!uid || !isSignedInTeacher) {
      setAdminThreads([]);
      setUserFeedbackThread(null);
      return;
    }
    if (isAdmin) {
      setUserFeedbackThread(null);
      return subscribeAllFeedbackThreadsForAdmin((threads) => {
        setAdminThreads(threads);
      });
    } else {
      setAdminThreads([]);
      return subscribeUserFeedbackThread(uid, (thread) => {
        setUserFeedbackThread(thread);
      });
    }
  }, [uid, isSignedInTeacher, isAdmin]);

  const totalUnreadSuggestions = useMemo(() => {
    if (isAdmin) {
      return adminThreads.reduce((sum, t) => sum + (Number(t.unreadForAdmin) || 0), 0);
    }
    return Number(userFeedbackThread?.unreadForUser) || 0;
  }, [isAdmin, adminThreads, userFeedbackThread]);

  // Load persisted Hammy AI memory (Admin only)
  useEffect(() => {
    if (!uid || !isSignedInTeacher || !isAdmin) {
      setConversations([]);
      setActiveConvId("");
      setAuditEntries([]);
      return;
    }
    let active = true;
    setTaskContext(loadLocalTaskContext(uid));
    setAuditEntries(loadLocalAuditLog(uid));

    loadHammyPreferences(uid).then((prefs) => {
      if (active) setPreferences(prefs);
    });
    loadHammyConversations(uid).then((convs) => {
      if (!active) return;
      setConversations(convs);
      if (convs.length > 0 && !activeConvId) {
        setActiveConvId(convs[0].id);
      }
    });
    return () => {
      active = false;
    };
  }, [uid, isSignedInTeacher, isAdmin]);

  // Auto-scroll chat feed
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, isThinking, isOpen]);

  const triggerMascotPulse = useCallback((pulse: "greeting" | "success") => {
    setMascotPulse(pulse);
    if (greetingTimerRef.current) window.clearTimeout(greetingTimerRef.current);
    greetingTimerRef.current = window.setTimeout(() => {
      setMascotPulse("none");
    }, 2400);
  }, []);

  const getFirebaseToken = useCallback(async (): Promise<string | null> => {
    const current = auth.currentUser;
    if (!current) return null;
    try {
      return await current.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const ensureConversation = useCallback(
    (seedTitle?: string): HammyConversation => {
      if (activeConversation) return activeConversation;
      const now = Date.now();
      const newConv: HammyConversation = {
        id: `conv-${now}-${Math.random().toString(36).slice(2, 6)}`,
        title: (seedTitle || "New Chat").slice(0, 56),
        createdAt: now,
        updatedAt: now,
        messages: [],
      };
      setConversations((prev) => [newConv, ...prev]);
      setActiveConvId(newConv.id);
      return newConv;
    },
    [activeConversation]
  );

  const upsertMessageInConv = useCallback(
    (convId: string, updater: (prevMessages: HammyMessage[]) => HammyMessage[], maybeTitle?: string) => {
      setConversations((prev) => {
        const next = prev.map((c) => {
          if (c.id !== convId) return c;
          const updatedMsgs = updater(c.messages);
          const updatedConv: HammyConversation = {
            ...c,
            title: c.messages.length === 0 && maybeTitle ? maybeTitle.slice(0, 56) : c.title,
            updatedAt: Date.now(),
            messages: updatedMsgs,
          };
          if (uid) {
            void saveHammyConversation(uid, updatedConv);
          }
          return updatedConv;
        });
        return next;
      });
    },
    [uid]
  );

  // Build rich live context snapshot for both chat orchestrator and Live Voice
  const getFullContextSnapshot = useCallback(async () => {
    const platformSummary = await buildPlatformContextSnapshot(bridgeCtx);
    return {
      currentView,
      activeGameTitle: selectedGame?.title || selectedGame?.name || undefined,
      preferences: {
        language: preferences.language,
        defaultLevel: preferences.defaultLevel,
        favoriteEngine: preferences.favoriteEngine,
      },
      activeTaskContext: taskContext,
      platformSummary,
    };
  }, [bridgeCtx, currentView, preferences, selectedGame, taskContext]);

  const sendMessageRef = useRef<(text: string, viaVoice?: boolean) => Promise<void>>(async () => {});

  // Handle tool calls originating directly inside a Gemini Live real-time voice call
  const handleLiveToolCall = useCallback(
    async (evt: HammyLiveToolCallEvent, respond: (payload: any) => void) => {
      const conv = ensureConversation(`Voice: ${evt.toolName}`);

      // Approval-gated tools pause and render an interactive Approval Preview card inside Hammy!
      if (evt.requiresApproval && evt.preview) {
        const stepId = `live-step-${Date.now()}`;
        const approval: HammyPendingApproval = {
          id: `live-appr-${Date.now()}`,
          stepId,
          toolName: evt.toolName,
          department: evt.department as HammyDepartment,
          args: evt.args,
          idempotencyKey: `${uid}:live:${evt.callId}`,
          preview: evt.preview,
          decision: "pending",
        };
        const msg: HammyMessage = {
          id: `msg-${Date.now()}-live-appr`,
          role: "assistant",
          text: `I prepared **${evt.preview.title}**. Please review and click **Approve & Run** below.`,
          createdAt: Date.now(),
          planSteps: [
            {
              id: stepId,
              title: evt.preview.title,
              department: evt.department as HammyDepartment,
              toolName: evt.toolName,
              status: "needs_approval",
              summary: evt.preview.impactBadge,
            },
          ],
          approvals: [approval],
          viaVoice: true,
        };
        upsertMessageInConv(conv.id, (prev) => [...prev, msg]);
        respond({
          ok: true,
          status: "awaiting_user_approval_on_screen",
          message: "Approval preview card displayed to the teacher.",
        });
        return;
      }

      // Server-side quiz generation triggered via Live Voice
      if (evt.executionTarget === "server" && evt.toolName === "generate_quiz_content") {
        respond({
          ok: true,
          status: "routed_to_orchestrator",
          message: "Generating the full quiz on screen now.",
        });
        const topic = String(evt.args.topic || "English review");
        const count = Number(evt.args.count) || 8;
        const level = String(evt.args.level || preferences.defaultLevel);
        void sendMessageRef.current(
          `Generate ${count} ${evt.args.questionFormat || "multiple-choice"} questions on "${topic}" for ${level}.`,
          true
        );
        return;
      }

      // Safe read or navigation tools run immediately!
      const outcome = await executeHammyClientTool(
        evt.toolName,
        evt.department as HammyDepartment,
        evt.args,
        `${uid}:live:${evt.callId}`,
        bridgeCtx,
        false
      );
      setAuditEntries(loadLocalAuditLog(uid));
      respond(outcome.ok ? { ok: true, result: outcome.result } : { ok: false, error: outcome.error });
    },
    [bridgeCtx, ensureConversation, preferences.defaultLevel, uid, upsertMessageInConv]
  );

  // Dual-stack voice hook (Gemini Live + Browser Web Speech fallback)
  const voice = useHammyVoice({
    getIdToken: getFirebaseToken,
    getContextSnapshot: getFullContextSnapshot,
    voiceName: preferences.liveVoiceName,
    languagePref: preferences.language,
    onLiveUserTranscript: (text) => {
      if (!text.trim()) return;
      const conv = ensureConversation(text);
      upsertMessageInConv(
        conv.id,
        (prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-vu`,
            role: "user",
            text,
            createdAt: Date.now(),
            viaVoice: true,
          },
        ],
        text
      );
    },
    onLiveModelTranscript: (text) => {
      if (!text.trim()) return;
      const conv = ensureConversation("Live Voice Session");
      upsertMessageInConv(conv.id, (prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}-va`,
          role: "assistant",
          text,
          createdAt: Date.now(),
          viaVoice: true,
        },
      ]);
    },
    onDictationResult: (text) => {
      if (text.trim()) {
        void sendMessageRef.current(text.trim(), true);
      }
    },
    onLiveToolCall: handleLiveToolCall,
    onVoiceError: (errMsg) => {
      setErrorBanner(errMsg);
    },
  });

  // Main orchestrator send function
  const sendMessage = useCallback(
    async (rawText: string, viaVoice = false) => {
      const trimmed = rawText.trim();
      if (!trimmed && attachments.length === 0) return;
      if (!isSignedInTeacher) {
        openAuthModal();
        return;
      }
      if (!isAdmin) return;
      if (isThinking) return;

      setErrorBanner(null);
      const token = await getFirebaseToken();
      if (!token) {
        setErrorBanner("Your session needs to refresh. Please sign in again.");
        return;
      }

      const conv = ensureConversation(trimmed || attachments[0]?.name || "Worksheet Request");
      const currentAttachments = [...attachments];
      setInputText("");
      setAttachments([]);

      const userMsg: HammyMessage = {
        id: `msg-${Date.now()}-u`,
        role: "user",
        text: trimmed || `Attached ${currentAttachments.map((a) => a.name).join(", ")}`,
        createdAt: Date.now(),
        attachments: currentAttachments.map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          previewUrl: a.previewUrl,
        })),
        viaVoice,
      };

      const historyForApi = [...conv.messages, userMsg].slice(-10).map((m) => ({
        role: m.role,
        text: m.text,
      }));

      upsertMessageInConv(conv.id, (prev) => [...prev, userMsg], trimmed || "Worksheet Analysis");
      setIsThinking(true);

      try {
        const contextSnap = await getFullContextSnapshot();
        const reqKey = `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        const resp = await fetch("/api/hammy/orchestrate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message: trimmed,
            history: historyForApi.slice(0, -1),
            attachments: currentAttachments.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              dataBase64: a.dataBase64,
              textPreview: a.textPreview,
            })),
            context: contextSnap,
            requestKey: reqKey,
          }),
        });

        const data = await resp.json();
        if (!resp.ok || !data?.ok) {
          throw new Error(data?.error || "Hammy could not complete that request.");
        }

        // Update active task memory if backend produced new topic/questions
        if (data.updatedTaskContext) {
          const nextCtx = { ...taskContext, ...data.updatedTaskContext };
          setTaskContext(nextCtx);
          saveLocalTaskContext(uid, nextCtx);
        }

        const planSteps: HammyPlanStep[] = Array.isArray(data.planSteps) ? [...data.planSteps] : [];
        const clientActions = Array.isArray(data.clientActions) ? data.clientActions : [];
        const pendingApprovals: HammyPendingApproval[] = (Array.isArray(data.pendingApprovals)
          ? data.pendingApprovals
          : []
        ).map((a: any) => ({ ...a, decision: "pending" }));
        let finalReply: string = data.reply || "";
        let finalFollowUps: string[] = Array.isArray(data.suggestedFollowUps) ? data.suggestedFollowUps : [];
        let quizArtifact: HammyQuizArtifact | undefined = data.generatedArtifacts?.quiz;

        // Execute any immediate safe client actions (reads or navigation)
        const readToolResults: Array<{ toolName: string; callId: string; ok: boolean; result?: any; error?: string }> = [];
        for (const action of clientActions) {
          const outcome = await executeHammyClientTool(
            action.toolName,
            action.department,
            action.args,
            action.idempotencyKey,
            bridgeCtx,
            false
          );
          const stepIdx = planSteps.findIndex((s) => s.id === action.stepId);
          if (stepIdx >= 0) {
            planSteps[stepIdx] = {
              ...planSteps[stepIdx],
              status: outcome.ok ? "done" : "failed",
              summary: outcome.summary,
              error: outcome.ok ? undefined : outcome.error,
            };
          }
          if (action.executionTarget === "client_read") {
            readToolResults.push({
              toolName: action.toolName,
              callId: action.id,
              ok: outcome.ok,
              result: outcome.result,
              error: outcome.error,
            });
          }
        }

        // If client_read tools returned fresh Firestore/local data, do a single continuation pass so Hammy summarizes real facts!
        if (readToolResults.length > 0 && pendingApprovals.length === 0) {
          const contResp = await fetch("/api/hammy/orchestrate", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              message: trimmed,
              history: historyForApi.slice(0, -1),
              context: contextSnap,
              toolResults: readToolResults,
            }),
          });
          const contData = await contResp.json();
          if (contResp.ok && contData?.ok) {
            if (contData.reply) finalReply = contData.reply;
            if (Array.isArray(contData.planSteps) && contData.planSteps.length > 0) {
              planSteps.push(...contData.planSteps);
            }
            if (Array.isArray(contData.pendingApprovals) && contData.pendingApprovals.length > 0) {
              pendingApprovals.push(
                ...contData.pendingApprovals.map((a: any) => ({ ...a, decision: "pending" as const }))
              );
            }
            if (contData.generatedArtifacts?.quiz) {
              quizArtifact = contData.generatedArtifacts.quiz;
            }
            if (Array.isArray(contData.suggestedFollowUps)) {
              finalFollowUps = contData.suggestedFollowUps;
            }
            if (contData.updatedTaskContext) {
              const nextCtx = { ...taskContext, ...contData.updatedTaskContext };
              setTaskContext(nextCtx);
              saveLocalTaskContext(uid, nextCtx);
            }
          }
        }

        const assistantMsg: HammyMessage = {
          id: `msg-${Date.now()}-a`,
          role: "assistant",
          text: finalReply,
          createdAt: Date.now(),
          planSteps: planSteps.length > 0 ? planSteps : undefined,
          approvals: pendingApprovals.length > 0 ? pendingApprovals : undefined,
          quizArtifact,
          suggestedFollowUps: finalFollowUps,
        };

        upsertMessageInConv(conv.id, (prev) => [...prev, assistantMsg]);
        setAuditEntries(loadLocalAuditLog(uid));

        if (planSteps.some((s) => s.status === "done") && pendingApprovals.length === 0) {
          triggerMascotPulse("success");
        }

        if ((preferences.autoSpeakReplies || viaVoice) && voice.mode === "idle") {
          voice.speakTextFallback(finalReply);
        }
      } catch (err: any) {
        setErrorBanner(err?.message || "Something went wrong while talking to Hammy.");
      } finally {
        setIsThinking(false);
      }
    },
    [
      attachments,
      bridgeCtx,
      ensureConversation,
      getFirebaseToken,
      getFullContextSnapshot,
      isAdmin,
      isSignedInTeacher,
      isThinking,
      openAuthModal,
      preferences.autoSpeakReplies,
      taskContext,
      triggerMascotPulse,
      uid,
      upsertMessageInConv,
      voice,
    ]
  );

  sendMessageRef.current = sendMessage;

  // Approve or cancel a high-impact Action Approval Preview card
  const handleApprovalDecision = useCallback(
    async (messageId: string, approval: HammyPendingApproval, approved: boolean) => {
      if (!isAdmin || !activeConvId) return;

      if (!approved) {
        await recordHammyAuditEntry(uid, {
          id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          toolName: approval.toolName,
          department: approval.department,
          summary: `Cancelled: ${approval.preview.title}`,
          status: "cancelled",
          createdAt: Date.now(),
        });
        setAuditEntries(loadLocalAuditLog(uid));

        upsertMessageInConv(activeConvId, (prev) =>
          prev.map((m) => {
            if (m.id !== messageId) return m;
            return {
              ...m,
              approvals: m.approvals?.map((a) =>
                a.id === approval.id
                  ? { ...a, decision: "cancelled", outcomeSummary: "Cancelled by teacher." }
                  : a
              ),
              planSteps: m.planSteps?.map((s) =>
                s.id === approval.stepId ? { ...s, status: "failed", summary: "Cancelled" } : s
              ),
            };
          })
        );
        return;
      }

      // Mark executing
      upsertMessageInConv(activeConvId, (prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          return {
            ...m,
            approvals: m.approvals?.map((a) =>
              a.id === approval.id ? { ...a, decision: "executing" } : a
            ),
            planSteps: m.planSteps?.map((s) =>
              s.id === approval.stepId ? { ...s, status: "running" } : s
            ),
          };
        })
      );

      const outcome = await executeHammyClientTool(
        approval.toolName,
        approval.department,
        approval.args,
        approval.idempotencyKey,
        bridgeCtx,
        true
      );

      setAuditEntries(loadLocalAuditLog(uid));

      upsertMessageInConv(activeConvId, (prev) =>
        prev.map((m) => {
          if (m.id !== messageId) return m;
          return {
            ...m,
            approvals: m.approvals?.map((a) =>
              a.id === approval.id
                ? {
                    ...a,
                    decision: outcome.ok ? "approved" : "failed",
                    outcomeSummary: outcome.ok ? outcome.summary : outcome.error || outcome.summary,
                  }
                : a
            ),
            planSteps: m.planSteps?.map((s) =>
              s.id === approval.stepId
                ? {
                    ...s,
                    status: outcome.ok ? "done" : "failed",
                    summary: outcome.summary,
                    error: outcome.ok ? undefined : outcome.error,
                  }
                : s
            ),
          };
        })
      );

      if (outcome.ok) {
        triggerMascotPulse("success");
        if (approval.toolName === "create_game_in_library" && outcome.result?.id) {
          const nextCtx = {
            ...taskContext,
            lastGameId: String(outcome.result.id),
            lastGameTitle: String(outcome.result.title || approval.args.title || ""),
          };
          setTaskContext(nextCtx);
          saveLocalTaskContext(uid, nextCtx);
        }
      }
    },
    [activeConvId, bridgeCtx, taskContext, triggerMascotPulse, uid, upsertMessageInConv]
  );

  // Handle image / text file attachments
  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3);
    e.target.value = "";
    if (files.length === 0) return;

    const added: HammyAttachment[] = [];
    for (const file of files) {
      if (file.size > 4.5 * 1024 * 1024) {
        setErrorBanner(`"${file.name}" is larger than 4.5 MB. Please attach a smaller image or document.`);
        continue;
      }
      if (file.type.startsWith("image/")) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ""));
          reader.readAsDataURL(file);
        });
        const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
        added.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type,
          dataBase64: base64,
          previewUrl: dataUrl,
          sizeBytes: file.size,
        });
      } else {
        const text = await file.text().catch(() => "");
        added.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type || "text/plain",
          dataBase64: "",
          textPreview: text.slice(0, 8000),
          sizeBytes: file.size,
        });
      }
    }
    if (added.length > 0) {
      setAttachments((prev) => [...prev, ...added].slice(0, 3));
    }
  };

  const handleToggleOpen = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    setActiveDrawer("none");
    if (nextOpen) {
      triggerMascotPulse("greeting");
    }
  };

  const handleNewChat = () => {
    const now = Date.now();
    const fresh: HammyConversation = {
      id: `conv-${now}-${Math.random().toString(36).slice(2, 6)}`,
      title: "New Chat",
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    setConversations((prev) => [fresh, ...prev]);
    setActiveConvId(fresh.id);
    setActiveDrawer("none");
    setErrorBanner(null);
  };

  const handleUpdatePreferences = (patch: Partial<HammyPreferences>) => {
    const updated = { ...preferences, ...patch };
    setPreferences(updated);
    if (uid) {
      void saveHammyPreferences(uid, updated);
    }
  };

  // Compute Hammy's live 3D mascot animation state
  const mascotState: HammyMascotState = useMemo(() => {
    if (voice.isSpeaking) return "speaking";
    if (voice.mode === "live-active" || voice.mode === "dictating") return "listening";
    if (isThinking || voice.mode === "live-connecting") return "thinking";
    if (mascotPulse === "success") return "success";
    if (mascotPulse === "greeting") return "greeting";
    return "idle";
  }, [isThinking, mascotPulse, voice.isSpeaking, voice.mode]);

  const suspend3D = HEAVY_3D_VIEWS.has(currentView);
  const currentViewLabel = VIEW_LABELS[currentView] || currentView;
  const starterPrompts = useMemo(
    () => getContextualSuggestions(currentView, isAdmin),
    [currentView, isAdmin]
  );

  return (
    <>
      {/* ===================================================================== */}
      {/* EXPANDABLE HAMMY AI WORKSPACE WINDOW (Bottom-Right Docked Drawer)      */}
      {/* ===================================================================== */}
      {isOpen && (
        <aside
          aria-label="Teacher Jan AI Assistant"
          className={`fixed z-[75] flex flex-col overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-700/80 shadow-2xl transition-all duration-200
            inset-x-2 bottom-20 max-h-[82dvh] rounded-3xl
            sm:inset-x-auto sm:right-5 sm:bottom-24 sm:max-h-[78dvh]
            ${isWide ? "sm:w-[620px]" : "sm:w-[416px]"}`}
        >
          {/* Top Bar */}
          <header className="shrink-0 flex flex-col border-b border-slate-200/80 dark:border-slate-800 bg-gradient-to-r from-amber-50/90 via-white to-sky-50/80 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800/90">
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-100 to-orange-100 dark:from-amber-500/20 dark:to-sky-500/20 border border-amber-200/80 dark:border-amber-500/30 flex items-center justify-center shrink-0 overflow-hidden">
                  <HammyMascot3D
                    state={mascotState}
                    audioLevel={voice.audioLevel}
                    size={40}
                    suspended={true}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                      {isAdmin ? "Teacher Jan AI" : "Talk to Teacher Jan"}
                    </h2>
                    {isAdmin && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-400/30">
                        Admin
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {!isAdmin
                      ? "Developer Suggestions & Help"
                      : adminTab === "inbox"
                      ? `${adminThreads.length} user thread${adminThreads.length === 1 ? "" : "s"}`
                      : voice.mode === "live-active"
                      ? "Live Voice active"
                      : voice.mode === "dictating"
                      ? "Listening..."
                      : isThinking
                      ? "Planning & executing..."
                      : `On ${currentViewLabel}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {isAdmin && isSignedInTeacher && adminTab === "ai" && (
                  <>
                    <button
                      type="button"
                      onClick={handleNewChat}
                      title="New conversation"
                      className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      <Plus size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveDrawer((d) => (d === "history" ? "none" : "history"))}
                      title="Conversation history"
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        activeDrawer === "history"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                      }`}
                    >
                      <History size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveDrawer((d) => (d === "audit" ? "none" : "audit"))}
                      title="Action audit log"
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        activeDrawer === "audit"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                      }`}
                    >
                      <ShieldCheck size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveDrawer((d) => (d === "settings" ? "none" : "settings"))}
                      title="Teacher Jan preferences"
                      className={`p-2 rounded-xl transition cursor-pointer ${
                        activeDrawer === "settings"
                          ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                          : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Settings2 size={16} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setIsWide((w) => !w)}
                  title={isWide ? "Compact width" : "Expand width"}
                  className="hidden sm:flex p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  {isWide ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Minimize"
                  className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Admin-only Tab Bar: Hammy AI Functions vs User Suggestions Inbox */}
            {isAdmin && isSignedInTeacher && (
              <div className="px-4 pb-2.5 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAdminTab("ai");
                    setActiveDrawer("none");
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                    adminTab === "ai"
                      ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800"
                  }`}
                >
                  <Sparkles size={13} />
                  Teacher Jan AI
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminTab("inbox");
                    setActiveDrawer("none");
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                    adminTab === "inbox"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800"
                  }`}
                >
                  <Inbox size={13} />
                  Suggestions
                  {totalUnreadSuggestions > 0 && (
                    <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                      {totalUnreadSuggestions}
                    </span>
                  )}
                </button>
              </div>
            )}
          </header>

          {/* Sub-drawers: History / Settings / Audit Log (Admin AI tab only) */}
          {isAdmin && adminTab === "ai" && activeDrawer === "history" && isSignedInTeacher && (
            <div className="shrink-0 max-h-56 overflow-y-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 p-3 space-y-1.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Recent Conversations
                </span>
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  + New Chat
                </button>
              </div>
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">No saved conversations yet.</p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition ${
                      c.id === activeConvId
                        ? "bg-amber-500/15 text-amber-900 dark:text-amber-200 font-semibold"
                        : "hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveConvId(c.id);
                        setActiveDrawer("none");
                      }}
                      className="flex-1 text-left truncate cursor-pointer"
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteHammyConversation(uid, c.id);
                        setConversations((prev) => {
                          const next = prev.filter((item) => item.id !== c.id);
                          if (activeConvId === c.id) setActiveConvId(next[0]?.id || "");
                          return next;
                        });
                      }}
                      title="Delete conversation"
                      className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {isAdmin && adminTab === "ai" && activeDrawer === "audit" && isSignedInTeacher && (
            <div className="shrink-0 max-h-56 overflow-y-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 p-3 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Action Audit Log
              </div>
              {auditEntries.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Executed tools and approved platform actions will appear here.
                </p>
              ) : (
                auditEntries.slice(0, 12).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-start justify-between gap-2 p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {entry.summary}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {DEPARTMENT_LABELS[entry.department]} ·{" "}
                        {new Date(entry.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                        entry.status === "approved" || entry.status === "executed"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : entry.status === "cancelled"
                          ? "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                          : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {entry.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {isAdmin && adminTab === "ai" && activeDrawer === "settings" && isSignedInTeacher && (
            <div className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 p-3.5 space-y-3 text-xs">
              <div className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Teacher Preferences
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Language
                  </span>
                  <select
                    value={preferences.language}
                    onChange={(e) =>
                      handleUpdatePreferences({ language: e.target.value as HammyPreferences["language"] })
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100"
                  >
                    <option value="auto">Auto (EN / VI)</option>
                    <option value="en">English</option>
                    <option value="vi">Tiếng Việt</option>
                    <option value="bilingual">Bilingual (EN + VI)</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Default Level
                  </span>
                  <select
                    value={preferences.defaultLevel}
                    onChange={(e) => handleUpdatePreferences({ defaultLevel: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100"
                  >
                    <option value="Cambridge Starters (Pre-A1)">Cambridge Starters</option>
                    <option value="Cambridge Movers (A1-A2)">Cambridge Movers</option>
                    <option value="Cambridge Flyers (A2)">Cambridge Flyers</option>
                    <option value="Cambridge KET (A2)">Cambridge KET</option>
                    <option value="Cambridge PET (B1)">Cambridge PET</option>
                    <option value="CEFR B2 Upper-Intermediate">CEFR B2</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.autoSpeakReplies}
                    onChange={(e) => handleUpdatePreferences({ autoSpeakReplies: e.target.checked })}
                    className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                  />
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Read chat replies aloud
                  </span>
                </label>

                <select
                  value={preferences.liveVoiceName}
                  onChange={(e) =>
                    handleUpdatePreferences({
                      liveVoiceName: e.target.value as HammyPreferences["liveVoiceName"],
                    })
                  }
                  title="Gemini Live Voice"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                >
                  <option value="Puck">Voice: Puck</option>
                  <option value="Kore">Voice: Kore</option>
                  <option value="Aoede">Voice: Aoede</option>
                  <option value="Fenrir">Voice: Fenrir</option>
                </select>
              </div>
            </div>
          )}

          {/* Live Voice Banner (Admin AI only) */}
          {isAdmin &&
            adminTab === "ai" &&
            (voice.mode === "live-connecting" || voice.mode === "live-active" || voice.mode === "dictating") && (
            <div className="shrink-0 px-4 py-3 bg-gradient-to-r from-sky-600 via-indigo-600 to-violet-600 text-white">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex items-end gap-0.5 h-5">
                    {[0.35, 0.7, 1, 0.6, 0.4].map((weight, i) => (
                      <span
                        key={i}
                        className="w-1 rounded-full bg-white/90 transition-all duration-100"
                        style={{
                          height: `${Math.max(25, Math.min(100, (0.25 + voice.audioLevel * weight) * 100))}%`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold">
                      {voice.mode === "live-connecting"
                        ? "Connecting Gemini Live Voice..."
                        : voice.mode === "dictating"
                        ? "Listening (Browser Voice)..."
                        : voice.isSpeaking
                        ? "Teacher Jan is speaking — talk anytime to interrupt"
                        : "Teacher Jan Live Voice — Listening (EN / VI)"}
                    </p>
                    {(voice.liveUserCaption || voice.liveHammyCaption) && (
                      <p className="text-[11px] text-white/85 truncate mt-0.5">
                        {voice.isSpeaking ? voice.liveHammyCaption : voice.liveUserCaption}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {voice.isSpeaking && (
                    <button
                      type="button"
                      onClick={voice.interruptPlayback}
                      className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-bold cursor-pointer"
                    >
                      Stop
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={voice.mode === "dictating" ? voice.stopDictation : voice.stopLiveVoice}
                    className="p-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white cursor-pointer"
                    title="End voice session"
                  >
                    <PhoneOff size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Error Notice */}
          {isAdmin && adminTab === "ai" && errorBanner && (
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
              <span className="font-medium">{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Main Body: Non-Admin gets Talk to Teacher Jan / Suggestions; Admin gets Hammy AI + Inbox */}
          {!isAdmin ? (
            <UserDeveloperFeedbackView
              user={user}
              thread={userFeedbackThread}
              openAuthModal={() => {
                setIsOpen(false);
                openAuthModal();
              }}
            />
          ) : adminTab === "inbox" ? (
            <AdminSuggestionsInboxView adminUser={user} threads={adminThreads} />
          ) : !isSignedInTeacher ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-4">
              <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-amber-100 via-orange-50 to-sky-100 dark:from-amber-500/20 dark:to-sky-500/20 border border-amber-200/80 dark:border-amber-500/30 flex items-center justify-center overflow-hidden">
                <HammyMascot3D state="greeting" size={92} suspended={suspend3D} />
              </div>
              <div className="space-y-1.5 max-w-xs">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Meet Teacher Jan AI
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Sign in with your Admin account to unlock Teacher Jan AI controls.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  openAuthModal();
                }}
                className="px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 text-xs font-extrabold shadow-md transition cursor-pointer"
              >
                Sign In
              </button>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 custom-scrollbar">
              {messages.length === 0 ? (
                <div className="space-y-4 py-2">
                  <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-100 to-sky-100 dark:from-amber-500/20 dark:to-sky-500/20 flex items-center justify-center shrink-0 overflow-hidden">
                      <HammyMascot3D state={mascotState} size={64} suspended={true} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Hi {user?.displayName?.split(" ")[0] || "Teacher"}!
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
                        Tell me what you want to teach or open in English or Vietnamese. I can generate
                        games, check classes, award Class Dollars, and guide your lesson.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1">
                      Suggested for {currentViewLabel}
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {starterPrompts.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => void sendMessage(prompt)}
                          className="text-left px-3.5 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/50 hover:border-amber-400 dark:hover:border-amber-500/70 hover:bg-amber-50/50 dark:hover:bg-amber-500/10 text-xs font-semibold text-slate-700 dark:text-slate-200 transition flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>{prompt}</span>
                          <Sparkles size={13} className="text-amber-500 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col gap-2 ${msg.role === "user" ? "items-end" : "items-start"}`}
                  >
                    {/* Message Bubble */}
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1.5 ${
                        msg.role === "user"
                          ? "bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-medium rounded-br-md"
                          : "bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200/70 dark:border-slate-700/70 rounded-bl-md"
                      }`}
                    >
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pb-1">
                          {msg.attachments.map((att, idx) =>
                            att.previewUrl ? (
                              <img
                                key={idx}
                                src={att.previewUrl}
                                alt={att.name}
                                className="w-20 h-20 object-cover rounded-xl border border-white/20"
                              />
                            ) : (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-black/15 text-[11px] font-medium"
                              >
                                <FileText size={12} />
                                {att.name}
                              </span>
                            )
                          )}
                        </div>
                      )}

                      <div className="space-y-1">{renderFormattedText(msg.text)}</div>

                      {msg.role === "assistant" && (
                        <div className="flex items-center justify-end gap-2 pt-1 opacity-70">
                          <button
                            type="button"
                            onClick={() =>
                              voice.isSpeaking
                                ? voice.stopSpeechTts()
                                : voice.speakTextFallback(msg.text)
                            }
                            title="Speak reply"
                            className="p-0.5 hover:opacity-100 cursor-pointer"
                          >
                            {voice.isSpeaking ? <VolumeX size={13} /> : <Volume2 size={13} />}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Execution Plan Stepper */}
                    {msg.planSteps && msg.planSteps.length > 0 && (
                      <div className="w-full rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/70 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Execution Plan
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {msg.planSteps.filter((s) => s.status === "done").length}/{msg.planSteps.length}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {msg.planSteps.map((step, idx) => (
                            <div key={step.id} className="flex items-start gap-2 text-xs">
                              <div className="mt-0.5 shrink-0">
                                {step.status === "done" ? (
                                  <CheckCircle2 size={14} className="text-emerald-500" />
                                ) : step.status === "running" ? (
                                  <Loader2 size={14} className="text-sky-500 animate-spin" />
                                ) : step.status === "needs_approval" ? (
                                  <ShieldAlert size={14} className="text-amber-500" />
                                ) : step.status === "failed" ? (
                                  <XCircle size={14} className="text-rose-500" />
                                ) : (
                                  <Clock size={14} className="text-slate-400" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                                  <span className="font-mono tabular-nums text-slate-400 mr-1">
                                    {idx + 1}.
                                  </span>
                                  {step.title}
                                </p>
                                {(step.summary || step.error) && (
                                  <p
                                    className={`text-[11px] ${
                                      step.error
                                        ? "text-rose-600 dark:text-rose-400"
                                        : "text-slate-500 dark:text-slate-400"
                                    }`}
                                  >
                                    {step.error || step.summary}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                                {DEPARTMENT_LABELS[step.department]}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Generated Quiz Preview Card */}
                    {msg.quizArtifact && msg.quizArtifact.questions.length > 0 && (
                      <div className="w-full rounded-2xl border border-indigo-200/90 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/30 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-indigo-950 dark:text-indigo-100 truncate">
                              {msg.quizArtifact.topic}
                            </p>
                            <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300 font-mono tabular-nums">
                              {msg.quizArtifact.level} · {msg.quizArtifact.questions.length} questions
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedQuizIds((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/80 dark:bg-slate-800 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-700/50 cursor-pointer"
                          >
                            {expandedQuizIds[msg.id] ? (
                              <>
                                Hide <ChevronUp size={12} />
                              </>
                            ) : (
                              <>
                                Preview <ChevronDown size={12} />
                              </>
                            )}
                          </button>
                        </div>

                        {expandedQuizIds[msg.id] && (
                          <div className="space-y-2 pt-1 max-h-56 overflow-y-auto pr-1">
                            {msg.quizArtifact.questions.map((q, qIdx) => (
                              <div
                                key={qIdx}
                                className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-100 dark:border-slate-800 text-[11px] space-y-1"
                              >
                                <p className="font-bold text-slate-800 dark:text-slate-100">
                                  {qIdx + 1}. {q.text}
                                </p>
                                <div className="grid grid-cols-2 gap-1">
                                  {q.options.map((opt, optIdx) => (
                                    <span
                                      key={optIdx}
                                      className={`px-2 py-0.5 rounded-md ${
                                        optIdx === q.answerIndex
                                          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-bold"
                                          : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                                      }`}
                                    >
                                      {opt}
                                    </span>
                                  ))}
                                </div>
                                {q.hint && (
                                  <p className="text-[10px] text-amber-700 dark:text-amber-300">
                                    Hint: {q.hint}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Action Approval Preview Cards */}
                    {msg.approvals &&
                      msg.approvals.map((approval) => (
                        <div
                          key={approval.id}
                          className={`w-full rounded-2xl border p-3.5 space-y-2.5 ${
                            approval.decision === "approved"
                              ? "border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/60 dark:bg-emerald-950/30"
                              : approval.decision === "cancelled"
                              ? "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 opacity-80"
                              : approval.decision === "failed"
                              ? "border-rose-300 dark:border-rose-700/60 bg-rose-50/60 dark:bg-rose-950/30"
                              : "border-amber-300 dark:border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/25"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 min-w-0">
                              <ShieldAlert
                                size={16}
                                className={`mt-0.5 shrink-0 ${
                                  approval.decision === "approved"
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : approval.decision === "failed"
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-amber-600 dark:text-amber-400"
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                                  {approval.preview.title}
                                </p>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                                  {approval.preview.summary}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-white/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                              {approval.preview.impactBadge}
                            </span>
                          </div>

                          {approval.preview.details.length > 0 && (
                            <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 px-2.5 py-2 space-y-1 text-[11px]">
                              {approval.preview.details.map((row, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2">
                                  <span className="text-slate-500 dark:text-slate-400 shrink-0">
                                    {row.label}
                                  </span>
                                  <span className="font-semibold text-slate-800 dark:text-slate-100 text-right truncate">
                                    {row.value}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          {approval.decision === "pending" ? (
                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => void handleApprovalDecision(msg.id, approval, true)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-xs transition cursor-pointer"
                              >
                                <Check size={14} />
                                Approve & Run
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleApprovalDecision(msg.id, approval, false)}
                                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : approval.decision === "executing" ? (
                            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
                              <Loader2 size={14} className="animate-spin" />
                              Applying approved action...
                            </div>
                          ) : (
                            <p
                              className={`text-xs font-bold ${
                                approval.decision === "approved"
                                  ? "text-emerald-700 dark:text-emerald-300"
                                  : approval.decision === "failed"
                                  ? "text-rose-700 dark:text-rose-300"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {approval.outcomeSummary}
                            </p>
                          )}
                        </div>
                      ))}

                    {/* Follow-up suggestions on the latest assistant message */}
                    {msg.role === "assistant" &&
                      msg.id === messages[messages.length - 1]?.id &&
                      msg.suggestedFollowUps &&
                      msg.suggestedFollowUps.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {msg.suggestedFollowUps.slice(0, 3).map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => void sendMessage(sug)}
                              className="px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:border-amber-400 text-[11px] font-semibold text-slate-600 dark:text-slate-300 transition cursor-pointer"
                            >
                              {sug}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                ))
              )}

              {isThinking && (
                <div className="flex items-center gap-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 px-1">
                  <Loader2 size={14} className="animate-spin text-amber-500" />
                  <span>Teacher Jan is reasoning and preparing your plan...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}

          {/* Composer (Admin AI tab only) */}
          {isAdmin && adminTab === "ai" && isSignedInTeacher && (
            <footer className="shrink-0 border-t border-slate-200/80 dark:border-slate-800 p-3 bg-white/95 dark:bg-slate-900/95 space-y-2">
              {attachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {att.previewUrl ? (
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          className="w-5 h-5 rounded object-cover"
                        />
                      ) : (
                        <FileText size={13} className="text-amber-500" />
                      )}
                      <span className="max-w-[120px] truncate">{att.name}</span>
                      <button
                        type="button"
                        onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(inputText);
                }}
                className="flex items-end gap-1.5"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.txt,.csv,.md"
                  multiple
                  onChange={handleFilePick}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach worksheet image or text file"
                  className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
                >
                  <Paperclip size={16} />
                </button>

                <button
                  type="button"
                  onClick={voice.mode === "dictating" ? voice.stopDictation : voice.startDictation}
                  title={voice.mode === "dictating" ? "Stop dictation" : "Voice dictation (STT)"}
                  className={`p-2.5 rounded-2xl border transition cursor-pointer shrink-0 ${
                    voice.mode === "dictating"
                      ? "bg-rose-500 border-rose-500 text-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  }`}
                >
                  {voice.mode === "dictating" ? <MicOff size={16} /> : <Mic size={16} />}
                </button>

                <button
                  type="button"
                  onClick={
                    voice.mode === "live-active" || voice.mode === "live-connecting"
                      ? voice.stopLiveVoice
                      : () => void voice.startLiveVoice()
                  }
                  title="Gemini Live real-time 2-way voice"
                  className={`p-2.5 rounded-2xl border transition cursor-pointer shrink-0 ${
                    voice.mode === "live-active" || voice.mode === "live-connecting"
                      ? "bg-indigo-600 border-indigo-600 text-white shadow-sm"
                      : "border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/25"
                  }`}
                >
                  <AudioLines size={16} />
                </button>

                <textarea
                  rows={1}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage(inputText);
                    }
                  }}
                  placeholder="Ask Teacher Jan in English or Vietnamese..."
                  className="flex-1 min-w-0 max-h-28 resize-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-400 dark:focus:border-amber-500"
                />

                <button
                  type="submit"
                  disabled={isThinking || (!inputText.trim() && attachments.length === 0)}
                  title="Send message"
                  className="p-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-slate-950 disabled:opacity-40 transition cursor-pointer shrink-0"
                >
                  {isThinking ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </form>
            </footer>
          )}
        </aside>
      )}

      {/* ===================================================================== */}
      {/* PERSISTENT BOTTOM-RIGHT TEACHER JAN LAUNCHER                          */}
      {/* ===================================================================== */}
      <div className="fixed bottom-4 right-4 z-[75] flex flex-col items-end gap-2 pointer-events-none">
        <button
          type="button"
          onClick={handleToggleOpen}
          aria-label={isOpen ? "Collapse Teacher Jan" : "Open Teacher Jan"}
          className={`pointer-events-auto group relative flex items-center justify-center rounded-full transition-all duration-200 cursor-pointer
            ${isFullscreenGame && !isOpen ? "w-14 h-14 opacity-85 hover:opacity-100" : "w-[74px] h-[74px]"}
            bg-gradient-to-br from-amber-50 via-white to-sky-50 dark:from-slate-800 dark:via-slate-900 dark:to-slate-800
            border-2 ${
              voice.mode === "live-active" || voice.mode === "dictating"
                ? "border-sky-400 shadow-[0_0_0_6px_rgba(56,189,248,0.22)]"
                : isThinking
                ? "border-amber-400 shadow-[0_0_0_6px_rgba(251,191,36,0.22)]"
                : "border-amber-300/90 dark:border-amber-500/60 shadow-xl hover:scale-105"
            }`}
        >
          <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
            <HammyMascot3D
              state={mascotState}
              audioLevel={voice.audioLevel}
              size={isFullscreenGame && !isOpen ? 54 : 72}
              suspended={suspend3D}
            />
          </div>

          {/* Crisp badge on top-left + live unread badge on top-right */}
          <span className="absolute -top-2 -left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-[10px] font-extrabold tracking-tight shadow-md whitespace-nowrap">
            {!isAdmin && <MessageSquareHeart size={10} />}
            Teacher Jan
          </span>

          {totalUnreadSuggestions > 0 && (
            <span className="absolute -top-1.5 -right-1 min-w-[22px] h-[22px] px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-extrabold flex items-center justify-center shadow-md border-2 border-white dark:border-slate-900 tabular-nums">
              {totalUnreadSuggestions > 99 ? "99+" : totalUnreadSuggestions}
            </span>
          )}
        </button>
      </div>
    </>
  );
};
