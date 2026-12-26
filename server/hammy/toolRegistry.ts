export type HammyDepartment =
  | "core"
  | "content_creator"
  | "game_developer"
  | "classroom_manager"
  | "presentation_maker"
  | "data_analyst"
  | "website_manager";

export type HammyExecutionTarget = "server" | "client_read" | "client_commit";

export interface HammyToolApprovalPreview {
  title: string;
  summary: string;
  impactLevel: "medium" | "high";
  impactBadge: string;
  details: Array<{ label: string; value: string }>;
}

export interface HammyToolDefinition {
  name: string;
  department: HammyDepartment;
  label: string;
  description: string;
  requiresAdmin: boolean;
  requiresApproval: boolean;
  executionTarget: HammyExecutionTarget;
  parameters: Record<string, any>;
  validate: (rawArgs: Record<string, any>) => { ok: true; args: Record<string, any> } | { ok: false; error: string };
  buildPreview?: (args: Record<string, any>) => HammyToolApprovalPreview;
}

export const VALID_PLATFORM_VIEWS = [
  "home",
  "games",
  "public-dashboard",
  "generator",
  "universal-creator",
  "my-slides",
  "homework",
  "class-rewards",
  "class-record",
  "admin-dashboard",
  "tutorials",
  "mystery-box",
  "sumo",
  "push-wars",
  "bubble-pop",
  "roller-coaster-quiz",
  "yoga-quiz",
  "slap-and-chop",
  "shark-attack",
  "family-feud",
  "neon-chain",
  "bubble-sentence-pro",
  "flashcards-match",
  "magic-ball",
  "listen-up",
  "hamster-paintball",
  "tic-tac-toe",
  "phonemic-master",
  "squid-game-picker",
  "sleeping-hamster",
  "hamscan",
  "treasure-go",
] as const;

export const VALID_GAME_ENGINE_TYPES = [
  "mystery-box",
  "sumo",
  "push-wars",
  "bubble-pop",
  "roller-coaster-quiz",
  "yoga-quiz",
  "slap-and-chop",
  "shark-attack",
  "family-feud",
  "neon-chain",
  "bubble-sentence-pro",
  "flashcards-match",
  "magic-ball",
  "listen-up",
  "hamster-paintball",
  "tic-tac-toe",
  "treasure-go",
  "hamscan",
] as const;

export const VALID_APP_VISIBILITY_KEYS = [
  "squid-game-picker",
  "flashcards-match",
  "hamster-pop-quiz",
  "phonemic-master",
  "sleeping-hamster",
  "hamscan",
  "treasure-go",
  "slap-and-chop",
  "bubble-pop",
  "roller-coaster-quiz",
  "yoga-quiz",
  "sumo",
  "push-wars",
  "mystery-box",
  "neon-chain",
  "bubble-sentence-pro",
  "shark-attack",
  "family-feud",
  "magic-ball",
  "listen-up",
  "hamster-paintball",
  "tic-tac-toe",
] as const;

function cleanString(val: unknown, maxLen = 240): string {
  return String(val ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim()
    .slice(0, maxLen);
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export const HAMMY_TOOLS: HammyToolDefinition[] = [
  {
    name: "navigate_to_view",
    department: "core",
    label: "Open Platform View",
    description:
      "Navigate the teacher directly to a Teacherjanenglish.com screen or game (e.g. 'home', 'games', 'universal-creator', 'my-slides', 'homework', 'class-rewards', 'sumo', 'mystery-box', 'bubble-pop', 'magic-ball', 'flashcards-match', 'admin-dashboard').",
    requiresAdmin: false,
    requiresApproval: false,
    executionTarget: "client_commit",
    parameters: {
      type: "object",
      properties: {
        view: {
          type: "string",
          enum: [...VALID_PLATFORM_VIEWS],
          description: "Target Teacherjanenglish.com view ID to open.",
        },
        gameId: {
          type: "string",
          description: "Optional saved game ID from My Games to pre-load when opening a game engine.",
        },
        reason: {
          type: "string",
          description: "Short user-friendly explanation of why we are opening this view.",
        },
      },
      required: ["view"],
    },
    validate(raw) {
      const view = cleanString(raw.view, 60);
      if (!(VALID_PLATFORM_VIEWS as readonly string[]).includes(view)) {
        return { ok: false, error: `Unknown view "${view}".` };
      }
      return {
        ok: true,
        args: {
          view,
          gameId: raw.gameId ? cleanString(raw.gameId, 120) : undefined,
          reason: cleanString(raw.reason || `Opening ${view}`, 180),
        },
      };
    },
  },
  {
    name: "list_my_games",
    department: "game_developer",
    label: "Search My Games",
    description:
      "Search or list the teacher's saved games and folders in My Games. Use this to answer questions about existing games, find a game ID before launching, or inspect topics.",
    requiresAdmin: false,
    requiresApproval: false,
    executionTarget: "client_read",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Optional keyword to match game title, topic, or class level.",
        },
        gameType: {
          type: "string",
          description: "Optional game engine filter (e.g. 'sumo', 'mystery-box', 'bubble-pop').",
        },
        limit: {
          type: "integer",
          description: "Maximum number of games to return (1-25). Defaults to 12.",
        },
      },
    },
    validate(raw) {
      return {
        ok: true,
        args: {
          query: cleanString(raw.query, 100),
          gameType: cleanString(raw.gameType, 60),
          limit: clampInt(raw.limit, 1, 25, 12),
        },
      };
    },
  },
  {
    name: "list_my_classes",
    department: "classroom_manager",
    label: "Inspect Classes & Students",
    description:
      "Read the teacher's Class Rewards classes, student rosters, groups, and current Class Dollars standings.",
    requiresAdmin: false,
    requiresApproval: false,
    executionTarget: "client_read",
    parameters: {
      type: "object",
      properties: {
        className: {
          type: "string",
          description: "Optional class name filter (case-insensitive substring match).",
        },
      },
    },
    validate(raw) {
      return {
        ok: true,
        args: {
          className: cleanString(raw.className, 100),
        },
      };
    },
  },
  {
    name: "list_my_homework",
    department: "classroom_manager",
    label: "Inspect Homework Assignments",
    description:
      "Read the teacher's Homework assignments, linked games, PIN codes, and student submission counts.",
    requiresAdmin: false,
    requiresApproval: false,
    executionTarget: "client_read",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Optional keyword to filter assignments by title or topic.",
        },
      },
    },
    validate(raw) {
      return {
        ok: true,
        args: {
          query: cleanString(raw.query, 100),
        },
      };
    },
  },
  {
    name: "list_my_slides",
    department: "presentation_maker",
    label: "Inspect Slide Decks",
    description:
      "List available slide decks in My Slides (including Global Success units and slide counts).",
    requiresAdmin: false,
    requiresApproval: false,
    executionTarget: "client_read",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Optional keyword or Global Success grade level filter.",
        },
      },
    },
    validate(raw) {
      return {
        ok: true,
        args: {
          query: cleanString(raw.query, 100),
        },
      };
    },
  },
  {
    name: "generate_quiz_content",
    department: "content_creator",
    label: "Generate Quiz & Lesson Content",
    description:
      "Generate structured ESL quiz questions (Multiple Choice, True/False, Fill in the Blank, Anagram, Arrange Words, or Flashcard) adapted to Cambridge levels (Starters, Movers, Flyers, KET, PET) or CEFR (A1-C1), with English/Vietnamese support. Can also extract/adapt questions from any worksheet image attached by the user.",
    requiresAdmin: false,
    requiresApproval: false,
    executionTarget: "server",
    parameters: {
      type: "object",
      properties: {
        topic: {
          type: "string",
          description: "Main ESL topic, grammar point, vocabulary theme, or unit name.",
        },
        level: {
          type: "string",
          description: "Target student level, e.g. 'Cambridge Starters', 'Movers', 'Flyers', 'KET (A2)', 'PET (B1)', 'Grade 4'.",
        },
        count: {
          type: "integer",
          description: "Number of questions to generate (3 to 20). Default 8.",
        },
        questionFormat: {
          type: "string",
          enum: ["multiple-choice", "true-false", "fill-blank", "anagram", "arrange-words", "flashcard"],
          description: "Question format compatible with Teacherjanenglish.com Universal Game Adapter.",
        },
        languageMode: {
          type: "string",
          enum: ["en", "vi-bilingual"],
          description: "'en' for pure English questions; 'vi-bilingual' to include helpful Vietnamese hints/translations.",
        },
        sourceNotes: {
          type: "string",
          description: "Optional vocabulary list, sentences, or worksheet notes provided by the teacher.",
        },
      },
      required: ["topic"],
    },
    validate(raw) {
      const topic = cleanString(raw.topic, 160);
      if (!topic) return { ok: false, error: "Topic is required to generate quiz content." };
      const allowedFormats = ["multiple-choice", "true-false", "fill-blank", "anagram", "arrange-words", "flashcard"];
      const questionFormat = allowedFormats.includes(String(raw.questionFormat))
        ? String(raw.questionFormat)
        : "multiple-choice";
      const languageMode = raw.languageMode === "vi-bilingual" ? "vi-bilingual" : "en";
      return {
        ok: true,
        args: {
          topic,
          level: cleanString(raw.level || "Cambridge Movers (A1-A2)", 80),
          count: clampInt(raw.count, 3, 20, 8),
          questionFormat,
          languageMode,
          sourceNotes: cleanString(raw.sourceNotes, 2000),
        },
      };
    },
  },
  {
    name: "create_game_in_library",
    department: "game_developer",
    label: "Save Game to My Games",
    description:
      "Save a structured quiz/question set as a playable game inside the teacher's My Games library. Always requires teacher approval before saving. Pass questions produced by generate_quiz_content or provided directly.",
    requiresAdmin: false,
    requiresApproval: true,
    executionTarget: "client_commit",
    parameters: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Game title shown in My Games.",
        },
        topic: {
          type: "string",
          description: "Topic or unit name.",
        },
        className: {
          type: "string",
          description: "Target class or Cambridge level label (e.g. 'Movers · Grade 4').",
        },
        gameType: {
          type: "string",
          enum: [...VALID_GAME_ENGINE_TYPES],
          description: "Primary game engine (e.g. 'sumo', 'mystery-box', 'bubble-pop', 'roller-coaster-quiz', 'magic-ball', 'flashcards-match').",
        },
        isPublic: {
          type: "boolean",
          description: "Whether to publish to Community Games (default false for private teacher library).",
        },
        launchAfterSave: {
          type: "boolean",
          description: "Whether to open the game immediately after saving.",
        },
        questions: {
          type: "array",
          description: "Array of validated quiz questions.",
          items: {
            type: "object",
            properties: {
              text: { type: "string" },
              options: { type: "array", items: { type: "string" } },
              answerIndex: { type: "integer" },
              hint: { type: "string" },
              type: { type: "string" },
              correctAnswer: { type: "string" },
            },
            required: ["text", "options", "answerIndex"],
          },
        },
      },
      required: ["title", "gameType", "questions"],
    },
    validate(raw) {
      const title = cleanString(raw.title, 140);
      if (!title) return { ok: false, error: "Game title is required." };
      const gameType = (VALID_GAME_ENGINE_TYPES as readonly string[]).includes(String(raw.gameType))
        ? String(raw.gameType)
        : "mystery-box";
      if (!Array.isArray(raw.questions) || raw.questions.length === 0) {
        return { ok: false, error: "At least one question is required to create a game." };
      }
      const normalizedQuestions = raw.questions.slice(0, 30).map((q: any, idx: number) => {
        const text = cleanString(q?.text || q?.prompt || `Question ${idx + 1}`, 300);
        const rawOpts = Array.isArray(q?.options) ? q.options : [];
        const options = rawOpts
          .map((o: any) => cleanString(o, 160))
          .filter(Boolean)
          .slice(0, 6);
        while (options.length < 2) {
          options.push(options.length === 0 ? "True" : "False");
        }
        const answerIndex = clampInt(q?.answerIndex, 0, options.length - 1, 0);
        return {
          id: idx + 1,
          text,
          prompt: text,
          options,
          answerIndex,
          correctAnswer: cleanString(q?.correctAnswer || options[answerIndex], 180),
          hint: q?.hint ? cleanString(q.hint, 200) : undefined,
          type: cleanString(q?.type || "multiple-choice", 40),
        };
      });
      return {
        ok: true,
        args: {
          title,
          topic: cleanString(raw.topic || title, 140),
          className: cleanString(raw.className || "All Levels", 80),
          gameType,
          isPublic: Boolean(raw.isPublic),
          launchAfterSave: Boolean(raw.launchAfterSave),
          questions: normalizedQuestions,
        },
      };
    },
    buildPreview(args) {
      const qCount = Array.isArray(args.questions) ? args.questions.length : 0;
      const sample = qCount > 0 ? String(args.questions[0].text || "").slice(0, 72) : "";
      return {
        title: `Save "${args.title}" to My Games`,
        summary: `Creates a playable ${args.gameType} game with ${qCount} questions${args.isPublic ? " and publishes it to Community Games" : " in your private My Games library"}.`,
        impactLevel: args.isPublic ? "high" : "medium",
        impactBadge: args.isPublic ? "Publish to Community" : "Create Game",
        details: [
          { label: "Game Engine", value: String(args.gameType) },
          { label: "Level / Class", value: String(args.className || "All Levels") },
          { label: "Questions", value: `${qCount} items` },
          { label: "Visibility", value: args.isPublic ? "Public (Community)" : "Private (My Games)" },
          ...(sample ? [{ label: "Sample Q1", value: sample }] : []),
        ],
      };
    },
  },
  {
    name: "award_class_dollars",
    department: "classroom_manager",
    label: "Update Class Dollars",
    description:
      "Award (positive amount) or deduct (negative amount) Class Dollars for a specific student or an entire class in Class Rewards. Always requires teacher approval.",
    requiresAdmin: false,
    requiresApproval: true,
    executionTarget: "client_commit",
    parameters: {
      type: "object",
      properties: {
        className: {
          type: "string",
          description: "Name of the class in Class Rewards.",
        },
        studentName: {
          type: "string",
          description: "Specific student name, or omit / set targetScope='whole-class' to update the entire class.",
        },
        targetScope: {
          type: "string",
          enum: ["student", "whole-class"],
          description: "Whether to update one student or the whole class.",
        },
        amount: {
          type: "integer",
          description: "Dollar delta to apply (e.g. 5 to award +$5, -2 to deduct -$2). Range -50 to +50.",
        },
        reason: {
          type: "string",
          description: "Short reason shown in the preview (e.g. 'Great speaking participation').",
        },
      },
      required: ["className", "amount"],
    },
    validate(raw) {
      const className = cleanString(raw.className, 100);
      if (!className) return { ok: false, error: "Class name is required." };
      const amount = clampInt(raw.amount, -50, 50, 0);
      if (amount === 0) return { ok: false, error: "Amount must be non-zero (between -50 and +50)." };
      const studentName = cleanString(raw.studentName, 100);
      const targetScope =
        raw.targetScope === "whole-class" || !studentName ? "whole-class" : "student";
      return {
        ok: true,
        args: {
          className,
          studentName: targetScope === "student" ? studentName : undefined,
          targetScope,
          amount,
          reason: cleanString(raw.reason || (amount > 0 ? "Classroom reward" : "Classroom deduction"), 160),
        },
      };
    },
    buildPreview(args) {
      const sign = args.amount > 0 ? `+${args.amount}` : `${args.amount}`;
      const target =
        args.targetScope === "whole-class"
          ? `Entire class "${args.className}"`
          : `${args.studentName} (${args.className})`;
      return {
        title: `${args.amount > 0 ? "Award" : "Deduct"} ${sign} Class Dollars`,
        summary: `Updates student reward balances for ${target}.`,
        impactLevel: args.targetScope === "whole-class" ? "high" : "medium",
        impactBadge: args.targetScope === "whole-class" ? "Bulk Class Record Update" : "Student Record Update",
        details: [
          { label: "Target", value: target },
          { label: "Change", value: `${sign} Class Dollars` },
          { label: "Reason", value: String(args.reason || "Classroom update") },
        ],
      };
    },
  },
  {
    name: "get_platform_analytics",
    department: "data_analyst",
    label: "Analyze Classroom & Game Stats",
    description:
      "Gather real metrics across the teacher's saved games, play counts, classes, students, Class Dollars leaders, and homework submissions so Hammy can summarize insights.",
    requiresAdmin: false,
    requiresApproval: false,
    executionTarget: "client_read",
    parameters: {
      type: "object",
      properties: {
        focus: {
          type: "string",
          enum: ["overview", "games", "classes", "homework"],
          description: "Which area to focus analytics on.",
        },
      },
    },
    validate(raw) {
      const allowed = ["overview", "games", "classes", "homework"];
      const focus = allowed.includes(String(raw.focus)) ? String(raw.focus) : "overview";
      return { ok: true, args: { focus } };
    },
  },
  {
    name: "admin_get_website_status",
    department: "website_manager",
    label: "Inspect Website & App Visibility",
    description:
      "Admin-only tool: inspect which Teacherjanenglish.com apps are currently published vs. hidden in settings/general and summarize overall platform status.",
    requiresAdmin: true,
    requiresApproval: false,
    executionTarget: "client_read",
    parameters: {
      type: "object",
      properties: {},
    },
    validate() {
      return { ok: true, args: {} };
    },
  },
  {
    name: "admin_toggle_app_visibility",
    department: "website_manager",
    label: "Publish or Hide Platform App",
    description:
      "Admin-only tool: publish (visible to all teachers) or hide (admin-only testing) an app in settings/general publishedGamesV2. Always requires admin approval.",
    requiresAdmin: true,
    requiresApproval: true,
    executionTarget: "client_commit",
    parameters: {
      type: "object",
      properties: {
        appId: {
          type: "string",
          enum: [...VALID_APP_VISIBILITY_KEYS],
          description: "The Teacherjanenglish.com app ID to publish or hide.",
        },
        published: {
          type: "boolean",
          description: "true to publish to everyone, false to hide (admin-only testing).",
        },
      },
      required: ["appId", "published"],
    },
    validate(raw) {
      const appId = cleanString(raw.appId, 60);
      if (!(VALID_APP_VISIBILITY_KEYS as readonly string[]).includes(appId)) {
        return { ok: false, error: `Unknown app ID "${appId}".` };
      }
      if (typeof raw.published !== "boolean") {
        return { ok: false, error: "published must be true or false." };
      }
      return {
        ok: true,
        args: { appId, published: raw.published },
      };
    },
    buildPreview(args) {
      return {
        title: `${args.published ? "Publish" : "Hide"} "${args.appId}" on Teacherjanenglish.com`,
        summary: args.published
          ? `Makes "${args.appId}" live and playable for all teachers and students.`
          : `Hides "${args.appId}" from teachers and students (remains testable for admin only).`,
        impactLevel: "high",
        impactBadge: "Admin Website Config",
        details: [
          { label: "Target App", value: String(args.appId) },
          { label: "New Visibility", value: args.published ? "Published (Public)" : "Hidden (Admin Only)" },
          { label: "Firestore Doc", value: "settings/general → publishedGamesV2" },
        ],
      };
    },
  },
];

export function getAllowedToolsForUser(isAdmin: boolean): HammyToolDefinition[] {
  return HAMMY_TOOLS.filter((tool) => !tool.requiresAdmin || isAdmin);
}

export function findToolByName(name: string, isAdmin: boolean): HammyToolDefinition | undefined {
  const tool = HAMMY_TOOLS.find((t) => t.name === name);
  if (!tool) return undefined;
  if (tool.requiresAdmin && !isAdmin) return undefined;
  return tool;
}

export function toInteractionsFunctionDeclarations(isAdmin: boolean) {
  return getAllowedToolsForUser(isAdmin).map((tool) => ({
    type: "function" as const,
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));
}

export function toLiveApiFunctionDeclarations(isAdmin: boolean) {
  // For real-time Live Voice, expose fast read/navigation/content tools + safe approval triggers
  return getAllowedToolsForUser(isAdmin).map((tool) => ({
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  }));
}

// Simple bounded idempotency cache (20 minutes TTL)
const idempotencyCache = new Map<string, { value: any; expiresAt: number }>();

export function getIdempotentResult(key: string): any | undefined {
  const entry = idempotencyCache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    idempotencyCache.delete(key);
    return undefined;
  }
  return entry.value;
}

export function setIdempotentResult(key: string, value: any, ttlMs = 20 * 60 * 1000): void {
  if (idempotencyCache.size > 400) {
    const oldestKey = idempotencyCache.keys().next().value;
    if (oldestKey) idempotencyCache.delete(oldestKey);
  }
  idempotencyCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}
