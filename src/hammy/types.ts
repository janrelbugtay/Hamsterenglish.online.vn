export type HammyMascotState =
  | "idle"
  | "greeting"
  | "listening"
  | "thinking"
  | "speaking"
  | "success";

export type HammyDepartment =
  | "core"
  | "content_creator"
  | "game_developer"
  | "classroom_manager"
  | "presentation_maker"
  | "data_analyst"
  | "website_manager";

export interface HammyAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  previewUrl?: string;
  textPreview?: string;
  sizeBytes?: number;
}

export interface HammyPlanStep {
  id: string;
  title: string;
  department: HammyDepartment;
  toolName: string;
  status: "pending" | "running" | "needs_approval" | "done" | "failed";
  summary?: string;
  error?: string;
}

export interface HammyApprovalPreview {
  title: string;
  summary: string;
  impactLevel: "medium" | "high";
  impactBadge: string;
  details: Array<{ label: string; value: string }>;
}

export interface HammyPendingApproval {
  id: string;
  stepId: string;
  toolName: string;
  department: HammyDepartment;
  args: Record<string, any>;
  idempotencyKey: string;
  preview: HammyApprovalPreview;
  decision?: "pending" | "approved" | "cancelled" | "executing" | "failed";
  outcomeSummary?: string;
}

export interface HammyClientAction {
  id: string;
  stepId: string;
  toolName: string;
  department: HammyDepartment;
  args: Record<string, any>;
  idempotencyKey: string;
  executionTarget: "client_read" | "client_commit";
}

export interface HammyQuizArtifact {
  topic: string;
  level: string;
  questionFormat: string;
  questions: Array<{
    id: number;
    text: string;
    prompt?: string;
    options: string[];
    answerIndex: number;
    correctAnswer?: string;
    hint?: string;
    type?: string;
  }>;
}

export interface HammyMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  attachments?: Array<{ name: string; mimeType: string; previewUrl?: string }>;
  planSteps?: HammyPlanStep[];
  approvals?: HammyPendingApproval[];
  quizArtifact?: HammyQuizArtifact;
  suggestedFollowUps?: string[];
  viaVoice?: boolean;
}

export interface HammyConversation {
  id: string;
  title: string;
  updatedAt: number;
  createdAt: number;
  messages: HammyMessage[];
}

export interface HammyPreferences {
  language: "auto" | "en" | "vi" | "bilingual";
  defaultLevel: string;
  favoriteEngine: string;
  autoSpeakReplies: boolean;
  liveVoiceName: "Puck" | "Kore" | "Aoede" | "Fenrir";
}

export interface HammyTaskContext {
  lastTopic?: string;
  lastGameTitle?: string;
  lastGameId?: string;
  lastClassName?: string;
  lastGeneratedQuestions?: any[];
}

export interface HammyAuditEntry {
  id: string;
  toolName: string;
  department: HammyDepartment;
  summary: string;
  status: "executed" | "approved" | "cancelled" | "failed";
  createdAt: number;
}
