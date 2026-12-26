import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";
import { VerifiedHammyUser } from "./firebaseAuth";
import {
  findToolByName,
  HammyDepartment,
  HammyToolApprovalPreview,
  toInteractionsFunctionDeclarations,
} from "./toolRegistry";

export const HAMMY_ORCHESTRATION_MODEL = "gemini-helium";

export interface HammyAttachmentInput {
  name: string;
  mimeType: string;
  dataBase64: string;
  textPreview?: string;
}

export interface HammyContextSnapshot {
  currentView: string;
  activeGameTitle?: string;
  preferences?: {
    language?: "auto" | "en" | "vi" | "bilingual";
    defaultLevel?: string;
    favoriteEngine?: string;
  };
  activeTaskContext?: {
    lastTopic?: string;
    lastGameTitle?: string;
    lastGameId?: string;
    lastClassName?: string;
    lastGeneratedQuestions?: any[];
  };
  platformSummary?: {
    myGamesCount?: number;
    sampleGames?: Array<{ id: string; title: string; gameType: string; topic?: string; questionsCount?: number }>;
    classes?: Array<{ id: string; name: string; studentCount: number; students?: Array<{ name: string; dollars: number }> }>;
    homeworkCount?: number;
    slidesCount?: number;
    publishedGames?: Record<string, boolean>;
  };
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

export interface HammyPendingApproval {
  id: string;
  stepId: string;
  toolName: string;
  department: HammyDepartment;
  args: Record<string, any>;
  idempotencyKey: string;
  preview: HammyToolApprovalPreview;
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

export interface HammyOrchestrateRequest {
  message: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  attachments?: HammyAttachmentInput[];
  context?: HammyContextSnapshot;
  /** Optional follow-up tool results returned from client_read / approved client_commit */
  toolResults?: Array<{
    toolName: string;
    callId?: string;
    ok: boolean;
    result?: any;
    error?: string;
  }>;
  previousInteractionId?: string;
}

export interface HammyOrchestrateResponse {
  ok: boolean;
  interactionId?: string;
  reply: string;
  planSteps: HammyPlanStep[];
  clientActions: HammyClientAction[];
  pendingApprovals: HammyPendingApproval[];
  generatedArtifacts?: {
    quiz?: {
      topic: string;
      level: string;
      questionFormat: string;
      questions: any[];
    };
  };
  updatedTaskContext?: Partial<NonNullable<HammyContextSnapshot["activeTaskContext"]>>;
  suggestedFollowUps: string[];
  needsContinuation?: boolean;
}

export function buildHammySystemInstruction(
  user: VerifiedHammyUser,
  context?: HammyContextSnapshot
): string {
  const roleLabel = user.isAdmin
    ? "VERIFIED PLATFORM ADMIN (has Website Manager access)"
    : "SIGNED-IN TEACHER (standard classroom & content access — Website Manager tools are NOT available)";

  const prefLang = context?.preferences?.language || "auto";
  const defaultLevel = context?.preferences?.defaultLevel || "Cambridge Movers (A1-A2)";
  const currentView = context?.currentView || "home";
  const summary = context?.platformSummary;

  const compactSnapshot = {
    currentView,
    activeGameTitle: context?.activeGameTitle || undefined,
    myGamesCount: summary?.myGamesCount ?? 0,
    recentGames: (summary?.sampleGames || []).slice(0, 10),
    classes: (summary?.classes || []).slice(0, 8).map((c) => ({
      name: c.name,
      studentCount: c.studentCount,
      students: (c.students || []).slice(0, 12),
    })),
    homeworkCount: summary?.homeworkCount ?? 0,
    slidesCount: summary?.slidesCount ?? 0,
    activeTaskContext: context?.activeTaskContext
      ? {
          lastTopic: context.activeTaskContext.lastTopic,
          lastGameTitle: context.activeTaskContext.lastGameTitle,
          lastGameId: context.activeTaskContext.lastGameId,
          lastClassName: context.activeTaskContext.lastClassName,
          cachedGeneratedQuestionsCount: context.activeTaskContext.lastGeneratedQuestions?.length || 0,
        }
      : undefined,
  };

  return [
    `You are HAMMY AI, the intelligent JARVIS-style operating system embedded inside Teacherjanenglish.com — a warm, sharp, proactive hamster AI assistant for English teachers.`,
    ``,
    `USER & ROLE:`,
    `- Name: ${user.name}`,
    `- Email: ${user.email || "anonymous"}`,
    `- Role: ${roleLabel}`,
    `- Preferred language: ${prefLang} (default: match the user's language — fluent in both English and Vietnamese, plus Cambridge Starters/Movers/Flyers/KET/PET & CEFR A1-C1 ESL pedagogy).`,
    `- Default ESL level: ${defaultLevel}`,
    ``,
    `LIVE PLATFORM CONTEXT:`,
    JSON.stringify(compactSnapshot),
    ``,
    `CORE OPERATING RULES:`,
    `1. You are a real control layer for Teacherjanenglish.com, NOT a generic chatbot. Use your tools to inspect games/classes/homework/slides, generate ESL quizzes, save games, award Class Dollars, navigate screens, and (for Admin only) manage published/hidden apps.`,
    `2. NEVER invent fake game IDs, student names, or metrics. If you need fresh details not in LIVE PLATFORM CONTEXT, call the appropriate read tool (list_my_games, list_my_classes, list_my_homework, list_my_slides, get_platform_analytics).`,
    `3. When the teacher asks to create a game (e.g. "Make a 6-question Movers quiz on animals for Hamster Combat and save it"), FIRST call generate_quiz_content to craft high-quality ESL questions, and THEN call create_game_in_library so the teacher gets an interactive Save Approval Preview card.`,
    `4. For high-impact actions (create_game_in_library, award_class_dollars, admin_toggle_app_visibility), calling the tool will automatically show a safe Approval Preview card to the teacher — explain clearly what is ready for their approval.`,
    `5. If critical information is missing (for instance, which student or class to award dollars to when there are multiple classes), ask a brief, helpful clarifying question instead of guessing.`,
    `6. If the user attaches a textbook/worksheet image, inspect it carefully and use its vocabulary/sentences when generating questions or summaries.`,
    `7. Keep responses concise, structured, encouraging, and teacher-ready. Avoid technical jargon, internal IDs, or developer language.`,
  ].join("\n");
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
      }
    }
  }
  throw lastErr;
}

async function executeGenerateQuizContentServer(
  ai: GoogleGenAI,
  args: Record<string, any>,
  attachments: HammyAttachmentInput[] = []
): Promise<{
  topic: string;
  level: string;
  questionFormat: string;
  questions: Array<{
    id: number;
    text: string;
    prompt: string;
    options: string[];
    answerIndex: number;
    correctAnswer: string;
    hint?: string;
    type: string;
  }>;
}> {
  const { topic, level, count, questionFormat, languageMode, sourceNotes } = args;

  const promptText = [
    `Create exactly ${count} high-quality ESL classroom questions for Teacherjanenglish.com.`,
    `Topic: ${topic}`,
    `Student Level: ${level}`,
    `Format: ${questionFormat}`,
    `Language Mode: ${
      languageMode === "vi-bilingual"
        ? "English questions/options with concise Vietnamese teacher hints in the hint field."
        : "Clear, natural English suitable for the student level."
    }`,
    sourceNotes ? `Teacher Source Notes: ${sourceNotes}` : "",
    attachments.length > 0
      ? "Use the attached worksheet/image content as the primary source material for the questions."
      : "",
    ``,
    `Rules per format:`,
    `- multiple-choice: 4 distinct options, exactly 1 correct answerIndex (0-3).`,
    `- true-false: 2 options ["True", "False"], answerIndex 0 or 1.`,
    `- fill-blank: prompt sentence includes "____", 4 word options with correct word at answerIndex.`,
    `- anagram: prompt gives clue + scrambled letters, 4 options with correct spelled word at answerIndex.`,
    `- arrange-words: prompt gives scrambled words separated by "/", 4 candidate ordered sentences with correct sentence at answerIndex.`,
    `- flashcard: prompt is Front word/clue, options[0] is the Back answer/definition plus 3 plausible distractors so it works across quiz games too, answerIndex 0.`,
    ``,
    `Return ONLY valid JSON matching the requested schema.`,
  ]
    .filter(Boolean)
    .join("\n");

  const inputParts: any[] = [{ type: "text", text: promptText }];
  for (const att of attachments.slice(0, 2)) {
    if (att.mimeType?.startsWith("image/") && att.dataBase64) {
      inputParts.push({
        type: "image",
        data: att.dataBase64,
        mime_type: att.mimeType,
      });
    } else if (att.textPreview) {
      inputParts.push({
        type: "text",
        text: `Attached file (${att.name}):\n${att.textPreview.slice(0, 6000)}`,
      });
    }
  }

  const schema = {
    type: "object",
    properties: {
      questions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            text: { type: "string" },
            options: { type: "array", items: { type: "string" } },
            answerIndex: { type: "integer" },
            hint: { type: "string" },
          },
          required: ["text", "options", "answerIndex"],
        },
      },
    },
    required: ["questions"],
  };

  const interaction = await runWithRetry(() =>
    ai.interactions.create({
      model: HAMMY_ORCHESTRATION_MODEL,
      input: inputParts,
      response_format: schema,
      generation_config: {
        temperature: 0.7,
        max_output_tokens: 3000,
      },
    })
  );

  const textOutput = (((interaction as any)?.outputs || []) as any[]).find(
    (o: any) => o.type === "text"
  );
  const rawText = String(textOutput?.text || "{}").trim();
  const cleanedJson = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(cleanedJson);
  const rawList = Array.isArray(parsed?.questions) ? parsed.questions : [];

  const questions = rawList.slice(0, count).map((q: any, idx: number) => {
    const text = String(q?.text || `Question ${idx + 1}`).trim();
    const opts = (Array.isArray(q?.options) ? q.options : [])
      .map((o: any) => String(o ?? "").trim())
      .filter(Boolean)
      .slice(0, 4);
    while (opts.length < (questionFormat === "true-false" ? 2 : 4)) {
      opts.push(questionFormat === "true-false" ? (opts.length === 0 ? "True" : "False") : `Option ${opts.length + 1}`);
    }
    const answerIndex = Math.max(0, Math.min(opts.length - 1, Math.round(Number(q?.answerIndex) || 0)));
    return {
      id: idx + 1,
      text,
      prompt: text,
      options: opts,
      answerIndex,
      correctAnswer: opts[answerIndex],
      hint: q?.hint ? String(q.hint).trim() : undefined,
      type: questionFormat,
    };
  });

  if (questions.length === 0) {
    throw new Error("Could not generate valid questions for this topic. Please try rephrasing.");
  }

  return {
    topic,
    level,
    questionFormat,
    questions,
  };
}

function buildSuggestedFollowUps(
  view: string,
  isAdmin: boolean,
  hasQuiz: boolean,
  hasPendingApprovals: boolean
): string[] {
  if (hasPendingApprovals) {
    return [
      "Adjust the difficulty before saving",
      "Translate hints into Vietnamese",
      "Show me my other saved games",
    ];
  }
  if (hasQuiz) {
    return [
      "Save these questions to Hamster Combat",
      "Save as a Mystery Box game",
      "Add Vietnamese hints to each question",
    ];
  }
  const base = [
    "Create an 8-question Movers quiz for Hamster Combat",
    "Show my saved games",
    "Check my Class Rewards standings",
  ];
  if (view === "homework") {
    return ["Inspect my homework assignments", "Create a review quiz for homework", "Open Class Rewards"];
  }
  if (isAdmin) {
    return [
      "Show published vs hidden apps",
      "Create an 8-question Starters quiz for Magic Ball",
      "Analyze my platform stats",
    ];
  }
  return base;
}

export async function runHammyOrchestration(
  ai: GoogleGenAI,
  user: VerifiedHammyUser,
  req: HammyOrchestrateRequest
): Promise<HammyOrchestrateResponse> {
  const planSteps: HammyPlanStep[] = [];
  const clientActions: HammyClientAction[] = [];
  const pendingApprovals: HammyPendingApproval[] = [];
  let generatedQuiz: NonNullable<HammyOrchestrateResponse["generatedArtifacts"]>["quiz"] | undefined;
  const updatedTaskContext: Partial<NonNullable<HammyContextSnapshot["activeTaskContext"]>> = {};

  const systemInstruction = buildHammySystemInstruction(user, req.context);
  const tools = toInteractionsFunctionDeclarations(user.isAdmin);

  // Build conversation input
  const inputTurns: any[] = [];
  if (Array.isArray(req.history) && req.history.length > 0 && !req.previousInteractionId) {
    for (const h of req.history.slice(-10)) {
      if (!h?.text?.trim()) continue;
      inputTurns.push({
        role: h.role === "assistant" ? "model" : "user",
        content: h.text.slice(0, 2000),
      });
    }
  }

  const userContentParts: any[] = [];
  const cleanMessage = String(req.message || "").trim();
  if (cleanMessage) {
    userContentParts.push({ type: "text", text: cleanMessage });
  }
  const attachments = Array.isArray(req.attachments) ? req.attachments.slice(0, 3) : [];
  for (const att of attachments) {
    if (att.mimeType?.startsWith("image/") && att.dataBase64) {
      userContentParts.push({
        type: "image",
        data: att.dataBase64,
        mime_type: att.mimeType,
      });
    } else if (att.textPreview) {
      userContentParts.push({
        type: "text",
        text: `[Attached file: ${att.name}]\n${att.textPreview.slice(0, 5000)}`,
      });
    }
  }

  // If this call is returning client tool results back to continue reasoning
  let currentInteraction: any;
  if (Array.isArray(req.toolResults) && req.toolResults.length > 0) {
    const resultSummaryLines = req.toolResults.map((tr) =>
      `Tool "${tr.toolName}" ${tr.ok ? "succeeded" : "failed"}: ${JSON.stringify(
        tr.ok ? tr.result : { error: tr.error }
      ).slice(0, 6000)}`
    );
    const continuationPrompt = [
      cleanMessage || "Summarize the results and take the next helpful step for the teacher.",
      "",
      "TOOL EXECUTION RESULTS:",
      ...resultSummaryLines,
    ].join("\n");

    currentInteraction = await runWithRetry(() =>
      ai.interactions.create({
        model: HAMMY_ORCHESTRATION_MODEL,
        system_instruction: systemInstruction,
        input: [...inputTurns, { role: "user", content: continuationPrompt }],
        tools,
        generation_config: { temperature: 0.4, max_output_tokens: 1800 },
      })
    );
  } else {
    const finalInput =
      inputTurns.length > 0
        ? [...inputTurns, { role: "user", content: userContentParts.length === 1 && userContentParts[0].type === "text" ? userContentParts[0].text : userContentParts }]
        : userContentParts.length === 1 && userContentParts[0].type === "text"
        ? userContentParts[0].text
        : userContentParts;

    currentInteraction = await runWithRetry(() =>
      ai.interactions.create({
        model: HAMMY_ORCHESTRATION_MODEL,
        system_instruction: systemInstruction,
        input: finalInput,
        tools,
        generation_config: { temperature: 0.45, max_output_tokens: 1800 },
      })
    );
  }

  // Orchestration loop (max 3 server tool rounds so multi-step generate -> save flows complete cleanly)
  let rounds = 0;
  let needsContinuation = false;

  while (rounds < 3) {
    rounds++;
    const outputs: any[] = Array.isArray(currentInteraction?.outputs) ? currentInteraction.outputs : [];
    const functionCalls = outputs.filter((o) => o?.type === "function_call");
    if (functionCalls.length === 0) break;

    const serverResultsForFollowUp: Array<{
      type: "function_result";
      name: string;
      call_id: string;
      result: any;
    }> = [];

    for (const call of functionCalls) {
      const toolName = String(call.name || "");
      const callId = String(call.id || `call-${crypto.randomBytes(4).toString("hex")}`);
      const rawArgs = (call.arguments && typeof call.arguments === "object" ? call.arguments : {}) as Record<string, any>;
      const stepId = `step-${planSteps.length + 1}-${crypto.randomBytes(3).toString("hex")}`;
      const idempotencyKey = `${user.uid}:${toolName}:${crypto
        .createHash("sha256")
        .update(JSON.stringify({ rawArgs, round: rounds }))
        .digest("hex")
        .slice(0, 16)}`;

      const toolDef = findToolByName(toolName, user.isAdmin);
      if (!toolDef) {
        planSteps.push({
          id: stepId,
          title: `Blocked unauthorized tool: ${toolName}`,
          department: "core",
          toolName,
          status: "failed",
          error: "Tool is not permitted for your account role.",
        });
        serverResultsForFollowUp.push({
          type: "function_result",
          name: toolName,
          call_id: callId,
          result: { ok: false, error: "Permission denied or unknown tool." },
        });
        continue;
      }

      // If create_game_in_library is called without inline questions but we just generated a quiz, inject it!
      const enrichedArgs = { ...rawArgs };
      if (
        toolName === "create_game_in_library" &&
        (!Array.isArray(enrichedArgs.questions) || enrichedArgs.questions.length === 0)
      ) {
        const fallbackQuestions =
          generatedQuiz?.questions || req.context?.activeTaskContext?.lastGeneratedQuestions;
        if (Array.isArray(fallbackQuestions) && fallbackQuestions.length > 0) {
          enrichedArgs.questions = fallbackQuestions;
          if (!enrichedArgs.topic && generatedQuiz?.topic) enrichedArgs.topic = generatedQuiz.topic;
          if (!enrichedArgs.className && generatedQuiz?.level) enrichedArgs.className = generatedQuiz.level;
        }
      }

      const validation = toolDef.validate(enrichedArgs);
      if (!validation.ok) {
        const errMsg = "error" in validation ? validation.error : "Invalid tool parameters.";
        planSteps.push({
          id: stepId,
          title: toolDef.label,
          department: toolDef.department,
          toolName,
          status: "failed",
          error: errMsg,
        });
        serverResultsForFollowUp.push({
          type: "function_result",
          name: toolName,
          call_id: callId,
          result: { ok: false, error: errMsg },
        });
        continue;
      }

      const validArgs = validation.args;

      // 1) Server-executed tool
      if (toolDef.executionTarget === "server") {
        if (toolName === "generate_quiz_content") {
          try {
            const quizResult = await executeGenerateQuizContentServer(ai, validArgs, attachments);
            generatedQuiz = quizResult;
            updatedTaskContext.lastTopic = quizResult.topic;
            updatedTaskContext.lastGeneratedQuestions = quizResult.questions;

            planSteps.push({
              id: stepId,
              title: `Generated ${quizResult.questions.length} ${quizResult.questionFormat} questions on "${quizResult.topic}"`,
              department: toolDef.department,
              toolName,
              status: "done",
              summary: `${quizResult.level} · ${quizResult.questions.length} ready`,
            });

            serverResultsForFollowUp.push({
              type: "function_result",
              name: toolName,
              call_id: callId,
              result: {
                ok: true,
                topic: quizResult.topic,
                level: quizResult.level,
                questionFormat: quizResult.questionFormat,
                questionCount: quizResult.questions.length,
                questions: quizResult.questions,
              },
            });
          } catch (err: any) {
            const errMsg = err?.message || "Quiz generation failed.";
            planSteps.push({
              id: stepId,
              title: `Generate quiz on "${validArgs.topic}"`,
              department: toolDef.department,
              toolName,
              status: "failed",
              error: errMsg,
            });
            serverResultsForFollowUp.push({
              type: "function_result",
              name: toolName,
              call_id: callId,
              result: { ok: false, error: errMsg },
            });
          }
        }
        continue;
      }

      // 2) High-impact tool requiring explicit user approval preview
      if (toolDef.requiresApproval) {
        const preview = toolDef.buildPreview
          ? toolDef.buildPreview(validArgs)
          : {
              title: toolDef.label,
              summary: toolDef.description,
              impactLevel: "medium" as const,
              impactBadge: "Needs Approval",
              details: [],
            };

        planSteps.push({
          id: stepId,
          title: preview.title,
          department: toolDef.department,
          toolName,
          status: "needs_approval",
          summary: preview.impactBadge,
        });

        pendingApprovals.push({
          id: `approval-${crypto.randomBytes(4).toString("hex")}`,
          stepId,
          toolName,
          department: toolDef.department,
          args: validArgs,
          idempotencyKey,
          preview,
        });

        if (toolName === "create_game_in_library") {
          updatedTaskContext.lastGameTitle = String(validArgs.title || "");
          updatedTaskContext.lastTopic = String(validArgs.topic || "");
        } else if (toolName === "award_class_dollars") {
          updatedTaskContext.lastClassName = String(validArgs.className || "");
        }
        continue;
      }

      // 3) Safe client read or direct navigation tool
      planSteps.push({
        id: stepId,
        title:
          toolName === "navigate_to_view"
            ? `Open ${validArgs.view}`
            : toolDef.label,
        department: toolDef.department,
        toolName,
        status: "running",
      });

      clientActions.push({
        id: callId,
        stepId,
        toolName,
        department: toolDef.department,
        args: validArgs,
        idempotencyKey,
        executionTarget: toolDef.executionTarget,
      });

      if (toolDef.executionTarget === "client_read") {
        needsContinuation = true;
      }
    }

    // If we executed server tools and have no blocking client_read/approval yet, feed results back to Gemini!
    if (serverResultsForFollowUp.length > 0 && pendingApprovals.length === 0 && clientActions.length === 0) {
      currentInteraction = await runWithRetry(() =>
        ai.interactions.create({
          model: HAMMY_ORCHESTRATION_MODEL,
          previous_interaction_id: currentInteraction.id,
          input: serverResultsForFollowUp,
          tools,
          generation_config: { temperature: 0.4, max_output_tokens: 1800 },
        })
      );
      continue;
    }

    break;
  }

  const finalOutputs: any[] = Array.isArray(currentInteraction?.outputs) ? currentInteraction.outputs : [];
  const textParts = finalOutputs
    .filter((o) => o?.type === "text" && typeof o.text === "string")
    .map((o) => o.text.trim())
    .filter(Boolean);

  let reply = textParts.join("\n\n").trim();

  if (!reply) {
    if (pendingApprovals.length > 0) {
      reply =
        pendingApprovals.length === 1
          ? `I prepared **${pendingApprovals[0].preview.title}**. Please review the preview card below and click **Approve & Run** when you are ready.`
          : `I prepared ${pendingApprovals.length} actions for your review. Please approve any changes you want me to apply.`;
    } else if (clientActions.some((a) => a.executionTarget === "client_read")) {
      reply = "Checking your Teacherjanenglish.com workspace now...";
    } else if (clientActions.some((a) => a.toolName === "navigate_to_view")) {
      const nav = clientActions.find((a) => a.toolName === "navigate_to_view");
      reply = `Opening **${nav?.args?.view}** for you now!`;
    } else if (generatedQuiz) {
      reply = `I created **${generatedQuiz.questions.length} ${generatedQuiz.questionFormat} questions** on **${generatedQuiz.topic}** (${generatedQuiz.level}). Let me know which game engine you want to save them to!`;
    } else {
      reply = "Done! Let me know what you'd like to build or open next.";
    }
  }

  return {
    ok: true,
    interactionId: currentInteraction?.id,
    reply,
    planSteps,
    clientActions,
    pendingApprovals,
    generatedArtifacts: generatedQuiz ? { quiz: generatedQuiz } : undefined,
    updatedTaskContext: Object.keys(updatedTaskContext).length > 0 ? updatedTaskContext : undefined,
    suggestedFollowUps: buildSuggestedFollowUps(
      req.context?.currentView || "home",
      user.isAdmin,
      Boolean(generatedQuiz),
      pendingApprovals.length > 0
    ),
    needsContinuation,
  };
}
