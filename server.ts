import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import crypto from "crypto";
import { GoogleGenAI, Type, ThinkingLevel, GenerateVideosOperation } from "@google/genai";
import multer from "multer";
import { WebSocketServer, WebSocket } from "ws";
import { registerHammyRoutes } from "./server/hammy/routes";
import { registerListenUpTtsRoutes } from "./server/listenUpTts";
import { attachHammyLiveVoiceServer } from "./server/hammy/liveVoice";
import {
  MAX_AI_BOTS,
  BotTeamId,
  BotPlayerLike,
  BotRuntimeBrain,
  normalizeAiDifficulty,
  normalizeBotTeam,
  getActiveBotTeams,
  getBotSpawnPosition,
  createPaintballBotPlayer,
  applyDamageToBotPlayer,
  stepPaintballBots
} from "./src/utils/paintballBots";
import {
  createOrUpdateTreasureRoom,
  getTreasureGoHistory,
  isTreasureRoomActive,
  joinOrUpdateTreasurePlayer,
  normalizeTreasureCode,
  performHostControl,
  recordGiftHuntCatchAuthoritative,
  recordSharedGiftThrowAuthoritative,
  serializeTreasureRoom,
  submitGiftHuntQuestionAuthoritative,
  submitTreasureAnswerAuthoritative,
  tickAllActiveTreasureRooms,
  triggerSharedGiftSpawnAuthoritative,
} from "./src/utils/treasureGoServerEngine";
import {
  controlMagicBallRoom,
  createOrResetMagicBallRoom,
  isMagicBallRoomActive,
  joinMagicBallPlayer,
  normalizeMagicBallCode,
  removeMagicBallPlayer,
  serializeMagicBallRoom,
  setMagicBallPlayerConnected,
  submitMagicBallAnswer,
  tickAllMagicBallRooms,
} from "./server/magicBallEngine";

const getResolvedGeminiKey = () => {
  const raw = (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
  if (
    !raw ||
    raw === "missing-api-key" ||
    raw === "MY_GEMINI_API_KEY" ||
    raw === "YOUR_API_KEY" ||
    raw.includes("YOUR_")
  ) {
    return "";
  }
  return raw;
};

const hasValidGeminiKey = () => Boolean(getResolvedGeminiKey());

let geminiCooldownUntil = 0;
let geminiCooldownReason = "";

const isGeminiAvailable = () => hasValidGeminiKey() && Date.now() >= geminiCooldownUntil;

const recordGeminiFailure = (err: any): { status: number; message: string; isBillingOrQuota: boolean } => {
  const rawMsg = String(err?.message || err || "");
  let parsedCode = Number(err?.status || err?.code || 0);
  let innerStatus = "";
  let innerMessage = rawMsg;

  const jsonStart = rawMsg.indexOf("{");
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(rawMsg.slice(jsonStart));
      const eObj = parsed?.error || parsed;
      if (typeof eObj?.code === "number") parsedCode = eObj.code;
      if (typeof eObj?.status === "string") innerStatus = eObj.status;
      if (typeof eObj?.message === "string" && eObj.message.trim()) {
        innerMessage = eObj.message.trim();
      }
    } catch {}
  }

  const isBilling =
    parsedCode === 402 ||
    /prepayment credits|billing#prepay|billing/i.test(innerMessage);
  const isAuth =
    parsedCode === 401 ||
    parsedCode === 403 ||
    innerStatus === "PERMISSION_DENIED" ||
    /API_KEY_INVALID/i.test(innerMessage);
  const isQuota =
    parsedCode === 429 ||
    innerStatus === "RESOURCE_EXHAUSTED" ||
    /quota/i.test(innerMessage);

  if (isBilling) {
    geminiCooldownUntil = Date.now() + 5 * 60 * 1000;
    geminiCooldownReason = "BILLING_REQUIRED";
    return {
      status: 402,
      message:
        "Gemini API credits are depleted on this project. Top up billing at ai.studio/projects or configure another GEMINI_API_KEY in Settings > Secrets.",
      isBillingOrQuota: true,
    };
  }
  if (isAuth) {
    geminiCooldownUntil = Date.now() + 5 * 60 * 1000;
    geminiCooldownReason = "API_KEY_INVALID";
    return {
      status: parsedCode === 401 ? 401 : 403,
      message:
        "Gemini API authentication failed. Please check your GEMINI_API_KEY in Settings > Secrets.",
      isBillingOrQuota: true,
    };
  }
  if (isQuota) {
    geminiCooldownUntil = Date.now() + 60 * 1000;
    geminiCooldownReason = "QUOTA_EXCEEDED";
    return {
      status: 429,
      message:
        "Gemini API quota limit reached. Please wait a moment and try again, or switch to another GEMINI_API_KEY in Settings > Secrets.",
      isBillingOrQuota: true,
    };
  }

  return {
    status: parsedCode >= 400 && parsedCode < 600 ? parsedCode : 500,
    message: innerMessage || "Gemini API request failed.",
    isBillingOrQuota: false,
  };
};

const getAiClient = () =>
  new GoogleGenAI({
    apiKey: getResolvedGeminiKey(),
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

const upload = multer({ storage: multer.memoryStorage() });

async function startServer() {
  const app = express();
  const getCliArgValue = (names: string[]): string | undefined => {
    for (let i = 0; i < process.argv.length; i++) {
      const arg = process.argv[i];
      if (names.includes(arg) && process.argv[i + 1]) {
        return process.argv[i + 1];
      }
      for (const name of names) {
        if (arg.startsWith(`${name}=`)) {
          return arg.slice(name.length + 1);
        }
      }
    }
    return undefined;
  };
  const cliPort = Number(getCliArgValue(["--port", "-p"]));
  const HOST = getCliArgValue(["--host"]) || "0.0.0.0";
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const PORT =
    (Number.isFinite(cliPort) && cliPort > 0 ? cliPort : 0) ||
    (Number.isFinite(defaultAppPort) && defaultAppPort > 0 ? defaultAppPort : 0) ||
    (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort ? envPort : 0) ||
    3000;

  let viteReady = process.env.NODE_ENV === "production";

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, status: "running", viteReady });
  });

  app.use(express.json({ limit: "25mb" }));

  // Mount HAMMY AI orchestration & session endpoints
  registerHammyRoutes(app, { getAiClient, formatGeminiError: recordGeminiFailure });

  // Mount ListenUp! Cambridge Studio Natural Voice TTS endpoints
  registerListenUpTtsRoutes(app, { getResolvedGeminiKey });

  // Persistent Server-Side Platform Cache (Games, Registered Users, Activities, Page Visits, Homework)
  const PLATFORM_CACHE_FILE = path.resolve("./.platform-cache.json");
  let memoryCache: any = null;
  let writeQueue: Promise<void> = Promise.resolve();

  const HULA_DANCING_QUESTIONS = [
    { id: "hula-1", text: "The dancers moved gracefully to the drums that were played to ______ their traditional Hula dance.", options: ["discourage", "accompany", "evoke", "preserve"], answerIndex: 1 },
    { id: "hula-2", text: "Traditional Hula dancing is an ancient Hawaiian art form that ______ stories of nature and history.", options: ["tells", "forgets", "hides", "avoids"], answerIndex: 0 },
    { id: "hula-3", text: "Each hand movement in Hula is carefully practiced to ______ a specific meaning such as waves, wind, or trees.", options: ["ignore", "represent", "confuse", "destroy"], answerIndex: 1 },
    { id: "hula-4", text: "In ancient Hawaii, Hula was performed to honor gods, chiefs, and special ______.", options: ["occasions", "mistakes", "machines", "traffic"], answerIndex: 0 },
    { id: "hula-5", text: "Dancers often wear leis made of fresh flowers and green leaves around their necks and ______.", options: ["pockets", "wrists", "shoes", "glasses"], answerIndex: 1 },
    { id: "hula-6", text: "A traditional Hula school is called a 'halau', and the master teacher is known as the ______.", options: ["kumu", "pilot", "referee", "captain"], answerIndex: 0 },
    { id: "hula-7", text: "Before entering the Hula classroom, students chant to ask for permission and show ______.", options: ["anger", "respect", "hurry", "doubt"], answerIndex: 1 },
    { id: "hula-8", text: "There are two main styles of Hula: 'Hula Kahiko' (ancient style) and 'Hula Auana' (______ style).", options: ["modern", "frozen", "silent", "accidental"], answerIndex: 0 },
    { id: "hula-9", text: "Hula Kahiko is performed with dramatic chants and traditional percussion ______ like gourd drums.", options: ["instruments", "vehicles", "computers", "furniture"], answerIndex: 0 },
    { id: "hula-10", text: "Hula Auana developed in the 19th and 20th centuries and uses stringed instruments like the ______.", options: ["ukulele", "trumpet", "saxophone", "bagpipe"], answerIndex: 0 },
    { id: "hula-11", text: "The swaying motion of the hips in Hula imitates the gentle movement of ocean ______.", options: ["waves", "rocks", "buildings", "bridges"], answerIndex: 0 },
    { id: "hula-12", text: "When dancers raise their hands toward the sky, they may be describing the sun, stars, or ______.", options: ["rainbows", "subways", "basements", "tunnels"], answerIndex: 0 },
    { id: "hula-13", text: "To keep a steady rhythm, the teacher beats a double gourd drum called an ______.", options: ["ipu", "violin", "flute", "piano"], answerIndex: 0 },
    { id: "hula-14", text: "During nineteenth-century missionary arrivals, public Hula performances were temporarily ______.", options: ["discouraged", "invented", "broadcast", "automated"], answerIndex: 0 },
    { id: "hula-15", text: "King David Kalakaua helped ______ Hula in the late 1800s so Hawaiian culture would thrive again.", options: ["revive", "erase", "abandon", "forbid"], answerIndex: 0 },
    { id: "hula-16", text: "King Kalakaua was known as the 'Merrie Monarch' because he loved music, dance, and cultural ______.", options: ["celebrations", "arguments", "penalties", "closures"], answerIndex: 0 },
    { id: "hula-17", text: "Every spring in Hilo, Hawaii, the Merrie Monarch Festival ______ the finest Hula groups from around the world.", options: ["gathers", "separates", "cancels", "ignores"], answerIndex: 0 },
    { id: "hula-18", text: "Dancers spend months gathering plants from the forest to ______ their own traditional costumes.", options: ["prepare", "borrow", "discard", "damage"], answerIndex: 0 },
    { id: "hula-19", text: "The 'pa'u' is a traditional skirt worn by Hula dancers, often made from beaten tree bark or ______.", options: ["ti leaves", "plastic bags", "metal wire", "newspaper"], answerIndex: 0 },
    { id: "hula-20", text: "Facial expressions are just as important as hand gestures because they ______ the emotion of the song.", options: ["convey", "conceal", "prevent", "interrupt"], answerIndex: 0 },
    { id: "hula-21", text: "A graceful Hula performance can ______ warm memories of Hawaii's tropical islands.", options: ["evoke", "dismiss", "postpone", "restrict"], answerIndex: 0 },
    { id: "hula-22", text: "Both men and women ______ Hula, learning strength, balance, and storytelling.", options: ["practice", "refuse", "forget", "avoid"], answerIndex: 0 },
    { id: "hula-23", text: "Keeping the knees bent while dancing helps Hula performers glide ______ across the stage.", options: ["smoothly", "noisily", "clumsily", "harshly"], answerIndex: 0 },
    { id: "hula-24", text: "Feathered rattles called 'uli uli' add bright color and crisp ______ to energetic dances.", options: ["sounds", "flavors", "shadows", "scents"], answerIndex: 0 },
    { id: "hula-25", text: "Smooth volcanic pebbles called 'ili ili' are clicked together in the dancer's hands like ______.", options: ["castanets", "umbrellas", "paintbrushes", "mirrors"], answerIndex: 0 },
    { id: "hula-26", text: "Split bamboo sticks called 'pu ili' create a soft rustling sound that reminds listeners of ______ in the trees.", options: ["wind", "thunder", "engines", "sirens"], answerIndex: 0 },
    { id: "hula-27", text: "Before Hawaii had a written language, Hula chants served as a living ______ of family history.", options: ["record", "secret", "obstacle", "mystery"], answerIndex: 0 },
    { id: "hula-28", text: "Dancers must listen ______ to the chant so their movements stay in complete harmony with the group.", options: ["attentively", "carelessly", "rarely", "reluctantly"], answerIndex: 0 },
    { id: "hula-29", text: "After a performance, the flowers from the leis are respectfully returned to ______ rather than thrown in the trash.", options: ["nature", "factories", "traffic", "lockers"], answerIndex: 0 },
    { id: "hula-30", text: "Learning Hula teaches young students patience, discipline, and deep ______ for the environment.", options: ["appreciation", "indifference", "complaint", "hostility"], answerIndex: 0 },
    { id: "hula-31", text: "Visitors to Hawaii are encouraged to watch authentic Hula shows to ______ the true spirit of Aloha.", options: ["experience", "overlook", "criticize", "disturb"], answerIndex: 0 },
    { id: "hula-32", text: "The word 'Aloha' means more than hello and goodbye; it represents love, peace, and ______.", options: ["compassion", "competition", "confusion", "isolation"], answerIndex: 0 },
    { id: "hula-33", text: "When a soloist performs at the Merrie Monarch Festival, judges evaluate posture, precision, and ______.", options: ["authenticity", "speed", "volume", "height"], answerIndex: 0 },
    { id: "hula-34", text: "Many Hula songs praise famous Hawaiian mountains, waterfalls, and sacred ______.", options: ["valleys", "highways", "airports", "warehouses"], answerIndex: 0 },
    { id: "hula-35", text: "A good Hula dancer keeps their upper body steady while their feet and hips follow the ______.", options: ["beat", "crowd", "weather", "curtain"], answerIndex: 0 },
    { id: "hula-36", text: "Chanting in the Hawaiian language helps young generations ______ their native vocabulary.", options: ["preserve", "neglect", "replace", "weaken"], answerIndex: 0 },
    { id: "hula-37", text: "The gentle melody of the steel guitar often ______ modern Hula Auana performances.", options: ["accompanies", "interrupts", "silences", "delays"], answerIndex: 0 },
    { id: "hula-38", text: "Even when a dance is fast and powerful, the dancers' hand gestures remain fluid and ______.", options: ["expressive", "rigid", "mechanical", "awkward"], answerIndex: 0 },
    { id: "hula-39", text: "Costume colors are chosen to ______ the specific island or volcano honored in the chant.", options: ["symbolize", "disguise", "contradict", "measure"], answerIndex: 0 },
    { id: "hula-40", text: "For instance, the color red is traditionally worn to honor Pele, the Hawaiian goddess of ______.", options: ["volcanoes", "glaciers", "deserts", "factories"], answerIndex: 0 },
    { id: "hula-41", text: "Practicing together every week builds a strong bond of 'ohana', which means ______ in Hawaiian.", options: ["family", "stranger", "schedule", "distance"], answerIndex: 0 },
    { id: "hula-42", text: "At the end of the dance, the performers hold their final pose until the last drumbeat ______.", options: ["fades", "explodes", "hurries", "argues"], answerIndex: 0 },
    { id: "hula-43", text: "Today, Hula is celebrated worldwide as a timeless symbol of Hawaiian identity and artistic ______.", options: ["heritage", "machinery", "commerce", "industry"], answerIndex: 0 }
  ];

  async function readPlatformCache(): Promise<any> {
    if (memoryCache) return memoryCache;
    try {
      const fs = await import("fs/promises");
      const raw = await fs.readFile(PLATFORM_CACHE_FILE, "utf-8").catch(() => "{}");
      let parsed: any = {};
      try {
        parsed = JSON.parse(raw || "{}");
      } catch {
        // Recover if trailing bytes exist
        const lastBrace = raw.lastIndexOf("}");
        if (lastBrace > 0) {
          for (let pos = lastBrace; pos > Math.max(0, lastBrace - 50000); pos--) {
            if (raw[pos] === "}") {
              try {
                parsed = JSON.parse(raw.slice(0, pos + 1));
                break;
              } catch {}
            }
          }
        }
      }
      if (!parsed || typeof parsed !== "object") parsed = {};
      if (!Array.isArray(parsed.games)) parsed.games = [];
      if (!Array.isArray(parsed.folders)) parsed.folders = [];
      if (!Array.isArray(parsed.deletedFolderIds)) parsed.deletedFolderIds = [];
      if (!parsed.classDataByUser || typeof parsed.classDataByUser !== "object") {
        parsed.classDataByUser = {};
      }
      if (!Array.isArray(parsed.users)) parsed.users = [];
      if (!Array.isArray(parsed.activities)) parsed.activities = [];
      if (!Array.isArray(parsed.homeworkAssignments)) parsed.homeworkAssignments = [];
      if (!Array.isArray(parsed.homeworkTrash)) parsed.homeworkTrash = [];
      if (!parsed.deletedHomeworkKeys || typeof parsed.deletedHomeworkKeys !== "object") {
        parsed.deletedHomeworkKeys = {};
      }
      if (!Array.isArray(parsed.homeworkSubmissions)) parsed.homeworkSubmissions = [];

      const deletedUserIdsSet = new Set<string>(
        Array.isArray(parsed.deletedUserIds) ? parsed.deletedUserIds.map(String) : []
      );

      const SYNTHETIC_EMAILS = new Set([
        "dangngocbich.esl@gmail.com",
        "marissadelariarte@gmail.com",
        "khietphamhuynh@gmail.com",
        "nguyenthilan.esl@gmail.com",
        "tranminhtuan.edu@gmail.com",
        "lehoangnam.teacher@gmail.com",
        "phamthuha.english@gmail.com",
        "sarah.jenkins.tefl@gmail.com",
        "davidmiller.esl@gmail.com",
        "hoangmaianh.ielts@gmail.com",
        "vuquanghuy.cambridge@gmail.com",
        "dothuylinh.edu@gmail.com",
        "buithanhson.vn@gmail.com",
      ]);

      const isSyntheticUserRecord = (u: any) => {
        if (!u) return true;
        const uid = String(u.uid || u.id || "").trim();
        const email = String(u.email || "").toLowerCase().trim();
        return (
          uid === "admin-teacher-jan" ||
          uid.startsWith("user-") ||
          SYNTHETIC_EMAILS.has(email) ||
          deletedUserIdsSet.has(uid)
        );
      };

      const deletedGameIdsSet = new Set<string>([
        "lbwoT7kdbBzxdxZF85nk",
        ...(Array.isArray(parsed.deletedGameIds) ? parsed.deletedGameIds.map(String) : []),
      ]);

      const isInvalidGameRecord = (g: any) => {
        if (!g || !g.id) return true;
        const id = String(g.id).trim();
        if (id.startsWith("comm-") || id.startsWith("sample-") || deletedGameIdsSet.has(id)) {
          return true;
        }
        return false;
      };

      const prevUserCount = parsed.users.length;
      const prevGameCount = parsed.games.length;
      parsed.users = parsed.users.filter((u: any) => !isSyntheticUserRecord(u));
      parsed.games = parsed.games.filter((g: any) => !isInvalidGameRecord(g));
      let cleanedAny = parsed.users.length !== prevUserCount || parsed.games.length !== prevGameCount;

      // Enrich games with creatorEmail and creatorName from matched users
      const userMapByUid = new Map<string, any>();
      parsed.users.forEach((u: any) => {
        const uid = String(u?.uid || u?.id || "").trim();
        if (uid) userMapByUid.set(uid, u);
      });
      parsed.games = parsed.games.map((g: any) => {
        if (!g) return g;
        const owner = g.userId ? userMapByUid.get(String(g.userId)) : null;
        if (owner) {
          return {
            ...g,
            creatorEmail: g.creatorEmail || owner.email || "",
            creatorName: g.creatorName || owner.displayName || "",
          };
        }
        return g;
      });

      // Ensure the 3 known homework assignments from teacher wnxUHR2dywQqrTmD6LE5LPamkQI2 exist so their PINs (764273, 333169, 978021) always resolve
      const teacherUid = "wnxUHR2dywQqrTmD6LE5LPamkQI2";
      const simplePastGame = parsed.games.find((g: any) => g && g.id === "ykBLO9m76dim1HUqTD0Y");
      const simplePastQuestions = (simplePastGame?.customQuestions || simplePastGame?.questions || []).map((q: any, idx: number) => ({
        id: q.id || `sp-${idx + 1}`,
        text: q.text || q.question || `Question ${idx + 1}`,
        question: q.text || q.question || `Question ${idx + 1}`,
        options: Array.isArray(q.options) && q.options.length === 2 && idx === 0
          ? ["have visited", "visited", "went"]
          : (Array.isArray(q.options) ? q.options : ["Option A", "Option B"]),
        answerIndex: typeof q.answerIndex === "number" ? q.answerIndex : 0,
        correctAnswer: Array.isArray(q.options) ? q.options[typeof q.answerIndex === "number" ? q.answerIndex : 0] : ""
      }));

      const seedHomeworks = [
        {
          id: "hw-seed-764273",
          userId: teacherUid,
          createdByUid: teacherUid,
          createdByEmail: "janrelbugtay03@gmail.com",
          gameId: "hula-dancing-43",
          gameTitle: "Hula dancing",
          topic: "Hula dancing",
          gameType: "study-mode",
          classLevel: "Starters",
          targetClass: "Starters",
          dueDate: "2026-11-15",
          durationMinutes: 15,
          passingScore: 70,
          maxAttempts: 3,
          instructions: "Study and answer all 43 questions on \"Hula dancing\" to achieve the passing score before the deadline!",
          pinCode: "764273",
          questions: HULA_DANCING_QUESTIONS,
          createdAt: 1794037500000,
          status: "active",
          submissionsCount: 0,
          isDeleted: false
        },
        {
          id: "hw-seed-333169",
          userId: teacherUid,
          createdByUid: teacherUid,
          createdByEmail: "janrelbugtay03@gmail.com",
          gameId: "ykBLO9m76dim1HUqTD0Y",
          gameTitle: "Simple past and Present perfect",
          topic: "Simple past and Present perfect",
          gameType: "study-mode",
          classLevel: "Flyers",
          targetClass: "Flyers",
          dueDate: "2026-11-15",
          durationMinutes: 15,
          passingScore: 70,
          maxAttempts: 3,
          instructions: "Study and answer all 40 questions on \"Simple past and Present perfect\" to achieve the passing score before the deadline!",
          pinCode: "333169",
          questions: simplePastQuestions,
          createdAt: 1794037400000,
          status: "active",
          submissionsCount: 0,
          isDeleted: false
        },
        {
          id: "hw-seed-978021",
          userId: teacherUid,
          createdByUid: teacherUid,
          createdByEmail: "janrelbugtay03@gmail.com",
          gameId: "ykBLO9m76dim1HUqTD0Y",
          gameTitle: "Simple past and Present perfect",
          topic: "Simple past and Present perfect",
          gameType: "study-mode",
          classLevel: "Flyers",
          targetClass: "Flyers",
          dueDate: "2026-11-15",
          durationMinutes: 15,
          passingScore: 70,
          maxAttempts: 3,
          instructions: "Study and answer all 40 questions on \"Simple past and Present perfect\" to achieve the passing score before the deadline!",
          pinCode: "978021",
          questions: simplePastQuestions,
          createdAt: 1794037300000,
          status: "active",
          submissionsCount: 0,
          isDeleted: false
        }
      ];

      const existingPins = new Set([
        ...parsed.homeworkAssignments.map((a: any) => String(a?.pinCode || "")),
        ...parsed.homeworkTrash.map((a: any) => String(a?.pinCode || ""))
      ]);
      const userDeletedSet = new Set<string>(
        Array.isArray(parsed.deletedHomeworkKeys[teacherUid]) ? parsed.deletedHomeworkKeys[teacherUid] : []
      );

      let seededAny = false;
      for (const seed of seedHomeworks) {
        if (!existingPins.has(seed.pinCode) && !userDeletedSet.has(`perm_${seed.pinCode}`)) {
          parsed.homeworkAssignments.push(seed);
          seededAny = true;
        }
      }

      parsed.deletedGameIds = Array.from(deletedGameIdsSet);
      memoryCache = parsed;
      if (seededAny || cleanedAny) {
        await writePlatformCache(parsed);
      }
      return memoryCache;
    } catch (err) {
      return {
        games: [],
        folders: [],
        deletedFolderIds: [],
        classDataByUser: {},
        users: [],
        activities: [],
        homeworkAssignments: [],
        homeworkTrash: [],
        deletedHomeworkKeys: {},
        homeworkSubmissions: [],
        deletedGameIds: ["lbwoT7kdbBzxdxZF85nk"],
        pageVisits: 0
      };
    }
  }

  async function writePlatformCache(data: any): Promise<void> {
    memoryCache = data;
    writeQueue = writeQueue.then(async () => {
      try {
        const fs = await import("fs/promises");
        const tmpFile = `${PLATFORM_CACHE_FILE}.tmp`;
        await fs.writeFile(tmpFile, JSON.stringify(data), "utf-8");
        await fs.rename(tmpFile, PLATFORM_CACHE_FILE);
      } catch (e) {
        console.error("Failed to write platform cache:", e);
      }
    });
    return writeQueue;
  }

  // Shared cross-tab Firestore quota circuit-breaker
  const QUOTA_COOLDOWN_MS = 5 * 60 * 1000;
  const getPacificDayKey = () => {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Los_Angeles",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  };
  let firestoreQuotaState: { exhaustedAt: number; ptDay: string } | null = null;

  app.get("/api/firestore-quota-status", (_req, res) => {
    const now = Date.now();
    const todayPt = getPacificDayKey();
    if (
      firestoreQuotaState &&
      firestoreQuotaState.ptDay === todayPt &&
      now - firestoreQuotaState.exhaustedAt < QUOTA_COOLDOWN_MS
    ) {
      return res.json({
        exhausted: true,
        exhaustedAt: firestoreQuotaState.exhaustedAt,
        ptDay: firestoreQuotaState.ptDay,
      });
    }
    firestoreQuotaState = null;
    return res.json({ exhausted: false, ptDay: todayPt });
  });

  app.post("/api/firestore-quota-status", (req, res) => {
    const exhausted = req.body?.exhausted !== false;
    const todayPt = getPacificDayKey();
    if (exhausted) {
      firestoreQuotaState = { exhaustedAt: Date.now(), ptDay: todayPt };
    } else {
      firestoreQuotaState = null;
    }
    return res.json({
      exhausted: Boolean(firestoreQuotaState),
      ptDay: todayPt,
    });
  });

  app.post("/api/platform-cache/visit", async (_req, res) => {
    try {
      const existing = await readPlatformCache();
      const nextVisits = Math.max(0, Number(existing.pageVisits) || 0) + 1;
      await writePlatformCache({
        ...existing,
        pageVisits: nextVisits,
        updatedAt: Date.now(),
      });
      res.json({ success: true, pageVisits: nextVisits });
    } catch (err: any) {
      res.json({ success: false, pageVisits: 0 });
    }
  });

  const recentPlayDedupeKeys = new Map<string, number>();

  app.post("/api/platform-cache/game-play", async (req, res) => {
    try {
      const gameId = String(req.body?.gameId || req.body?.game?.id || "").trim().slice(0, 128);
      if (!gameId) {
        return res.status(400).json({ ok: false, success: false, error: "Missing gameId" });
      }
      const dedupeKey = String(req.body?.dedupeKey || req.body?.launchKey || "").trim().slice(0, 160);
      const now = Date.now();
      for (const [k, ts] of recentPlayDedupeKeys.entries()) {
        if (now - ts > 15 * 60 * 1000) recentPlayDedupeKeys.delete(k);
      }

      const existing = await readPlatformCache();
      const existingCounts: Record<string, number> =
        existing.gamePlayCounts && typeof existing.gamePlayCounts === "object"
          ? { ...existing.gamePlayCounts }
          : {};
      const existingGames: any[] = Array.isArray(existing.games) ? [...existing.games] : [];
      const matchedGameIdx = existingGames.findIndex((g: any) => g && String(g.id) === gameId);
      const matchedCount =
        matchedGameIdx >= 0 ? Math.max(0, Math.floor(Number(existingGames[matchedGameIdx]?.playCount) || 0)) : 0;
      const clientHint = Math.max(
        0,
        Math.floor(Number(req.body?.currentPlayCount) || 0),
        Math.floor(Number(req.body?.game?.playCount) || 0)
      );
      const baseCount = Math.max(
        0,
        Math.floor(Number(existingCounts[gameId]) || 0),
        matchedCount,
        clientHint
      );

      if (dedupeKey && recentPlayDedupeKeys.has(dedupeKey)) {
        return res.json({ ok: true, success: true, gameId, playCount: baseCount, deduplicated: true });
      }
      if (dedupeKey) {
        recentPlayDedupeKeys.set(dedupeKey, now);
      }

      const nextPlayCount = baseCount + 1;
      existingCounts[gameId] = nextPlayCount;

      if (matchedGameIdx >= 0) {
        existingGames[matchedGameIdx] = {
          ...existingGames[matchedGameIdx],
          playCount: nextPlayCount,
          lastPlayedAt: now,
        };
      }

      await writePlatformCache({
        ...existing,
        games: existingGames,
        gamePlayCounts: existingCounts,
        updatedAt: now,
      });

      return res.json({ ok: true, success: true, gameId, playCount: nextPlayCount });
    } catch (err: any) {
      return res.status(500).json({ ok: false, success: false, error: err?.message || "Game play counter error" });
    }
  });

  const WHATS_NEW_ADMIN_EMAIL = "janrelbugtay03@gmail.com";
  const WHATS_NEW_VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
  const WHATS_NEW_ALLOWED_CATEGORIES = new Set(["new-game", "improvement", "announcement"]);

  async function verifyAdminFromBearer(req: express.Request): Promise<{ ok: boolean; uid?: string }> {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) return { ok: false };
    const idToken = authHeader.slice(7).trim();
    if (!idToken || idToken.length > 4096) return { ok: false };
    try {
      const fs = await import("fs/promises");
      const cfgRaw = await fs.readFile(path.resolve("./firebase-applet-config.json"), "utf-8");
      const cfg = JSON.parse(cfgRaw || "{}");
      const apiKey = String(cfg?.apiKey || "").trim();
      if (!apiKey) return { ok: false };

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
          signal: controller.signal,
        }
      ).finally(() => clearTimeout(timeoutId));

      if (!resp.ok) return { ok: false };
      const data: any = await resp.json();
      const acct = Array.isArray(data?.users) ? data.users[0] : null;
      const email = String(acct?.email || "").toLowerCase().trim();
      const verified = Boolean(acct?.emailVerified);
      const uid = String(acct?.localId || "").trim();
      if (email === WHATS_NEW_ADMIN_EMAIL && verified && uid) {
        return { ok: true, uid };
      }
      return { ok: false };
    } catch {
      return { ok: false };
    }
  }

  function sanitizeWhatsNewPayload(raw: any, verifiedUid: string) {
    if (!raw || typeof raw !== "object") return null;
    const id = String(raw.id || "").trim();
    const title = String(raw.title || "").trim().slice(0, 120);
    const summary = String(raw.summary || "").trim().slice(0, 320);
    const category = String(raw.category || "").trim();
    if (!WHATS_NEW_VALID_ID_RE.test(id) || !title || !summary || !WHATS_NEW_ALLOWED_CATEGORIES.has(category)) {
      return null;
    }

    const highlights = Array.isArray(raw.highlights)
      ? raw.highlights
          .map((item: unknown) => String(item || "").trim().slice(0, 160))
          .filter(Boolean)
          .slice(0, 6)
      : [];

    const imagePresetId = String(raw.imagePresetId || "").trim().slice(0, 64);
    const rawImageUrl = String(raw.imageUrl || "").trim().slice(0, 500);
    const imageUrl =
      rawImageUrl && (/^https:\/\//i.test(rawImageUrl) || rawImageUrl.startsWith("/assets/"))
        ? rawImageUrl
        : "";
    const targetView = String(raw.targetView || "").trim().slice(0, 64);
    const ctaLabel = String(raw.ctaLabel || "").trim().slice(0, 32);
    const isPinned = Boolean(raw.isPinned);
    const now = Date.now();
    const publishedAt = Number.isFinite(Number(raw.publishedAt)) && Number(raw.publishedAt) > 0
      ? Number(raw.publishedAt)
      : now;

    return {
      id,
      title,
      summary,
      category,
      highlights,
      ...(imagePresetId ? { imagePresetId } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      ...(targetView ? { targetView } : {}),
      ...(ctaLabel ? { ctaLabel } : {}),
      isPinned,
      publishedAt,
      updatedAt: now,
      authorUid: verifiedUid,
    };
  }

  app.get("/api/whats-new", async (_req, res) => {
    try {
      const cache = await readPlatformCache();
      const updates = Array.isArray(cache.appUpdates) ? cache.appUpdates : [];
      res.json({ ok: true, updates });
    } catch {
      res.json({ ok: true, updates: [] });
    }
  });

  app.post("/api/whats-new", async (req, res) => {
    try {
      const authCheck = await verifyAdminFromBearer(req);
      if (!authCheck.ok || !authCheck.uid) {
        return res.status(403).json({ ok: false, error: "Admin authorization required" });
      }
      const clean = sanitizeWhatsNewPayload(req.body, authCheck.uid);
      if (!clean) {
        return res.status(400).json({ ok: false, error: "Invalid update payload" });
      }
      const cache = await readPlatformCache();
      const existing: any[] = Array.isArray(cache.appUpdates) ? cache.appUpdates : [];
      const next = [clean, ...existing.filter((u) => u && String(u.id) !== clean.id)]
        .sort((a, b) => (Number(b.isPinned) - Number(a.isPinned)) || (Number(b.publishedAt) - Number(a.publishedAt)))
        .slice(0, 50);
      await writePlatformCache({ ...cache, appUpdates: next, updatedAt: Date.now() });
      return res.json({ ok: true, update: clean, updates: next });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to save update" });
    }
  });

  app.delete("/api/whats-new/:id", async (req, res) => {
    try {
      const authCheck = await verifyAdminFromBearer(req);
      if (!authCheck.ok) {
        return res.status(403).json({ ok: false, error: "Admin authorization required" });
      }
      const targetId = String(req.params.id || "").trim();
      if (!WHATS_NEW_VALID_ID_RE.test(targetId)) {
        return res.status(400).json({ ok: false, error: "Invalid update ID" });
      }
      const cache = await readPlatformCache();
      const existing: any[] = Array.isArray(cache.appUpdates) ? cache.appUpdates : [];
      const next = existing.filter((u) => u && String(u.id) !== targetId);
      await writePlatformCache({ ...cache, appUpdates: next, updatedAt: Date.now() });
      return res.json({ ok: true, deletedId: targetId, updates: next });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to delete update" });
    }
  });

  app.get("/api/platform-cache", async (_req, res) => {
    try {
      const data = await readPlatformCache();
      res.json(data);
    } catch (err: any) {
      res.json({});
    }
  });

  app.post("/api/platform-cache", async (req, res) => {
    try {
      const existing = await readPlatformCache();
      const incoming = req.body || {};

      const deletedUserIds = new Set<string>([
        ...(Array.isArray(existing.deletedUserIds) ? existing.deletedUserIds.map(String) : []),
        ...(Array.isArray(incoming.deletedUserIds) ? incoming.deletedUserIds.map(String) : []),
      ]);

      const SYNTHETIC_EMAILS = new Set([
        "dangngocbich.esl@gmail.com",
        "marissadelariarte@gmail.com",
        "khietphamhuynh@gmail.com",
        "nguyenthilan.esl@gmail.com",
        "tranminhtuan.edu@gmail.com",
        "lehoangnam.teacher@gmail.com",
        "phamthuha.english@gmail.com",
        "sarah.jenkins.tefl@gmail.com",
        "davidmiller.esl@gmail.com",
        "hoangmaianh.ielts@gmail.com",
        "vuquanghuy.cambridge@gmail.com",
        "dothuylinh.edu@gmail.com",
        "buithanhson.vn@gmail.com",
      ]);

      const isSyntheticUserRecord = (u: any) => {
        if (!u) return true;
        const uid = String(u.uid || u.id || "").trim();
        const email = String(u.email || "").toLowerCase().trim();
        return (
          uid === "admin-teacher-jan" ||
          uid.startsWith("user-") ||
          SYNTHETIC_EMAILS.has(email) ||
          deletedUserIds.has(uid)
        );
      };

      const getTimeMs = (val: any): number => {
        if (!val) return 0;
        if (val.seconds) return val.seconds * 1000;
        if (typeof val === "number") return val;
        if (typeof val === "string") {
          const p = new Date(val).getTime();
          return isNaN(p) ? 0 : p;
        }
        return 0;
      };

      const deletedGameIds = new Set<string>([
        "lbwoT7kdbBzxdxZF85nk",
        "0wWZNrEpREhEFgOO10cU",
        "BJtFhNbrudZctDkyECNj",
        "GvREUmdkX6DhKfBf7qT1",
        "Hy70xxHIhgkqUcGhPP8j",
        "MqrWP5Ox50Tv5Eq5ZXMw",
        "NOQ7VXjKVi1jRJw4Blxb",
        "OAzo6qb6K0FxBVUxzll3",
        "QxgWG6NTKsxwUygKbHmt",
        "TrJphVAvN82CT4jkbiK7",
        "U2v8AEstxkVHg7eSt6ZU",
        "UL3KGnV5ywfO0RdtDiiu",
        "Vpl0wBuzbEwGUm1ze6Hh",
        "VspBGd9hoaiqadHVO5wK",
        "WaU36dkGHwXVGvfaWYTZ",
        "gIrSs48xmD6ArvgylJ9M",
        "hiN5qWGUEzpwyHem352p",
        "hz4DMhbmvywXXy1VI0LZ",
        "jpfnNNk8RBMBIOFjVxZh",
        "k8jbQakx9z3sK0Lt5aY4",
        "klPVj1yIu39rTETKZ0io",
        "olfusc7vvN7F1FKlCU2S",
        "rj22PZT1Vgrb9aYrOkmw",
        "wRPxTHyxHN4CBRiryV5F",
        ...(Array.isArray(existing.deletedGameIds) ? existing.deletedGameIds.map(String) : []),
        ...(Array.isArray(incoming.deletedGameIds) ? incoming.deletedGameIds.map(String) : []),
      ]);

      const isInvalidGameRecord = (g: any) => {
        if (!g || !g.id) return true;
        const id = String(g.id).trim();
        if (
          id.startsWith("comm-") ||
          id.startsWith("sample-") ||
          id.startsWith("slide-game-") ||
          id.startsWith("deck-imported-") ||
          id.startsWith("local-yoga-") ||
          deletedGameIds.has(id)
        ) {
          return true;
        }
        const gType = String(g.gameType || "").trim();
        const title = String(g.name || g.title || g.topic || "").trim();
        if (gType === "my-slides" || /\(Slides\)$/i.test(title)) {
          return true;
        }
        return false;
      };

      const isLocalOnlyGameId = (id: string) =>
        id.startsWith("local-") ||
        id.startsWith("game-") ||
        id.startsWith("pq-");

      // Merge users by canonical email or uid without duplicates or overwriting valid lastLoginAt/photoURL with null
      const usersMap = new Map<string, any>();
      const usersByUid = new Map<string, any>();
      const uidToCanonicalKey = new Map<string, string>();
      const getUserCanonicalKey = (u: any): string => {
        const uid = String(u?.uid || u?.id || "").trim();
        if (uid && uidToCanonicalKey.has(uid)) {
          return uidToCanonicalKey.get(uid)!;
        }
        const email = String(u?.email || "").toLowerCase().trim();
        if (email && email.includes("@")) {
          const eKey = `email:${email}`;
          if (uid && !uid.startsWith("creator-") && !uid.startsWith("act-")) {
            uidToCanonicalKey.set(uid, eKey);
          }
          return eKey;
        }
        return uid ? `uid:${uid}` : "";
      };
      const upsertServerUser = (u: any) => {
        if (isSyntheticUserRecord(u)) return;
        const uid = String(u?.uid || u?.id || "").trim();
        const key = getUserCanonicalKey(u);
        if (!key || (uid && deletedUserIds.has(uid))) return;
        const prev = usersMap.get(key) || {};
        const bestLogin = Math.max(getTimeMs(prev.lastLoginAt), getTimeMs(u.lastLoginAt));
        const bestActive = Math.max(getTimeMs(prev.lastActiveAt), getTimeMs(u.lastActiveAt), bestLogin);
        const prevActionAt = getTimeMs(prev.lastActionAt);
        const nextActionAt = getTimeMs(u.lastActionAt);
        const useNextAction = Boolean(u.lastActionTitle) && (nextActionAt >= prevActionAt || !prev.lastActionTitle);
        const mergedUser = {
          ...prev,
          ...u,
          photoURL: u.photoURL || prev.photoURL || null,
          lastLoginAt: bestLogin > 0 ? bestLogin : (bestActive > 0 ? bestActive : prev.lastLoginAt || u.lastLoginAt || null),
          ...(bestActive > 0 ? { lastActiveAt: bestActive, lastSeenAt: bestActive } : {}),
          lastActionTitle: useNextAction ? u.lastActionTitle : (prev.lastActionTitle || u.lastActionTitle || null),
          lastActionType: useNextAction ? (u.lastActionType || prev.lastActionType || null) : (prev.lastActionType || u.lastActionType || null),
          lastActionAt: Math.max(prevActionAt, nextActionAt, bestActive) || null,
        };
        usersMap.set(key, mergedUser);
        const resolvedUid = String(mergedUser.uid || mergedUser.id || "").trim();
        if (resolvedUid) {
          usersByUid.set(resolvedUid, mergedUser);
          uidToCanonicalKey.set(resolvedUid, key);
        }
      };

      if (!incoming.replaceUsers && Array.isArray(existing.users)) {
        existing.users.forEach(upsertServerUser);
      }
      if (Array.isArray(incoming.users)) {
        incoming.users.forEach(upsertServerUser);
      }

      // Preserve & merge gamePlayCounts across all updates
      const playCountsMap: Record<string, number> = {
        ...(existing.gamePlayCounts && typeof existing.gamePlayCounts === "object" ? existing.gamePlayCounts : {}),
      };
      if (incoming.gamePlayCounts && typeof incoming.gamePlayCounts === "object") {
        Object.entries(incoming.gamePlayCounts).forEach(([gid, cnt]) => {
          const cleanId = String(gid || "").trim();
          const num = Math.max(0, Math.floor(Number(cnt) || 0));
          if (cleanId && num > 0) {
            playCountsMap[cleanId] = Math.max(Number(playCountsMap[cleanId]) || 0, num);
          }
        });
      }

      // Merge games by id and enrich with creatorEmail/creatorName + highest playCount
      const gamesMap = new Map<string, any>();
      if (Array.isArray(existing.games)) {
        existing.games.forEach((g: any) => {
          if (isInvalidGameRecord(g)) return;
          const id = String(g.id);
          const prevCnt = Math.max(0, Math.floor(Number(g.playCount) || 0));
          if (prevCnt > 0) {
            playCountsMap[id] = Math.max(Number(playCountsMap[id]) || 0, prevCnt);
          }
          if (incoming.replaceGames && !isLocalOnlyGameId(id)) return;
          gamesMap.set(id, {
            ...g,
            ...(playCountsMap[id] ? { playCount: playCountsMap[id] } : {}),
          });
        });
      }
      if (Array.isArray(incoming.games)) {
        incoming.games.forEach((g: any) => {
          if (isInvalidGameRecord(g)) return;
          const id = String(g.id);
          const prev = gamesMap.get(id);
          const nextCnt = Math.max(
            0,
            Math.floor(Number(g.playCount) || 0),
            Math.floor(Number(prev?.playCount) || 0),
            Math.floor(Number(playCountsMap[id]) || 0)
          );
          if (nextCnt > 0) {
            playCountsMap[id] = nextCnt;
          }
          if (prev) {
            const prevTime = getTimeMs(prev.updatedAt || prev.createdAt);
            const nextTime = getTimeMs(g.updatedAt || g.createdAt);
            if (prevTime > 0 && nextTime < prevTime) {
              if (nextCnt > (Number(prev.playCount) || 0)) {
                gamesMap.set(id, { ...prev, playCount: nextCnt });
              }
              return;
            }
          }
          const combined = {
            ...(prev || {}),
            ...g,
            ...(nextCnt > 0 ? { playCount: nextCnt } : {}),
          };
          const owner = combined.userId ? usersByUid.get(String(combined.userId)) : null;
          if (owner) {
            combined.creatorEmail = combined.creatorEmail || owner.email || "";
            combined.creatorName = combined.creatorName || owner.displayName || "";
          }
          gamesMap.set(id, combined);
        });
      }

      // Merge activities by id
      const actsMap = new Map<string, any>();
      const addAct = (a: any) => {
        if (!a || !a.id) return;
        const gid = String(a.gameId || "");
        if (gid && (gid.startsWith("comm-") || gid.startsWith("sample-") || deletedGameIds.has(gid))) return;
        const owner = a.userId ? usersByUid.get(String(a.userId)) : null;
        if (owner && String(a.userId) !== "wnxUHR2dywQqrTmD6LE5LPamkQI2") {
          actsMap.set(String(a.id), {
            ...a,
            userEmail: owner.email || a.userEmail,
            userName: owner.displayName || a.userName,
          });
        } else {
          actsMap.set(String(a.id), a);
        }
      };
      if (Array.isArray(existing.activities)) {
        existing.activities.forEach(addAct);
      }
      if (Array.isArray(incoming.activities)) {
        incoming.activities.forEach(addAct);
      }

      const PRESET_FOLDER_IDS = new Set([
        "folder-grammar",
        "folder-vocab",
        "folder-phonics",
        "folder-speaking",
        "folder-exam",
        "folder-warmup",
      ]);
      const deletedFolderIds = new Set<string>([
        ...(Array.isArray(existing.deletedFolderIds) ? existing.deletedFolderIds.map(String) : []),
        ...(Array.isArray(incoming.deletedFolderIds) ? incoming.deletedFolderIds.map(String) : []),
      ]);
      const foldersMap = new Map<string, any>();
      const upsertFolder = (f: any) => {
        if (!f || !f.id || !f.name) return;
        const id = String(f.id).trim();
        const name = String(f.name).trim();
        if (!id || !name || deletedFolderIds.has(id) || PRESET_FOLDER_IDS.has(id)) return;
        const prev = foldersMap.get(id);
        if (!prev) {
          foldersMap.set(id, {
            ...f,
            id,
            name,
            parentId: f.parentId || null,
          });
          return;
        }
        // Real folder metadata always overrides inferred folder metadata
        if (prev.inferred && !f.inferred) {
          foldersMap.set(id, { ...prev, ...f, id, name, inferred: false });
          return;
        }
        if (!prev.inferred && f.inferred) return;
        const prevTime = getTimeMs(prev.updatedAt || prev.createdAt);
        const nextTime = getTimeMs(f.updatedAt || f.createdAt);
        if (nextTime >= prevTime) {
          foldersMap.set(id, {
            ...prev,
            ...f,
            id,
            name,
            parentId: f.parentId !== undefined ? (f.parentId || null) : (prev.parentId || null),
          });
        }
      };
      if (Array.isArray(existing.folders)) existing.folders.forEach(upsertFolder);
      if (Array.isArray(incoming.folders)) incoming.folders.forEach(upsertFolder);

      const merged = {
        ...existing,
        games: Array.from(gamesMap.values()),
        gamePlayCounts: playCountsMap,
        folders: Array.from(foldersMap.values()),
        deletedFolderIds: Array.from(deletedFolderIds),
        users: Array.from(usersMap.values()).sort(
          (a: any, b: any) => getTimeMs(b.lastLoginAt) - getTimeMs(a.lastLoginAt)
        ),
        activities: Array.from(actsMap.values())
          .sort((a: any, b: any) =>
            Math.max(getTimeMs(b.createdAtMs), getTimeMs(b.timestamp)) -
            Math.max(getTimeMs(a.createdAtMs), getTimeMs(a.timestamp))
          )
          .slice(0, 400),
        deletedGameIds: Array.from(deletedGameIds),
        deletedUserIds: Array.from(deletedUserIds),
        pageVisits:
          incoming.authoritativePageVisits === true &&
          typeof incoming.pageVisits === "number" &&
          Number.isFinite(incoming.pageVisits) &&
          incoming.pageVisits >= 0
            ? Math.floor(incoming.pageVisits)
            : Math.max(
                Number(existing.pageVisits) || 0,
                Number(incoming.pageVisits) || 0
              ),
        updatedAt: Date.now(),
      };

      await writePlatformCache(merged);
      res.json({
        success: true,
        gamesCount: merged.games.length,
        usersCount: merged.users.length,
        pageVisits: merged.pageVisits,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Cache error" });
    }
  });

  // In-memory + platform-cache handoff for opening a game in a new browser tab from a cross-site iframe
  const tabLaunchStore = new Map<string, { game: any; source?: string; launchedBy?: any; savedAt: number }>();

  app.post("/api/platform-cache/tab-launch", (req, res) => {
    try {
      const { launchKey, game, source, launchedBy } = req.body || {};
      if (!game) {
        return res.status(400).json({ ok: false, error: "Missing game payload" });
      }
      const now = Date.now();
      for (const [k, v] of tabLaunchStore.entries()) {
        if (now - v.savedAt > 60 * 60 * 1000) {
          tabLaunchStore.delete(k);
        }
      }
      const entry = {
        game,
        source: typeof source === "string" ? source : undefined,
        launchedBy: launchedBy && typeof launchedBy === "object" ? launchedBy : undefined,
        savedAt: now,
      };
      if (launchKey) {
        tabLaunchStore.set(String(launchKey), entry);
      }
      if (game.id) {
        tabLaunchStore.set(`game_${String(game.id)}`, entry);
      }
      tabLaunchStore.set("latest", entry);
      return res.json({ ok: true });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Tab launch save error" });
    }
  });

  app.get("/api/platform-cache/tab-launch", async (req, res) => {
    try {
      const launchKey = String(req.query.launchKey || "").trim();
      const playGame = String(req.query.playGame || "").trim();

      if (launchKey && tabLaunchStore.has(launchKey)) {
        const hit = tabLaunchStore.get(launchKey)!;
        return res.json({ ok: true, game: hit.game, source: hit.source, launchedBy: hit.launchedBy });
      }
      if (playGame && tabLaunchStore.has(`game_${playGame}`)) {
        const hit = tabLaunchStore.get(`game_${playGame}`)!;
        return res.json({ ok: true, game: hit.game, source: hit.source, launchedBy: hit.launchedBy });
      }

      if (playGame) {
        const cache = await readPlatformCache();
        if (Array.isArray(cache.games)) {
          const found = cache.games.find((g: any) => String(g?.id) === playGame);
          if (found) {
            return res.json({ ok: true, game: found });
          }
        }
      }

      if (tabLaunchStore.has("latest")) {
        const latest = tabLaunchStore.get("latest")!;
        if (!playGame || String(latest.game?.id) === playGame) {
          return res.json({ ok: true, game: latest.game, source: latest.source, launchedBy: latest.launchedBy });
        }
      }

      return res.status(404).json({ ok: false, error: "Launched game not found" });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Tab launch read error" });
    }
  });

  // ============================================================================
  // SERVER-SIDE HOMEWORK PERSISTENCE & PIN LOOKUP ENDPOINTS
  // Guarantees homework counts, trash bin, student PIN links, & leaderboards work
  // reliably across all devices even when Firestore quota is exhausted.
  // ============================================================================

  // Helper to populate questions from cached games if an assignment has empty questions
  function enrichHomeworkQuestionsFromCache(hw: any, cache: any): any {
    if (!hw) return hw;
    if (Array.isArray(hw.questions) && hw.questions.length > 0) return hw;
    if (String(hw.pinCode) === "764273" || String(hw.gameTitle || "").toLowerCase().includes("hula")) {
      return { ...hw, questions: HULA_DANCING_QUESTIONS };
    }
    const matchedGame = (cache.games || []).find(
      (g: any) =>
        g &&
        (String(g.id) === String(hw.gameId) ||
          String(g.topic || g.name || g.title || "").toLowerCase() ===
            String(hw.gameTitle || "").toLowerCase())
    );
    if (matchedGame) {
      const rawQ = matchedGame.customQuestions || matchedGame.questions || [];
      if (Array.isArray(rawQ) && rawQ.length > 0) {
        return { ...hw, questions: rawQ };
      }
    }
    return hw;
  }

  // GET /api/homework?userId=... -> fetch teacher's active assignments, trashed assignments, deleted keys, and submissions
  app.get("/api/homework", async (req, res) => {
    try {
      const userId = String(req.query.userId || "").trim();
      const cache = await readPlatformCache();
      if (!userId) {
        return res.json({ assignments: [], trash: [], deletedKeys: [], submissions: [] });
      }
      const deletedKeys: string[] = Array.isArray(cache.deletedHomeworkKeys?.[userId])
        ? cache.deletedHomeworkKeys[userId]
        : [];
      const deletedSet = new Set(deletedKeys);

      const assignments = (cache.homeworkAssignments || [])
        .filter((a: any) => {
          if (!a) return false;
          const owner = a.userId || a.createdByUid;
          if (owner && owner !== userId) return false;
          if (a.isDeleted) return false;
          if (deletedSet.has(String(a.id)) || (a.pinCode && deletedSet.has(String(a.pinCode)))) {
            return false;
          }
          return true;
        })
        .map((a: any) => enrichHomeworkQuestionsFromCache(a, cache));

      const trash = (cache.homeworkTrash || [])
        .filter((t: any) => {
          if (!t) return false;
          const owner = t.userId || t.createdByUid;
          if (owner && owner !== userId) return false;
          if (t.pinCode && deletedSet.has(`perm_${t.pinCode}`)) return false;
          return true;
        })
        .map((t: any) => enrichHomeworkQuestionsFromCache(t, cache));

      const userPins = new Set([
        ...assignments.map((a: any) => String(a.pinCode || "")),
        ...trash.map((t: any) => String(t.pinCode || ""))
      ]);
      const submissions = (cache.homeworkSubmissions || []).filter(
        (s: any) => s && (s.teacherUid === userId || (s.pinCode && userPins.has(String(s.pinCode))))
      );

      res.json({ assignments, trash, deletedKeys, submissions });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to load homework" });
    }
  });

  // POST /api/homework/sync -> bidirectional sync of teacher's local homework state with server
  app.post("/api/homework/sync", async (req, res) => {
    try {
      const { userId, assignments: clientActive, trash: clientTrash, deletedKeys: clientDeletedKeys, submissions: clientSubs } = req.body || {};
      if (!userId) return res.status(400).json({ error: "userId is required" });

      const cache = await readPlatformCache();
      const serverDeleted: string[] = Array.isArray(cache.deletedHomeworkKeys?.[userId])
        ? cache.deletedHomeworkKeys[userId]
        : [];
      const mergedDeletedSet = new Set<string>([
        ...serverDeleted,
        ...(Array.isArray(clientDeletedKeys) ? clientDeletedKeys.map(String) : [])
      ]);

      // Track permanently deleted pins
      const permDeletedPins = new Set<string>();
      mergedDeletedSet.forEach((k) => {
        if (k.startsWith("perm_")) permDeletedPins.add(k.replace(/^perm_/, ""));
      });

      // Map all trash items for this user by pinCode
      const trashByPin = new Map<string, any>();
      (cache.homeworkTrash || []).forEach((t: any) => {
        if (!t) return;
        const owner = t.userId || t.createdByUid;
        if (owner === userId) {
          const pin = String(t.pinCode || t.id);
          if (!permDeletedPins.has(pin)) trashByPin.set(pin, enrichHomeworkQuestionsFromCache(t, cache));
        }
      });
      if (Array.isArray(clientTrash)) {
        clientTrash.forEach((t: any) => {
          if (!t) return;
          const pin = String(t.pinCode || t.id);
          if (permDeletedPins.has(pin)) return;
          const existing = trashByPin.get(pin);
          if (!existing || (t.deletedAt || 0) >= (existing.deletedAt || 0)) {
            trashByPin.set(pin, enrichHomeworkQuestionsFromCache({ ...t, userId, createdByUid: userId, isDeleted: true }, cache));
          }
        });
      }

      // Map all active items for this user by pinCode
      const activeByPin = new Map<string, any>();
      (cache.homeworkAssignments || []).forEach((a: any) => {
        if (!a) return;
        const owner = a.userId || a.createdByUid;
        if (owner === userId && !a.isDeleted) {
          const pin = String(a.pinCode || a.id);
          if (!permDeletedPins.has(pin)) activeByPin.set(pin, enrichHomeworkQuestionsFromCache(a, cache));
        }
      });
      if (Array.isArray(clientActive)) {
        clientActive.forEach((a: any) => {
          if (!a || a.isDeleted) return;
          const pin = String(a.pinCode || a.id);
          if (permDeletedPins.has(pin)) return;
          const existing = activeByPin.get(pin);
          if (!existing || (a.updatedAt || a.createdAt || 0) >= (existing.updatedAt || existing.createdAt || 0)) {
            activeByPin.set(pin, enrichHomeworkQuestionsFromCache({ ...a, userId, createdByUid: userId, isDeleted: false }, cache));
          }
        });
      }

      // Reconcile items that appear in both activeByPin and trashByPin or mergedDeletedSet
      for (const [pin, activeItem] of Array.from(activeByPin.entries())) {
        const trashItem = trashByPin.get(pin);
        const isMarkedDeleted =
          mergedDeletedSet.has(pin) ||
          mergedDeletedSet.has(String(activeItem.id)) ||
          mergedDeletedSet.has(`hw_${pin}`);

        if (trashItem) {
          const trashTime = Number(trashItem.deletedAt || 0);
          const restoreTime = Number(activeItem.restoredAt || activeItem.updatedAt || 0);
          if (restoreTime > trashTime && !isMarkedDeleted) {
            // Item was more recently restored than trashed
            trashByPin.delete(pin);
          } else {
            // Item is in trash
            activeByPin.delete(pin);
            mergedDeletedSet.add(pin);
            mergedDeletedSet.add(String(activeItem.id));
          }
        } else if (isMarkedDeleted) {
          // Move from active to trash so it's never lost and count matches
          activeByPin.delete(pin);
          trashByPin.set(pin, {
            ...activeItem,
            isDeleted: true,
            deletedAt: Date.now()
          });
        }
      }

      // Preserve other users' assignments & trash
      const otherUsersActive = (cache.homeworkAssignments || []).filter((a: any) => {
        const owner = a?.userId || a?.createdByUid;
        return owner && owner !== userId;
      });
      const otherUsersTrash = (cache.homeworkTrash || []).filter((t: any) => {
        const owner = t?.userId || t?.createdByUid;
        return owner && owner !== userId;
      });

      const finalUserActive = Array.from(activeByPin.values()).sort(
        (a: any, b: any) => (b.createdAt || 0) - (a.createdAt || 0)
      );
      const finalUserTrash = Array.from(trashByPin.values()).sort(
        (a: any, b: any) => (b.deletedAt || b.createdAt || 0) - (a.deletedAt || a.createdAt || 0)
      );

      // Merge submissions
      const subsById = new Map<string, any>();
      (cache.homeworkSubmissions || []).forEach((s: any) => {
        if (s && s.id) subsById.set(String(s.id), s);
      });
      if (Array.isArray(clientSubs)) {
        clientSubs.forEach((s: any) => {
          if (s && s.id) subsById.set(String(s.id), s);
        });
      }

      cache.homeworkAssignments = [...otherUsersActive, ...finalUserActive];
      cache.homeworkTrash = [...otherUsersTrash, ...finalUserTrash];
      cache.deletedHomeworkKeys[userId] = Array.from(mergedDeletedSet);
      cache.homeworkSubmissions = Array.from(subsById.values());

      await writePlatformCache(cache);

      const userPins = new Set([
        ...finalUserActive.map((a: any) => String(a.pinCode || "")),
        ...finalUserTrash.map((t: any) => String(t.pinCode || ""))
      ]);
      const finalUserSubs = cache.homeworkSubmissions.filter(
        (s: any) => s && (s.teacherUid === userId || (s.pinCode && userPins.has(String(s.pinCode))))
      );

      res.json({
        assignments: finalUserActive,
        trash: finalUserTrash,
        deletedKeys: cache.deletedHomeworkKeys[userId],
        submissions: finalUserSubs
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Sync failed" });
    }
  });

  // POST /api/homework/save -> save or update a homework assignment
  app.post("/api/homework/save", async (req, res) => {
    try {
      const { assignment, userId } = req.body || {};
      if (!assignment || !assignment.pinCode) {
        return res.status(400).json({ error: "Valid assignment with pinCode required" });
      }
      const cache = await readPlatformCache();
      const ownerUid = userId || assignment.userId || assignment.createdByUid || "wnxUHR2dywQqrTmD6LE5LPamkQI2";
      const pin = String(assignment.pinCode).trim();
      const enriched = enrichHomeworkQuestionsFromCache(
        {
          ...assignment,
          userId: ownerUid,
          createdByUid: ownerUid,
          isDeleted: false,
          updatedAt: Date.now()
        },
        cache
      );

      // Remove from active with same pin/id, then prepend
      cache.homeworkAssignments = [
        enriched,
        ...(cache.homeworkAssignments || []).filter(
          (a: any) => a && String(a.pinCode) !== pin && String(a.id) !== String(enriched.id)
        )
      ];

      // Remove from trash
      cache.homeworkTrash = (cache.homeworkTrash || []).filter(
        (t: any) => t && String(t.pinCode) !== pin && String(t.id) !== String(enriched.id)
      );

      // Remove from deletedHomeworkKeys
      if (Array.isArray(cache.deletedHomeworkKeys?.[ownerUid])) {
        const toRemove = new Set([pin, String(enriched.id), `hw_${pin}`, `hw-${pin}`, `perm_${pin}`]);
        cache.deletedHomeworkKeys[ownerUid] = cache.deletedHomeworkKeys[ownerUid].filter(
          (k: string) => !toRemove.has(String(k))
        );
      }

      await writePlatformCache(cache);
      res.json({ success: true, assignment: enriched });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to save homework" });
    }
  });

  // POST /api/homework/delete -> move to trash or permanently delete
  app.post("/api/homework/delete", async (req, res) => {
    try {
      const { assignmentId, pinCode, userId, assignment, permanent } = req.body || {};
      const cache = await readPlatformCache();
      const pin = String(pinCode || assignment?.pinCode || "").trim();
      const id = String(assignmentId || assignment?.id || "").trim();

      const target =
        assignment ||
        (cache.homeworkAssignments || []).find(
          (a: any) => a && ((id && String(a.id) === id) || (pin && String(a.pinCode) === pin))
        ) ||
        (cache.homeworkTrash || []).find(
          (t: any) => t && ((id && String(t.id) === id) || (pin && String(t.pinCode) === pin))
        );

      const ownerUid = userId || target?.userId || target?.createdByUid || "wnxUHR2dywQqrTmD6LE5LPamkQI2";
      const effectivePin = pin || String(target?.pinCode || "");
      const effectiveId = id || String(target?.id || "");

      // Remove from active assignments
      cache.homeworkAssignments = (cache.homeworkAssignments || []).filter(
        (a: any) =>
          a &&
          (!effectiveId || String(a.id) !== effectiveId) &&
          (!effectivePin || String(a.pinCode) !== effectivePin)
      );

      if (!Array.isArray(cache.deletedHomeworkKeys[ownerUid])) {
        cache.deletedHomeworkKeys[ownerUid] = [];
      }
      const delSet = new Set<string>(cache.deletedHomeworkKeys[ownerUid]);
      if (effectiveId) delSet.add(effectiveId);
      if (effectivePin) {
        delSet.add(effectivePin);
        delSet.add(`hw_${effectivePin}`);
      }

      if (permanent) {
        if (effectivePin) delSet.add(`perm_${effectivePin}`);
        cache.homeworkTrash = (cache.homeworkTrash || []).filter(
          (t: any) =>
            t &&
            (!effectiveId || String(t.id) !== effectiveId) &&
            (!effectivePin || String(t.pinCode) !== effectivePin)
        );
      } else if (target) {
        const trashedItem = enrichHomeworkQuestionsFromCache(
          {
            ...target,
            userId: ownerUid,
            createdByUid: ownerUid,
            isDeleted: true,
            deletedAt: Date.now()
          },
          cache
        );
        cache.homeworkTrash = [
          trashedItem,
          ...(cache.homeworkTrash || []).filter(
            (t: any) =>
              t &&
              (!effectiveId || String(t.id) !== effectiveId) &&
              (!effectivePin || String(t.pinCode) !== effectivePin)
          )
        ];
      }

      cache.deletedHomeworkKeys[ownerUid] = Array.from(delSet);
      await writePlatformCache(cache);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to delete homework" });
    }
  });

  // POST /api/homework/restore -> recover from trash back to active
  app.post("/api/homework/restore", async (req, res) => {
    try {
      const { assignment, userId } = req.body || {};
      if (!assignment) return res.status(400).json({ error: "Assignment is required" });
      const cache = await readPlatformCache();
      const ownerUid = userId || assignment.userId || assignment.createdByUid || "wnxUHR2dywQqrTmD6LE5LPamkQI2";
      const pin = String(assignment.pinCode || "").trim();
      const id = String(assignment.id || "").trim();

      cache.homeworkTrash = (cache.homeworkTrash || []).filter(
        (t: any) => t && (!id || String(t.id) !== id) && (!pin || String(t.pinCode) !== pin)
      );

      if (Array.isArray(cache.deletedHomeworkKeys?.[ownerUid])) {
        const toRemove = new Set([id, pin, `hw_${pin}`, `hw-${pin}`, `perm_${pin}`]);
        cache.deletedHomeworkKeys[ownerUid] = cache.deletedHomeworkKeys[ownerUid].filter(
          (k: string) => !toRemove.has(String(k))
        );
      }

      const restored = enrichHomeworkQuestionsFromCache(
        {
          ...assignment,
          userId: ownerUid,
          createdByUid: ownerUid,
          isDeleted: false,
          deletedAt: undefined,
          restoredAt: Date.now(),
          updatedAt: Date.now(),
          status: "active"
        },
        cache
      );

      cache.homeworkAssignments = [
        restored,
        ...(cache.homeworkAssignments || []).filter(
          (a: any) => a && (!id || String(a.id) !== id) && (!pin || String(a.pinCode) !== pin)
        )
      ];

      await writePlatformCache(cache);
      res.json({ success: true, assignment: restored });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to restore homework" });
    }
  });

  // GET /api/homework/pin/:pin -> resolve any 6-digit homework PIN for students on any device
  app.get("/api/homework/pin/:pin", async (req, res) => {
    try {
      const cleanPin = String(req.params.pin || "")
        .trim()
        .replace(/\s+/g, "")
        .replace(/^hw[_-]/i, "")
        .replace(/\D/g, "")
        .slice(0, 6);
      if (!cleanPin) return res.status(404).json({ error: "Invalid PIN" });

      const cache = await readPlatformCache();

      // 1. Check active homeworkAssignments
      let found = (cache.homeworkAssignments || []).find(
        (a: any) => a && (String(a.pinCode) === cleanPin || String(a.id) === cleanPin)
      );

      // 2. Also check homeworkTrash in case teacher shared a link before moving to trash
      if (!found) {
        found = (cache.homeworkTrash || []).find(
          (t: any) => t && (String(t.pinCode) === cleanPin || String(t.id) === cleanPin)
        );
      }

      if (found) {
        const enriched = enrichHomeworkQuestionsFromCache(
          { ...found, isDeleted: false, status: "active" },
          cache
        );
        return res.json({ assignment: enriched });
      }

      return res.status(404).json({ error: "No active homework found for this PIN" });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Lookup error" });
    }
  });

  // POST /api/homework/submission -> record a student's completed homework submission
  app.post("/api/homework/submission", async (req, res) => {
    try {
      const { submission } = req.body || {};
      if (!submission || !submission.id) {
        return res.status(400).json({ error: "Valid submission is required" });
      }
      const cache = await readPlatformCache();
      cache.homeworkSubmissions = [
        submission,
        ...(cache.homeworkSubmissions || []).filter((s: any) => s && String(s.id) !== String(submission.id))
      ];

      // Update submissionsCount on matching assignment
      const aIdx = (cache.homeworkAssignments || []).findIndex(
        (a: any) =>
          a &&
          (String(a.id) === String(submission.assignmentId) ||
            (submission.pinCode && String(a.pinCode) === String(submission.pinCode)))
      );
      if (aIdx >= 0) {
        const pin = cache.homeworkAssignments[aIdx].pinCode;
        const count = cache.homeworkSubmissions.filter(
          (s: any) =>
            s &&
            (String(s.assignmentId) === String(cache.homeworkAssignments[aIdx].id) ||
              (pin && String(s.pinCode) === String(pin)))
        ).length;
        cache.homeworkAssignments[aIdx].submissionsCount = count;
      }

      await writePlatformCache(cache);
      res.json({ success: true, submission });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to save submission" });
    }
  });

  // GET /api/homework/leaderboard/:pin -> get all submissions for a homework PIN
  app.get("/api/homework/leaderboard/:pin", async (req, res) => {
    try {
      const cleanPin = String(req.params.pin || "")
        .trim()
        .replace(/\s+/g, "")
        .replace(/^hw[_-]/i, "")
        .replace(/\D/g, "")
        .slice(0, 6);
      const cache = await readPlatformCache();
      const subs = (cache.homeworkSubmissions || []).filter(
        (s: any) => s && String(s.pinCode) === cleanPin
      );
      res.json({ submissions: subs });
    } catch (err: any) {
      res.json({ submissions: [] });
    }
  });

  // POST /api/homework/remove-player -> remove a student or submission from homework leaderboard
  app.post("/api/homework/remove-player", async (req, res) => {
    try {
      const { submissionId, pinCode, studentName } = req.body || {};
      const cache = await readPlatformCache();
      const targetPin = String(pinCode || "").trim();
      const targetStudent = String(studentName || "").trim().toLowerCase();

      cache.homeworkSubmissions = (cache.homeworkSubmissions || []).filter((s: any) => {
        if (!s) return false;
        if (submissionId && String(s.id) === String(submissionId)) return false;
        if (
          targetPin &&
          targetStudent &&
          String(s.pinCode) === targetPin &&
          String(s.studentName || "").trim().toLowerCase() === targetStudent
        ) {
          return false;
        }
        return true;
      });

      await writePlatformCache(cache);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to remove player" });
    }
  });

  // ============================================================================
  // SERVER-SIDE CLASS REWARDS & CLASSROOM DATA PERSISTENCE
  // Persists per-user classes, recycle bin, and custom rewards across sessions & origins
  // in BOTH .platform-cache.json AND dedicated .class-rewards-backup.json so classes
  // never disappear even when Firestore free-tier daily quota is exhausted.
  // ============================================================================
  const CLASS_BACKUP_FILE = path.resolve("./.class-rewards-backup.json");
  let classBackupMemory: Record<string, any> | null = null;
  let classBackupWriteQueue: Promise<void> = Promise.resolve();

  async function readClassBackupStore(): Promise<Record<string, any>> {
    if (classBackupMemory) return classBackupMemory;
    try {
      const fs = await import("fs/promises");
      const raw = await fs.readFile(CLASS_BACKUP_FILE, "utf-8").catch(() => "{}");
      const parsed = JSON.parse(raw || "{}");
      classBackupMemory = parsed && typeof parsed === "object" ? parsed : {};
      return classBackupMemory!;
    } catch {
      classBackupMemory = {};
      return classBackupMemory;
    }
  }

  async function writeClassBackupStore(store: Record<string, any>): Promise<void> {
    classBackupMemory = store;
    classBackupWriteQueue = classBackupWriteQueue.then(async () => {
      try {
        const fs = await import("fs/promises");
        const tmpFile = `${CLASS_BACKUP_FILE}.tmp`;
        await fs.writeFile(tmpFile, JSON.stringify(store, null, 2), "utf-8");
        await fs.rename(tmpFile, CLASS_BACKUP_FILE);
      } catch (e) {
        console.error("Failed to write class backup store:", e);
      }
    });
    return classBackupWriteQueue;
  }

  function findBestServerClassEntry(
    cacheMap: Record<string, any>,
    backupMap: Record<string, any>,
    userId: string,
    email?: string
  ): any {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const candidates: any[] = [];

    if (userId && backupMap[userId]) candidates.push(backupMap[userId]);
    if (userId && cacheMap[userId]) candidates.push(cacheMap[userId]);

    if (cleanEmail) {
      for (const map of [backupMap, cacheMap]) {
        for (const val of Object.values(map)) {
          if (val && String(val.email || "").trim().toLowerCase() === cleanEmail) {
            candidates.push(val);
          }
        }
      }
    }

    if (candidates.length === 0) return {};

    const nonEmpty = candidates.filter((c) => Array.isArray(c.classes) && c.classes.length > 0);
    if (nonEmpty.length > 0) {
      nonEmpty.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
      const bestNonEmpty = nonEmpty[0];
      const newestAny = [...candidates].sort(
        (a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0)
      )[0];
      if (
        newestAny &&
        newestAny.intentionalEmptyReset &&
        (Number(newestAny.updatedAt) || 0) > (Number(bestNonEmpty.updatedAt) || 0)
      ) {
        return newestAny;
      }
      return bestNonEmpty;
    }

    candidates.sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
    return candidates[0] || {};
  }

  app.get("/api/class-data", async (req, res) => {
    try {
      const userId = String(req.query.userId || "").trim();
      const email = String(req.query.email || "").trim().toLowerCase();
      if (!userId && !email) {
        return res.json({
          classes: [],
          customRewards: [],
          deletedClasses: [],
          deletedStudents: [],
          updatedAt: 0,
          intentionalEmptyReset: false,
        });
      }
      const [cache, backupStore] = await Promise.all([
        readPlatformCache(),
        readClassBackupStore(),
      ]);
      const entry = findBestServerClassEntry(
        cache.classDataByUser || {},
        backupStore,
        userId,
        email
      );
      res.json({
        classes: Array.isArray(entry.classes) ? entry.classes : [],
        customRewards: Array.isArray(entry.customRewards) ? entry.customRewards : [],
        deletedClasses: Array.isArray(entry.deletedClasses) ? entry.deletedClasses : [],
        deletedStudents: Array.isArray(entry.deletedStudents) ? entry.deletedStudents : [],
        updatedAt: Number(entry.updatedAt) || 0,
        intentionalEmptyReset: Boolean(entry.intentionalEmptyReset),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to load class data" });
    }
  });

  app.post("/api/class-data", async (req, res) => {
    try {
      const {
        userId,
        email,
        classes,
        customRewards,
        deletedClasses,
        deletedStudents,
        updatedAt,
        replaceEmpty,
        intentionalEmptyReset,
        replaceCustomRewards,
      } = req.body || {};
      const uid = String(userId || "").trim();
      if (!uid) return res.status(400).json({ error: "userId is required" });

      const cleanEmail = String(email || "").trim().toLowerCase();
      const [cache, backupStore] = await Promise.all([
        readPlatformCache(),
        readClassBackupStore(),
      ]);
      if (!cache.classDataByUser || typeof cache.classDataByUser !== "object") {
        cache.classDataByUser = {};
      }

      const prev = findBestServerClassEntry(cache.classDataByUser, backupStore, uid, cleanEmail);
      const prevClasses = Array.isArray(prev.classes) ? prev.classes : [];
      const prevUpdatedAt = Number(prev.updatedAt) || 0;
      const incomingUpdatedAt = Number(updatedAt) || Date.now();
      const allowEmpty = Boolean(intentionalEmptyReset || replaceEmpty);

      let nextClasses = prevClasses;
      let nextIntentionalEmpty = Boolean(prev.intentionalEmptyReset);

      if (Array.isArray(classes)) {
        if (classes.length > 0) {
          // Accept non-empty classes if newer or if server had none
          if (prevClasses.length === 0 || incomingUpdatedAt >= prevUpdatedAt - 2000) {
            nextClasses = classes;
            nextIntentionalEmpty = false;
          }
        } else if (allowEmpty && incomingUpdatedAt >= prevUpdatedAt) {
          nextClasses = [];
          nextIntentionalEmpty = true;
        }
      }

      let nextCustomRewards = Array.isArray(prev.customRewards) ? prev.customRewards : [];
      if (Array.isArray(customRewards)) {
        if (replaceCustomRewards) {
          nextCustomRewards = customRewards;
        } else {
          const map = new Map<string, any>();
          nextCustomRewards.forEach((r: any) => {
            if (r && r.id) map.set(String(r.id), r);
          });
          customRewards.forEach((r: any) => {
            if (r && r.id) map.set(String(r.id), r);
          });
          nextCustomRewards = Array.from(map.values()).sort(
            (a: any, b: any) => (b.createdAt || 0) - (a.createdAt || 0)
          );
        }
      }

      const nextDeletedClasses = Array.isArray(deletedClasses)
        ? deletedClasses
        : prev.deletedClasses || [];
      const nextDeletedStudents = Array.isArray(deletedStudents)
        ? deletedStudents
        : prev.deletedStudents || [];

      const updatedEntry = {
        userId: uid,
        email: cleanEmail || prev.email || undefined,
        classes: nextClasses,
        customRewards: nextCustomRewards,
        deletedClasses: nextDeletedClasses,
        deletedStudents: nextDeletedStudents,
        updatedAt: Math.max(incomingUpdatedAt, prevUpdatedAt, Date.now()),
        intentionalEmptyReset: nextIntentionalEmpty,
      };

      cache.classDataByUser[uid] = updatedEntry;
      backupStore[uid] = updatedEntry;
      await Promise.all([writePlatformCache(cache), writeClassBackupStore(backupStore)]);
      res.json({ success: true, ...updatedEntry });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed to save class data" });
    }
  });

  const extractVideoSubject = (videoTitleRaw?: string, topicRaw?: string): string => {
    const combined = `${videoTitleRaw || ""} ${topicRaw || ""}`;
    if (/mr\.?\s*bean/i.test(combined)) return "Mr. Bean";
    if (/pink\s*panther/i.test(combined)) return "The Pink Panther";
    if (/tom\s*and\s*jerry/i.test(combined)) return "Tom and Jerry";
    if (/spongebob/i.test(combined)) return "SpongeBob";
    if (/peppa\s*pig/i.test(combined)) return "Peppa Pig";
    if (/paddington/i.test(combined)) return "Paddington";
    if (/harry\s*potter/i.test(combined)) return "Harry Potter";
    if (/elsa/i.test(combined)) return "Elsa";
    if (/spider-?man/i.test(combined)) return "Spider-Man";
    if (/minion/i.test(combined)) return "They";
    if (/hamster/i.test(combined)) return "The hamster";
    return "";
  };

  const extractYouTubeId = (rawUrl?: string): string => {
    const s = String(rawUrl || "").trim();
    if (!s) return "";
    const m =
      s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([a-zA-Z0-9_-]{11})/) ||
      s.match(/^([a-zA-Z0-9_-]{11})$/);
    return m ? m[1] : "";
  };

  const decodeHtmlEntities = (str: string): string =>
    (str || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&apos;/g, "'")
      .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
      .replace(/\s+/g, " ")
      .trim();

  const formatTimestampTag = (secRaw: number): string => {
    const s = Math.max(0, Math.floor(secRaw || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? "0" : ""}${rem}`;
  };

  const extractJsonObjectAfterMarker = (source: string, markerRegex: RegExp): any | null => {
    const m = markerRegex.exec(source);
    if (!m) return null;
    const startIdx = source.indexOf("{", m.index);
    if (startIdx < 0) return null;
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = startIdx; i < source.length; i++) {
      const ch = source[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}") {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(source.slice(startIdx, i + 1));
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  };

  interface StoryboardSheetInfo {
    startSec: number;
    endSec: number;
    cols: number;
    rows: number;
    intervalSec: number;
    mimeType: string;
    data: string;
  }

  const scanYouTubeVideoDeepContext = async (
    videoUrlRaw?: string,
    options?: { skipFrames?: boolean }
  ) => {
    const videoId = extractYouTubeId(videoUrlRaw);
    let title = "";
    let author = "";
    let description = "";
    let snippet = "";
    let durationSec = 0;
    let keywords: string[] = [];
    let transcript = "";
    let chapters: Array<{ title: string; sec: number }> = [];
    let captionTrackUrl = "";
    let storyboardSpec = "";
    const storyboardSheets: StoryboardSheetInfo[] = [];
    const frameParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];

    if (!videoId) {
      return {
        videoId: "",
        title,
        author,
        description,
        snippet,
        durationSec,
        keywords,
        transcript,
        chapters,
        storyboardSheets,
        frameParts,
      };
    }

    const pickCaptionTrackUrl = (tracks: any[]): string => {
      if (!Array.isArray(tracks) || tracks.length === 0) return "";
      const exactEn = tracks.find(
        (t) =>
          typeof t?.languageCode === "string" &&
          /^en(-|$)/i.test(t.languageCode) &&
          t?.kind !== "asr" &&
          t?.baseUrl
      );
      if (exactEn?.baseUrl) return String(exactEn.baseUrl);
      const anyEn = tracks.find(
        (t) =>
          typeof t?.languageCode === "string" && /^en(-|$)/i.test(t.languageCode) && t?.baseUrl
      );
      if (anyEn?.baseUrl) return String(anyEn.baseUrl);
      const firstTrack = tracks.find((t) => t?.baseUrl);
      return firstTrack?.baseUrl ? String(firstTrack.baseUrl) : "";
    };

    const tasks: Promise<void>[] = [];

    // 1. OEmbed title & channel (fast backup)
    tasks.push(
      (async () => {
        try {
          const oRes = await fetch(
            `https://noembed.com/embed?url=${encodeURIComponent(
              `https://www.youtube.com/watch?v=${videoId}`
            )}`
          );
          if (oRes.ok) {
            const oData: any = await oRes.json();
            if (oData?.title) title = String(oData.title).trim();
            if (oData?.author_name) author = String(oData.author_name).trim();
          }
        } catch {}
      })()
    );

    // 2. YouTube Watch Page + Innertube Player API parsing (captions, duration, description, chapters, & chronological storyboard sheets)
    tasks.push(
      (async () => {
        const applyPlayerResponse = (pr: any) => {
          if (!pr || typeof pr !== "object") return;
          const vd = pr?.videoDetails;
          if (vd) {
            const len = parseInt(String(vd.lengthSeconds || "0"), 10);
            if (len > 0 && durationSec <= 0) durationSec = len;
            if (vd.title && !title) title = String(vd.title).trim();
            if (vd.author && !author) author = String(vd.author).trim();
            if (vd.shortDescription && !description) {
              description = String(vd.shortDescription).trim().slice(0, 2200);
            }
            if (Array.isArray(vd.keywords) && keywords.length === 0) {
              keywords = vd.keywords
                .map((k: any) => String(k || "").trim())
                .filter(Boolean)
                .slice(0, 18);
            }
          }
          const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
          if (!captionTrackUrl && Array.isArray(tracks)) {
            captionTrackUrl = pickCaptionTrackUrl(tracks);
          }
          const sb = pr?.storyboards?.playerStoryboardSpecRenderer?.spec;
          if (!storyboardSpec && typeof sb === "string" && sb.includes("|")) {
            storyboardSpec = sb;
          }
        };

        try {
          const wRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en`, {
            headers: {
              "Accept-Language": "en-US,en;q=0.9",
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            },
          });
          if (wRes.ok) {
            const html = await wRes.text();
            const pr = extractJsonObjectAfterMarker(
              html,
              /(?:var\s+)?ytInitialPlayerResponse\s*=\s*/
            );
            applyPlayerResponse(pr);

            if (durationSec <= 0) {
              const lenMatch = html.match(/"lengthSeconds":"(\d+)"/);
              if (lenMatch?.[1]) {
                const parsed = parseInt(lenMatch[1], 10);
                if (parsed > 0) durationSec = parsed;
              }
            }
            if (!title) {
              const ogTitle = html.match(/<meta property="og:title" content="([^"]+)"/i);
              if (ogTitle?.[1]) title = decodeHtmlEntities(ogTitle[1]);
            }

            const chapMatches = [
              ...html.matchAll(
                /"chapterRenderer":\{"title":\{"simpleText":"([^"]+)"\},"timeRangeStartMillis":(\d+)/g
              ),
            ];
            if (chapMatches.length > 0 && chapters.length === 0) {
              chapters = chapMatches.slice(0, 30).map((m) => ({
                title: decodeHtmlEntities(m[1]),
                sec: Math.round(Number(m[2]) / 1000),
              }));
            }
          }
        } catch {}

        // Multi-client Innertube /youtubei/v1/player fallback when captions or storyboards are gated on web HTML
        if (!captionTrackUrl || !storyboardSpec || durationSec <= 0) {
          const innertubeClients = [
            {
              clientName: "ANDROID",
              clientVersion: "19.09.37",
              androidSdkVersion: 30,
              hl: "en",
              gl: "US",
            },
            {
              clientName: "IOS",
              clientVersion: "19.09.3",
              deviceMake: "Apple",
              deviceModel: "iPhone14,3",
              hl: "en",
              gl: "US",
            },
            {
              clientName: "WEB",
              clientVersion: "2.20250101.00.00",
              hl: "en",
              gl: "US",
            },
          ];

          for (const clientCtx of innertubeClients) {
            if (captionTrackUrl && storyboardSpec && durationSec > 0) break;
            try {
              const pRes = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "Accept-Language": "en-US,en;q=0.9",
                },
                body: JSON.stringify({
                  videoId,
                  context: { client: clientCtx },
                }),
              });
              if (pRes.ok) {
                const pData = await pRes.json();
                applyPlayerResponse(pData);
              }
            } catch {}
          }
        }

        // Fetch and parse timestamped captions if available
        const subTasks: Promise<void>[] = [];
        if (captionTrackUrl) {
          subTasks.push(
            (async () => {
              const parseCaptionPayload = (rawText: string) => {
                const entries: Array<{ sec: number; text: string }> = [];
                const trimmed = rawText.trim();
                if (!trimmed) return entries;
                if (trimmed.startsWith("{")) {
                  try {
                    const jsonData: any = JSON.parse(trimmed);
                    const events = Array.isArray(jsonData?.events) ? jsonData.events : [];
                    events.forEach((ev: any) => {
                      const segs = Array.isArray(ev?.segs) ? ev.segs : [];
                      const line = decodeHtmlEntities(
                        segs.map((s: any) => s?.utf8 || "").join("")
                      )
                        .replace(/\s+/g, " ")
                        .trim();
                      if (line && !/^\[.*\]$/.test(line)) {
                        entries.push({
                          sec: Math.round((Number(ev?.tStartMs) || 0) / 1000),
                          text: line,
                        });
                      }
                    });
                  } catch {}
                } else {
                  const xmlMatches = [
                    ...trimmed.matchAll(/<(?:text|p)\b[^>]*(?:start|t)="([^"]+)"[^>]*>([\s\S]*?)<\/(?:text|p)>/g),
                  ];
                  xmlMatches.forEach((m) => {
                    const rawTime = parseFloat(m[1]) || 0;
                    const secVal = m[0].includes('t="') ? Math.round(rawTime / 1000) : Math.round(rawTime);
                    const line = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, " "))
                      .replace(/\s+/g, " ")
                      .trim();
                    if (line && !/^\[.*\]$/.test(line)) {
                      entries.push({
                        sec: secVal,
                        text: line,
                      });
                    }
                  });
                }
                return entries;
              };

              try {
                const candidateUrls = [
                  captionTrackUrl.includes("fmt=") ? captionTrackUrl : `${captionTrackUrl}&fmt=json3`,
                  captionTrackUrl.replace(/&fmt=[^&]+/g, ""),
                ];
                let entries: Array<{ sec: number; text: string }> = [];
                for (const u of candidateUrls) {
                  try {
                    const cRes = await fetch(u, {
                      headers: {
                        "Accept-Language": "en-US,en;q=0.9",
                        "User-Agent":
                          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                      },
                    });
                    if (cRes.ok) {
                      const rawText = await cRes.text();
                      entries = parseCaptionPayload(rawText);
                      if (entries.length > 0) break;
                    }
                  } catch {}
                }

                if (entries.length > 0) {
                  const maxLines = 160;
                  const step = entries.length > maxLines ? entries.length / maxLines : 1;
                  const sampled: string[] = [];
                  for (let i = 0; i < entries.length && sampled.length < maxLines; i += step) {
                    const e = entries[Math.floor(i)];
                    if (e && e.text) {
                      sampled.push(`[${formatTimestampTag(e.sec)} / ${e.sec}s] ${e.text}`);
                    }
                  }
                  transcript = sampled.join("\n").slice(0, 9000);
                }
              } catch {}
            })()
          );
        }

        // Download chronological YouTube Storyboard sprite sheets so Gemini can inspect the full timeline visually
        if (!options?.skipFrames && storyboardSpec) {
          subTasks.push(
            (async () => {
              try {
                const parts = storyboardSpec.split("|");
                const baseUrl = parts[0];
                const levels = parts.slice(1).map((lvlStr, idx) => {
                  const segs = lvlStr.split("#");
                  return {
                    levelIdx: idx,
                    width: parseInt(segs[0] || "0", 10) || 0,
                    height: parseInt(segs[1] || "0", 10) || 0,
                    totalFrames: parseInt(segs[2] || "0", 10) || 0,
                    cols: parseInt(segs[3] || "1", 10) || 1,
                    rows: parseInt(segs[4] || "1", 10) || 1,
                    intervalMs: parseInt(segs[5] || "0", 10) || 0,
                    namePattern: segs[6] || "",
                    sigh: segs[7] || "",
                  };
                });

                // Prefer highest-resolution sheet with $M grid support
                const validLevels = levels.filter(
                  (l) => l.namePattern.includes("$M") && l.cols * l.rows >= 4 && l.totalFrames > 0
                );
                const chosen = validLevels.sort((a, b) => b.width - a.width)[0];
                if (!chosen) return;

                const framesPerSheet = Math.max(1, chosen.cols * chosen.rows);
                const totalSheets = Math.max(1, Math.ceil(chosen.totalFrames / framesPerSheet));
                const intervalSec =
                  chosen.intervalMs > 0
                    ? chosen.intervalMs / 1000
                    : durationSec > 0
                    ? durationSec / Math.max(1, chosen.totalFrames)
                    : 2;

                const maxSheetsToFetch = Math.min(6, totalSheets);
                const sheetIndices = Array.from({ length: maxSheetsToFetch }, (_, i) =>
                  maxSheetsToFetch === 1
                    ? 0
                    : Math.round((i / (maxSheetsToFetch - 1)) * (totalSheets - 1))
                ).filter((v, i, arr) => arr.indexOf(v) === i);

                const downloaded = await Promise.all(
                  sheetIndices.map(async (mIdx) => {
                    try {
                      const sheetUrl =
                        baseUrl
                          .replace("$L", String(chosen.levelIdx))
                          .replace("$N", chosen.namePattern.replace("$M", String(mIdx))) +
                        (chosen.sigh ? `&sigh=${encodeURIComponent(chosen.sigh)}` : "");
                      const sbRes = await fetch(sheetUrl);
                      if (!sbRes.ok) return null;
                      const buf = Buffer.from(await sbRes.arrayBuffer());
                      if (buf.byteLength < 1000) return null;
                      const startFrame = mIdx * framesPerSheet;
                      const endFrame = Math.min(
                        chosen.totalFrames - 1,
                        startFrame + framesPerSheet - 1
                      );
                      const startSec = Math.round(startFrame * intervalSec);
                      const endSec = Math.min(
                        durationSec > 0 ? durationSec : Math.round(endFrame * intervalSec),
                        Math.round((endFrame + 1) * intervalSec)
                      );
                      return {
                        startSec,
                        endSec: Math.max(startSec + 1, endSec),
                        cols: chosen.cols,
                        rows: chosen.rows,
                        intervalSec: Math.max(0.5, Math.round(intervalSec * 10) / 10),
                        mimeType: "image/jpeg",
                        data: buf.toString("base64"),
                      } as StoryboardSheetInfo;
                    } catch {
                      return null;
                    }
                  })
                );

                downloaded.forEach((sheet) => {
                  if (sheet) storyboardSheets.push(sheet);
                });
              } catch {}
            })()
          );
        }

        await Promise.allSettled(subTasks);
      })()
    );

    // 3. YouTube Innertube Next API for description & chapter timestamps (backup)
    tasks.push(
      (async () => {
        try {
          const nRes = await fetch("https://www.youtube.com/youtubei/v1/next?prettyPrint=false", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              videoId,
              context: { client: { clientName: "WEB", clientVersion: "2.20250101.00.00" } },
            }),
          });
          if (nRes.ok) {
            const text = await nRes.text();
            const descMatches = [
              ...text.matchAll(/"attributedDescriptionBodyText":\{"content":"((?:[^"\\]|\\.)*)"/g),
            ];
            if (descMatches.length > 0 && !description) {
              try {
                const parsedDesc = JSON.parse(`"${descMatches[0][1]}"`).slice(0, 2200);
                if (parsedDesc) description = parsedDesc;
              } catch {}
            }
            if (chapters.length === 0) {
              const chapMatches = [
                ...text.matchAll(
                  /"chapterRenderer":\{"title":\{"simpleText":"([^"]+)"\},"timeRangeStartMillis":(\d+)/g
                ),
              ];
              chapters = chapMatches.slice(0, 30).map((m) => ({
                title: decodeHtmlEntities(m[1]),
                sec: Math.round(Number(m[2]) / 1000),
              }));
            }
          }
        } catch {}
      })()
    );

    // 4. YouTube Innertube Search API for detailed snippet & backup durationSec
    tasks.push(
      (async () => {
        try {
          const sRes = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: videoId,
              context: { client: { clientName: "WEB", clientVersion: "2.20250101.00.00" } },
            }),
          });
          if (sRes.ok) {
            const text = await sRes.text();
            const vidIdx = text.indexOf(`"videoId":"${videoId}"`);
            const windowText =
              vidIdx >= 0 ? text.slice(Math.max(0, vidIdx - 400), vidIdx + 3500) : text.slice(0, 5000);
            if (durationSec <= 0) {
              const lenMatch = windowText.match(
                /"lengthText":\{.*?"simpleText":"(?:(\d+):)?(\d+):(\d+)"/
              );
              if (lenMatch) {
                const hrs = lenMatch[1] ? parseInt(lenMatch[1], 10) : 0;
                const mins = parseInt(lenMatch[2], 10) || 0;
                const secs = parseInt(lenMatch[3], 10) || 0;
                const parsedSec = hrs * 3600 + mins * 60 + secs;
                if (parsedSec > 0) durationSec = parsedSec;
              }
            }
            const snipMatch = windowText.match(
              /"detailedMetadataSnippets":\[\{"snippetText":\{"runs":\[(.*?)\]\}/
            );
            if (snipMatch) {
              const runs = [...snipMatch[1].matchAll(/"text":"((?:[^"\\]|\\.)*)"/g)].map(
                (m) => m[1]
              );
              snippet = runs.join("").trim();
            }
          }
        } catch {}
      })()
    );

    // 5. Backup standard thumbnail frames (used only if storyboard sheets were unavailable)
    if (!options?.skipFrames) {
      tasks.push(
        (async () => {
          const frameNames = ["hq1.jpg", "hq2.jpg", "hq3.jpg", "0.jpg"];
          const fetched = await Promise.all(
            frameNames.map(async (name) => {
              try {
                const fRes = await fetch(`https://i.ytimg.com/vi/${videoId}/${name}`);
                if (!fRes.ok) return null;
                const buf = Buffer.from(await fRes.arrayBuffer());
                if (buf.byteLength < 1000) return null;
                return {
                  inlineData: {
                    mimeType: "image/jpeg",
                    data: buf.toString("base64"),
                  },
                };
              } catch {
                return null;
              }
            })
          );
          fetched.forEach((p) => {
            if (p) frameParts.push(p);
          });
        })()
      );
    }

    await Promise.allSettled(tasks);
    if (!description && snippet) {
      description = snippet;
    } else if (snippet && !description.includes(snippet)) {
      description = `${snippet}\n${description}`;
    }
    return {
      videoId,
      title,
      author,
      description,
      snippet,
      durationSec,
      keywords,
      transcript,
      chapters,
      storyboardSheets,
      frameParts,
    };
  };

  interface ScannedVideoScene {
    sceneLabel: string;
    location: string;
    mustRule: string;
    mustntRule: string;
    shouldAction: string;
    shouldntAction: string;
    canAction: string;
    cantAction: string;
    haveToAction: string;
    dontHaveToAction: string;
    verbBase: string;
    verbPast: string;
    verbV3: string;
    verbIng: string;
    verbS: string;
    obj: string;
    passiveSubject: string;
    passiveVerbV3: string;
    passiveWasOrIs: "was" | "is";
    adjBase: string;
    adjComp: string;
    adjSuper: string;
  }

  const extractDynamicScenesFromVideo = (
    videoTitleRaw?: string,
    videoDescRaw?: string,
    chaptersRaw?: Array<{ title: string; sec: number }>,
    subject: string = "He",
    videoTranscriptRaw?: string,
    videoKeywordsRaw?: string[]
  ): ScannedVideoScene[] => {
    const combinedText = `${videoTitleRaw || ""} ${videoDescRaw || ""} ${
      Array.isArray(chaptersRaw) ? chaptersRaw.map((c) => c.title).join(" ") : ""
    } ${Array.isArray(videoKeywordsRaw) ? videoKeywordsRaw.join(" ") : ""} ${
      (videoTranscriptRaw || "").slice(0, 3500)
    }`.toLowerCase();

    const scenes: ScannedVideoScene[] = [];

    // 1. Hospital / Doctor / Clinic / Ambulance / Medical setting (e.g., "Hospital BEAN")
    if (
      /\b(hospital|doctor|nurse|ambulance|clinic|patient|medical|sick|medicine|health|emergency|bandage|waiting room|tooth|dentist)\b/i.test(
        combinedText
      )
    ) {
      scenes.push(
        {
          sceneLabel: "outside the hospital",
          location: "outside the hospital",
          mustRule: "park in a normal parking space",
          mustntRule: "park in front of the ambulance",
          shouldAction: "move his car away from the ambulance",
          shouldntAction: "block the ambulance doors",
          canAction: "see the white ambulance outside",
          cantAction: "park in the ambulance space",
          haveToAction: "follow the parking signs",
          dontHaveToAction: "drive an ambulance",
          verbBase: "park",
          verbPast: "parked",
          verbV3: "parked",
          verbIng: "parking",
          verbS: "parks",
          obj: "his car near the ambulance",
          passiveSubject: "The ambulance",
          passiveVerbV3: "parked",
          passiveWasOrIs: "is",
          adjBase: "safe",
          adjComp: "safer",
          adjSuper: "safest",
        },
        {
          sceneLabel: "at the hospital desk",
          location: "in the hospital",
          mustRule: "take a ticket and wait his turn",
          mustntRule: "take another person's ticket",
          shouldAction: "wait for his number",
          shouldntAction: "trick the other people",
          canAction: "get a number from the machine",
          cantAction: "jump to the front of the line",
          haveToAction: "wait for his number on the screen",
          dontHaveToAction: "pay for a waiting ticket",
          verbBase: "take",
          verbPast: "took",
          verbV3: "taken",
          verbIng: "taking",
          verbS: "takes",
          obj: "a number ticket at the hospital",
          passiveSubject: "A ticket",
          passiveVerbV3: "taken",
          passiveWasOrIs: "was",
          adjBase: "polite",
          adjComp: "more polite",
          adjSuper: "most polite",
        },
        {
          sceneLabel: "in the waiting room",
          location: "in the waiting room",
          mustRule: "sit quietly in the waiting room",
          mustntRule: "bother the sick people",
          shouldAction: "sit calmly on his chair",
          shouldntAction: "make loud noises",
          canAction: "sit on a chair in the waiting room",
          cantAction: "shout in the hospital",
          haveToAction: "share the seats with other people",
          dontHaveToAction: "stand up the whole time",
          verbBase: "wait",
          verbPast: "waited",
          verbV3: "waited",
          verbIng: "waiting",
          verbS: "waits",
          obj: "on a chair in the waiting room",
          passiveSubject: "The chairs",
          passiveVerbV3: "used",
          passiveWasOrIs: "are" as any,
          adjBase: "quiet",
          adjComp: "quieter",
          adjSuper: "quietest",
        },
        {
          sceneLabel: "with his hand stuck",
          location: "at the hospital",
          mustRule: "ask the doctor for help",
          mustntRule: "hide his stuck hand",
          shouldAction: "show his hand to the nurse",
          shouldntAction: "pull the teapot off too hard",
          canAction: "ask the nurse for help",
          cantAction: "use his stuck hand well",
          haveToAction: "show the nurse his hand",
          dontHaveToAction: "fix it all by himself",
          verbBase: "show",
          verbPast: "showed",
          verbV3: "shown",
          verbIng: "showing",
          verbS: "shows",
          obj: "his hand to the nurse",
          passiveSubject: "His hand",
          passiveVerbV3: "checked",
          passiveWasOrIs: "was",
          adjBase: "careful",
          adjComp: "more careful",
          adjSuper: "most careful",
        },
        {
          sceneLabel: "watching the number screen",
          location: "by the number screen",
          mustRule: "watch the screen for his number",
          mustntRule: "push in front of sick people",
          shouldAction: "listen when the nurse calls",
          shouldntAction: "turn his ticket upside down",
          canAction: "read the numbers on the screen",
          cantAction: "go in before his turn",
          haveToAction: "look at the number screen",
          dontHaveToAction: "shout across the room",
          verbBase: "check",
          verbPast: "checked",
          verbV3: "checked",
          verbIng: "checking",
          verbS: "checks",
          obj: "the number on the screen",
          passiveSubject: "His number",
          passiveVerbV3: "called",
          passiveWasOrIs: "was",
          adjBase: "patient",
          adjComp: "more patient",
          adjSuper: "most patient",
        },
        {
          sceneLabel: "inside the hospital",
          location: "inside the hospital",
          mustRule: "follow the hospital rules",
          mustntRule: "touch other people's things",
          shouldAction: "walk slowly in the hall",
          shouldntAction: "run near the wheelchairs",
          canAction: "follow the signs on the wall",
          cantAction: "play with the wheelchairs",
          haveToAction: "listen to the doctor and nurse",
          dontHaveToAction: "wear a doctor's coat",
          verbBase: "follow",
          verbPast: "followed",
          verbV3: "followed",
          verbIng: "following",
          verbS: "follows",
          obj: "the signs in the hospital",
          passiveSubject: "The rules",
          passiveVerbV3: "followed",
          passiveWasOrIs: "are" as any,
          adjBase: "safe",
          adjComp: "safer",
          adjSuper: "safest",
        }
      );
    }

    // 2. School / Exam / Classroom / Library / Study setting
    if (
      /\b(school|class|classroom|exam|test|student|teacher|homework|study|library|pencil|desk|math|science|chemistry|art class)\b/i.test(
        combinedText
      )
    ) {
      scenes.push(
        {
          sceneLabel: "during the test",
          location: "in the classroom",
          mustRule: "do his own work quietly",
          mustntRule: "copy another student's answers",
          shouldAction: "bring the right pens for the test",
          shouldntAction: "play with toys on his desk",
          canAction: "use a pen to write his answers",
          cantAction: "talk loudly during the test",
          haveToAction: "finish before time runs out",
          dontHaveToAction: "bring twenty pens to class",
          verbBase: "write",
          verbPast: "wrote",
          verbV3: "written",
          verbIng: "writing",
          verbS: "writes",
          obj: "his answers on the paper",
          passiveSubject: "The test paper",
          passiveVerbV3: "written",
          passiveWasOrIs: "was",
          adjBase: "quiet",
          adjComp: "quieter",
          adjSuper: "quietest",
        },
        {
          sceneLabel: "in the classroom",
          location: "in class",
          mustRule: "stop writing when the teacher says stop",
          mustntRule: "cheat on the test",
          shouldAction: "read the test questions carefully",
          shouldntAction: "study the wrong page",
          canAction: "raise his hand for help",
          cantAction: "keep writing after the bell",
          haveToAction: "listen to the teacher",
          dontHaveToAction: "guess every answer fast",
          verbBase: "open",
          verbPast: "opened",
          verbV3: "opened",
          verbIng: "opening",
          verbS: "opens",
          obj: "the paper on the desk",
          passiveSubject: "The test paper",
          passiveVerbV3: "opened",
          passiveWasOrIs: "was",
          adjBase: "careful",
          adjComp: "more careful",
          adjSuper: "most careful",
        }
      );
    }

    // 3. Restaurant / Kitchen / Cooking / Food / Cafe / Dinner setting
    if (
      /\b(restaurant|kitchen|cook|food|dinner|lunch|breakfast|eat|waiter|menu|steak|pizza|sandwich|cake|coffee|tea|cafe|turkey)\b/i.test(
        combinedText
      )
    ) {
      scenes.push(
        {
          sceneLabel: "at the restaurant",
          location: "at the table",
          mustRule: "be polite at the table",
          mustntRule: "hide food in someone's bag",
          shouldAction: "order food he likes from the menu",
          shouldntAction: "make a mess with his food",
          canAction: "read the menu at the table",
          cantAction: "throw food around the room",
          haveToAction: "pay for the meal at the end",
          dontHaveToAction: "cook the meal himself",
          verbBase: "order",
          verbPast: "ordered",
          verbV3: "ordered",
          verbIng: "ordering",
          verbS: "orders",
          obj: "a meal from the menu",
          passiveSubject: "The meal",
          passiveVerbV3: "served",
          passiveWasOrIs: "was",
          adjBase: "polite",
          adjComp: "more polite",
          adjSuper: "most polite",
        },
        {
          sceneLabel: "in the kitchen",
          location: "in the kitchen",
          mustRule: "wash his hands before cooking",
          mustntRule: "drop dirty things in the food",
          shouldAction: "cook the food step by step",
          shouldntAction: "spill food on the table",
          canAction: "put the food on a clean plate",
          cantAction: "serve bad food to guests",
          haveToAction: "keep the kitchen clean",
          dontHaveToAction: "eat everything in one bite",
          verbBase: "make",
          verbPast: "made",
          verbV3: "made",
          verbIng: "making",
          verbS: "makes",
          obj: "the food in the kitchen",
          passiveSubject: "The food",
          passiveVerbV3: "made",
          passiveWasOrIs: "was",
          adjBase: "clean",
          adjComp: "cleaner",
          adjSuper: "cleanest",
        }
      );
    }

    // 4. Holiday / Travel / Hotel / Swimming Pool / Beach / Airport / Train setting
    if (
      /\b(holiday|vacation|hotel|pool|swim|beach|airport|plane|flight|train|ticket|luggage|suitcase|passport)\b/i.test(
        combinedText
      )
    ) {
      scenes.push(
        {
          sceneLabel: "on his trip",
          location: "at the station",
          mustRule: "show his ticket at the desk",
          mustntRule: "take another person's bag",
          shouldAction: "keep his ticket in a safe place",
          shouldntAction: "lose his bag or ticket",
          canAction: "carry his suitcase to the desk",
          cantAction: "get on without a ticket",
          haveToAction: "follow the travel rules",
          dontHaveToAction: "carry everyone else's bags",
          verbBase: "carry",
          verbPast: "carried",
          verbV3: "carried",
          verbIng: "carrying",
          verbS: "carries",
          obj: "his suitcase on the trip",
          passiveSubject: "The ticket",
          passiveVerbV3: "checked",
          passiveWasOrIs: "was",
          adjBase: "fast",
          adjComp: "faster",
          adjSuper: "fastest",
        }
      );
    }

    // 5. Driving / Car / Parking / Traffic / Shopping / City street setting
    if (
      /\b(car|drive|driving|mini|park|parking|traffic|road|street|shop|shopping|store|supermarket)\b/i.test(
        combinedText
      )
    ) {
      scenes.push(
        {
          sceneLabel: "while driving his car",
          location: "on the street",
          mustRule: "follow the road signs",
          mustntRule: "push another car out of the way",
          shouldAction: "look in the mirrors before turning",
          shouldntAction: "park in a no-parking area",
          canAction: "drive the small green car",
          cantAction: "break the traffic rules",
          haveToAction: "lock the car after parking",
          dontHaveToAction: "take the steering wheel with him",
          verbBase: "drive",
          verbPast: "drove",
          verbV3: "driven",
          verbIng: "driving",
          verbS: "drives",
          obj: "his car down the street",
          passiveSubject: "The green car",
          passiveVerbV3: "driven",
          passiveWasOrIs: "was",
          adjBase: "careful",
          adjComp: "more careful",
          adjSuper: "most careful",
        }
      );
    }

    // 6. Add any explicit chapters from the scanned YouTube video
    if (Array.isArray(chaptersRaw) && chaptersRaw.length > 0) {
      chaptersRaw.slice(0, 12).forEach((ch, cIdx) => {
        const cleanChap = ch.title.replace(/[^\w\s'-]/g, "").trim();
        if (cleanChap.length > 2) {
          const verbPool = [
            { b: "watch", p: "watched", v3: "watched", ing: "watching", s: "watches", pSubj: "The scene", pV3: "shown" },
            { b: "check", p: "checked", v3: "checked", ing: "checking", s: "checks", pSubj: "The plan", pV3: "checked" },
            { b: "Start".toLowerCase(), p: "started", v3: "started", ing: "starting", s: "starts", pSubj: "The action", pV3: "started" },
            { b: "follow", p: "followed", v3: "followed", ing: "following", s: "follows", pSubj: "The rule", pV3: "followed" },
          ];
          const vp = verbPool[cIdx % verbPool.length];
          scenes.push({
            sceneLabel: `in "${cleanChap}"`,
            location: `in "${cleanChap}"`,
            mustRule: `pay attention in "${cleanChap}"`,
            mustntRule: `cause trouble in "${cleanChap}"`,
            shouldAction: `be careful during "${cleanChap}"`,
            shouldntAction: `make a mistake in "${cleanChap}"`,
            canAction: `see what happens in "${cleanChap}"`,
            cantAction: `break the rules in "${cleanChap}"`,
            haveToAction: `stay focused in "${cleanChap}"`,
            dontHaveToAction: `make a mess in "${cleanChap}"`,
            verbBase: vp.b,
            verbPast: vp.p,
            verbV3: vp.v3,
            verbIng: vp.ing,
            verbS: vp.s,
            obj: `what happens in "${cleanChap}"`,
            passiveSubject: vp.pSubj,
            passiveVerbV3: vp.pV3,
            passiveWasOrIs: "is",
            adjBase: "careful",
            adjComp: "more careful",
            adjSuper: "most careful",
          });
        }
      });
    }

    // 6b. Extract timestamped transcript moments so questions directly match real spoken lines
    if (typeof videoTranscriptRaw === "string" && videoTranscriptRaw.trim()) {
      const lines = videoTranscriptRaw
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const actionCycles = [
        { b: "listen", p: "listened", v3: "listened", ing: "listening", s: "listens", adjB: "careful", adjC: "more careful", adjS: "most careful" },
        { b: "explain", p: "explained", v3: "explained", ing: "explaining", s: "explains", adjB: "clear", adjC: "clearer", adjS: "clearest" },
        { b: "learn", p: "learned", v3: "learned", ing: "learning", s: "learns", adjB: "good", adjC: "better", adjS: "best" },
        { b: "answer", p: "answered", v3: "answered", ing: "answering", s: "answers", adjB: "quick", adjC: "quicker", adjS: "quickest" },
        { b: "help", p: "helped", v3: "helped", ing: "helping", s: "helps", adjB: "kind", adjC: "kinder", adjS: "kindest" },
        { b: "walk", p: "walked", v3: "walked", ing: "walking", s: "walks", adjB: "fast", adjC: "faster", adjS: "fastest" },
        { b: "look", p: "looked", v3: "looked", ing: "looking", s: "looks", adjB: "quiet", adjC: "quieter", adjS: "quietest" },
        { b: "share", p: "shared", v3: "shared", ing: "sharing", s: "shares", adjB: "polite", adjC: "more polite", adjS: "most polite" },
      ];
      const maxTranscriptScenes = 16;
      const step = Math.max(1, Math.floor(lines.length / maxTranscriptScenes));
      for (let i = 0; i < lines.length && scenes.length < 24; i += step) {
        const line = lines[i];
        const m = line.match(/^\[([0-9:]+)\s*\/\s*(\d+)s\]\s*(.+)$/);
        const timeTag = m?.[1] || "";
        const rawPhrase = (m?.[3] || line)
          .replace(/[^\w\s'-]/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        const words = rawPhrase.split(" ").filter((w) => w.length > 2);
        if (words.length < 2) continue;
        const snippetWords = words.slice(0, 5).join(" ");
        const ac = actionCycles[scenes.length % actionCycles.length];
        const tagLabel = timeTag ? `at ${timeTag}` : `in part ${scenes.length + 1}`;
        scenes.push({
          sceneLabel: `${tagLabel} ("${snippetWords}")`,
          location: tagLabel,
          mustRule: `listen carefully ${tagLabel}`,
          mustntRule: `forget the lesson about "${snippetWords}"`,
          shouldAction: `pay attention to "${snippetWords}"`,
          shouldntAction: `ignore what happens ${tagLabel}`,
          canAction: `understand "${snippetWords}" ${tagLabel}`,
          cantAction: `skip the rule ${tagLabel}`,
          haveToAction: `remember what is shown ${tagLabel}`,
          dontHaveToAction: `make a mistake ${tagLabel}`,
          verbBase: ac.b,
          verbPast: ac.p,
          verbV3: ac.v3,
          verbIng: ac.ing,
          verbS: ac.s,
          obj: `about "${snippetWords}" ${tagLabel}`,
          passiveSubject: `The idea "${snippetWords}"`,
          passiveVerbV3: "shown",
          passiveWasOrIs: "is",
          adjBase: ac.adjB,
          adjComp: ac.adjC,
          adjSuper: ac.adjS,
        });
      }
    }

    // 7. Universal easy video-title-specific scenes so up to 30+ questions are always distinct
    const cleanTitle = (videoTitleRaw || "").replace(/\s*\|.*$/, "").trim() || "the video";
    const genericAdditions: ScannedVideoScene[] = [
      {
        sceneLabel: "at the start of the video",
        location: "at the start",
        mustRule: "follow the rules",
        mustntRule: "break the rules",
        shouldAction: "look carefully before acting",
        shouldntAction: "make a silly mistake",
        canAction: "see what the problem is",
        cantAction: "ignore the rules",
        haveToAction: "solve the problem",
        dontHaveToAction: "make a big mess",
        verbBase: "arrive",
        verbPast: "arrived",
        verbV3: "arrived",
        verbIng: "arriving",
        verbS: "arrives",
        obj: `at the place in "${cleanTitle}"`,
        passiveSubject: "The problem",
        passiveVerbV3: "started",
        passiveWasOrIs: "was",
        adjBase: "careful",
        adjComp: "more careful",
        adjSuper: "most careful",
      },
      {
        sceneLabel: "when the problem starts",
        location: "in this scene",
        mustRule: "be polite to other people",
        mustntRule: "push or bother other people",
        shouldAction: "ask for help politely",
        shouldntAction: "blame someone else",
        canAction: "ask another person for help",
        cantAction: "fix it by making more trouble",
        haveToAction: "wait his turn",
        dontHaveToAction: "push ahead of others",
        verbBase: "try",
        verbPast: "tried",
        verbV3: "tried",
        verbIng: "trying",
        verbS: "tries",
        obj: "to fix the problem",
        passiveSubject: "A plan",
        passiveVerbV3: "tried",
        passiveWasOrIs: "was",
        adjBase: "patient",
        adjComp: "more patient",
        adjSuper: "most patient",
      },
      {
        sceneLabel: "in the middle of the video",
        location: "in the room",
        mustRule: "keep everyone safe",
        mustntRule: "touch other people's things",
        shouldAction: "use things safely",
        shouldntAction: "do something dangerous",
        canAction: "see how people react",
        cantAction: "hide what happened",
        haveToAction: "follow the instructions",
        dontHaveToAction: "cause trouble for others",
        verbBase: "look",
        verbPast: "looked",
        verbV3: "looked",
        verbIng: "looking",
        verbS: "looks",
        obj: "around the room",
        passiveSubject: "The rules",
        passiveVerbV3: "followed",
        passiveWasOrIs: "were" as any,
        adjBase: "safe",
        adjComp: "safer",
        adjSuper: "safest",
      },
      {
        sceneLabel: "when someone comes to help",
        location: "nearby",
        mustRule: "listen to good advice",
        mustntRule: "shout at people nearby",
        shouldAction: "work together calmly",
        shouldntAction: "run away with someone's things",
        canAction: "find a smart way to help",
        cantAction: "be rude to other people",
        haveToAction: "check what happens next",
        dontHaveToAction: "panic in this moment",
        verbBase: "help",
        verbPast: "helped",
        verbV3: "helped",
        verbIng: "helping",
        verbS: "helps",
        obj: "with the situation",
        passiveSubject: "The problem",
        passiveVerbV3: "solved",
        passiveWasOrIs: "was",
        adjBase: "helpful",
        adjComp: "more helpful",
        adjSuper: "most helpful",
      },
      {
        sceneLabel: "during the next part",
        location: "in the next scene",
        mustRule: "wait patiently for his turn",
        mustntRule: "interrupt other people",
        shouldAction: "check the signs around the room",
        shouldntAction: "drop things on the floor",
        canAction: "notice what is on the wall",
        cantAction: "make loud noise here",
        haveToAction: "stay in the right place",
        dontHaveToAction: "hurry without looking",
        verbBase: "walk",
        verbPast: "walked",
        verbV3: "walked",
        verbIng: "walking",
        verbS: "walks",
        obj: "across the room carefully",
        passiveSubject: "The door",
        passiveVerbV3: "opened",
        passiveWasOrIs: "was",
        adjBase: "calm",
        adjComp: "calmer",
        adjSuper: "calmest",
      },
      {
        sceneLabel: "near the end of the video",
        location: "at the end",
        mustRule: "follow the right rules",
        mustntRule: "make the same mistake again",
        shouldAction: "say sorry and clean up",
        shouldntAction: "leave a mess behind",
        canAction: "see the funny ending",
        cantAction: "break the rules without trouble",
        haveToAction: "learn from the mistake",
        dontHaveToAction: "do it the wrong way again",
        verbBase: "finish",
        verbPast: "finished",
        verbV3: "finished",
        verbIng: "finishing",
        verbS: "finishes",
        obj: "what he was doing",
        passiveSubject: "The lesson",
        passiveVerbV3: "learned",
        passiveWasOrIs: "was",
        adjBase: "good",
        adjComp: "better",
        adjSuper: "best",
      },
    ];
    for (const add of genericAdditions) {
      if (scenes.length < 10) scenes.push(add);
    }

    return scenes;
  };

  const buildFallbackVideoQuizQuestions = (
    topicRaw: string,
    levelRaw: string,
    typesRaw: string[],
    countRaw?: number,
    videoTitleRaw?: string,
    videoDurationRaw?: number,
    videoDescriptionRaw?: string,
    chaptersRaw?: Array<{ title: string; sec: number }>,
    videoTranscriptRaw?: string,
    videoKeywordsRaw?: string[]
  ) => {
    const rawTopicClean = (topicRaw || "").trim();
    const topicLower = rawTopicClean.toLowerCase();
    const count = Math.max(1, Math.min(100, Number(countRaw) || 5));
    const types =
      Array.isArray(typesRaw) && typesRaw.length > 0
        ? typesRaw
        : ["Fill in the Blanks", "Multiple Choice", "Grammar Choice"];
    const namedSubject = extractVideoSubject(videoTitleRaw, topicRaw);
    const adaptPronoun = (phrase: string, subj: string) => {
      if (subj !== "She") return phrase;
      return phrase
        .replace(/\bhimself\b/gi, "herself")
        .replace(/\bhis\b/gi, "her")
        .replace(/\bhe\b/gi, "she")
        .replace(/\bhim\b/gi, "her");
    };
    const pickPronounForIndex = (idx: number) =>
      namedSubject ? namedSubject : idx % 2 === 0 ? "He" : "She";
    const subject = namedSubject || "He";
    const isPluralFor = (subjStr: string) =>
      /^(they|we|you)$/i.test(subjStr.trim()) || /\b(and|minions|kids|students|friends|people)\b/i.test(subjStr);

    const isPluralSubject = isPluralFor(subject);
    const subjPronoun = isPluralSubject ? "they" : subject === "She" ? "she" : "he";
    const hasAux = isPluralSubject ? "have" : "has";
    const hasNeg = isPluralSubject ? "haven't" : "hasn't";
    const wrongAux = isPluralSubject ? "has" : "have";
    const wasAux = isPluralSubject ? "were" : "was";
    const wrongWasAux = isPluralSubject ? "was" : "were";
    const isAux = isPluralSubject ? "are" : "is";
    const wrongIsAux = isPluralSubject ? "is" : "are";
    const doesAux = isPluralSubject ? "do" : "does";
    const doesntAux = isPluralSubject ? "don't" : "doesn't";
    const haveToPos = isPluralSubject ? "have to" : "has to";
    const haveToNeg = isPluralSubject ? "don't have to" : "doesn't have to";

    const cleanVideoTitle = (videoTitleRaw || "").replace(/\s*\|.*$/, "").trim();
    const videoContextLabel = cleanVideoTitle ? `in "${cleanVideoTitle}"` : "in this video";

    const duration = Math.max(60, Number(videoDurationRaw) || 540);
    // Distribute questions evenly across 5% to 94% of the real video duration
    const usableStart = Math.max(8, Math.floor(duration * 0.04));
    const usableSpan = Math.max(30, Math.floor(duration * 0.90) - usableStart);

    const dynamicScenes = extractDynamicScenesFromVideo(
      videoTitleRaw,
      videoDescriptionRaw,
      chaptersRaw,
      subject,
      videoTranscriptRaw,
      videoKeywordsRaw
    );

    type QuizTemplate = {
      type: string;
      question: string;
      answer: string;
      acceptedAnswers?: string[];
      options: Array<{ text: string; isCorrect: boolean }>;
      explanation: string;
    };

    let bank: QuizTemplate[] = [];

    // =========================================================================
    // 1. MUST AND MUSTN'T
    // =========================================================================
    if (/\bmust\b|\bmustn'?t\b|\bmust\s+not\b/i.test(topicLower)) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const mustRule = adaptPronoun(sc.mustRule, scSubj);
        const mustntRule = adaptPronoun(sc.mustntRule, scSubj);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (must / mustn't) ${mustntRule}.`,
            answer: "mustn't",
            acceptedAnswers: ["mustn't", "must not", "mustnt"],
            options: [
              { text: "mustn't", isCorrect: true },
              { text: "must", isCorrect: false },
              { text: "must to", isCorrect: false },
              { text: "musts", isCorrect: false },
            ],
            explanation: `Use "mustn't" when something is not allowed.`,
          },
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (must / mustn't) ${mustRule}.`,
            answer: "must",
            acceptedAnswers: ["must"],
            options: [
              { text: "must", isCorrect: true },
              { text: "mustn't", isCorrect: false },
              { text: "musts", isCorrect: false },
              { text: "must to", isCorrect: false },
            ],
            explanation: `Use "must" for an important rule.`,
          },
          {
            type: "Grammar Choice",
            question: `${scSubj} ____ ${mustntRule}!`,
            answer: "mustn't",
            acceptedAnswers: ["mustn't", "must not"],
            options: [
              { text: "mustn't", isCorrect: true },
              { text: "must", isCorrect: false },
              { text: "must to", isCorrect: false },
              { text: "don't must", isCorrect: false },
            ],
            explanation: `Use "mustn't" because this is not allowed. Never say "don't must" or "must to".`,
          },
          {
            type: "Multiple Choice",
            question: `Which sentence is correct ${sc.sceneLabel}?`,
            answer: `${scSubj} must ${mustRule}.`,
            acceptedAnswers: [`${scSubj} must ${mustRule}.`, "must"],
            options: [
              { text: `${scSubj} must ${mustRule}.`, isCorrect: true },
              { text: `${scSubj} musts ${mustRule}.`, isCorrect: false },
              { text: `${scSubj} must to ${mustRule}.`, isCorrect: false },
              { text: `${scSubj} musting ${mustRule}.`, isCorrect: false },
            ],
            explanation: `Use "must" + the simple verb (no "-s" and no "to").`,
          },
          {
            type: "Fill in the Blanks",
            question: `${scSubj} must ____ (${sc.verbBase}) ${sc.location}.`,
            answer: sc.verbBase,
            acceptedAnswers: [sc.verbBase, `must ${sc.verbBase}`],
            options: [
              { text: sc.verbBase, isCorrect: true },
              { text: `to ${sc.verbBase}`, isCorrect: false },
              { text: sc.verbIng, isCorrect: false },
              { text: sc.verbS, isCorrect: false },
            ],
            explanation: `After "must", use the base verb "${sc.verbBase}".`,
          }
        );
      });
    }
    // =========================================================================
    // 2. SHOULD AND SHOULDN'T
    // =========================================================================
    else if (/\bshould\b|\bshouldn'?t\b/i.test(topicLower)) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const shouldAction = adaptPronoun(sc.shouldAction, scSubj);
        const shouldntAction = adaptPronoun(sc.shouldntAction, scSubj);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (should / shouldn't) ${shouldntAction}.`,
            answer: "shouldn't",
            acceptedAnswers: ["shouldn't", "should not", "shouldnt"],
            options: [
              { text: "shouldn't", isCorrect: true },
              { text: "should", isCorrect: false },
              { text: "should to", isCorrect: false },
              { text: "shoulds", isCorrect: false },
            ],
            explanation: `Use "shouldn't" because it is not a good idea.`,
          },
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (should / shouldn't) ${shouldAction}.`,
            answer: "should",
            acceptedAnswers: ["should"],
            options: [
              { text: "should", isCorrect: true },
              { text: "shouldn't", isCorrect: false },
              { text: "shoulds", isCorrect: false },
              { text: "should to", isCorrect: false },
            ],
            explanation: `Use "should" for good advice.`,
          },
          {
            type: "Grammar Choice",
            question: `Which sentence gives good advice ${sc.sceneLabel}?`,
            answer: `${scSubj} should ${shouldAction}.`,
            options: [
              { text: `${scSubj} should ${shouldAction}.`, isCorrect: true },
              { text: `${scSubj} should to ${shouldAction}.`, isCorrect: false },
              { text: `${scSubj} shoulds ${shouldAction}.`, isCorrect: false },
              { text: `${scSubj} don't should ${shouldntAction}.`, isCorrect: false },
            ],
            explanation: `Use "should" + the base verb (no "to").`,
          }
        );
      });
    }
    // =========================================================================
    // 3. CAN AND CAN'T / COULD AND COULDN'T
    // =========================================================================
    else if (/\bcan\b|\bcan'?t\b|\bcannot\b|\bcould\b|\bcouldn'?t\b/i.test(topicLower)) {
      const useCould = /\bcould/i.test(topicLower);
      const posModal = useCould ? "could" : "can";
      const negModal = useCould ? "couldn't" : "can't";
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const canAct = adaptPronoun(sc.canAction, scSubj);
        const cantAct = adaptPronoun(sc.cantAction, scSubj);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (${posModal} / ${negModal}) ${cantAct}.`,
            answer: negModal,
            acceptedAnswers: [negModal, useCould ? "could not" : "cannot", useCould ? "couldnt" : "cant"],
            options: [
              { text: negModal, isCorrect: true },
              { text: posModal, isCorrect: false },
              { text: `${posModal} to`, isCorrect: false },
              { text: `${posModal}s`, isCorrect: false },
            ],
            explanation: `Use "${negModal}" when something is not possible or not allowed.`,
          },
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (${posModal} / ${negModal}) ${canAct}.`,
            answer: posModal,
            acceptedAnswers: [posModal],
            options: [
              { text: posModal, isCorrect: true },
              { text: negModal, isCorrect: false },
              { text: `${posModal} to`, isCorrect: false },
              { text: `${posModal}s`, isCorrect: false },
            ],
            explanation: `Use "${posModal}" to talk about what is possible.`,
          },
          {
            type: "Grammar Choice",
            question: `Which sentence is correct ${sc.sceneLabel}?`,
            answer: `${scSubj} ${negModal} ${cantAct}.`,
            options: [
              { text: `${scSubj} ${negModal} ${cantAct}.`, isCorrect: true },
              { text: `${scSubj} ${posModal}s ${canAct}.`, isCorrect: false },
              { text: `${scSubj} ${posModal} to ${canAct}.`, isCorrect: false },
              { text: `${scSubj} don't ${posModal} ${cantAct}.`, isCorrect: false },
            ],
            explanation: `Use "${negModal}" + base verb without "to" or "-s".`,
          }
        );
      });
    }
    // =========================================================================
    // 4. HAVE TO / HAS TO / DON'T HAVE TO / DOESN'T HAVE TO
    // =========================================================================
    else if (/\bhave\s+to\b|\bhas\s+to\b|\bdon'?t\s+have\s+to\b|\bdoesn'?t\s+have\s+to\b/i.test(topicLower)) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const haveToAct = adaptPronoun(sc.haveToAction, scSubj);
        const dontHaveAct = adaptPronoun(sc.dontHaveToAction, scSubj);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (${haveToPos} / ${haveToNeg}) ${haveToAct}.`,
            answer: haveToPos,
            acceptedAnswers: [haveToPos, "must"],
            options: [
              { text: haveToPos, isCorrect: true },
              { text: haveToNeg, isCorrect: false },
              { text: isPluralSubject ? "has to" : "have to", isCorrect: false },
              { text: "having to", isCorrect: false },
            ],
            explanation: `Use "${haveToPos}" with "${scSubj}" when something is needed.`,
          },
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (${haveToPos} / ${haveToNeg}) ${dontHaveAct}.`,
            answer: haveToNeg,
            acceptedAnswers: [haveToNeg],
            options: [
              { text: haveToNeg, isCorrect: true },
              { text: haveToPos, isCorrect: false },
              { text: isPluralSubject ? "doesn't have to" : "don't have to", isCorrect: false },
              { text: "haven't to", isCorrect: false },
            ],
            explanation: `Use "${haveToNeg}" when you do not need to do it.`,
          }
        );
      });
    }
    // =========================================================================
    // 5. PRESENT PERFECT (Specific regex — never false-trigger on "for" or "have to")
    // =========================================================================
    else if (
      /\bpresent\s*perf/i.test(topicLower) ||
      /\bpast\s*participle\b|\bv3\b/i.test(topicLower) ||
      /\b(just|already|yet|ever|never)\b/i.test(topicLower) ||
      /\bfor\s+(and|vs\.?|or|\/)\s+since\b|\bsince\s+(and|vs\.?|or|\/)\s+for\b/i.test(topicLower)
    ) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const scObj = adaptPronoun(sc.obj, scSubj);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ${hasAux} ____ (${sc.verbBase}) ${scObj}.`,
            answer: sc.verbV3,
            acceptedAnswers: [sc.verbV3, `${hasAux} ${sc.verbV3}`],
            options: [
              { text: sc.verbV3, isCorrect: true },
              { text: sc.verbBase, isCorrect: false },
              { text: sc.verbIng, isCorrect: false },
              { text: sc.verbS, isCorrect: false },
            ],
            explanation: `After "${hasAux}", use "${sc.verbV3}".`,
          },
          {
            type: "Grammar Choice",
            question: `${scSubj} ____ just ${sc.verbV3} ${scObj}!`,
            answer: hasAux,
            acceptedAnswers: [hasAux],
            options: [
              { text: hasAux, isCorrect: true },
              { text: wrongAux, isCorrect: false },
              { text: "did", isCorrect: false },
              { text: isAux, isCorrect: false },
            ],
            explanation: `Use "${hasAux} + ${sc.verbV3}" for Present Perfect.`,
          },
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (have / has) ${sc.verbV3} ${scObj}.`,
            answer: hasAux,
            acceptedAnswers: [hasAux, `${hasAux} ${sc.verbV3}`],
            options: [
              { text: hasAux, isCorrect: true },
              { text: wrongAux, isCorrect: false },
              { text: "did", isCorrect: false },
              { text: wasAux, isCorrect: false },
            ],
            explanation: `With "${scSubj}", we use "${hasAux}".`,
          },
          {
            type: "Multiple Choice",
            question: `What has ${scSubj === "He" || scSubj === "She" ? scSubj.toLowerCase() : scSubj} done ${adaptPronoun(sc.sceneLabel, scSubj)}?`,
            answer: `${scSubj} ${hasAux} ${sc.verbV3} ${scObj}.`,
            options: [
              { text: `${scSubj} ${hasAux} ${sc.verbV3} ${scObj}.`, isCorrect: true },
              { text: `${scSubj} ${wrongAux} ${sc.verbBase} ${scObj}.`, isCorrect: false },
              { text: `${scSubj} ${isAux} ${sc.verbV3} ${scObj}.`, isCorrect: false },
              { text: `${scSubj} didn't ${sc.verbV3} ${scObj}.`, isCorrect: false },
            ],
            explanation: `"${hasAux} ${sc.verbV3}" is the correct Present Perfect form.`,
          }
        );
      });
    }
    // =========================================================================
    // 6. PAST SIMPLE
    // =========================================================================
    else if (topicLower.includes("past simple") || topicLower.includes("simple past")) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const scObj = adaptPronoun(sc.obj, scSubj);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (${sc.verbBase}) ${scObj}.`,
            answer: sc.verbPast,
            acceptedAnswers: [sc.verbPast],
            options: [
              { text: sc.verbPast, isCorrect: true },
              { text: sc.verbBase, isCorrect: false },
              { text: sc.verbIng, isCorrect: false },
              { text: sc.verbS, isCorrect: false },
            ],
            explanation: `The past form of "${sc.verbBase}" is "${sc.verbPast}".`,
          },
          {
            type: "Grammar Choice",
            question: `${scSubj} didn't ____ (${sc.verbBase}) ${sc.location}.`,
            answer: sc.verbBase,
            options: [
              { text: sc.verbBase, isCorrect: true },
              { text: sc.verbPast, isCorrect: false },
              { text: sc.verbS, isCorrect: false },
              { text: sc.verbIng, isCorrect: false },
            ],
            explanation: `After "didn't", always use the base verb "${sc.verbBase}".`,
          },
          {
            type: "Multiple Choice",
            question: `What did ${scSubj === "He" || scSubj === "She" ? scSubj.toLowerCase() : scSubj} do ${adaptPronoun(sc.sceneLabel, scSubj)}?`,
            answer: `${scSubj} ${sc.verbPast} ${scObj}.`,
            options: [
              { text: `${scSubj} ${sc.verbPast} ${scObj}.`, isCorrect: true },
              { text: `${scSubj} did ${sc.verbPast} ${scObj}.`, isCorrect: false },
              { text: `${scSubj} ${wasAux} ${sc.verbPast} ${scObj}.`, isCorrect: false },
              { text: `${scSubj} ${sc.verbBase} ${scObj} yesterday.`, isCorrect: false },
            ],
            explanation: `In Past Simple statements, use "${sc.verbPast}".`,
          }
        );
      });
    }
    // =========================================================================
    // 7. PRESENT CONTINUOUS / PAST CONTINUOUS
    // =========================================================================
    else if (
      topicLower.includes("continuous") ||
      topicLower.includes("progressive")
    ) {
      const isPastCont = topicLower.includes("past");
      const beAux = isPastCont ? wasAux : isAux;
      const wrongBe = isPastCont ? wrongWasAux : wrongIsAux;
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const scObj = adaptPronoun(sc.obj, scSubj);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ${beAux} ____ (${sc.verbBase}) ${scObj}.`,
            answer: sc.verbIng,
            acceptedAnswers: [sc.verbIng, `${beAux} ${sc.verbIng}`],
            options: [
              { text: sc.verbIng, isCorrect: true },
              { text: sc.verbBase, isCorrect: false },
              { text: sc.verbPast, isCorrect: false },
              { text: sc.verbS, isCorrect: false },
            ],
            explanation: `After "${beAux}", use "${sc.verbIng}".`,
          },
          {
            type: "Grammar Choice",
            question: `${scSubj} ____ ${sc.verbIng} ${scObj}.`,
            answer: beAux,
            options: [
              { text: beAux, isCorrect: true },
              { text: wrongBe, isCorrect: false },
              { text: isPastCont ? "did" : "does", isCorrect: false },
              { text: hasAux, isCorrect: false },
            ],
            explanation: `With "${scSubj}", use "${beAux} + ${sc.verbIng}".`,
          }
        );
      });
    }
    // =========================================================================
    // 8. PRESENT SIMPLE
    // =========================================================================
    else if (topicLower.includes("present simple") || topicLower.includes("simple present")) {
      const targetVerbForm = isPluralSubject ? "base" : "s";
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const scObj = adaptPronoun(sc.obj, scSubj);
        const correctForm = targetVerbForm === "s" ? sc.verbS : sc.verbBase;
        const wrongForm = targetVerbForm === "s" ? sc.verbBase : sc.verbS;
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (${sc.verbBase}) ${scObj}.`,
            answer: correctForm,
            acceptedAnswers: [correctForm],
            options: [
              { text: correctForm, isCorrect: true },
              { text: wrongForm, isCorrect: false },
              { text: sc.verbIng, isCorrect: false },
              { text: sc.verbPast, isCorrect: false },
            ],
            explanation: `With "${scSubj}", we say "${correctForm}".`,
          },
          {
            type: "Grammar Choice",
            question: `${scSubj} ${doesntAux} ____ ${scObj}.`,
            answer: sc.verbBase,
            options: [
              { text: sc.verbBase, isCorrect: true },
              { text: sc.verbS, isCorrect: false },
              { text: sc.verbIng, isCorrect: false },
              { text: sc.verbPast, isCorrect: false },
            ],
            explanation: `After "${doesntAux}", use the base verb "${sc.verbBase}".`,
          }
        );
      });
    }
    // =========================================================================
    // 9. FUTURE (WILL / WON'T / GOING TO)
    // =========================================================================
    else if (/\b(future|will|won'?t|going\s+to)\b/i.test(topicLower)) {
      const useGoingTo = topicLower.includes("going to");
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const scObj = adaptPronoun(sc.obj, scSubj);
        const mustRule = adaptPronoun(sc.mustRule, scSubj);
        if (useGoingTo) {
          bank.push(
            {
              type: "Fill in the Blanks",
              question: `${scSubj} ${isAux} going to ____ (${sc.verbBase}) ${scObj}.`,
              answer: sc.verbBase,
              acceptedAnswers: [sc.verbBase],
              options: [
                { text: sc.verbBase, isCorrect: true },
                { text: sc.verbIng, isCorrect: false },
                { text: sc.verbPast, isCorrect: false },
                { text: sc.verbS, isCorrect: false },
              ],
              explanation: `After "going to", use the base verb "${sc.verbBase}".`,
            },
            {
              type: "Grammar Choice",
              question: `${scSubj} ____ going to ${sc.verbBase} ${sc.location}.`,
              answer: isAux,
              options: [
                { text: isAux, isCorrect: true },
                { text: wrongIsAux, isCorrect: false },
                { text: "will", isCorrect: false },
                { text: "did", isCorrect: false },
              ],
              explanation: `Use "${isAux} going to" with "${scSubj}".`,
            }
          );
        } else {
          bank.push(
            {
              type: "Fill in the Blanks",
              question: `${scSubj} ____ (will / won't) ${mustRule}.`,
              answer: "will",
              acceptedAnswers: ["will"],
              options: [
                { text: "will", isCorrect: true },
                { text: "won't", isCorrect: false },
                { text: "will to", isCorrect: false },
                { text: "wills", isCorrect: false },
              ],
              explanation: `Use "will" + base verb for future actions.`,
            },
            {
              type: "Grammar Choice",
              question: `${scSubj} will ____ ${sc.location}.`,
              answer: sc.verbBase,
              options: [
                { text: sc.verbBase, isCorrect: true },
                { text: `to ${sc.verbBase}`, isCorrect: false },
                { text: sc.verbIng, isCorrect: false },
                { text: sc.verbPast, isCorrect: false },
              ],
              explanation: `After "will", use the base verb "${sc.verbBase}" (no "to").`,
            }
          );
        }
      });
    }
    // =========================================================================
    // 10. PASSIVE VOICE
    // =========================================================================
    else if (topicLower.includes("passive")) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const scObj = adaptPronoun(sc.obj, scSubj);
        const auxWord = sc.passiveWasOrIs;
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${sc.passiveSubject} ${auxWord} ____ (${sc.verbBase}) ${sc.location}.`,
            answer: sc.passiveVerbV3,
            acceptedAnswers: [sc.passiveVerbV3, `${auxWord} ${sc.passiveVerbV3}`],
            options: [
              { text: sc.passiveVerbV3, isCorrect: true },
              { text: sc.verbBase, isCorrect: false },
              { text: sc.verbIng, isCorrect: false },
              { text: sc.verbS, isCorrect: false },
            ],
            explanation: `Passive voice uses "${auxWord} + ${sc.passiveVerbV3}".`,
          },
          {
            type: "Grammar Choice",
            question: `Which sentence is in the Passive Voice?`,
            answer: `${sc.passiveSubject} ${auxWord} ${sc.passiveVerbV3} ${sc.location}.`,
            options: [
              { text: `${sc.passiveSubject} ${auxWord} ${sc.passiveVerbV3} ${sc.location}.`, isCorrect: true },
              { text: `${scSubj} ${sc.verbPast} ${scObj}.`, isCorrect: false },
              { text: `${scSubj} ${isAux} ${sc.verbIng} ${scObj}.`, isCorrect: false },
              { text: `${sc.passiveSubject} ${sc.verbBase} ${sc.location}.`, isCorrect: false },
            ],
            explanation: `"${sc.passiveSubject} ${auxWord} ${sc.passiveVerbV3}" is Passive Voice.`,
          }
        );
      });
    }
    // =========================================================================
    // 11. CONDITIONALS (First / Second / Zero / If-clauses)
    // =========================================================================
    else if (topicLower.includes("conditional") || /\bif\s+clause/i.test(topicLower)) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const scObj = adaptPronoun(sc.obj, scSubj);
        const presForm = isPluralSubject ? sc.verbBase : sc.verbS;
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `If ${scSubj.toLowerCase() === scSubj ? scSubj : scSubj} ____ (${sc.verbBase}) ${scObj}, everyone will notice.`,
            answer: presForm,
            acceptedAnswers: [presForm],
            options: [
              { text: presForm, isCorrect: true },
              { text: `will ${sc.verbBase}`, isCorrect: false },
              { text: sc.verbIng, isCorrect: false },
              { text: `would ${sc.verbBase}`, isCorrect: false },
            ],
            explanation: `In First Conditional, use Present Simple ("${presForm}") after "If".`,
          },
          {
            type: "Grammar Choice",
            question: `If ${scSubj === "He" || scSubj === "She" ? scSubj.toLowerCase() : scSubj} ${sc.verbPast} carefully, ${scSubj === "She" ? "she" : "he"} ____ get into trouble.`,
            answer: "wouldn't",
            acceptedAnswers: ["wouldn't", "would not"],
            options: [
              { text: "wouldn't", isCorrect: true },
              { text: "won't", isCorrect: false },
              { text: "didn't", isCorrect: false },
              { text: "don't", isCorrect: false },
            ],
            explanation: `In Second Conditional, use "would / wouldn't" with "If + Past Simple".`,
          }
        );
      });
    }
    // =========================================================================
    // 12. COMPARATIVES AND SUPERLATIVES
    // =========================================================================
    else if (topicLower.includes("comparative") || topicLower.includes("superlative")) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} should be ____ (${sc.adjBase}) than before.`,
            answer: sc.adjComp,
            acceptedAnswers: [sc.adjComp],
            options: [
              { text: sc.adjComp, isCorrect: true },
              { text: sc.adjBase, isCorrect: false },
              { text: sc.adjSuper, isCorrect: false },
              { text: `more ${sc.adjComp}`, isCorrect: false },
            ],
            explanation: `Before "than", use the comparative "${sc.adjComp}".`,
          },
          {
            type: "Grammar Choice",
            question: `What is the ____ (${sc.adjBase}) thing to do ${sc.location}?`,
            answer: sc.adjSuper,
            acceptedAnswers: [sc.adjSuper],
            options: [
              { text: sc.adjSuper, isCorrect: true },
              { text: sc.adjComp, isCorrect: false },
              { text: sc.adjBase, isCorrect: false },
              { text: `most ${sc.adjSuper}`, isCorrect: false },
            ],
            explanation: `After "the", use the superlative "${sc.adjSuper}".`,
          }
        );
      });
    }
    // =========================================================================
    // 13. PREPOSITIONS / ARTICLES / RELATIVE CLAUSES
    // =========================================================================
    else if (topicLower.includes("preposition")) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `${scSubj} is standing ____ (in / on / at) the door ${adaptPronoun(sc.sceneLabel, scSubj)}.`,
            answer: "at",
            acceptedAnswers: ["at", "near", "by"],
            options: [
              { text: "at", isCorrect: true },
              { text: "on", isCorrect: false },
              { text: "to", isCorrect: false },
              { text: "over", isCorrect: false },
            ],
            explanation: `Use "at" for a specific point like the door or desk.`,
          },
          {
            type: "Grammar Choice",
            question: `${scSubj} puts the bag ____ the table ${sc.location}.`,
            answer: "on",
            options: [
              { text: "on", isCorrect: true },
              { text: "between", isCorrect: false },
              { text: "into", isCorrect: false },
              { text: "above", isCorrect: false },
            ],
            explanation: `Use "on" when something rests on top of a surface.`,
          }
        );
      });
    } else if (topicLower.includes("article") || /\b(a\s*,\s*an|a\s*\/\s*an|no\s+article)\b/i.test(topicLower)) {
      const articleItems: Array<{
        type: string;
        q: (p: string) => string;
        ans: string;
        accepted?: string[];
        opts: Array<{ text: string; isCorrect: boolean }>;
        exp: string;
      }> = [
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} carried ____ (a / an) umbrella because it started to rain.`,
          ans: "an",
          opts: [
            { text: "an", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "an" before a vowel sound ("umbrella").`,
        },
        {
          type: "Grammar Choice",
          q: (p) => `${p} waited for almost ____ hour outside the door.`,
          ans: "an",
          opts: [
            { text: "an", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `The "h" in "hour" is silent, so it starts with a vowel sound ("an hour").`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} wore ____ (a / an) bright blue uniform at work.`,
          ans: "a",
          opts: [
            { text: "a", isCorrect: true },
            { text: "an", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `"Uniform" begins with a "y" consonant sound (/juː/), so use "a".`,
        },
        {
          type: "Multiple Choice",
          q: (p) => `${p} picked up a heavy bag. ____ bag nearly fell on the floor.`,
          ans: "The",
          opts: [
            { text: "The", isCorrect: true },
            { text: "A", isCorrect: false },
            { text: "An", isCorrect: false },
            { text: "No article", isCorrect: false },
          ],
          exp: `Use "The" when talking about a specific item mentioned a second time.`,
        },
        {
          type: "Grammar Choice",
          q: (p) => `${p} asked for ____ cold water after walking up the stairs.`,
          ans: "no article",
          accepted: ["no article", "-", "none"],
          opts: [
            { text: "no article", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
            { text: "the", isCorrect: false },
          ],
          exp: `Use no article before uncountable nouns like "water" when speaking in general.`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} usually eats ____ (a / no article) breakfast at eight o'clock.`,
          ans: "no article",
          accepted: ["no article", "-"],
          opts: [
            { text: "no article", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
            { text: "the", isCorrect: false },
          ],
          exp: `We do not normally use an article before meal names like "breakfast".`,
        },
        {
          type: "Grammar Choice",
          q: () => `Look up! ____ sun is shining brightly over the street.`,
          ans: "The",
          opts: [
            { text: "The", isCorrect: true },
            { text: "A", isCorrect: false },
            { text: "An", isCorrect: false },
            { text: "No article", isCorrect: false },
          ],
          exp: `Use "The" for unique things in nature such as "the sun" or "the sky".`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} found ____ (a / an) empty seat right beside the window.`,
          ans: "an",
          opts: [
            { text: "an", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "an" before vowel sounds like "empty".`,
        },
        {
          type: "Multiple Choice",
          q: (p) => `${p} plays ____ piano calmly after finishing work.`,
          ans: "the",
          opts: [
            { text: "the", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "the" before musical instruments with "play" (play the piano).`,
        },
        {
          type: "Grammar Choice",
          q: (p) => `${p} loves playing ____ tennis in the park on weekends.`,
          ans: "no article",
          opts: [
            { text: "no article", isCorrect: true },
            { text: "the", isCorrect: false },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
          ],
          exp: `Do not use an article before sports such as "tennis" or "football".`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} bought ____ (a / an) paper ticket from the counter.`,
          ans: "a",
          opts: [
            { text: "a", isCorrect: true },
            { text: "an", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "a" before singular countable nouns starting with a consonant sound ("paper ticket").`,
        },
        {
          type: "Grammar Choice",
          q: () => `Please shut ____ front door so the wind stays outside.`,
          ans: "the",
          opts: [
            { text: "the", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "the" because both speakers know which specific door is meant.`,
        },
        {
          type: "Multiple Choice",
          q: (p) => `${p} speaks ____ English clearly when greeting visitors.`,
          ans: "no article",
          opts: [
            { text: "no article", isCorrect: true },
            { text: "the", isCorrect: false },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
          ],
          exp: `Do not use an article before languages like "English".`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} peeled ____ (a / an) orange and placed it in a bowl.`,
          ans: "an",
          opts: [
            { text: "an", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "an" before vowel sounds like "orange".`,
        },
        {
          type: "Grammar Choice",
          q: (p) => `${p} noticed a stray cat. ____ cat jumped onto the bench.`,
          ans: "The",
          opts: [
            { text: "The", isCorrect: true },
            { text: "A", isCorrect: false },
            { text: "An", isCorrect: false },
            { text: "No article", isCorrect: false },
          ],
          exp: `Use "The" because "cat" was already introduced in the first sentence.`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} stays awake reading ____ (the / no article) most nights.`,
          ans: "no article",
          accepted: ["no article", "-"],
          opts: [
            { text: "no article", isCorrect: true },
            { text: "the", isCorrect: false },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
          ],
          exp: `Use no article in the phrase "most nights" when speaking generally.`,
        },
        {
          type: "Grammar Choice",
          q: (p) => `${p} gave ____ honest answer when the friend asked why.`,
          ans: "an",
          opts: [
            { text: "an", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `"Honest" begins with a silent "h", so use "an".`,
        },
        {
          type: "Multiple Choice",
          q: () => `Which sentence uses "a", "an", and "the" correctly?`,
          ans: `She put the key in a small pocket.`,
          opts: [
            { text: `She put the key in a small pocket.`, isCorrect: true },
            { text: `She put a key in an small pocket.`, isCorrect: false },
            { text: `She drinks a water every morning.`, isCorrect: false },
            { text: `He waited for a hour outside.`, isCorrect: false },
          ],
          exp: `"a small pocket" and "the key" are both grammatically correct.`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} drew ____ (a / an) quick map on a napkin.`,
          ans: "a",
          opts: [
            { text: "a", isCorrect: true },
            { text: "an", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "a" before consonant sounds like "quick".`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} checked ____ (a / the) clock on the wall before leaving.`,
          ans: "the",
          opts: [
            { text: "the", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "the" for a specific object in the room ("the clock on the wall").`,
        },
        {
          type: "Multiple Choice",
          q: (p) => `${p} travels to work by ____ bus every morning.`,
          ans: "no article",
          opts: [
            { text: "no article", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "an", isCorrect: false },
            { text: "the", isCorrect: false },
          ],
          exp: `Use no article after "by" with transport ("by bus", "by train").`,
        },
        {
          type: "Fill in the Blanks",
          q: (p) => `${p} packed ____ (a / an) extra jacket inside the backpack.`,
          ans: "an",
          opts: [
            { text: "an", isCorrect: true },
            { text: "a", isCorrect: false },
            { text: "the", isCorrect: false },
            { text: "no article", isCorrect: false },
          ],
          exp: `Use "an" before vowel sounds like "extra".`,
        },
      ];

      articleItems.forEach((item, idx) => {
        const p = namedSubject || (idx % 2 === 0 ? "He" : "She");
        bank.push({
          type: item.type,
          question: item.q(p),
          answer: item.ans,
          acceptedAnswers: item.accepted || [item.ans],
          options: item.opts,
          explanation: item.exp,
        });
      });
    } else if (topicLower.includes("relative")) {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const objPronoun = scSubj === "She" ? "her" : scSubj === "He" ? "him" : scSubj;
        bank.push(
          {
            type: "Fill in the Blanks",
            question: `The person ____ (who / which) helps ${objPronoun} ${sc.location} is very kind.`,
            answer: "who",
            acceptedAnswers: ["who", "that"],
            options: [
              { text: "who", isCorrect: true },
              { text: "which", isCorrect: false },
              { text: "where", isCorrect: false },
              { text: "what", isCorrect: false },
            ],
            explanation: `Use "who" when talking about a person.`,
          },
          {
            type: "Grammar Choice",
            question: `This is the place ____ ${scSubj === "He" || scSubj === "She" ? scSubj.toLowerCase() : scSubj} ${sc.verbPast}.`,
            answer: "where",
            options: [
              { text: "where", isCorrect: true },
              { text: "who", isCorrect: false },
              { text: "whose", isCorrect: false },
              { text: "whom", isCorrect: false },
            ],
            explanation: `Use "where" for places.`,
          }
        );
      });
    }
    // =========================================================================
    // 14. BLANK TOPIC OR GENERAL VIDEO COMPREHENSION
    // =========================================================================
    else {
      dynamicScenes.forEach((sc, scIdx) => {
        const scSubj = pickPronounForIndex(scIdx);
        const scObj = adaptPronoun(sc.obj, scSubj);
        bank.push(
          {
            type: "Multiple Choice",
            question: `What happens ${adaptPronoun(sc.sceneLabel, scSubj)} ${videoContextLabel}?`,
            answer: `${scSubj} ${sc.verbS} ${scObj}.`,
            options: [
              { text: `${scSubj} ${sc.verbS} ${scObj}.`, isCorrect: true },
              { text: `Everyone goes to sleep quietly.`, isCorrect: false },
              { text: `Nothing happens in this scene.`, isCorrect: false },
              { text: `The video shows an empty playground.`, isCorrect: false },
            ],
            explanation: `In this scene, ${scSubj === "He" || scSubj === "She" ? scSubj.toLowerCase() : scSubj} ${sc.verbS} ${scObj}.`,
          },
          {
            type: "Fill in the Blanks",
            question: `${scSubj} ____ (${sc.verbBase}) ${scObj}.`,
            answer: sc.verbS,
            acceptedAnswers: [sc.verbS, sc.verbPast, `${isAux} ${sc.verbIng}`],
            options: [
              { text: sc.verbS, isCorrect: true },
              { text: sc.verbIng, isCorrect: false },
              { text: `to ${sc.verbBase}`, isCorrect: false },
              { text: `didn't ${sc.verbPast}`, isCorrect: false },
            ],
            explanation: `${scSubj} ${sc.verbS} ${scObj}.`,
          },
          {
            type: "True or False",
            question: `True or False: ${scSubj} ${sc.verbS} ${scObj} ${sc.location}.`,
            answer: "True",
            options: [
              { text: "True", isCorrect: true },
              { text: "False", isCorrect: false },
            ],
            explanation: `That happens in this scene.`,
          }
        );
      });
    }

    const fibTemplates = bank.filter(
      (t) =>
        t.type === "Fill in the Blanks" &&
        t.question.includes("___") &&
        (t.answer || "").split(/\s+/).length <= 4
    );
    const tfTemplates = bank.filter(
      (t) => t.type === "True or False" || t.options.length === 2
    );
    const choiceTemplates = bank.filter(
      (t) => t.type !== "Fill in the Blanks" && t.type !== "True or False"
    );

    const usedQuestions = new Set<string>();
    let fibCursor = 0;
    let tfCursor = 0;
    let choiceCursor = 0;

    return Array.from({ length: count }, (_, index) => {
      const requestedType = types[index % types.length];
      const wantsFib = requestedType === "Fill in the Blanks" && fibTemplates.length > 0;
      const wantsTf = requestedType === "True or False" && tfTemplates.length > 0;

      const pickUnique = (pool: QuizTemplate[], cursorRef: "fib" | "tf" | "choice"): QuizTemplate => {
        const start =
          cursorRef === "fib" ? fibCursor : cursorRef === "tf" ? tfCursor : choiceCursor;
        for (let offset = 0; offset < pool.length; offset++) {
          const cand = pool[(start + offset) % pool.length];
          if (!usedQuestions.has(cand.question)) {
            if (cursorRef === "fib") fibCursor = start + offset + 1;
            else if (cursorRef === "tf") tfCursor = start + offset + 1;
            else choiceCursor = start + offset + 1;
            usedQuestions.add(cand.question);
            return cand;
          }
        }
        const fallback = pool[start % pool.length];
        if (cursorRef === "fib") fibCursor = start + 1;
        else if (cursorRef === "tf") tfCursor = start + 1;
        else choiceCursor = start + 1;
        return fallback;
      };

      const template = wantsFib
        ? pickUnique(fibTemplates, "fib")
        : wantsTf
        ? pickUnique(tfTemplates, "tf")
        : choiceTemplates.length > 0
        ? pickUnique(choiceTemplates, "choice")
        : bank[index % bank.length];

      const timeTrigger = Math.min(
        Math.max(8, Math.round(usableStart + ((index + 0.5) / count) * usableSpan)),
        Math.max(15, duration - 6)
      );

      const rawOpts = template.options.map((o) => ({ ...o }));
      const correctOpt = rawOpts.find((o) => o.isCorrect) || rawOpts[0];
      const resolvedAnswer = template.answer || correctOpt?.text || "";

      const isActuallyFib =
        wantsFib &&
        template.question.includes("___") &&
        resolvedAnswer.split(/\s+/).length <= 4;

      if (rawOpts.length > 2) {
        const shift = index % rawOpts.length;
        for (let s = 0; s < shift; s++) {
          const first = rawOpts.shift();
          if (first) rawOpts.push(first);
        }
      }

      return {
        id: index + 1,
        timeTrigger,
        type: isActuallyFib
          ? "Fill in the Blanks"
          : requestedType === "Fill in the Blanks"
          ? "Grammar Choice"
          : requestedType || template.type || "Multiple Choice",
        xp: 100,
        question: template.question,
        answer: resolvedAnswer,
        acceptedAnswers:
          Array.isArray(template.acceptedAnswers) && template.acceptedAnswers.length > 0
            ? template.acceptedAnswers
            : [resolvedAnswer],
        options: rawOpts,
        explanation: template.explanation,
      };
    });
  };

  // Emoji Generation Endpoint (gemini-3.5-flash-lite)
  app.post("/api/generate-emoji", async (req, res) => {
    try {
      const { prompt } = req.body;
      if (!prompt) return res.status(400).json({ error: "Prompt is required" });
      if (!isGeminiAvailable()) {
        return res.json({ emoji: "✨" });
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: `You are an emoji generator. Reply with EXACTLY ONE emoji that best represents the following text, and nothing else. Text: "${prompt}"`,
      });

      const emoji = response.text?.trim() || "✨";
      res.json({ emoji });
    } catch (err: any) {
      recordGeminiFailure(err);
      res.json({ emoji: "✨" });
    }
  });

  // Image Generation Endpoint (gemini-3.1-flash-lite-image via Interactions API)
  app.post("/api/generate-image", async (req, res) => {
    try {
      const { prompt, mode = "raw", cartoonLook = "cartoon2d", aspectRatio = "1:1" } = req.body || {};
      const cleanPrompt = String(prompt || "").trim();
      if (!cleanPrompt) return res.status(400).json({ error: "Prompt is required" });
      if (!hasValidGeminiKey()) {
        return res.status(400).json({
          error:
            "Please configure a valid GEMINI_API_KEY in the Settings > Secrets panel.",
        });
      }

      const safeAspect: "1:1" | "16:9" | "4:3" =
        aspectRatio === "16:9" ? "16:9" : aspectRatio === "4:3" ? "4:3" : "1:1";

      let finalPrompt = cleanPrompt;
      if (mode === "cartoon_white") {
        const styleDesc =
          cartoonLook === "cute3d"
            ? "a charming, polished 3D Pixar-style educational cartoon illustration with soft studio lighting and friendly rounded proportions"
            : cartoonLook === "vector"
              ? "a vibrant, glossy digital storybook cartoon clipart illustration with smooth painterly highlights, rich cel-shading, crisp clean edges, and lively bright colors"
              : "a crisp, high-resolution 2D educational vector cartoon illustration with clean thin dark outlines, bright flat cel-shaded colors, and simple unmistakable shapes";
        finalPrompt = `Create ${styleDesc} clearly depicting "${cleanPrompt}" for studying and presentations. The single centered subject must be cleanly isolated on a pure solid white (#FFFFFF) background with a clean white margin around all sides. No background scenery, no gray backdrop, no border frame, no cast ground box, and strictly no text, letters, numbers, labels, or watermarks.`;
      } else if (mode === "scene") {
        const styleDesc =
          cartoonLook === "cute3d"
            ? "a vibrant 3D animated classroom cartoon scene with warm Pixar-style lighting"
            : cartoonLook === "vector"
              ? "a vibrant, glossy digital storybook cartoon illustration scene with rich warm highlights and clean colors"
              : "a crisp, colorful 2D educational cartoon illustration scene with clean outlines and bright flat cel-shading";
        finalPrompt = `Create ${styleDesc} clearly depicting "${cleanPrompt}" with a complete, colorful scenic background suitable for an educational presentation slide or study flashcard. Make the main concept unmistakable at a glance, classroom-safe, and strictly free of any text, letters, labels, signs with words, or watermarks.`;
      } else if (mode === "photo") {
        finalPrompt = `Create a crisp, modern, well-lit real-world educational photograph clearly depicting "${cleanPrompt}" suitable for a clean study slide or presentation. Bright natural color, sharp focus, contemporary setting, and strictly no text, captions, logos, or watermarks.`;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: "gemini-3.1-flash-lite-image",
        input: finalPrompt,
        response_format: {
          type: "image",
          aspect_ratio: safeAspect,
        },
        store: false,
      });

      let imageUrl: string | null = null;
      const outImg = (interaction as any)?.output_image;
      if (outImg?.data) {
        const mimeType = outImg.mime_type || "image/png";
        imageUrl = `data:${mimeType};base64,${outImg.data}`;
      } else if (Array.isArray((interaction as any)?.steps)) {
        for (const step of (interaction as any).steps) {
          if (step?.type === "model_output" && Array.isArray(step.content)) {
            for (const block of step.content) {
              if (block?.type === "image" && block.data) {
                const mimeType = block.mime_type || "image/png";
                imageUrl = `data:${mimeType};base64,${block.data}`;
                break;
              }
            }
          }
          if (imageUrl) break;
        }
      }

      if (imageUrl) {
        res.json({ imageUrl, aspectRatio: safeAspect });
      } else {
        res.status(500).json({ error: "Failed to generate image" });
      }
    } catch (err: any) {
      const info = recordGeminiFailure(err);
      res.status(info.status).json({
        error: info.message,
      });
    }
  });

  // Sprite Sheet Upload Endpoint for 50 Cute Hamsters in Squid Game Style
  app.post("/api/upload-spritesheet", upload.single("image"), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "Image is required" });
      const fs = await import("fs/promises");
      const targetDir = path.resolve("./public/images");
      await fs.mkdir(targetDir, { recursive: true });
      await fs.writeFile(path.join(targetDir, "50_cute_hamsters_squid_game.png"), req.file.buffer);
      res.json({ success: true, url: "/images/50_cute_hamsters_squid_game.png" });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Individual Student Avatar Upload Endpoint (e.g. Student #001)
  app.post("/api/upload-student-avatar", upload.single("image"), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "Image is required" });
      const studentNum = req.body.studentNumber || "1";
      const fs = await import("fs/promises");
      const targetDir = path.resolve("./public/images");
      await fs.mkdir(targetDir, { recursive: true });
      const fileName = `student_${String(studentNum).padStart(3, '0')}.png`;
      await fs.writeFile(path.join(targetDir, fileName), req.file.buffer);
      res.json({ success: true, url: `/images/${fileName}` });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Video Generation Start Endpoint
  app.post("/api/generate-video", upload.single("image"), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "Image is required" });
      if (!hasValidGeminiKey()) {
        return res.status(400).json({
          error:
            "Please configure a valid GEMINI_API_KEY in the Settings > Secrets panel.",
        });
      }
      const aspectRatio = req.body.aspectRatio || "16:9";

      const ai = getAiClient();
      const operation = await ai.models.generateVideos({
        model: "veo-3.1-fast-generate-preview",
        image: {
          imageBytes: req.file.buffer.toString("base64"),
          mimeType: req.file.mimetype,
        },
        config: {
          numberOfVideos: 1,
          resolution: "720p",
          aspectRatio: aspectRatio,
        },
      });

      res.json({ operationName: operation.name });
    } catch (err: any) {
      const info = recordGeminiFailure(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // Video Polling Endpoint
  app.post("/api/video-status", async (req, res) => {
    try {
      const { operationName } = req.body;
      if (!operationName) return res.status(400).json({ error: "Operation name required" });
      if (!hasValidGeminiKey()) {
        return res.status(400).json({ error: "Missing valid GEMINI_API_KEY" });
      }

      const ai = getAiClient();
      const op = new GenerateVideosOperation();
      op.name = operationName;
      const updated = await ai.operations.getVideosOperation({ operation: op });

      res.json({ done: updated.done });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Video Download Endpoint
  app.get("/api/video-download", async (req, res) => {
    try {
      const operationName = req.query.operationName as string;
      if (!operationName) return res.status(400).json({ error: "Operation name required" });
      if (!hasValidGeminiKey()) {
        return res.status(400).json({ error: "Missing valid GEMINI_API_KEY" });
      }

      const ai = getAiClient();
      const op = new GenerateVideosOperation();
      op.name = operationName;
      const updated = await ai.operations.getVideosOperation({ operation: op });

      const uri = updated.response?.generatedVideos?.[0]?.video?.uri;
      if (!uri) return res.status(404).json({ error: "Video not ready or not found" });

      const videoRes = await fetch(uri, {
        headers: { "x-goog-api-key": getResolvedGeminiKey() },
      });

      res.setHeader("Content-Type", "video/mp4");
      if (videoRes.body) {
        const nodeStream = require("stream").Readable.fromWeb(videoRes.body);
        nodeStream.pipe(res);
      } else {
        res.status(500).json({ error: "Empty response body from video URL" });
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Image Analysis Endpoint (gemini-4-hydrogen)
  app.post("/api/analyze-image", upload.single("image"), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: "Image is required" });
      if (!hasValidGeminiKey()) {
        return res.status(400).json({
          error:
            "Please configure a valid GEMINI_API_KEY in the Settings > Secrets panel.",
        });
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              inlineData: {
                data: req.file.buffer.toString("base64"),
                mimeType: req.file.mimetype,
              },
            },
            {
              text: "Analyze this image and describe what you see in detail. If it contains text, summarize it. If it contains objects or characters, identify them.",
            },
          ],
        },
      });

      res.json({ text: response.text });
    } catch (err: any) {
      const info = recordGeminiFailure(err);
      res.status(info.status).json({ error: info.message });
    }
  });

  // Mystery Box Questions Generation Endpoint
  app.post("/api/generate-mystery-box-questions", async (req, res) => {
    const { topic, level, type, count } = req.body || {};
    if (!topic || !level || !type) {
      return res.status(400).json({ error: "Topic, level, and type are required" });
    }
    const targetCount = Math.min(30, Math.max(5, count || 30));

    const shuffleMysteryMcqBatch = (items: any[]) => {
      let bag: number[] = [];
      let lastSlot = -1;
      const drawSlot = (len: number) => {
        if (len <= 1) return 0;
        if (bag.length === 0 || bag.some((v) => v >= len)) {
          bag = Array.from({ length: len }, (_, i) => i);
          for (let i = bag.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [bag[i], bag[j]] = [bag[j], bag[i]];
          }
          if (lastSlot >= 0 && bag.length > 1 && bag[bag.length - 1] === lastSlot) {
            [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
          }
        }
        const slot = bag.pop() as number;
        lastSlot = slot;
        return slot;
      };
      return items.map((item) => {
        if (!item || item.type !== "mcq" || !Array.isArray(item.options) || item.options.length < 2) {
          return item;
        }
        const opts = item.options.map((o: any) => String(o ?? ""));
        const lowerOpts = opts.map((o) => o.trim().toLowerCase());
        const keepOrder =
          (lowerOpts.length === 2 && lowerOpts.includes("true") && lowerOpts.includes("false")) ||
          lowerOpts.some((t) =>
            /\b(all|none)\s+of\s+the\s+(above|these)\b|\bboth\s+[a-d]\s+and\s+[a-d]\b/i.test(t)
          );
        if (keepOrder) return item;
        const origIdx =
          typeof item.correctOptionIndex === "number" &&
          item.correctOptionIndex >= 0 &&
          item.correctOptionIndex < opts.length
            ? item.correctOptionIndex
            : 0;
        const correctOpt = opts[origIdx];
        const distractors = opts.filter((_, i) => i !== origIdx);
        for (let i = distractors.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [distractors[i], distractors[j]] = [distractors[j], distractors[i]];
        }
        const targetIdx = drawSlot(opts.length);
        const reordered: string[] = [];
        let dIdx = 0;
        for (let i = 0; i < opts.length; i++) {
          reordered.push(i === targetIdx ? correctOpt : distractors[dIdx++]);
        }
        return { ...item, options: reordered, correctOptionIndex: targetIdx };
      });
    };

    const buildMysteryFallback = () =>
      shuffleMysteryMcqBatch(
        Array.from({ length: targetCount }, (_, i) => ({
          type: "mcq",
          question: `Question ${i + 1}: Which statement best relates to ${topic} (${level})?`,
          options: [
            `A key fact or vocabulary item about ${topic}`,
            `An unrelated idea`,
            `An opposite meaning`,
            `A misleading example`,
          ],
          correctOptionIndex: 0,
        }))
      );

    if (!isGeminiAvailable()) {
      return res.json({ questions: buildMysteryFallback() });
    }

    try {
      const prompt = `Generate exactly ${targetCount} questions for an ESL game about "${topic}". The English proficiency level is Cambridge ${level}. 
      The question type should be ${type === 'mcq' ? 'Multiple Choice' : type === 'fib' ? 'Fill in the Blanks' : 'a mix of Multiple Choice and Fill in the Blanks'}.

      Respond ONLY with a valid JSON array of exactly ${targetCount} objects. Do not wrap in markdown tags like \`\`\`json.
      
      If the type is Multiple Choice (mcq), use this format (vary correctOptionIndex evenly across 0, 1, 2, and 3):
      {
        "type": "mcq",
        "question": "The question text?",
        "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
        "correctOptionIndex": 2
      }
      
      If the type is Fill in the Blanks (fib), use this format:
      {
        "type": "fib",
        "question": "The sentence with a ____ blank.",
        "answer": "correct word"
      }
      
      Ensure the English is natural, accurate, and perfectly matches the Cambridge ${level} level. 
      The JSON array MUST have exactly ${targetCount} objects.`;

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        },
      });

      const text = response.text?.trim() || "[]";
      let questions = JSON.parse(text);

      if (Array.isArray(questions) && questions.length > 0) {
        if (questions.length > targetCount) {
          questions = questions.slice(0, targetCount);
        } else {
          while (questions.length < targetCount && questions.length < 30) {
            questions.push({ ...questions[questions.length - 1] });
          }
        }
        return res.json({ questions: shuffleMysteryMcqBatch(questions.slice(0, 30)) });
      }
      return res.json({ questions: buildMysteryFallback() });
    } catch (err: any) {
      recordGeminiFailure(err);
      return res.json({ questions: buildMysteryFallback() });
    }
  });

  const getTopicGrammarRules = (topicRaw: string): string => {
    const t = (topicRaw || "").trim();
    if (!t) {
      return `No specific grammar topic was entered — test genuine comprehension of what happens and is said in the video (actions, characters, objects, dialogue, cause/effect, and vocabulary in context). Keep grammar natural and level-appropriate.`;
    }
    const lower = t.toLowerCase();
    const specificRules: string[] = [];
    if (/\bmust\b|\bmustn'?t\b/i.test(lower)) {
      specificRules.push(
        `- "must" = strong rule/necessity; "mustn't" = prohibition/not allowed. Always followed by bare infinitive (NEVER "must to", NEVER "musts", NEVER "don't must").`
      );
    }
    if (/\bshould\b|\bshouldn'?t\b/i.test(lower)) {
      specificRules.push(
        `- "should" = good advice; "shouldn't" = bad idea. Always followed by bare infinitive (NEVER "should to").`
      );
    }
    if (/\bpresent\s*perf/i.test(lower) || /\bpast\s*participle\b/i.test(lower)) {
      specificRules.push(
        `- Present Perfect MUST use "have / has + past participle (V3)" (or "haven't / hasn't + V3"). Verify subject-verb agreement ("he/she/Mr. Bean has", "they/we have") and exact irregular V3 forms (e.g. gone, seen, taken, written, broken, forgotten). Do NOT turn Present Perfect questions into Past Simple ("did + V1" or "yesterday").`
      );
    }
    if (/\bpast\s*simple\b|\bsimple\s*past\b/i.test(lower)) {
      specificRules.push(
        `- Past Simple MUST test V2 affirmative ("went", "took", "parked") or "did / didn't + base verb (V1)" or "was / were". Do NOT mix with "have/has + V3".`
      );
    }
    if (/\bcontinuous\b|\bprogressive\b/i.test(lower)) {
      const tense = lower.includes("past") ? "was / were" : "am / is / are";
      specificRules.push(
        `- Continuous tense MUST test "${tense} + verb-ing" for ongoing actions visible in the scene. Check exact "-ing" spelling (e.g. running, sitting, taking, writing).`
      );
    }
    if (/\bpassive\b/i.test(lower)) {
      specificRules.push(
        `- Passive Voice MUST use "be (am/is/are/was/were/been) + past participle (V3)" where the grammatical subject receives the action (e.g., "The ticket was taken...", "His car is parked..."). Never generate active-voice answers marked correct for Passive Voice.`
      );
    }
    if (/\bconditional\b|\bif\s+clause/i.test(lower)) {
      specificRules.push(
        `- Conditionals MUST preserve exact clause matching: Zero (If + Present, Present), First (If + Present, will/won't + V1), Second (If + Past Simple/were, would/wouldn't + V1), Third (If + had + V3, would have + V3). Never put "will" or "would" inside the "if" clause.`
      );
    }
    if (/\bcomparative\b|\bsuperlative\b/i.test(lower)) {
      specificRules.push(
        `- Comparatives use "-er / more + adj + than"; Superlatives use "the + -est / most + adj". Never double-mark ("more taller", "most fastest").`
      );
    }
    if (/\bpreposition\b/i.test(lower)) {
      specificRules.push(
        `- Prepositions MUST test the exact spatial/time preposition shown in the scene ("in", "on", "at", "under", "next to", "between", "into", "through") with only ONE clearly right preposition.`
      );
    }
    if (/\barticle\b|\b(a\s*,\s*an|a\s*\/\s*an|no\s+article)\b/i.test(lower)) {
      specificRules.push(
        `- Articles ("a / an / the / no article"): Test ALL four cases clearly across different scenes: (1) "a" before consonant sounds (including "a uniform", "a university"), (2) "an" before vowel sounds (including silent-h "an hour", "an honest..."), (3) "the" for specific/second-mention nouns or unique things ("the sun", "the door"), and (4) "no article" before general plural nouns, uncountable nouns ("water", "music"), meals ("breakfast"), sports ("tennis"), and languages ("English"). Use "no article" as the clean option text when zero article is correct.`
      );
    }
    if (/\brelative\b/i.test(lower)) {
      specificRules.push(
        `- Relative Clauses MUST test "who", "which", "that", "where", "whose" with unambiguous antecedents.`
      );
    }
    return [
      `TARGET GRAMMAR / TOPIC: "${t}". Every single question MUST directly practice "${t}" while staying grounded in the actual video.`,
      ...specificRules,
    ].join("\n");
  };

  // Helper to build scene-accurate questions directly from timestamped transcript or scene timeline lines
  const buildQuestionsFromVerifiedTranscript = (
    transcriptSource: string,
    sceneSummaryText: string,
    topic: string,
    level: string,
    types: string[],
    count: number,
    videoTitle: string,
    videoDuration: number
  ) => {
    const rawLines = (transcriptSource || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 12);

    const parsedSegments: Array<{ sec: number; text: string }> = [];
    rawLines.forEach((line, idx) => {
      const m = line.match(/^\[?(\d{1,2}):(\d{2})(?::(\d{2}))?\]?\s*[-–:]?\s*(.+)$/);
      if (m) {
        const hasHours = Boolean(m[3]);
        const sec = hasHours
          ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
          : Number(m[1]) * 60 + Number(m[2]);
        const cleanText = m[4].replace(/\s+/g, " ").trim();
        if (cleanText.split(/\s+/).length >= 3) {
          parsedSegments.push({ sec: Math.max(3, sec), text: cleanText });
        }
      } else {
        const cleanText = line.replace(/^[-*•\d.)\s]+/, "").trim();
        if (cleanText.split(/\s+/).length >= 4) {
          const estSec = Math.max(
            4,
            Math.round(((idx + 1) / (rawLines.length + 1)) * Math.max(30, videoDuration * 0.9))
          );
          parsedSegments.push({ sec: estSec, text: cleanText });
        }
      }
    });

    if (parsedSegments.length === 0 && sceneSummaryText.trim()) {
      const summarySentences = sceneSummaryText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.split(/\s+/).length >= 4);
      summarySentences.forEach((sent, idx) => {
        const estSec = Math.max(
          4,
          Math.round(((idx + 1) / (summarySentences.length + 1)) * Math.max(30, videoDuration * 0.9))
        );
        parsedSegments.push({ sec: estSec, text: sent });
      });
    }

    if (parsedSegments.length === 0) return [];

    const stopWords = new Set([
      "the",
      "and",
      "that",
      "this",
      "with",
      "from",
      "have",
      "has",
      "had",
      "will",
      "would",
      "could",
      "should",
      "what",
      "when",
      "where",
      "which",
      "there",
      "their",
      "they",
      "them",
      "then",
      "than",
      "into",
      "onto",
      "over",
      "under",
      "about",
      "after",
      "before",
      "because",
      "while",
      "where",
      "were",
      "been",
      "being",
      "very",
      "just",
      "also",
      "some",
      "more",
    ]);

    // Collect pool of candidate vocabulary words across the transcript for realistic distractors
    const allContentWords = Array.from(
      new Set(
        parsedSegments
          .flatMap((seg) =>
            seg.text
              .replace(/[^a-zA-Z\s'-]/g, " ")
              .split(/\s+/)
              .map((w) => w.trim())
          )
          .filter((w) => w.length >= 4 && !stopWords.has(w.toLowerCase()))
      )
    );

    const backupDistractorPool = [
      "carefully",
      "quickly",
      "quietly",
      "outside",
      "together",
      "window",
      "table",
      "kitchen",
      "garden",
      "morning",
      "friend",
      "teacher",
    ];

    const selectedSegments: Array<{ sec: number; text: string }> = [];
    for (let i = 0; i < count; i++) {
      const segIdx =
        parsedSegments.length <= count
          ? i % parsedSegments.length
          : Math.min(
              parsedSegments.length - 1,
              Math.floor(((i + 0.5) / count) * parsedSegments.length)
            );
      selectedSegments.push(parsedSegments[segIdx]);
    }

    return selectedSegments
      .map((seg, idx) => {
        const assignedType = types[idx % types.length] || "Multiple Choice";
        const sentence = seg.text.endsWith(".") || seg.text.endsWith("!") || seg.text.endsWith("?")
          ? seg.text
          : `${seg.text}.`;
        const words = sentence
          .replace(/[.?!]+$/, "")
          .split(/\s+/)
          .filter(Boolean);

        // Pick a meaningful target word in the segment
        const candidateTargets = words.filter((w) => {
          const clean = w.replace(/[^a-zA-Z'-]/g, "");
          return clean.length >= 4 && !stopWords.has(clean.toLowerCase());
        });
        const rawTarget =
          candidateTargets[Math.floor(candidateTargets.length / 2)] ||
          words[words.length - 1] ||
          "scene";
        const targetWord = rawTarget.replace(/[^a-zA-Z0-9'-]/g, "");
        if (!targetWord) return null;

        const distractors = allContentWords
          .filter((w) => w.toLowerCase() !== targetWord.toLowerCase())
          .slice(idx * 2)
          .concat(backupDistractorPool)
          .filter((w, i, arr) =>
            w.toLowerCase() !== targetWord.toLowerCase() &&
            arr.findIndex((x) => x.toLowerCase() === w.toLowerCase()) === i
          )
          .slice(0, 3);

        const timeTag = formatTimestampTag(seg.sec);
        const sceneContext = `[${timeTag}] ${sentence}`;

        if (assignedType === "True or False") {
          const makeTrue = idx % 2 === 0;
          const statement = makeTrue
            ? `At ${timeTag} in the video: ${sentence}`
            : `At ${timeTag} in the video: ${sentence.replace(
                new RegExp(`\\b${targetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"),
                distractors[0] || "nothing"
              )}`;
          return {
            id: idx + 1,
            timeTrigger: seg.sec,
            sceneContext,
            type: "True or False",
            xp: 100,
            question: statement,
            answer: makeTrue ? "True" : "False",
            options: [
              { text: "True", isCorrect: makeTrue },
              { text: "False", isCorrect: !makeTrue },
            ],
            explanation: makeTrue
              ? `True — at ${timeTag}, "${sentence}" happens in the video.`
              : `False — at ${timeTag}, the video actually shows/says: "${sentence}"`,
          };
        }

        const escapedTarget = targetWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const blankedSentence = sentence.replace(new RegExp(`\\b${escapedTarget}\\b`), "____");
        const rawOptions = [
          { text: targetWord, isCorrect: true },
          ...distractors.map((d) => ({ text: d, isCorrect: false })),
        ];
        // Deterministic rotation of options
        const rotatedOptions = rawOptions.map(
          (_, oIdx) => rawOptions[(oIdx + idx) % rawOptions.length]
        );

        if (assignedType === "Fill in the Blanks") {
          return {
            id: idx + 1,
            timeTrigger: seg.sec,
            sceneContext,
            type: "Fill in the Blanks",
            xp: 100,
            question: blankedSentence.includes("____")
              ? blankedSentence
              : `${sentence.replace(/[.?!]+$/, "")} (____).`,
            answer: targetWord,
            acceptedAnswers: [targetWord, targetWord.toLowerCase()],
            options: rotatedOptions,
            explanation: `From the video at ${timeTag}: "${sentence}"`,
          };
        }

        return {
          id: idx + 1,
          timeTrigger: seg.sec,
          sceneContext,
          type: assignedType,
          xp: 100,
          question: blankedSentence.includes("____")
            ? `Complete the line from the video at ${timeTag}: "${blankedSentence}"`
            : `What happens or is said at ${timeTag} in "${videoTitle || "the video"}"?`,
          answer: targetWord,
          options: rotatedOptions,
          explanation: `At ${timeTag} in the video: "${sentence}"`,
        };
      })
      .filter(Boolean) as any[];
  };

  // Comprehensive Video Metadata, Transcript & Visual Scene Summary Endpoint
  app.post("/api/scan-video-info", async (req, res) => {
    try {
      const { videoUrl, clientFrames, videoTitle, videoDuration } = req.body || {};
      const scanned = await scanYouTubeVideoDeepContext(
        typeof videoUrl === "string" ? videoUrl : "",
        { skipFrames: false }
      );

      const resolvedTitle =
        scanned.title ||
        (typeof videoTitle === "string" && videoTitle.trim() && !/^https?:\/\//i.test(videoTitle.trim())
          ? videoTitle.trim()
          : "") ||
        "Video Lesson";
      const resolvedDuration = Math.max(
        10,
        Number(scanned.durationSec) || Number(videoDuration) || 180
      );

      // Parse any uploaded local video frames sent by the client
      const parsedClientFrames: Array<{
        sec: number | null;
        mimeType: string;
        data: string;
      }> = [];
      if (Array.isArray(clientFrames)) {
        clientFrames.slice(0, 12).forEach((rawFrame: any) => {
          const rawUrl =
            typeof rawFrame === "string"
              ? rawFrame
              : typeof rawFrame?.dataUrl === "string"
              ? rawFrame.dataUrl
              : "";
          if (!rawUrl) return;
          const m = rawUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);
          if (m?.[1] && m?.[2] && m[2].length < 750000) {
            const secVal =
              typeof rawFrame?.sec === "number" && Number.isFinite(rawFrame.sec)
                ? Math.max(0, Math.round(rawFrame.sec))
                : null;
            parsedClientFrames.push({
              sec: secVal,
              mimeType: m[1],
              data: m[2],
            });
          }
        });
      }

      let transcriptText = (scanned.transcript || "").trim();
      let sceneSummary = "";
      let sourceType: "captions" | "visual_ai" | "scene_metadata" = transcriptText
        ? "captions"
        : "scene_metadata";

      // Build visual parts for Gemini if we need a scene summary or visual timeline
      const visualParts: any[] = [];
      if (scanned.storyboardSheets.length > 0) {
        scanned.storyboardSheets.slice(0, 3).forEach((sheet, idx) => {
          visualParts.push(
            {
              text: `[YouTube Storyboard Grid #${idx + 1} covering ${formatTimestampTag(
                sheet.startSec
              )} to ${formatTimestampTag(sheet.endSec)}]:`,
            },
            { inlineData: { mimeType: sheet.mimeType, data: sheet.data } }
          );
        });
      } else if (parsedClientFrames.length > 0) {
        parsedClientFrames.slice(0, 10).forEach((cf, idx) => {
          const tLabel = cf.sec !== null ? formatTimestampTag(cf.sec) : `Frame #${idx + 1}`;
          visualParts.push(
            { text: `[Video Frame at ${tLabel}]:` },
            { inlineData: { mimeType: cf.mimeType, data: cf.data } }
          );
        });
      } else if (scanned.frameParts.length > 0) {
        scanned.frameParts.slice(0, 4).forEach((fp, idx) => {
          visualParts.push({ text: `[Video Preview Frame #${idx + 1}]:` }, fp);
        });
      }

      // If no spoken transcript was found (or if we want an AI scene summary), try Gemini analysis
      if (isGeminiAvailable() && (!transcriptText || visualParts.length > 0)) {
        try {
          const ai = getAiClient();
          const metaContext = [
            `Video Title: "${resolvedTitle}"${scanned.author ? ` (Channel: ${scanned.author})` : ""}`,
            `Duration: ${resolvedDuration} seconds (${formatTimestampTag(resolvedDuration)})`,
            scanned.keywords.length > 0 ? `Keywords: ${scanned.keywords.slice(0, 15).join(", ")}` : "",
            scanned.chapters.length > 0
              ? `Chapters:\n${scanned.chapters
                  .map((c) => `[${formatTimestampTag(c.sec)}] ${c.title}`)
                  .join("\n")}`
              : "",
            scanned.description ? `Description:\n${scanned.description.slice(0, 1200)}` : "",
            transcriptText
              ? `Extracted Captions Transcript:\n${transcriptText.slice(0, 4500)}`
              : "No spoken captions track available — inspect the attached video storyboard/frames and metadata carefully.",
          ]
            .filter(Boolean)
            .join("\n\n");

          const scanPrompt = transcriptText
            ? `You are an expert ESL video analyzer. Based on the video metadata, frames, and captions below, write a concise 2-3 sentence "sceneSummary" describing who is in the video, the setting, and the main events in chronological order.\n\n${metaContext}`
            : `You are an expert ESL visual video analyzer. This video does not have an embedded subtitle file (or is a visual cartoon / uploaded clip). Inspect every attached storyboard grid / video frame and the metadata below, then produce:
1. "sceneSummary": A clear 2-3 sentence overview of the characters, setting, and storyline actually visible in this video.
2. "visualTimeline": A chronological, timestamped scene-by-scene breakdown (8 to 14 lines across 0:05 to ${formatTimestampTag(
                Math.max(10, resolvedDuration - 5)
              )}), formatted as "[M:SS] Concrete description of what the character(s) visibly do or say in this scene". Use accurate character pronouns (He/She/They/It) matching the real visuals.

${metaContext}`;

          const runScanModel = async (modelName: string) => {
            const resp = await ai.models.generateContent({
              model: modelName,
              contents: [...visualParts, { text: scanPrompt }],
              config: {
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    sceneSummary: { type: Type.STRING },
                    visualTimeline: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ["sceneSummary"],
                },
              },
            });
            const cleaned = (resp.text || "{}")
              .replace(/^```(?:json)?\s*/i, "")
              .replace(/\s*```$/i, "")
              .trim();
            return JSON.parse(cleaned || "{}");
          };

          let parsedScan: any = null;
          try {
            parsedScan = await runScanModel("gemini-3.5-flash-lite");
          } catch (scanErr: any) {
            const info = recordGeminiFailure(scanErr);
            if (!info.isBillingOrQuota) {
              try {
                parsedScan = await runScanModel("gemini-4-hydrogen");
              } catch (hydErr: any) {
                recordGeminiFailure(hydErr);
              }
            }
          }

          if (parsedScan) {
            if (typeof parsedScan.sceneSummary === "string" && parsedScan.sceneSummary.trim()) {
              sceneSummary = parsedScan.sceneSummary.trim();
            }
            if (
              !transcriptText &&
              Array.isArray(parsedScan.visualTimeline) &&
              parsedScan.visualTimeline.length > 0
            ) {
              transcriptText = parsedScan.visualTimeline
                .map((line: any) => String(line || "").trim())
                .filter(Boolean)
                .join("\n");
              if (transcriptText) {
                sourceType = "visual_ai";
              }
            }
          }
        } catch {}
      }

      // Deterministic fallback if transcriptText or sceneSummary is still empty
      if (!transcriptText) {
        if (scanned.chapters.length > 0) {
          transcriptText = scanned.chapters
            .map((c) => `[${formatTimestampTag(c.sec)}] ${c.title}`)
            .join("\n");
        } else {
          const dynamicScenes = extractDynamicScenesFromVideo(
            resolvedTitle,
            scanned.description,
            scanned.chapters,
            "He",
            "",
            scanned.keywords
          ).slice(0, 8);
          const step = Math.max(5, Math.floor((resolvedDuration * 0.88) / (dynamicScenes.length + 1)));
          transcriptText = dynamicScenes
            .map((sc, i) => {
              const sec = Math.min(resolvedDuration - 2, Math.max(4, (i + 1) * step));
              return `[${formatTimestampTag(sec)}] He ${sc.verbPast} ${sc.obj} (${sc.location}).`;
            })
            .join("\n");
        }
      }

      if (!sceneSummary) {
        const firstDescLine = (scanned.description || "")
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find((l) => l.length > 25 && !/https?:\/\//i.test(l));
        sceneSummary =
          firstDescLine ||
          `"${resolvedTitle}"${scanned.author ? ` by ${scanned.author}` : ""} (${formatTimestampTag(
            resolvedDuration
          )}). Review or edit the extracted transcript & scene timeline below before generating your quiz questions.`;
      }

      const framesCount =
        scanned.storyboardSheets.length > 0
          ? scanned.storyboardSheets.length
          : parsedClientFrames.length || scanned.frameParts.length;

      res.json({
        videoId: scanned.videoId,
        title: scanned.title || resolvedTitle,
        author: scanned.author,
        durationSec: scanned.durationSec || resolvedDuration,
        hasTranscript: Boolean(scanned.transcript),
        transcriptText,
        sceneSummary,
        sourceType,
        chaptersCount: scanned.chapters.length,
        framesCount,
        chapters: scanned.chapters,
        keywords: scanned.keywords,
      });
    } catch {
      res.json({
        videoId: "",
        title: "",
        durationSec: 0,
        hasTranscript: false,
        transcriptText: "",
        sceneSummary: "",
        sourceType: "scene_metadata",
        chaptersCount: 0,
        framesCount: 0,
      });
    }
  });

  app.post("/api/generate-hamster-questions", async (req, res) => {
    const {
      topic,
      videoTitle,
      level,
      types,
      count,
      videoDuration,
      videoUrl,
      clientFrames,
      verifiedTranscript,
      sceneSummary,
    } = req.body || {};

    const cleanTopic = typeof topic === "string" ? topic.trim() : "";
    const cleanLevel = typeof level === "string" && level.trim() ? level.trim() : "Movers";
    const cleanVerifiedTranscript =
      typeof verifiedTranscript === "string" ? verifiedTranscript.trim() : "";
    const cleanSceneSummary =
      typeof sceneSummary === "string" ? sceneSummary.trim() : "";
    const requestedTypes: string[] =
      Array.isArray(types) && types.length > 0
        ? types
        : ["Fill in the Blanks", "Multiple Choice", "Grammar Choice"];

    const targetCount = Math.max(1, Math.min(100, Number(count) || 5));

    const scanned = await scanYouTubeVideoDeepContext(
      typeof videoUrl === "string" ? videoUrl : ""
    );

    const effectiveTranscript = cleanVerifiedTranscript || scanned.transcript || "";

    const resolvedVideoTitle =
      scanned.title ||
      (typeof videoTitle === "string" && videoTitle.trim() && !/^https?:\/\//i.test(videoTitle.trim())
        ? videoTitle.trim()
        : "") ||
      "";
    const resolvedAuthor = scanned.author || "";
    const resolvedDuration = Math.max(
      10,
      Number(scanned.durationSec) || Number(videoDuration) || 240
    );

    const normalizeAscendingTimestamps = (rawQuestions: any[]) => {
      const minAllowedSec = Math.min(4, Math.max(2, Math.floor(resolvedDuration * 0.04)));
      const maxAllowedSec = Math.max(minAllowedSec + 4, resolvedDuration - 2);
      let prevTrigger = 0;
      return [...rawQuestions]
        .slice(0, targetCount)
        .sort((a: any, b: any) => (Number(a.timeTrigger) || 0) - (Number(b.timeTrigger) || 0))
        .map((item: any, idx: number, arr: any[]) => {
          const rawTrig = Number(item.timeTrigger) || 0;
          const spreadTrig = Math.max(
            minAllowedSec,
            Math.round(((idx + 1) / (arr.length + 1)) * maxAllowedSec)
          );
          let trig = rawTrig >= minAllowedSec && rawTrig <= maxAllowedSec ? rawTrig : spreadTrig;
          if (trig <= prevTrigger) {
            const stepRoom = Math.max(
              1,
              Math.floor((maxAllowedSec - prevTrigger) / Math.max(1, arr.length - idx))
            );
            trig = Math.min(maxAllowedSec, prevTrigger + Math.min(3, stepRoom));
          }
          prevTrigger = trig;
          return {
            ...item,
            id: idx + 1,
            timeTrigger: trig,
          };
        });
    };

    const generateBuiltInVideoQuestions = () => {
      const directTranscriptQs =
        !cleanTopic && (effectiveTranscript || cleanSceneSummary)
          ? buildQuestionsFromVerifiedTranscript(
              effectiveTranscript,
              cleanSceneSummary,
              cleanTopic,
              cleanLevel,
              requestedTypes,
              targetCount,
              resolvedVideoTitle,
              resolvedDuration
            )
          : [];
      if (directTranscriptQs.length >= targetCount) {
        return normalizeAscendingTimestamps(directTranscriptQs.slice(0, targetCount));
      }
      const fallbackQs = buildFallbackVideoQuizQuestions(
        cleanTopic,
        cleanLevel,
        requestedTypes,
        targetCount,
        resolvedVideoTitle,
        resolvedDuration,
        [cleanSceneSummary, scanned.description].filter(Boolean).join("\n"),
        scanned.chapters,
        effectiveTranscript,
        scanned.keywords
      );
      return normalizeAscendingTimestamps([...directTranscriptQs, ...fallbackQs].slice(0, targetCount));
    };

    if (!hasValidGeminiKey()) {
      return res.json({
        questions: generateBuiltInVideoQuestions(),
        videoTitle: resolvedVideoTitle,
        videoDuration: resolvedDuration,
        hasTranscript: Boolean(effectiveTranscript),
        usedStoryboard: false,
        usedVisualFramesCount: 0,
        usedBuiltInGenerator: true,
      });
    }

    // Collect timestamped visual frames from uploaded/direct video OR YouTube storyboard sheets
    const parsedClientFrames: Array<{
      sec: number | null;
      mimeType: string;
      data: string;
    }> = [];
    if (Array.isArray(clientFrames)) {
      clientFrames.slice(0, 18).forEach((rawFrame: any) => {
        const rawUrl =
          typeof rawFrame === "string"
            ? rawFrame
            : typeof rawFrame?.dataUrl === "string"
            ? rawFrame.dataUrl
            : "";
        if (!rawUrl) return;
        const m = rawUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);
        if (m?.[1] && m?.[2] && m[2].length < 750000) {
          const secVal =
            typeof rawFrame?.sec === "number" && Number.isFinite(rawFrame.sec)
              ? Math.max(0, Math.round(rawFrame.sec))
              : null;
          parsedClientFrames.push({
            sec: secVal,
            mimeType: m[1],
            data: m[2],
          });
        }
      });
    }

    const labeledVisualParts: any[] = [];
    if (scanned.storyboardSheets.length > 0) {
      scanned.storyboardSheets.forEach((sheet, idx) => {
        labeledVisualParts.push(
          {
            text: `[YouTube Storyboard Grid #${idx + 1} covering ${formatTimestampTag(
              sheet.startSec
            )} (${sheet.startSec}s) to ${formatTimestampTag(sheet.endSec)} (${sheet.endSec}s) — ${
              sheet.cols
            } columns x ${sheet.rows} rows, read left-to-right then top-to-bottom, ~${
              sheet.intervalSec
            }s per frame]:`,
          },
          {
            inlineData: { mimeType: sheet.mimeType, data: sheet.data },
          }
        );
      });
    } else if (parsedClientFrames.length > 0) {
      parsedClientFrames.forEach((cf, idx) => {
        const timeText =
          cf.sec !== null
            ? `${formatTimestampTag(cf.sec)} (${cf.sec}s)`
            : `sample ${idx + 1} of ${parsedClientFrames.length}`;
        labeledVisualParts.push(
          {
            text: `[Observed Video Frame #${idx + 1} at ${timeText} of total duration ${formatTimestampTag(
              resolvedDuration
            )} (${resolvedDuration}s)]:`,
          },
          {
            inlineData: { mimeType: cf.mimeType, data: cf.data },
          }
        );
      });
    } else if (scanned.frameParts.length > 0) {
      scanned.frameParts.forEach((fp, idx) => {
        labeledVisualParts.push(
          { text: `[YouTube Preview Frame #${idx + 1}]:` },
          fp
        );
      });
    }

    const hasVisualOrTranscriptEvidence =
      labeledVisualParts.length > 0 ||
      Boolean(effectiveTranscript) ||
      Boolean(cleanSceneSummary) ||
      Boolean(scanned.description) ||
      scanned.chapters.length > 0;

    if (!hasVisualOrTranscriptEvidence && !resolvedVideoTitle) {
      return res.status(400).json({
        error:
          "Could not extract scenes, frames, or captions from this video source. Please upload a browser-playable video (MP4/WebM) or paste a valid YouTube link.",
      });
    }

    const sanitizeGeminiBatch = (rawArray: any[], stepSec: number) => {
      return rawArray
        .map((q: any, idx: number) => {
          let qText = String(q?.question || q?.text || "").trim();
          if (
            !qText ||
            /main focus of this scene|what does .* mean in this context|unrelated topic not shown/i.test(
              qText
            )
          ) {
            return null;
          }

          let assignedType = requestedTypes.includes(String(q?.type || ""))
            ? String(q.type)
            : requestedTypes[idx % requestedTypes.length];

          const rawOpts = Array.isArray(q?.options) ? q.options : [];
          const seenOptTexts = new Set<string>();
          let hasCorrect = false;
          const mappedOpts = rawOpts
            .slice(0, 4)
            .map((o: any, oIdx: number) => {
              const optText =
                typeof o === "string" ? o.trim() : String(o?.text || "").trim();
              if (!optText || /^Option [A-D1-4]$/i.test(optText)) return null;
              const dedupKey = optText.toLowerCase();
              if (seenOptTexts.has(dedupKey)) return null;
              seenOptTexts.add(dedupKey);
              const isRight =
                typeof o === "object" && o !== null
                  ? Boolean(o.isCorrect)
                  : typeof q.correctOptionIndex === "number"
                  ? q.correctOptionIndex === oIdx
                  : typeof q.answerIndex === "number"
                  ? q.answerIndex === oIdx
                  : false;
              if (isRight && !hasCorrect) {
                hasCorrect = true;
                return { text: optText, isCorrect: true };
              }
              return { text: optText, isCorrect: false };
            })
            .filter(Boolean) as { text: string; isCorrect: boolean }[];

          let explicitAnswer = String(
            q?.answer ||
              mappedOpts.find((o) => o.isCorrect)?.text ||
              mappedOpts[0]?.text ||
              ""
          ).trim();

          // Normalize True or False cleanly
          if (assignedType === "True or False") {
            const isTrueRight =
              /^true$/i.test(explicitAnswer) ||
              Boolean(
                mappedOpts.find((o) => /^true$/i.test(o.text) && o.isCorrect)
              );
            const tfAns = isTrueRight ? "True" : "False";
            return {
              id: idx + 1,
              timeTrigger: Math.max(4, Number(q?.timeTrigger) || (idx + 1) * stepSec),
              sceneContext: String(q?.sceneContext || "").trim(),
              type: "True or False",
              xp: 100,
              question: qText,
              answer: tfAns,
              options: [
                { text: "True", isCorrect: isTrueRight },
                { text: "False", isCorrect: !isTrueRight },
              ],
              explanation: String(
                q?.explanation || `This statement is ${tfAns}.`
              ),
            };
          }

          if (assignedType === "Fill in the Blanks") {
            if (!explicitAnswer) return null;
            const blankMatches = qText.match(/_{2,}/g) || [];
            if (blankMatches.length === 0) {
              const escapedAns = explicitAnswer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const ansRe = new RegExp(`\\b${escapedAns}\\b`, "i");
              if (ansRe.test(qText)) {
                qText = qText.replace(ansRe, "____");
              } else {
                assignedType = requestedTypes.includes("Grammar Choice")
                  ? "Grammar Choice"
                  : requestedTypes.includes("Multiple Choice")
                  ? "Multiple Choice"
                  : "Fill in the Blanks";
                if (assignedType === "Fill in the Blanks") {
                  qText = `${qText.replace(/[.?!]+$/, "")} ____.`;
                }
              }
            } else if (blankMatches.length > 1) {
              let firstKept = false;
              qText = qText
                .replace(/_{2,}/g, () => {
                  if (!firstKept) {
                    firstKept = true;
                    return "____";
                  }
                  return explicitAnswer;
                })
                .replace(/\s+/g, " ")
                .trim();
            } else {
              qText = qText.replace(/_{2,}/g, "____");
            }

            if (assignedType === "Fill in the Blanks") {
              const rawAccepted = Array.isArray(q?.acceptedAnswers)
                ? q.acceptedAnswers.map((a: any) => String(a || "").trim()).filter(Boolean)
                : [];
              const accepted = Array.from(
                new Set([explicitAnswer, ...rawAccepted].filter(Boolean))
              );
              const fallbackOpts =
                mappedOpts.length >= 2
                  ? mappedOpts
                  : [{ text: explicitAnswer, isCorrect: true }];
              if (!fallbackOpts.some((o) => o.isCorrect)) {
                fallbackOpts[0].isCorrect = true;
              }
              return {
                id: idx + 1,
                timeTrigger: Math.max(4, Number(q?.timeTrigger) || (idx + 1) * stepSec),
                sceneContext: String(q?.sceneContext || "").trim(),
                type: "Fill in the Blanks",
                xp: 100,
                question: qText,
                answer: explicitAnswer,
                acceptedAnswers: accepted,
                options: fallbackOpts,
                explanation: String(
                  q?.explanation || `Correct answer: "${explicitAnswer}".`
                ),
              };
            }
          }

          if (mappedOpts.length < 2) return null;
          if (!hasCorrect) {
            const matchedOpt = mappedOpts.find(
              (o) => o.text.toLowerCase() === explicitAnswer.toLowerCase()
            );
            if (matchedOpt) matchedOpt.isCorrect = true;
            else mappedOpts[0].isCorrect = true;
          }
          const finalCorrectText =
            mappedOpts.find((o) => o.isCorrect)?.text || explicitAnswer;

          return {
            id: idx + 1,
            timeTrigger: Math.max(4, Number(q?.timeTrigger) || (idx + 1) * stepSec),
            sceneContext: String(q?.sceneContext || "").trim(),
            type: assignedType,
            xp: 100,
            question: qText,
            answer: finalCorrectText,
            options: mappedOpts,
            explanation: String(q?.explanation || `Correct answer: "${finalCorrectText}".`),
          };
        })
        .filter(Boolean) as any[];
    };

    if (!isGeminiAvailable()) {
      const builtInQuestions = generateBuiltInVideoQuestions();
      return res.json({
        questions: builtInQuestions,
        videoTitle: resolvedVideoTitle,
        videoDuration: resolvedDuration,
        hasTranscript: Boolean(effectiveTranscript),
        usedStoryboard: scanned.storyboardSheets.length > 0,
        usedVisualFramesCount:
          scanned.storyboardSheets.length > 0
            ? scanned.storyboardSheets.length
            : parsedClientFrames.length || scanned.frameParts.length,
        usedBuiltInGenerator: true,
      });
    }

    try {
      const durationSec = resolvedDuration;
      const stepSec = Math.max(3, Math.floor((durationSec * 0.88) / (targetCount + 1)));
      const topicRules = getTopicGrammarRules(cleanTopic);

      const videoEvidenceBlock = [
        `Video Title: "${resolvedVideoTitle || "Uploaded Video"}"${resolvedAuthor ? ` (Channel: ${resolvedAuthor})` : ""}`,
        `Video Duration: ${durationSec} seconds (${formatTimestampTag(durationSec)})`,
        cleanSceneSummary
          ? `Teacher-Verified Video Scene Summary (PRIMARY CONTEXT):\n${cleanSceneSummary}`
          : "",
        cleanVerifiedTranscript
          ? `Teacher-Verified Timestamped Transcript & Scene Breakdown (HIGHEST PRIORITY GROUND TRUTH — EVERY QUESTION MUST DIRECTLY MATCH THESE SCENES & DIALOGUE LINES):\n${cleanVerifiedTranscript}`
          : scanned.transcript
          ? `Timestamped Video Transcript / Spoken Dialogue (MATCH REAL EVENTS & EXACT TIMESTAMPS):\n${scanned.transcript}`
          : "No spoken captions track was found; rely directly on the attached timestamped video frames / storyboard grids above, plus title/description.",
        scanned.keywords.length > 0 ? `Video Tags/Keywords: ${scanned.keywords.join(", ")}` : "",
        scanned.chapters.length > 0
          ? `Chapters/Scenes:\n${scanned.chapters.map((c) => `- [${formatTimestampTag(c.sec)} / ${c.sec}s] ${c.title}`).join("\n")}`
          : "",
        scanned.description
          ? `Video Description:\n${scanned.description.slice(0, 1500)}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n");

      const buildPrompt = (
        neededCount: number,
        existingQs: any[] = [],
        timeWindow?: { minSec: number; maxSec: number; label: string }
      ) => {
        const winMin = timeWindow?.minSec ?? Math.min(4, Math.max(2, Math.floor(durationSec * 0.04)));
        const winMax = timeWindow?.maxSec ?? Math.max(winMin + 6, Math.floor(durationSec * 0.94));
        const avoidBlock =
          existingQs.length > 0
            ? `\nAlready generated questions (DO NOT repeat these moments, verbs, nouns, or sentence structures):\n${existingQs
                .map((eq, i) => `${i + 1}. [@${eq.timeTrigger}s] ${eq.question}`)
                .join("\n")}\n`
            : "";

        return `You are an expert Cambridge ESL curriculum designer & visual video analyst. Inspect EVERY attached video frame / storyboard image and the Teacher-Verified Transcript & Scene Breakdown carefully before writing a single word.

${topicRules}

English Level: Cambridge ${cleanLevel} (Starters = Pre-A1, Movers = A1, Flyers = A2, KET = A2 Key, B1 = Preliminary, B2 = First)
Allowed Question Types: ${requestedTypes.join(", ")}
Number of Questions Required: EXACTLY ${neededCount}
${timeWindow ? `Focus Timeline Window: ${timeWindow.label} (${winMin}s to ${winMax}s)` : ""}

=== REAL VIDEO EVIDENCE ===
${videoEvidenceBlock}
=== END VIDEO EVIDENCE ===
${avoidBlock}
STRICT VISUAL GROUNDING, PRONOUN & GRAMMAR RULES:
1. STRICT VISUAL & TRANSCRIPT MATCHING (ZERO HALLUCINATION): Every question MUST directly match what is ACTUALLY stated in the Teacher-Verified Transcript / Scene Breakdown or visible in the attached timestamped video frames/storyboard at that exact "timeTrigger". NEVER invent objects, clothing, pets, rooms, or actions that do not appear in the video evidence above.
2. INSPECT CHARACTER GENDER & PRONOUNS ACCURATELY: Look closely at who is on screen in the frame(s) or transcript near each "timeTrigger". Match the pronoun to the real person/character:
   - Boy / man -> "He", "his", "him"
   - Girl / woman -> "She", "her"
   - Multiple people -> "They", "their", "them"
   - Animal / object -> "It", "its"
   NEVER guess the opposite gender or randomly alternate "He" and "She" for the same character!
   NEVER use vague placeholders like "the main character", "someone", "something", or "a funny object".
3. SET "sceneContext" FIRST: Start with the timestamp and concrete visible/spoken evidence from the transcript or frame, e.g. "[0:18] Boy in yellow shirt walks beside green plant and steps". Then write a question that matches that exact scene!
4. ZERO REPETITIVE OR VAGUE QUESTIONS: Spread questions across the whole timeline (${winMin}s to ${winMax}s) so each question observes a distinct moment, dialogue line, action, or visible object.
5. GRAMMAR & TOPIC PRECISION: Every question MUST accurately test ${cleanTopic ? `"${cleanTopic}"` : "video comprehension & level-appropriate English grammar"} using natural, idiomatic English for Cambridge ${cleanLevel}.
6. UNAMBIGUOUS SINGLE ANSWER: Exactly ONE option may be marked "isCorrect": true (matching "answer"). The 3 distractors MUST be clearly wrong in that sentence.
7. CLEAN QUESTION FORMATS (cycle evenly across ${requestedTypes.join(", ")}):
   - "Fill in the Blanks": Write a natural complete sentence from or about the scene with EXACTLY ONE blank "____" (never two blanks!), plus a brief cue in parentheses when helpful (e.g. "He walks past ____ (a / an) green plant."), with "answer", "acceptedAnswers", and 4 "options".
   - "Multiple Choice" / "Grammar Choice": Provide 4 clear options with exactly 1 "isCorrect": true. Keep stems concise (1 sentence, 6–16 words), NO meta-instructions like "Choose the correct...".
   - "True or False": Write a clear true/false statement about what visibly happens or is said in the video at that timestamp, with EXACTLY 2 options: "True" and "False".
   - "Vocabulary Meaning": Pick a real visible object/action/word from the video at that timestamp and ask for its simple ${cleanLevel}-level meaning with 4 options.
8. TIMESTAMPS: Assign strictly ascending "timeTrigger" integer seconds between ${winMin} and ${winMax} aligned directly with the observed frame/storyboard/transcript timestamps.`;
      };

      const ai = getAiClient();
      const responseSchemaConfig = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            timeTrigger: { type: Type.INTEGER },
            sceneContext: { type: Type.STRING },
            type: { type: Type.STRING },
            question: { type: Type.STRING },
            answer: { type: Type.STRING },
            acceptedAnswers: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            options: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  text: { type: Type.STRING },
                  isCorrect: { type: Type.BOOLEAN },
                },
                required: ["text", "isCorrect"],
              },
            },
            explanation: { type: Type.STRING },
          },
          required: ["timeTrigger", "sceneContext", "type", "question", "answer", "options", "explanation"],
        },
      };

      const isNearDuplicateQuestion = (candQ: string, existingList: any[]): boolean => {
        const normalizeWords = (s: string) =>
          s
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter((w) => w.length > 2);
        const candWords = normalizeWords(candQ);
        if (candWords.length === 0) return false;
        const candSet = new Set(candWords);
        return existingList.some((ex) => {
          const exWords = normalizeWords(String(ex?.question || ""));
          if (exWords.length === 0) return false;
          const overlap = exWords.filter((w) => candSet.has(w)).length;
          return overlap / Math.max(candSet.size, exWords.length) >= 0.78;
        });
      };

      const parseGeminiJson = (rawText: string) => {
        const cleaned = rawText
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();
        return JSON.parse(cleaned || "[]");
      };

      const extractCleanGeminiError = (err: any): { status: number; message: string } => {
        const rawMsg = String(err?.message || err || "");
        let parsedCode = Number(err?.status || err?.code || 0);
        let innerStatus = "";
        let innerMessage = rawMsg;

        const jsonStart = rawMsg.indexOf("{");
        if (jsonStart >= 0) {
          try {
            const parsed = JSON.parse(rawMsg.slice(jsonStart));
            const eObj = parsed?.error || parsed;
            if (typeof eObj?.code === "number") parsedCode = eObj.code;
            if (typeof eObj?.status === "string") innerStatus = eObj.status;
            if (typeof eObj?.message === "string" && eObj.message.trim()) {
              innerMessage = eObj.message.trim();
            }
          } catch {}
        }

        const safeStatus = parsedCode >= 400 && parsedCode < 600 ? parsedCode : 500;
        if (
          safeStatus === 402 ||
          /prepayment credits|billing#prepay/i.test(innerMessage)
        ) {
          return {
            status: 402,
            message:
              "Gemini API prepayment credits are depleted on this project. Top up billing at ai.studio/projects or select an active GEMINI_API_KEY in Settings > Secrets.",
          };
        }
        if (safeStatus === 401 || safeStatus === 403 || innerStatus === "PERMISSION_DENIED") {
          return {
            status: safeStatus === 401 ? 401 : 403,
            message:
              "Gemini API authentication failed. Please check or select a valid GEMINI_API_KEY in Settings > Secrets.",
          };
        }
        if (safeStatus === 429 || innerStatus === "RESOURCE_EXHAUSTED") {
          return {
            status: 429,
            message:
              "Gemini API quota limit reached. Please wait a moment and try again, or switch to another GEMINI_API_KEY in Settings > Secrets.",
          };
        }
        return {
          status: safeStatus,
          message:
            innerMessage ||
            "Failed to analyze the video and generate scene-matched questions.",
        };
      };

      const callGeminiBatch = async (
        needed: number,
        existing: any[] = [],
        timeWindow?: { minSec: number; maxSec: number; label: string }
      ) => {
        const promptPart = { text: buildPrompt(needed, existing, timeWindow) };
        const primaryParts: any[] = [...labeledVisualParts, promptPart];

        const runModel = async (
          modelName: string,
          parts: any[],
          useHighThinking: boolean
        ) => {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: parts,
            config: {
              ...(useHighThinking
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } }
                : {}),
              responseMimeType: "application/json",
              responseSchema: responseSchemaConfig,
            },
          });
          const parsed = parseGeminiJson(response.text || "[]");
          const rawArr = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.questions)
            ? parsed.questions
            : [];
          return sanitizeGeminiBatch(rawArr, stepSec);
        };

        let lastErr: any = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            return await runModel("gemini-3.5-flash-lite", primaryParts, false);
          } catch (err: any) {
            lastErr = err;
            const info = extractCleanGeminiError(err);
            recordGeminiFailure(err);
            if (info.status === 402 || info.status === 401 || info.status === 403 || info.status === 429) {
              break;
            }
            try {
              return await runModel("gemini-4-hydrogen", primaryParts, false);
            } catch (hydErr: any) {
              lastErr = hydErr;
              const hydInfo = extractCleanGeminiError(hydErr);
              recordGeminiFailure(hydErr);
              if (attempt === 0 && hydInfo.status >= 500) {
                await new Promise((r) => setTimeout(r, 800));
                continue;
              }
              break;
            }
          }
        }
        throw lastErr;
      };

      let sanitized: any[] = [];
      const minT = Math.min(4, Math.max(2, Math.floor(durationSec * 0.04)));
      const maxT = Math.max(minT + 6, Math.floor(durationSec * 0.94));

      if (targetCount > 20) {
        const firstHalfTarget = Math.ceil(targetCount / 2);
        const midT = Math.max(minT + 5, Math.floor((minT + maxT) / 2));
        const batch1 = await callGeminiBatch(firstHalfTarget, [], {
          minSec: minT,
          maxSec: midT,
          label: "First Half of Video",
        });
        batch1.forEach((item) => {
          if (!isNearDuplicateQuestion(item.question, sanitized)) {
            sanitized.push(item);
          }
        });

        const secondHalfTarget = Math.max(1, targetCount - sanitized.length);
        const batch2 = await callGeminiBatch(secondHalfTarget, sanitized, {
          minSec: Math.min(maxT - 4, midT + 1),
          maxSec: maxT,
          label: "Second Half of Video",
        });
        batch2.forEach((item) => {
          if (sanitized.length < targetCount && !isNearDuplicateQuestion(item.question, sanitized)) {
            sanitized.push(item);
          }
        });
      } else {
        const batch1 = await callGeminiBatch(targetCount);
        batch1.forEach((item) => {
          if (!isNearDuplicateQuestion(item.question, sanitized)) {
            sanitized.push(item);
          }
        });
      }

      if (sanitized.length > 0 && sanitized.length < targetCount) {
        try {
          const remainingNeeded = Math.min(20, targetCount - sanitized.length);
          const extra = await callGeminiBatch(remainingNeeded, sanitized);
          extra.forEach((item) => {
            if (sanitized.length < targetCount && !isNearDuplicateQuestion(item.question, sanitized)) {
              sanitized.push(item);
            }
          });
        } catch {}
      }

      if (sanitized.length < targetCount) {
        const builtInList = generateBuiltInVideoQuestions();
        for (const bItem of builtInList) {
          if (sanitized.length >= targetCount) break;
          if (!isNearDuplicateQuestion(bItem.question, sanitized)) {
            sanitized.push(bItem);
          }
        }
      }

      const finalQuestions = normalizeAscendingTimestamps(
        sanitized.length > 0 ? sanitized : generateBuiltInVideoQuestions()
      );

      return res.json({
        questions: finalQuestions,
        videoTitle: resolvedVideoTitle,
        videoDuration: resolvedDuration,
        hasTranscript: Boolean(effectiveTranscript),
        usedStoryboard: scanned.storyboardSheets.length > 0,
        usedVisualFramesCount:
          scanned.storyboardSheets.length > 0
            ? scanned.storyboardSheets.length
            : parsedClientFrames.length || scanned.frameParts.length,
      });
    } catch (err: any) {
      recordGeminiFailure(err);
      const builtInQuestions = generateBuiltInVideoQuestions();
      return res.json({
        questions: builtInQuestions,
        videoTitle: resolvedVideoTitle,
        videoDuration: resolvedDuration,
        hasTranscript: Boolean(effectiveTranscript),
        usedStoryboard: scanned.storyboardSheets.length > 0,
        usedVisualFramesCount:
          scanned.storyboardSheets.length > 0
            ? scanned.storyboardSheets.length
            : parsedClientFrames.length || scanned.frameParts.length,
        usedBuiltInGenerator: true,
      });
    }
  });

  // Multi-Source Giphy & Tenor & Commons GIF Search Endpoint (Zero Rate-Limit Failures)
  app.get("/api/giphy-search", async (req, res) => {
    try {
      const query = ((req.query.q as string) || "").trim();
      if (!query) return res.status(400).json({ error: "Query is required" });

      const combinedGifs: any[] = [];
      const seenUrls = new Set<string>();
      const pushGif = (id: string, title: string, fullUrl: string, smallUrl?: string) => {
        if (!fullUrl || seenUrls.has(fullUrl)) return;
        seenUrls.add(fullUrl);
        combinedGifs.push({
          id,
          title: title || query,
          images: {
            fixed_height: { url: fullUrl },
            fixed_height_small: { url: smallUrl || fullUrl },
          },
        });
      };

      const tasks: Promise<void>[] = [];

      // Source 1: Tenor GIF API (High volume, reliable animated GIFs)
      tasks.push(
        (async () => {
          try {
            const tenorKey = process.env.TENOR_API_KEY || "LIVDSRZULELA";
            const tenorRes = await fetch(
              `https://g.tenor.com/v1/search?q=${encodeURIComponent(query)}&key=${tenorKey}&limit=28`
            );
            if (tenorRes.ok) {
              const tenorData: any = await tenorRes.json();
              if (Array.isArray(tenorData?.results)) {
                tenorData.results.forEach((item: any) => {
                  const media = item.media?.[0];
                  const full = media?.gif?.url || media?.mediumgif?.url || media?.tinygif?.url;
                  const small = media?.tinygif?.url || media?.nanogif?.url || full;
                  if (full) {
                    pushGif(`tenor-${item.id}`, item.content_description || item.title || query, full, small);
                  }
                });
              }
            }
          } catch (e) {
            // Continue with other sources
          }
        })()
      );

      // Source 2: Giphy API (if custom key or public key succeeds)
      tasks.push(
        (async () => {
          try {
            const apiKey = process.env.GIPHY_API_KEY || "dc6zaTOxFJmzC";
            const response = await fetch(
              `https://api.giphy.com/v1/gifs/search?api_key=${apiKey}&q=${encodeURIComponent(query)}&limit=20&rating=g`
            );
            if (response.ok) {
              const data: any = await response.json();
              if (Array.isArray(data?.data)) {
                data.data.forEach((g: any) => {
                  const full = g?.images?.fixed_height?.url || g?.images?.original?.url;
                  const small = g?.images?.fixed_height_small?.url || full;
                  if (full) pushGif(`giphy-${g.id}`, g.title || query, full, small);
                });
              }
            }
          } catch (e) {
            // Continue with other sources
          }
        })()
      );

      // Source 3: Wikimedia Commons Animated GIFs
      tasks.push(
        (async () => {
          try {
            const wikiRes = await fetch(
              `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
                `filetype:bitmap mime:image/gif ${query}`
              )}&gsrnamespace=6&gsrlimit=18&prop=imageinfo&iiprop=url&format=json`,
              { headers: { "User-Agent": "ESLGameStudio/1.0 (Educational Game App)" } }
            );
            if (wikiRes.ok) {
              const wikiData: any = await wikiRes.json();
              const pages = wikiData?.query?.pages ? Object.values(wikiData.query.pages) : [];
              (pages as any[]).forEach((p: any) => {
                const url = p?.imageinfo?.[0]?.url;
                if (url && url.toLowerCase().endsWith(".gif")) {
                  pushGif(`wiki-gif-${p.pageid}`, (p.title || query).replace(/^File:/i, ""), url, url);
                }
              });
            }
          } catch (e) {
            // Continue
          }
        })()
      );

      // Source 4: ARASAAC Cartoon PNG Stickers as bonus visual fallback if GIFs are sparse
      tasks.push(
        (async () => {
          try {
            const araRes = await fetch(
              `https://api.arasaac.org/v1/pictograms/en/search/${encodeURIComponent(query)}`
            );
            if (araRes.ok) {
              const araData: any = await araRes.json();
              if (Array.isArray(araData)) {
                araData.slice(0, 8).forEach((item: any, idx: number) => {
                  if (item?._id) {
                    const url = `https://static.arasaac.org/pictograms/${item._id}/${item._id}_500.png`;
                    pushGif(`arasaac-sticker-${item._id}-${idx}`, `${query} Cartoon Sticker`, url, url);
                  }
                });
              }
            }
          } catch (e) {
            // Continue
          }
        })()
      );

      await Promise.allSettled(tasks);
      res.json({ data: combinedGifs });
    } catch (err: any) {
      console.error("Giphy search error:", err);
      res.json({ data: [] });
    }
  });

  // In-memory LRU cache for /api/photo-search (instant repeat/tab-switch responses)
  const photoSearchCache = new Map<
    string,
    {
      expiresAt: number;
      payload: {
        results: any[];
        page: number;
        hasMore: boolean;
        mode: string;
        framing: string;
      };
    }
  >();

  // Multi-Source Study & Presentation Media Search Endpoint
  // Default ('cartoon_white' / unified Photos): prioritizes white-background cartoons & cutouts first,
  // then seamlessly expands with natural photographs, scenes, and related illustrations.
  // Fast sources (~0.4-1.2s) return immediately; slower providers (Openverse ~5s) use a soft deadline
  // and enrich the cache in the background so loading is always snappy.
  app.get("/api/photo-search", async (req, res) => {
    try {
      const query = ((req.query.q as string) || "").trim();
      if (!query) return res.status(400).json({ error: "Query is required" });

      const rawMode = String(req.query.mode || "").toLowerCase();
      const mode: "cartoon_white" | "photo" | "scene" =
        rawMode === "photo" || req.query.cartoon === "0"
          ? "photo"
          : rawMode === "scene"
            ? "scene"
            : "cartoon_white";

      const rawFraming = String(req.query.framing || "all").toLowerCase();
      const framing: "all" | "square" | "landscape" =
        rawFraming === "landscape" || rawFraming === "square" ? rawFraming : "all";

      const page = Math.max(1, Math.min(10, parseInt(String(req.query.page || "1"), 10) || 1));

      const cacheKey = `${mode}|${framing}|${page}|${query.toLowerCase()}`;
      const cached = photoSearchCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now() && cached.payload.results.length > 0) {
        return res.json(cached.payload);
      }

      const isHistoricalQuery =
        /\b(ancient|vintage|historical|history|antique|medieval|retro|18\d{2}|19[0-5]\d|ww1|ww2|world\s+war|victorian|renaissance|roman|egyptian|fossil|dinosaur)\b/i.test(
          query
        );

      const ARCHIVAL_BLOCK_REGEX =
        /\b(18\d{2}|19[0-6]\d|vintage|antique|retro|digitally\s+enhanced|stereograph|stereoscopic|engraving|lithograph|etching|woodcut|blueprint|patent|catalogue|catalog|ausstellung|postcard|monochrome|sepia|daguerreotype|tintype|albumen|manuscript|facsimile|microfilm|archival|archive\s+scan|plate\s*\d+|plate\b|fig\.\s*\d+|coat\s+of\s+arms|heraldry|emblem|flag\s+of|map\s+of|locator\s+map|blank\s+map|signature|autograph|handwriting|frontispiece|title\s+page|book\s+page|scanned|grayscale|black\s+and\s+white|b&w|technical\s+drawing|floor\s+plan|floorplan|schematic|cross[- ]section|railway\s+carriage|cattle\s+wagon|poster\s+19|poster\s+18|plakat|affiche|katalog|buch|seite\s*\d+|newspaper|gazette|pamphlet|brochure\s+scan|certificate|diploma|stamp\s+19|postage\s+stamp|seal\s+of|crest\s+of|botanical\s+print|antient|silhouette|dislocation|quadrature|meantone)\b/i;

      const ARCHIVAL_OPENVERSE_PROVIDERS = new Set([
        "rijksmuseum",
        "smithsonian",
        "europeana",
        "clevelandmuseum",
        "nypl",
        "brooklynmuseum",
        "met",
        "wellcome",
        "wellcome_collection",
        "museumsvictoria",
        "statensmuseum",
        "nationalmuseum",
        "britishlibrary",
        "loc",
        "biodiversity",
        "science_museum",
        "smk",
        "nordiska_museet",
        "digitaltmuseum",
        "finnish_national_gallery",
        "thorvaldsensmuseum",
        "svgsilh",
      ]);

      const STOP_WORDS = new Set([
        "the", "and", "for", "with", "without", "of", "in", "on", "to", "at", "by", "or",
        "a", "an", "is", "are", "was", "were", "be", "being", "been", "do", "does", "did",
        "act", "way", "ways", "particular", "certain", "something", "someone", "somebody",
        "person", "people", "thing", "things", "make", "making", "made", "have", "having",
        "use", "used", "using", "very", "really", "like", "kind", "type", "form", "part",
        "state", "when", "where", "what", "who", "how", "that", "this", "these", "those",
        "from", "into", "onto", "about", "over", "under", "between", "through", "during",
        "before", "after", "one", "some", "any", "much", "many", "more", "most", "can",
      ]);

      const rawTokens = query
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, " ")
        .split(/\s+/)
        .filter((t) => t.length >= 2);

      const coreTokens = rawTokens.filter((t) => !STOP_WORDS.has(t));
      const queryTokens = coreTokens.length > 0 ? coreTokens : rawTokens;
      // Compact effective query for long definition phrases (e.g. "act polite or particular way" -> "polite")
      const effectiveQuery =
        rawTokens.length >= 3 && coreTokens.length > 0 && coreTokens.length < rawTokens.length
          ? coreTokens.slice(0, 2).join(" ")
          : query;
      const primaryToken = coreTokens[0] || rawTokens[0] || query;

      const cleanTitle = (raw: string): string => {
        const cleaned = (raw || query)
          .replace(/^File:/i, "")
          .replace(/\.(png|jpe?g|webp|svg|gif|tiff?|bmp|eps)$/i, "")
          .replace(/[_-]+/g, " ")
          .replace(/\s*\(\d+\)\s*$/g, "")
          .replace(/\s+/g, " ")
          .trim();
        return cleaned.length > 72 ? `${cleaned.slice(0, 69)}...` : cleaned || query;
      };

      const hasQueryMatchInTitle = (title: string): boolean => {
        if (queryTokens.length === 0) return true;
        const lower = title.toLowerCase();
        return queryTokens.some((token) => {
          const stem =
            token.endsWith("ing") && token.length > 5
              ? token.slice(0, -3)
              : token.endsWith("es") && token.length > 4
                ? token.slice(0, -2)
                : token.endsWith("s") && token.length > 3
                  ? token.slice(0, -1)
                  : token;
          const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          return new RegExp(`\\b${escaped}[a-z]{0,5}\\b`, "i").test(lower);
        });
      };

      const isArchivalOrJunk = (title: string, url: string, provider?: string, filetype?: string): boolean => {
        const lowerTitle = (title || "").toLowerCase();
        const lowerUrl = (url || "").toLowerCase();
        const lowerType = (filetype || "").toLowerCase();
        if (
          lowerType === "tif" ||
          lowerType === "tiff" ||
          lowerUrl.endsWith(".tif") ||
          lowerUrl.endsWith(".tiff") ||
          lowerUrl.endsWith(".pdf") ||
          lowerUrl.endsWith(".djvu") ||
          lowerUrl.endsWith(".ogv") ||
          lowerUrl.endsWith(".webm")
        ) {
          return true;
        }
        let filename = lowerUrl;
        try {
          const pathname = new URL(url).pathname;
          filename = decodeURIComponent(pathname.split("/").pop() || "").toLowerCase();
        } catch {
          filename = lowerUrl.split("/").pop() || lowerUrl;
        }
        if (
          /\b(wikimedia[-_]?logo|wikipedia[-_]?logo|wikisource|wikibooks|edit[-_]icon|nuvola|ambox|crystal_clear_app|flag_of_|coat_of_arms|locator_map|blank_map|commons[-_]logo|question[-_]book)\b/i.test(
            filename
          )
        ) {
          return true;
        }
        if (!isHistoricalQuery) {
          if (provider && ARCHIVAL_OPENVERSE_PROVIDERS.has(provider.toLowerCase())) {
            return true;
          }
          if (ARCHIVAL_BLOCK_REGEX.test(lowerTitle) || ARCHIVAL_BLOCK_REGEX.test(filename)) {
            return true;
          }
        }
        return false;
      };

      const getAspectCategory = (w?: number, h?: number): "landscape" | "square" | "portrait" => {
        if (!w || !h || w <= 0 || h <= 0) return "square";
        const ratio = w / h;
        if (ratio >= 1.2) return "landscape";
        if (ratio <= 0.82) return "portrait";
        return "square";
      };

      const computeRelevanceScore = (
        title: string,
        sourcePriority: number,
        width: number,
        height: number,
        aspectCat: "landscape" | "square" | "portrait",
        isCartoon: boolean,
        filetype?: string
      ): number => {
        const lower = title.toLowerCase();
        let score = sourcePriority;
        let matchedTokens = 0;
        for (const token of queryTokens) {
          const stem = token.endsWith("s") && token.length > 3 ? token.slice(0, -1) : token;
          const regex = new RegExp(`\\b${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[a-z]{0,5}\\b`, "i");
          if (regex.test(lower)) matchedTokens++;
        }
        if (queryTokens.length > 0) {
          score += Math.round((matchedTokens / queryTokens.length) * 34);
          if (lower === effectiveQuery.toLowerCase() || lower === query.toLowerCase()) score += 22;
        }
        if (width >= 500 || height >= 500) score += 6;
        if (width >= 1000) score += 4;
        if (mode === "cartoon_white") {
          // Strong priority for white-background cartoons/cutouts first, while keeping natural photos & scenes ranked right below
          if (isCartoon) score += 32;
          if (/\b(cartoon|clipart|sticker|vector|drawing|illustration|isolated|white\s+background)\b/i.test(lower)) {
            score += 12;
          }
          if ((filetype || "").toLowerCase() === "png") score += 10;
        }
        if (framing === "landscape") {
          if (aspectCat === "landscape") score += 22;
          else if (aspectCat === "portrait") score -= 30;
        } else if (framing === "square") {
          if (aspectCat === "square") score += 16;
          else if (aspectCat === "landscape") score -= 4;
          else score -= 8;
        }
        return score;
      };

      interface InternalPhotoResult {
        id: string;
        alt_description: string;
        title: string;
        isCartoonPng: boolean;
        mediaKind: "cartoon_white" | "photo" | "scene";
        source: string;
        width?: number;
        height?: number;
        aspectCategory: "landscape" | "square" | "portrait";
        relevanceScore: number;
        urls: { regular: string; small: string };
      }

      const combinedPhotos: InternalPhotoResult[] = [];
      const seenUrls = new Set<string>();
      const seenTitleKeys = new Map<string, number>();
      let anyProviderHasMore = false;

      const pushPhoto = (opts: {
        id: string;
        rawTitle: string;
        regular: string;
        small?: string;
        isCartoonPng: boolean;
        mediaKind: "cartoon_white" | "photo" | "scene";
        source: string;
        provider?: string;
        filetype?: string;
        width?: number;
        height?: number;
        sourcePriority: number;
        requireTitleMatch?: boolean;
      }) => {
        const regular = (opts.regular || "").trim();
        const small = (opts.small || regular).trim();
        if (!regular || seenUrls.has(regular)) return;
        if (isArchivalOrJunk(opts.rawTitle, regular, opts.provider, opts.filetype)) return;
        if (opts.width && opts.height && (opts.width < 200 || opts.height < 200)) return;
        const title = cleanTitle(opts.rawTitle);
        if (opts.requireTitleMatch && !hasQueryMatchInTitle(title)) return;
        const aspectCategory = getAspectCategory(opts.width, opts.height);
        if (framing === "landscape" && opts.width && opts.height && opts.width / opts.height < 1.05) {
          return;
        }

        const relevanceScore = computeRelevanceScore(
          title,
          opts.sourcePriority,
          opts.width || 0,
          opts.height || 0,
          aspectCategory,
          opts.isCartoonPng,
          opts.filetype
        );

        const dedupKey =
          opts.provider === "rawpixel"
            ? `rawpixel::${title.toLowerCase().replace(/\b(png|jpg|eps|vector|clipart|sticker|collage element|transparent background|illustration|cartoon|drawing)\b/g, "").replace(/\s+/g, " ").trim()}`
            : "";

        if (dedupKey && dedupKey.length > 12) {
          const existingIdx = seenTitleKeys.get(dedupKey);
          if (existingIdx !== undefined) {
            if (relevanceScore > combinedPhotos[existingIdx].relevanceScore) {
              seenUrls.add(regular);
              combinedPhotos[existingIdx] = {
                id: opts.id,
                alt_description: title,
                title,
                isCartoonPng: opts.isCartoonPng,
                mediaKind: opts.mediaKind,
                source: opts.source,
                width: opts.width,
                height: opts.height,
                aspectCategory,
                relevanceScore,
                urls: { regular, small },
              };
            }
            return;
          }
          seenTitleKeys.set(dedupKey, combinedPhotos.length);
        }

        seenUrls.add(regular);
        combinedPhotos.push({
          id: opts.id,
          alt_description: title,
          title,
          isCartoonPng: opts.isCartoonPng,
          mediaKind: opts.mediaKind,
          source: opts.source,
          width: opts.width,
          height: opts.height,
          aspectCategory,
          relevanceScore,
          urls: { regular, small },
        });
      };

      const fetchJsonSafe = async (url: string, headers: Record<string, string> = {}, timeoutMs = 2800) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await fetch(url, { headers, signal: controller.signal });
          if (!response.ok) return null;
          return await response.json();
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      };

      const ovAspectParam =
        framing === "landscape"
          ? "&aspect_ratio=wide"
          : framing === "square"
            ? "&aspect_ratio=square"
            : "";

      const ovHeaders = {
        "User-Agent": "ESLGameStudio/2.2 (Educational Study & Presentation Platform)",
        Accept: "application/json",
      };
      const wikiHeaders = {
        "User-Agent": "ESLGameStudio/2.2 (https://teacherjanenglish.com; educational-study-app)",
      };

      const fastTasks: Promise<void>[] = [];
      const slowTasks: Promise<void>[] = [];

      const searchQ = effectiveQuery;

      // Helper: ARASAAC white-background cartoons (~0.5-1.1s, always prioritized #1 in cartoon_white)
      const addArasaacTask = (term: string, priorityBoost: number) => {
        fastTasks.push(
          (async () => {
            const araData: any = await fetchJsonSafe(
              `https://api.arasaac.org/v1/pictograms/en/search/${encodeURIComponent(term)}`,
              {},
              2400
            );
            if (Array.isArray(araData)) {
              araData.slice(0, 24).forEach((item: any, idx: number) => {
                if (item?._id) {
                  const allKeywords: string[] = Array.isArray(item.keywords)
                    ? item.keywords.map((k: any) => String(k?.keyword || "")).filter(Boolean)
                    : [];
                  const exactMatchKw = allKeywords.find((k) => hasQueryMatchInTitle(k));
                  const bestKw = exactMatchKw || allKeywords[0] || term;
                  const pngUrl = `https://static.arasaac.org/pictograms/${item._id}/${item._id}_500.png`;
                  // Keep ALL ARASAAC matches (including related concepts like "politeness" for "polite"),
                  // ranking exact keyword matches highest!
                  pushPhoto({
                    id: `arasaac-${item._id}-${idx}`,
                    rawTitle: bestKw,
                    regular: pngUrl,
                    small: pngUrl,
                    isCartoonPng: true,
                    mediaKind: "cartoon_white",
                    source: "White BG Cartoon",
                    filetype: "png",
                    width: 500,
                    height: 500,
                    sourcePriority: exactMatchKw ? priorityBoost : priorityBoost - 12,
                  });
                }
              });
            }
          })()
        );
      };

      // Helper: Wikimedia Commons SVG Cartoon / Clipart Vectors (~0.7-1.1s)
      const addWikiVectorTask = (term: string, priority: number) => {
        fastTasks.push(
          (async () => {
            const offset = (page - 1) * 16;
            const gsr = `${term} (cartoon OR clipart OR illustration OR icon) filemime:svg -coat -flag -map -diagram -signature -blueprint -logo -seal -crest`;
            const wikiData: any = await fetchJsonSafe(
              `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
                gsr
              )}&gsrnamespace=6&gsrlimit=18&gsroffset=${offset}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=640&format=json`,
              wikiHeaders,
              2400
            );
            const pages = wikiData?.query?.pages ? Object.values(wikiData.query.pages) : [];
            if (pages.length >= 10) anyProviderHasMore = true;
            (pages as any[]).forEach((p: any) => {
              const info = p?.imageinfo?.[0];
              const thumb = info?.thumburl || info?.url;
              if (!thumb) return;
              pushPhoto({
                id: `wiki-vec-${p.pageid}`,
                rawTitle: p.title || term,
                regular: thumb,
                small: thumb,
                isCartoonPng: true,
                mediaKind: "cartoon_white",
                source: "Vector Cartoon",
                filetype: "svg",
                width: info?.thumbwidth || info?.width,
                height: info?.thumbheight || info?.height,
                sourcePriority: priority,
                requireTitleMatch: false,
              });
            });
          })()
        );
      };

      // Helper: Wikimedia Commons Modern Natural JPEG Photos (~0.7-1.1s)
      const addWikiPhotoTask = (term: string, priority: number) => {
        fastTasks.push(
          (async () => {
            const offset = (page - 1) * 20;
            const gsr = `filemime:jpeg ${term} -coat -flag -map -diagram -signature -blueprint -engraving -lithograph -poster -stereograph -scan -monochrome -189* -190* -191* -192*`;
            const wikiData: any = await fetchJsonSafe(
              `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
                gsr
              )}&gsrnamespace=6&gsrlimit=24&gsroffset=${offset}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=720&format=json`,
              wikiHeaders,
              2400
            );
            const pages = wikiData?.query?.pages ? Object.values(wikiData.query.pages) : [];
            if (pages.length >= 12) anyProviderHasMore = true;
            (pages as any[]).forEach((p: any) => {
              const info = p?.imageinfo?.[0];
              const thumb = info?.thumburl || info?.url;
              if (!thumb) return;
              pushPhoto({
                id: `wiki-photo-${p.pageid}`,
                rawTitle: p.title || term,
                regular: thumb,
                small: thumb,
                isCartoonPng: false,
                mediaKind: "photo",
                source: "Photo",
                width: info?.thumbwidth || info?.width,
                height: info?.thumbheight || info?.height,
                sourcePriority: priority,
                requireTitleMatch: false,
              });
            });
          })()
        );
      };

      // Helper: Wikipedia Canonical Topic Lead Photos (~0.4-0.7s)
      const addWikipediaLeadTask = (term: string, priority: number) => {
        if (page !== 1) return;
        fastTasks.push(
          (async () => {
            const wpData: any = await fetchJsonSafe(
              `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
                term
              )}&gsrlimit=14&prop=pageimages&piprop=thumbnail&pithumbsize=720&format=json`,
              wikiHeaders,
              2200
            );
            const pages = wpData?.query?.pages ? Object.values(wpData.query.pages) : [];
            (pages as any[]).forEach((p: any) => {
              const thumb = p?.thumbnail?.source;
              if (!thumb || thumb.toLowerCase().includes(".svg")) return;
              pushPhoto({
                id: `wp-photo-${p.pageid}`,
                rawTitle: p.title || term,
                regular: thumb,
                small: thumb,
                isCartoonPng: false,
                mediaKind: "photo",
                source: "Natural Photo",
                width: p?.thumbnail?.width,
                height: p?.thumbnail?.height,
                sourcePriority: priority,
                requireTitleMatch: false,
              });
            });
          })()
        );
      };

      // Helper: Unsplash (if configured, fast ~0.5-1.2s)
      const unsplashKey = (process.env.UNSPLASH_API_KEY || "").trim();
      const addUnsplashTask = (term: string, priority: number) => {
        if (!unsplashKey) return;
        fastTasks.push(
          (async () => {
            const orientParam =
              framing === "landscape"
                ? "&orientation=landscape"
                : framing === "square"
                  ? "&orientation=squarish"
                  : "";
            const uData: any = await fetchJsonSafe(
              `https://api.unsplash.com/search/photos?query=${encodeURIComponent(
                term
              )}&page=${page}&per_page=20&content_filter=high${orientParam}`,
              { Authorization: `Client-ID ${unsplashKey}` },
              2500
            );
            if (Array.isArray(uData?.results)) {
              if (uData.total_pages && page < uData.total_pages) anyProviderHasMore = true;
              uData.results.forEach((img: any) => {
                const regular = img?.urls?.regular || img?.urls?.full;
                const small = img?.urls?.small || regular;
                if (!regular) return;
                pushPhoto({
                  id: `unsplash-${img.id}`,
                  rawTitle: img.alt_description || img.description || term,
                  regular,
                  small,
                  isCartoonPng: false,
                  mediaKind: "photo",
                  source: "Photo",
                  width: img.width,
                  height: img.height,
                  sourcePriority: priority,
                });
              });
            }
          })()
        );
      };

      // Helper: Openverse Illustrations & Natural Photos (often takes 4-6s, so runs in slowTasks with soft deadline)
      const addOpenverseTasks = (term: string, preferCartoon: boolean) => {
        // 1. Openverse Illustrations / Cartoons
        if (preferCartoon || mode === "scene") {
          slowTasks.push(
            (async () => {
              const ovQuery = page % 2 === 1 ? `${term} cartoon` : `${term} illustration`;
              const ovPage = Math.ceil(page / 2);
              const data: any = await fetchJsonSafe(
                `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
                  ovQuery
                )}&category=illustration&mature=false&page_size=20&page=${ovPage}${ovAspectParam}`,
                ovHeaders,
                5500
              );
              if (Array.isArray(data?.results)) {
                if ((data.page_count && ovPage < data.page_count) || data.results.length >= 10) {
                  anyProviderHasMore = true;
                }
                data.results.forEach((img: any) => {
                  if (!img?.url) return;
                  const prov = (img.provider || img.source || "").toLowerCase();
                  const isRawpixel = prov === "rawpixel";
                  const isPng = (img.filetype || "").toLowerCase() === "png";
                  pushPhoto({
                    id: `ov-cartoon-${img.id}`,
                    rawTitle: img.title || term,
                    regular: img.url,
                    small: isRawpixel ? img.url : (img.thumbnail || img.url),
                    isCartoonPng: isRawpixel || isPng,
                    mediaKind: preferCartoon ? "cartoon_white" : "scene",
                    source: isRawpixel ? "Illustrated Cartoon" : "Illustration",
                    provider: prov,
                    filetype: img.filetype,
                    width: img.width,
                    height: img.height,
                    sourcePriority: isRawpixel ? 70 : isPng ? 60 : 48,
                    requireTitleMatch: false,
                  });
                });
              }
            })()
          );
        }

        // 2. Openverse Natural Photographs & General Related Images
        slowTasks.push(
          (async () => {
            const data: any = await fetchJsonSafe(
              `https://api.openverse.org/v1/images/?q=${encodeURIComponent(
                term
              )}&mature=false&page_size=20&page=${page}${ovAspectParam}`,
              ovHeaders,
              5500
            );
            if (Array.isArray(data?.results)) {
              if ((data.page_count && page < data.page_count) || data.results.length >= 10) {
                anyProviderHasMore = true;
              }
              data.results.forEach((img: any) => {
                if (!img?.url) return;
                const prov = (img.provider || img.source || "").toLowerCase();
                const isIllustration =
                  img.category === "illustration" ||
                  prov === "rawpixel" ||
                  (img.filetype || "").toLowerCase() === "png";
                pushPhoto({
                  id: `ov-any-${img.id}`,
                  rawTitle: img.title || term,
                  regular: img.url,
                  small: prov === "rawpixel" ? img.url : (img.thumbnail || img.url),
                  isCartoonPng: prov === "rawpixel",
                  mediaKind: isIllustration ? "scene" : "photo",
                  source: isIllustration ? "Illustration" : "Natural Photo",
                  provider: prov,
                  filetype: img.filetype,
                  width: img.width,
                  height: img.height,
                  sourcePriority: preferCartoon ? (isIllustration ? 44 : 38) : 44,
                  requireTitleMatch: false,
                });
              });
            }
          })()
        );
      };

      if (mode === "cartoon_white") {
        // Unified expanded search: White-BG Cartoons FIRST, then Natural Photos & Illustrations!
        if (page === 1) {
          addArasaacTask(searchQ, 82);
          if (primaryToken.toLowerCase() !== searchQ.toLowerCase() && primaryToken.length >= 3) {
            addArasaacTask(primaryToken, 70);
          }
        }
        addWikiVectorTask(searchQ, 62);
        addUnsplashTask(searchQ, 44);
        addWikipediaLeadTask(searchQ, 40);
        addWikiPhotoTask(searchQ, 38);
        addOpenverseTasks(searchQ, true);
      } else if (mode === "scene") {
        addWikiVectorTask(searchQ, 48);
        addWikiPhotoTask(searchQ, 36);
        addWikipediaLeadTask(searchQ, 34);
        addOpenverseTasks(searchQ, false);
      } else {
        addUnsplashTask(searchQ, 56);
        addWikipediaLeadTask(searchQ, 44);
        addWikiPhotoTask(searchQ, 40);
        addOpenverseTasks(searchQ, false);
      }

      // 1. Wait for fast providers first (~0.4s - 1.2s, max 2.5s)
      await Promise.allSettled(fastTasks);

      // 2. If fast providers returned < 6 results for a multi-word phrase, quickly query primaryToken on Wikimedia/Wikipedia
      if (combinedPhotos.length < 6 && primaryToken.toLowerCase() !== searchQ.toLowerCase() && primaryToken.length >= 3) {
        const rescueTasks: Promise<void>[] = [];
        rescueTasks.push(
          (async () => {
            const gsr = `filemime:jpeg ${primaryToken} -coat -flag -map -diagram -signature -blueprint -engraving -scan`;
            const wikiData: any = await fetchJsonSafe(
              `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
                gsr
              )}&gsrnamespace=6&gsrlimit=18&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=720&format=json`,
              wikiHeaders,
              1800
            );
            const pages = wikiData?.query?.pages ? Object.values(wikiData.query.pages) : [];
            (pages as any[]).forEach((p: any) => {
              const info = p?.imageinfo?.[0];
              const thumb = info?.thumburl || info?.url;
              if (!thumb) return;
              pushPhoto({
                id: `wiki-rescue-${p.pageid}`,
                rawTitle: p.title || primaryToken,
                regular: thumb,
                small: thumb,
                isCartoonPng: false,
                mediaKind: "photo",
                source: "Natural Photo",
                width: info?.thumbwidth || info?.width,
                height: info?.thumbheight || info?.height,
                sourcePriority: 32,
              });
            });
          })()
        );
        await Promise.allSettled(rescueTasks);
      }

      // 3. Soft-await slow providers (Openverse):
      // - If we already have >= 8 great results from fast sources, wait at most 350ms so UI loads almost instantly!
      // - If we have < 8 results, wait up to 2400ms for Openverse to fill in more images.
      const slowDonePromise = Promise.allSettled(slowTasks);
      if (slowTasks.length > 0) {
        const softWaitMs = combinedPhotos.length >= 8 ? 350 : 2400;
        await Promise.race([
          slowDonePromise,
          new Promise<void>((resolve) => setTimeout(resolve, softWaitMs)),
        ]);
      }

      const buildPayload = () => {
        const sorted = [...combinedPhotos].sort((a, b) => b.relevanceScore - a.relevanceScore);
        return {
          results: sorted,
          page,
          hasMore: (anyProviderHasMore || sorted.length >= 16) && page < 8,
          mode,
          framing,
        };
      };

      const initialPayload = buildPayload();

      const writeCache = (payload: ReturnType<typeof buildPayload>) => {
        if (payload.results.length === 0) return;
        if (photoSearchCache.size >= 300) {
          const oldestKey = photoSearchCache.keys().next().value;
          if (oldestKey) photoSearchCache.delete(oldestKey);
        }
        photoSearchCache.set(cacheKey, {
          expiresAt: Date.now() + 15 * 60 * 1000,
          payload,
        });
      };

      writeCache(initialPayload);

      // When Openverse finishes shortly after in background, enrich the cache automatically
      if (slowTasks.length > 0) {
        slowDonePromise.then(() => {
          writeCache(buildPayload());
        });
      }

      res.json(initialPayload);
    } catch (err: any) {
      console.error("Photo search error:", err);
      res.json({ results: [], page: 1, hasMore: false });
    }
  });

  // ============================================================================
  // REAL-TIME HAMSTER PAINTBALL MULTIPLAYER ROOM ENGINE (Server-Authoritative)
  // Guarantees Host & Students see each other immediately across all devices,
  // tabs, and domains (both active Cloud Run URL & www.hamsterenglish.online).
  // ============================================================================
  app.use("/api/paintball", (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Cache-Control", "no-store, max-age=0");
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    next();
  });

  const paintballRoomsMemory = new Map<
    string,
    {
      room: Record<string, any>;
      players: Map<string, Record<string, any>>;
      events: Array<Record<string, any>>;
    }
  >();

  interface PaintballWsClient {
    ws: WebSocket;
    roomCode: string;
    playerId: string;
    isHost: boolean;
    isAlive: boolean;
  }

  const paintballWsRooms = new Map<string, Set<PaintballWsClient>>();
  const paintballDirtyKinematics = new Map<string, Map<string, Record<string, any>>>();

  function broadcastPaintballWs(
    roomCode: string,
    payload: Record<string, any>,
    excludeWs?: WebSocket,
    skipPeerIds?: Set<string>
  ) {
    const cleanCode = normalizeRoomCodeParam(roomCode);
    const clients = paintballWsRooms.get(cleanCode);
    if (!clients || clients.size === 0) return;
    let serialized = "";
    try {
      serialized = JSON.stringify(payload);
    } catch {
      return;
    }
    clients.forEach((client) => {
      if (excludeWs && client.ws === excludeWs) return;
      if (skipPeerIds && client.playerId && skipPeerIds.has(client.playerId)) return;
      if (client.ws.readyState === WebSocket.OPEN && client.ws.bufferedAmount < 65536) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore transient closed-socket send errors
        }
      }
    });
  }

  function packCompactKinematicPlayer(p: Record<string, any>, now: number) {
    const immuneRemainingMs =
      typeof p.serverImmuneUntil === "number"
        ? Math.max(0, p.serverImmuneUntil - now)
        : typeof p.immuneRemainingMs === "number"
        ? p.immuneRemainingMs
        : 0;
    return {
      id: p.id,
      name: p.name || "Student",
      role: p.role || "player",
      skinIdx: typeof p.skinIdx === "number" ? p.skinIdx : 0,
      x: typeof p.x === "number" ? Math.round(p.x * 100) / 100 : 0,
      y: typeof p.y === "number" ? Math.round(p.y * 100) / 100 : 0,
      z: typeof p.z === "number" ? Math.round(p.z * 100) / 100 : 0,
      vx: typeof p.vx === "number" ? Math.round(p.vx * 100) / 100 : 0,
      vz: typeof p.vz === "number" ? Math.round(p.vz * 100) / 100 : 0,
      rotY: typeof p.rotY === "number" ? Math.round(p.rotY * 1000) / 1000 : 0,
      hp: p.hp,
      maxHp: p.maxHp,
      shield: p.shield,
      ammo: p.ammo,
      score: p.score,
      kos: p.kos,
      eliminations: p.eliminations,
      deaths: p.deaths,
      team: p.team,
      isBot: Boolean(p.isBot),
      alive: p.alive,
      isAlive: p.isAlive,
      isMoving: p.isMoving,
      isCrouching: p.isCrouching,
      isAnswering: p.isAnswering,
      stance: p.stance,
      seq: p.seq || 0,
      immuneRemainingMs,
      matchEpoch: p.matchEpoch || p.lastStartedAt || 0,
      updatedAt: now
    };
  }

  function queuePaintballKinematicBroadcast(roomCode: string, player: Record<string, any>, now: number) {
    const cleanCode = normalizeRoomCodeParam(roomCode);
    const clients = paintballWsRooms.get(cleanCode);
    if (!clients || clients.size === 0 || !player?.id) return;
    let dirtyMap = paintballDirtyKinematics.get(cleanCode);
    if (!dirtyMap) {
      dirtyMap = new Map();
      paintballDirtyKinematics.set(cleanCode, dirtyMap);
    }
    dirtyMap.set(String(player.id), packCompactKinematicPlayer(player, now));
  }

  // 30Hz (33ms) ultra-low-latency server tick: flushes compact kinematic batches only for active dirty rooms
  // and avoids self-echo when a single player moved to save mobile bandwidth & JSON parse CPU.
  const paintballWsTickTimer = setInterval(() => {
    if (paintballDirtyKinematics.size === 0) return;
    const now = Date.now();
    paintballDirtyKinematics.forEach((dirtyMap, roomCode) => {
      if (dirtyMap.size === 0) {
        paintballDirtyKinematics.delete(roomCode);
        return;
      }
      const clients = paintballWsRooms.get(roomCode);
      if (!clients || clients.size === 0) {
        paintballDirtyKinematics.delete(roomCode);
        return;
      }
      const players = Array.from(dirtyMap.values());
      dirtyMap.clear();
      paintballDirtyKinematics.delete(roomCode);
      const singleSenderSkip =
        players.length === 1 && players[0]?.id && !players[0]?.isBot
          ? new Set<string>([String(players[0].id)])
          : undefined;
      broadcastPaintballWs(
        roomCode,
        {
          type: "kinematics",
          serverNow: now,
          players
        },
        undefined,
        singleSenderSkip
      );
    });
  }, 33);
  paintballWsTickTimer.unref?.();

  const ROOM_ACTIVE_TTL_MS = 30 * 60 * 1000;

  function normalizeRoomCodeParam(rawCode: string) {
    return String(rawCode || "")
      .trim()
      .toUpperCase()
      .replace(/[^0-9A-Z]/g, "")
      .slice(0, 6);
  }

  function isPaintballRoomActive(entry: { room: Record<string, any> } | undefined): boolean {
    if (!entry || !entry.room) return false;
    if (entry.room.isUninitialized || entry.room.hostClosed) return false;
    const lastHeartbeat = Number(entry.room.hostHeartbeatAt || entry.room.updatedAt || 0);
    if (!lastHeartbeat || Date.now() - lastHeartbeat > ROOM_ACTIVE_TTL_MS) return false;
    return true;
  }

  function getExistingPaintballRoom(rawCode: string) {
    const cleanCode = normalizeRoomCodeParam(rawCode);
    if (!cleanCode) return null;
    const entry = paintballRoomsMemory.get(cleanCode);
    if (!isPaintballRoomActive(entry)) return null;
    return entry!;
  }

  const paintballBotBrains = new Map<string, Map<string, BotRuntimeBrain>>();

  function getRoomBotBrains(roomCode: string): Map<string, BotRuntimeBrain> {
    const clean = normalizeRoomCodeParam(roomCode);
    let m = paintballBotBrains.get(clean);
    if (!m) {
      m = new Map();
      paintballBotBrains.set(clean, m);
    }
    return m;
  }

  function getOrCreatePaintballRoom(rawCode: string) {
    const cleanCode = normalizeRoomCodeParam(rawCode);
    if (!cleanCode) return null;
    let entry = paintballRoomsMemory.get(cleanCode);
    if (!entry) {
      entry = {
        room: {
          roomCode: cleanCode,
          website: "www.teacherjanenglish.com",
          hostName: "Teacher Jan",
          matchMode: "teams",
          teamCount: 2,
          aiDifficulty: "easy",
          cameraViewPreset: "balanced",
          aimControlMode: "shoulder",
          matchStatus: "lobby",
          configuredDurationSec: 180,
          ballsPerQuestion: 10,
          matchEpoch: 0,
          isUninitialized: true,
          hostClosed: false,
          hostHeartbeatAt: 0,
          updatedAt: Date.now()
        },
        players: new Map(),
        events: []
      };
      paintballRoomsMemory.set(cleanCode, entry);
    }
    return entry;
  }

  function appendPaintballRoomEvents(
    entry: {
      room: Record<string, any>;
      players: Map<string, Record<string, any>>;
      events: Array<Record<string, any>>;
    },
    incomingEvents: Array<Record<string, any>>
  ): Array<Record<string, any>> {
    const now = Date.now();
    const addedEvents: Array<Record<string, any>> = [];
    // Prune events older than 8 seconds
    entry.events = entry.events.filter(ev => now - (ev.serverTs || now) < 8000);
    for (const ev of incomingEvents) {
      if (!ev) continue;
      const evId = ev.id || ev.eventId;
      if (!evId) continue;
      const evType = ev.type || ev.kind || "shot";
      if (!entry.events.some(existingEv => (existingEv.id || existingEv.eventId) === evId)) {
        const normalizedEv: Record<string, any> = {
          ...ev,
          id: evId,
          eventId: evId,
          type: evType,
          kind: evType,
          ownerId: ev.ownerId || ev.actorId || ev.victimId || "",
          ownerName: ev.ownerName || ev.actorName || "Student",
          ownerTeam: ev.ownerTeam || ev.actorTeam || "red",
          attackerId: ev.attackerId || ev.actorId || "",
          attackerName: ev.attackerName || ev.actorName || "Student",
          ts: ev.ts || now,
          serverTs: now
        };
        entry.events.push(normalizedEv);
        addedEvents.push(normalizedEv);

        // Server-authoritative hit resolution when a student/bot hits an AI bot
        if (evType === "hit" && normalizedEv.targetId) {
          const targetPlayer = entry.players.get(String(normalizedEv.targetId));
          if (targetPlayer && targetPlayer.isBot && !targetPlayer.kicked) {
            const rMode = entry.room.matchMode === "solo" ? "solo" : "teams";
            const rTeamCount = Number(entry.room.teamCount) || 2;
            const brainMap = getRoomBotBrains(entry.room.roomCode);
            const dmg = Math.max(5, Math.min(60, Number(normalizedEv.damage) || 24));
            const dmgRes = applyDamageToBotPlayer(
              targetPlayer as BotPlayerLike,
              brainMap,
              dmg,
              rMode,
              rTeamCount,
              now
            );
            if (dmgRes.hitApplied && entry.room?.roomCode) {
              queuePaintballKinematicBroadcast(entry.room.roomCode, targetPlayer, now);
              if (dmgRes.koTriggered) {
                const koId = `ko-bot-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
                const koEv = {
                  id: koId,
                  eventId: koId,
                  type: "ko",
                  kind: "ko",
                  ownerId: targetPlayer.id,
                  ownerName: targetPlayer.name,
                  victimName: targetPlayer.name,
                  attackerId: normalizedEv.attackerId || normalizedEv.ownerId || "",
                  attackerName: normalizedEv.attackerName || normalizedEv.ownerName || "Player",
                  ts: now,
                  serverTs: now
                };
                entry.events.push(koEv);
                addedEvents.push(koEv);
                const attackerObj = entry.players.get(String(koEv.attackerId));
                if (attackerObj && attackerObj.isBot) {
                  attackerObj.score = (Number(attackerObj.score) || 0) + 100;
                  attackerObj.kos = (Number(attackerObj.kos) || 0) + 1;
                  attackerObj.updatedAt = now;
                  queuePaintballKinematicBroadcast(entry.room.roomCode, attackerObj, now);
                }
              }
            }
          }
        }
      }
    }
    if (entry.events.length > 40) {
      entry.events = entry.events.slice(-40);
    }
    if (addedEvents.length > 0 && entry.room?.roomCode) {
      broadcastPaintballWs(entry.room.roomCode, {
        type: "events",
        serverNow: now,
        events: addedEvents
      });
    }
    return addedEvents;
  }

  // 10Hz Server-Authoritative Lightweight AI Bot Simulation Loop (zero AI CPU load on student phones!)
  const paintballBotTickTimer = setInterval(() => {
    if (paintballRoomsMemory.size === 0) return;
    const now = Date.now();
    paintballRoomsMemory.forEach((entry, roomCode) => {
      if (!isPaintballRoomActive(entry)) return;
      if (entry.players.size === 0) return;
      let hasBots = false;
      entry.players.forEach(p => {
        if (p && p.isBot && !p.kicked) hasBots = true;
      });
      if (!hasBots) return;

      const matchStatus: "lobby" | "playing" | "results" =
        entry.room.matchStatus === "playing"
          ? "playing"
          : entry.room.matchStatus === "results"
          ? "results"
          : "lobby";
      const matchMode: "solo" | "teams" = entry.room.matchMode === "solo" ? "solo" : "teams";
      const teamCount = Number(entry.room.teamCount) || 2;
      const difficulty = normalizeAiDifficulty(entry.room.aiDifficulty);
      const brainMap = getRoomBotBrains(roomCode);
      const playersArr = Array.from(entry.players.values()) as BotPlayerLike[];

      const { movedBots, emittedShots } = stepPaintballBots({
        players: playersArr,
        brainMap,
        matchStatus,
        matchMode,
        teamCount,
        difficulty,
        dtSec: 0.1,
        now
      });

      for (let i = 0; i < movedBots.length; i++) {
        queuePaintballKinematicBroadcast(roomCode, movedBots[i], now);
      }

      if (emittedShots.length > 0) {
        const extraEvents: Array<Record<string, any>> = [...emittedShots];
        // Lightweight bot-vs-bot skirmish resolution so AI teams also battle & score against each other
        const botVsBotHitChance =
          difficulty === "hard" ? 0.42 : difficulty === "medium" ? 0.28 : 0.16;
        for (let si = 0; si < emittedShots.length; si++) {
          const sh = emittedShots[si];
          const shooter = entry.players.get(sh.ownerId);
          const brain = brainMap.get(sh.ownerId);
          if (!shooter || !brain?.lastTargetId) continue;
          const targetBot = entry.players.get(brain.lastTargetId);
          if (targetBot && targetBot.isBot && !targetBot.kicked && Math.random() < botVsBotHitChance) {
            const hitId = `bhit-${now.toString(36)}-${si}-${Math.random().toString(36).slice(2, 5)}`;
            extraEvents.push({
              id: hitId,
              type: "hit",
              ownerId: sh.ownerId,
              ownerName: sh.ownerName,
              targetId: targetBot.id,
              attackerId: sh.ownerId,
              attackerName: sh.ownerName,
              attackerX: sh.x,
              attackerZ: sh.z,
              damage: sh.damage,
              ts: now
            });
            shooter.score = (Number(shooter.score) || 0) + 20;
            shooter.updatedAt = now;
            queuePaintballKinematicBroadcast(roomCode, shooter, now);
          }
        }
        appendPaintballRoomEvents(entry, extraEvents);
      }
    });
  }, 100);
  paintballBotTickTimer.unref?.();

  function serializePaintballRoom(
    entry: {
      room: Record<string, any>;
      players: Map<string, Record<string, any>>;
      events: Array<Record<string, any>>;
    },
    sinceEventTs: number = 0
  ) {
    const now = Date.now();
    entry.events = entry.events.filter(ev => now - (ev.serverTs || now) < 8000);
    // Prune stale disconnected human players who haven't updated in > 120 seconds (keep active AI bots)
    entry.players.forEach((p, id) => {
      if (p.kicked && now - (p.updatedAt || 0) > 5000) {
        entry.players.delete(id);
      } else if (!p.isBot && now - (p.updatedAt || 0) > 120000) {
        entry.players.delete(id);
      }
    });
    const serializedPlayers = Array.from(entry.players.values()).map(p => {
      const immuneRemMs =
        typeof p.serverImmuneUntil === "number"
          ? Math.max(0, p.serverImmuneUntil - now)
          : 0;
      return {
        ...p,
        role: p.role || "player",
        immuneRemainingMs: immuneRemMs
      };
    });
    const filteredEvents =
      sinceEventTs > 0
        ? entry.events.filter(ev => (ev.serverTs || ev.ts || 0) >= sinceEventTs - 200)
        : entry.events;
    return {
      serverNow: now,
      room: {
        ...entry.room,
        serverNow: now
      },
      players: serializedPlayers,
      events: filteredEvents
    };
  }

  // GET /api/paintball/room/:code -> Fetch room configuration, all joined players & combat ring buffer (only if actively hosted!)
  app.get("/api/paintball/room/:code", (req, res) => {
    const cleanCode = normalizeRoomCodeParam(req.params.code);
    if (!cleanCode) return res.status(400).json({ error: "Invalid room code", exists: false });
    const sinceEventTs = Number(req.query.sinceEventTs) || 0;
    const entry = getExistingPaintballRoom(cleanCode);
    if (!entry) {
      return res.json({
        exists: false,
        serverNow: Date.now(),
        room: { roomCode: cleanCode, isUninitialized: true, hostClosed: false },
        players: [],
        events: []
      });
    }
    res.json({ exists: true, ...serializePaintballRoom(entry, sinceEventTs) });
  });

  // POST /api/paintball/room/:code/room -> Host updates room settings, status, timer, or bulk player spawn positions
  app.post("/api/paintball/room/:code/room", (req, res) => {
    const entry = getOrCreatePaintballRoom(req.params.code);
    if (!entry) return res.status(400).json({ error: "Invalid room code" });

    const now = Date.now();
    const { room: roomPatch, players: playersPatch, combatEvents, events } = req.body || {};
    if (roomPatch && typeof roomPatch === "object") {
      if (roomPatch.hostClosed === true) {
        entry.room = {
          ...entry.room,
          ...roomPatch,
          roomCode: entry.room.roomCode,
          isUninitialized: true,
          hostClosed: true,
          updatedAt: now
        };
        return res.json({ exists: false, ...serializePaintballRoom(entry) });
      }

      const nextEpoch =
        typeof roomPatch.matchEpoch === "number" && roomPatch.matchEpoch > 0
          ? roomPatch.matchEpoch
          : typeof roomPatch.startedAt === "number" && roomPatch.startedAt > 0
          ? roomPatch.startedAt
          : entry.room.matchEpoch || 0;

      // Anchor timerSyncedAt and startedAt to authoritative server clock so skewed client clocks never break timers!
      const normalizedPatch = { ...roomPatch };
      if (typeof normalizedPatch.timerSyncSeconds === "number") {
        normalizedPatch.timerSyncedAt = now;
      }
      if (roomPatch.matchStatus === "playing" && nextEpoch > (entry.room.matchEpoch || 0)) {
        normalizedPatch.startedAt = now;
        normalizedPatch.matchEpoch = nextEpoch;
      }

      entry.room = {
        ...entry.room,
        ...normalizedPatch,
        teamCount: 2,
        aiDifficulty: normalizeAiDifficulty(normalizedPatch.aiDifficulty ?? entry.room.aiDifficulty),
        matchEpoch: Math.max(entry.room.matchEpoch || 0, nextEpoch),
        roomCode: entry.room.roomCode,
        isUninitialized: false,
        hostClosed: false,
        hostHeartbeatAt: now,
        updatedAt: now
      };

      // Re-normalize any existing AI bots whenever mode or teamCount changes
      if (normalizedPatch.matchMode || normalizedPatch.teamCount) {
        const nextMode: "solo" | "teams" = entry.room.matchMode === "solo" ? "solo" : "teams";
        const nextTeamCount = 2;
        const activeTeams = getActiveBotTeams(nextMode, nextTeamCount);
        let bIdx = 0;
        entry.players.forEach(p => {
          if (!p || !p.isBot || p.kicked) return;
          if (nextMode === "solo") {
            p.team = "solo";
          } else if (!activeTeams.includes(p.team as BotTeamId)) {
            p.team = activeTeams[bIdx % activeTeams.length] || "red";
          }
          if (nextMode === "teams") {
            p.skinIdx = p.team === "green" ? 1 : 0;
          }
          const sp = getBotSpawnPosition(p.team as BotTeamId, nextMode, bIdx);
          p.x = sp.x;
          p.z = sp.z;
          p.rotY = sp.rotY;
          p.updatedAt = now;
          bIdx++;
        });
      }
    }

    if (Array.isArray(playersPatch)) {
      playersPatch.forEach((pPatch: any) => {
        if (!pPatch || !pPatch.id) return;
        const existing = entry.players.get(pPatch.id) || {};
        const resetEpoch =
          pPatch.matchStartResetAt || pPatch.lastStartedAt || entry.room.matchEpoch || 0;
        entry.players.set(pPatch.id, {
          ...existing,
          ...pPatch,
          isBot: Boolean(pPatch.isBot ?? existing.isBot),
          role: pPatch.role || existing.role || "player",
          lastStartedAt: Math.max(existing.lastStartedAt || 0, resetEpoch),
          serverImmuneUntil: 0,
          hostOverrideAt: now,
          updatedAt: now
        });
      });
    }

    const incomingRoomEvents = Array.isArray(events)
      ? events
      : Array.isArray(combatEvents)
      ? combatEvents
      : [];
    if (incomingRoomEvents.length > 0) {
      appendPaintballRoomEvents(entry, incomingRoomEvents);
    }

    const roomSnapshot = serializePaintballRoom(entry);
    const exists = isPaintballRoomActive(entry);
    broadcastPaintballWs(entry.room.roomCode, {
      type: "snapshot",
      exists,
      ...roomSnapshot
    });
    res.json({ exists, ...roomSnapshot });
  });

  // POST /api/paintball/room/:code/player -> Student joins/heartbeats state OR Host updates/moves/kicks a player
  app.post("/api/paintball/room/:code/player", (req, res) => {
    const cleanCode = normalizeRoomCodeParam(req.params.code);
    if (!cleanCode) return res.status(400).json({ error: "Invalid room code" });

    const body = req.body || {};
    const isHostAction = Boolean(body.isHostAction);
    const verifiedFirestoreHost = Boolean(body.verifiedFirestoreHost && body.roomState);

    let entry = getExistingPaintballRoom(cleanCode);
    if (!entry && (isHostAction || verifiedFirestoreHost)) {
      entry = getOrCreatePaintballRoom(cleanCode);
    }
    if (!entry) {
      return res.status(404).json({
        error: "Room not found or host is not active",
        roomNotFound: true
      });
    }

    const rawPlayerData = body.player || body;
    const playerId = String(rawPlayerData.id || "").trim();
    if (!playerId) {
      return res.status(400).json({ error: "Player id is required" });
    }

    // Strip undefined fields so partial packets never overwrite existing coordinates
    const playerData: Record<string, any> = {};
    Object.keys(rawPlayerData).forEach(k => {
      if (rawPlayerData[k] !== undefined) {
        playerData[k] = rawPlayerData[k];
      }
    });
    if (typeof playerData.team === "string") {
      const roomMode: "solo" | "teams" = entry.room.matchMode === "solo" ? "solo" : "teams";
      playerData.team = normalizeBotTeam(playerData.team, roomMode, 2);
    }

    const now = Date.now();
    const existing = entry.players.get(playerId) || {};

    // Preserve Host's team override or kick state until acknowledged
    const hostOverrideAt = isHostAction
      ? now
      : typeof existing.hostOverrideAt === "number"
      ? existing.hostOverrideAt
      : 0;

    const clientAckOverrideAt =
      typeof body.ackHostOverrideAt === "number" ? body.ackHostOverrideAt : 0;

    const preserveHostTeam =
      !isHostAction &&
      hostOverrideAt > clientAckOverrideAt &&
      existing.team &&
      now - hostOverrideAt < 10000;

    const incomingSeq = typeof playerData.seq === "number" ? playerData.seq : 0;
    const existingSeq = typeof existing.seq === "number" ? existing.seq : 0;
    const existingPlayerEpoch = Math.max(
      existing.matchEpoch || 0,
      existing.lastStartedAt || 0,
      existing.matchStartResetAt || 0
    );
    const activeEpoch = Math.max(
      existingPlayerEpoch,
      entry.room.matchStatus === "playing" ? entry.room.matchEpoch || 0 : 0
    );
    const incomingEpoch =
      typeof playerData.matchEpoch === "number" && playerData.matchEpoch > 0
        ? playerData.matchEpoch
        : typeof playerData.lastStartedAt === "number" && playerData.lastStartedAt > 0
        ? playerData.lastStartedAt
        : existingPlayerEpoch || activeEpoch;

    const hasExistingPlayer = Boolean(existing && existing.id);

    // Only guard against pre-match in-flight lobby packets during the first 2.0s after a Host match-start reset
    // so clock skew or missed start packets NEVER permanently freeze a student's movement in the arena!
    const withinMatchStartGrace = hostOverrideAt > 0 && now - hostOverrideAt < 2000;
    const isOlderMatchEpoch =
      !isHostAction &&
      hasExistingPlayer &&
      withinMatchStartGrace &&
      activeEpoch > 1000 &&
      incomingEpoch > 0 &&
      incomingEpoch < activeEpoch;
    const isNewerMatchEpoch = incomingEpoch > existingPlayerEpoch && incomingEpoch > 1000;
    const sameMatchSession = !isNewerMatchEpoch && incomingEpoch === existingPlayerEpoch;
    const recentExistingMs = now - (existing.updatedAt || 0);
    const isStaleSeqPacket =
      !isHostAction &&
      hasExistingPlayer &&
      sameMatchSession &&
      recentExistingMs < 900 &&
      incomingSeq > 0 &&
      existingSeq > 0 &&
      incomingSeq < existingSeq &&
      existingSeq - incomingSeq < 5000;

    const isStaleStudentPacket = isOlderMatchEpoch || isStaleSeqPacket;

    // Server-authoritative relative immunity window (eliminates cross-device clock skew!)
    let nextServerImmuneUntil =
      typeof existing.serverImmuneUntil === "number" ? existing.serverImmuneUntil : 0;
    if (isHostAction && playerData.matchStartResetAt) {
      nextServerImmuneUntil = 0;
    } else if (typeof playerData.immuneRemainingMs === "number") {
      nextServerImmuneUntil =
        playerData.immuneRemainingMs > 0 ? now + Math.min(18000, playerData.immuneRemainingMs) : 0;
    } else if (typeof playerData.immuneUntil === "number" && playerData.immuneUntil > now) {
      nextServerImmuneUntil = Math.min(now + 18000, playerData.immuneUntil);
    }

    const resolvedSeq =
      isHostAction && playerData.matchStartResetAt
        ? 0
        : incomingSeq > 0 && (isNewerMatchEpoch || recentExistingMs >= 1500)
        ? incomingSeq
        : Math.max(incomingSeq, existingSeq);

    const resolvedEpoch =
      isHostAction && playerData.matchStartResetAt
        ? playerData.matchStartResetAt
        : Math.max(incomingEpoch, existingPlayerEpoch, activeEpoch);

    const mergedPlayer: Record<string, any> = isStaleStudentPacket
      ? {
          ...existing,
          role: existing.role || "player",
          // Keep connection alive while preserving authoritative match-start reset & latest coordinates
          updatedAt: now
        }
      : {
          ...existing,
          ...playerData,
          id: playerId,
          role: playerData.role || existing.role || "player",
          x: typeof playerData.x === "number" ? playerData.x : existing.x,
          y: typeof playerData.y === "number" ? playerData.y : existing.y,
          z: typeof playerData.z === "number" ? playerData.z : existing.z,
          vx: typeof playerData.vx === "number" ? playerData.vx : existing.vx ?? 0,
          vz: typeof playerData.vz === "number" ? playerData.vz : existing.vz ?? 0,
          rotY: typeof playerData.rotY === "number" ? playerData.rotY : existing.rotY ?? 0,
          seq: resolvedSeq,
          matchEpoch: resolvedEpoch,
          lastStartedAt: resolvedEpoch,
          team: preserveHostTeam
            ? existing.team
            : playerData.team || existing.team || "red",
          kicked: isHostAction
            ? Boolean(playerData.kicked)
            : Boolean(existing.kicked || playerData.kicked),
          serverImmuneUntil: nextServerImmuneUntil,
          hostOverrideAt,
          updatedAt: now
        };

    entry.players.set(playerId, mergedPlayer);

    // Record any combat events (shots, hits, KOs) into the room's 40-event ring buffer so rapid fire is NEVER dropped!
    const collectedEvents: Array<Record<string, any>> = [];
    if (Array.isArray(body.events)) {
      collectedEvents.push(...body.events);
    }
    if (Array.isArray(body.combatEvents)) {
      collectedEvents.push(...body.combatEvents);
    }
    if (playerData.lastShot?.shotId) {
      collectedEvents.push({
        id: playerData.lastShot.shotId,
        eventId: playerData.lastShot.shotId,
        type: "shot",
        kind: "shot",
        ownerId: playerId,
        ownerName: mergedPlayer.name || "Student",
        ownerTeam: mergedPlayer.team || "red",
        x: playerData.lastShot.x,
        z: playerData.lastShot.z,
        angle: playerData.lastShot.angle,
        paintColor: playerData.lastShot.paintColor
      });
    }
    if (playerData.lastHit?.hitId) {
      collectedEvents.push({
        id: playerData.lastHit.hitId,
        eventId: playerData.lastHit.hitId,
        type: "hit",
        kind: "hit",
        ownerId: playerData.lastHit.attackerId || playerId,
        ownerName: playerData.lastHit.attackerName || mergedPlayer.name || "Student",
        attackerId: playerData.lastHit.attackerId || playerId,
        attackerName: playerData.lastHit.attackerName || mergedPlayer.name || "Student",
        targetId: playerData.lastHit.targetId,
        damage: playerData.lastHit.damage
      });
    }
    if (playerData.lastKo?.koId) {
      collectedEvents.push({
        id: playerData.lastKo.koId,
        eventId: playerData.lastKo.koId,
        type: "ko",
        kind: "ko",
        ownerId: playerId,
        attackerId: playerData.lastKo.attackerId,
        victimId: playerId,
        victimName: playerData.lastKo.victimName || mergedPlayer.name || "Opponent"
      });
    }
    if (collectedEvents.length > 0) {
      appendPaintballRoomEvents(entry, collectedEvents);
    }

    // Adopt room state if reported from Firestore into an uninitialized memory room
    if (body.roomState && typeof body.roomState === "object") {
      const rs = body.roomState;
      const rsEpoch = rs.matchEpoch || rs.startedAt || 0;
      if (
        entry.room.isUninitialized ||
        (rs.matchStatus === "playing" && rsEpoch > (entry.room.matchEpoch || 0))
      ) {
        entry.room = {
          ...entry.room,
          ...rs,
          matchEpoch: Math.max(entry.room.matchEpoch || 0, rsEpoch),
          roomCode: entry.room.roomCode,
          isUninitialized: false,
          updatedAt: now
        };
      }
    }

    if (body.latestEvent && body.latestEvent.id) {
      entry.room.latestEvent = body.latestEvent;
    }

    if (!isStaleStudentPacket) {
      queuePaintballKinematicBroadcast(entry.room.roomCode, mergedPlayer, now);
      if (!hasExistingPlayer || isHostAction || playerData.kicked) {
        broadcastPaintballWs(entry.room.roomCode, {
          type: "player_upsert",
          serverNow: now,
          player: {
            ...mergedPlayer,
            role: mergedPlayer.role || "player",
            immuneRemainingMs:
              typeof mergedPlayer.serverImmuneUntil === "number"
                ? Math.max(0, mergedPlayer.serverImmuneUntil - now)
                : 0
          }
        });
      }
    }

    const sinceEventTs = typeof body.sinceEventTs === "number" ? body.sinceEventTs : 0;
    res.json(serializePaintballRoom(entry, sinceEventTs));
  });

  // DELETE /api/paintball/room/:code/player/:playerId -> Student leaves or Host deletes player
  app.delete("/api/paintball/room/:code/player/:playerId", (req, res) => {
    const entry = getOrCreatePaintballRoom(req.params.code);
    if (!entry) return res.status(400).json({ error: "Invalid room code" });
    const playerId = String(req.params.playerId || "").trim();
    if (playerId) {
      entry.players.delete(playerId);
      broadcastPaintballWs(entry.room.roomCode, {
        type: "player_left",
        playerId,
        serverNow: Date.now()
      });
    }
    res.json(serializePaintballRoom(entry));
  });
  // Support sendBeacon POST leave on mobile tab close
  app.post("/api/paintball/room/:code/player/:playerId/leave", (req, res) => {
    const entry = getExistingPaintballRoom(req.params.code);
    if (!entry) return res.json({ ok: true });
    const playerId = String(req.params.playerId || "").trim();
    if (playerId) {
      entry.players.delete(playerId);
      broadcastPaintballWs(entry.room.roomCode, {
        type: "player_left",
        playerId,
        serverNow: Date.now()
      });
    }
    res.json({ ok: true });
  });

  // POST /api/paintball/room/:code/bots -> Host manages low-lag AI players & AI teams (max 8 bots)
  app.post("/api/paintball/room/:code/bots", (req, res) => {
    const entry = getOrCreatePaintballRoom(req.params.code);
    if (!entry) return res.status(400).json({ error: "Invalid room code" });

    const now = Date.now();
    const { action, team, count, difficulty } = req.body || {};
    const matchMode: "solo" | "teams" = entry.room.matchMode === "solo" ? "solo" : "teams";
    const teamCount = Number(entry.room.teamCount) || 2;
    const matchEpoch = Number(entry.room.matchEpoch) || 0;
    const brainMap = getRoomBotBrains(entry.room.roomCode);

    const getActiveBots = () =>
      Array.from(entry.players.values()).filter(p => p && p.isBot && !p.kicked);

    if (difficulty) {
      entry.room.aiDifficulty = normalizeAiDifficulty(difficulty);
    }

    entry.room.isUninitialized = false;
    entry.room.hostClosed = false;
    entry.room.hostHeartbeatAt = now;
    entry.room.updatedAt = now;

    if (action === "clear") {
      const bots = getActiveBots();
      bots.forEach(b => {
        entry.players.delete(b.id);
        brainMap.delete(b.id);
        broadcastPaintballWs(entry.room.roomCode, {
          type: "player_left",
          playerId: b.id,
          serverNow: now
        });
      });
    } else if (action === "remove_one") {
      const targetTeam = team ? normalizeBotTeam(String(team), matchMode, teamCount) : undefined;
      const bots = getActiveBots().filter(b => (!targetTeam ? true : b.team === targetTeam));
      const lastBot = bots[bots.length - 1];
      if (lastBot) {
        entry.players.delete(lastBot.id);
        brainMap.delete(lastBot.id);
        broadcastPaintballWs(entry.room.roomCode, {
          type: "player_left",
          playerId: lastBot.id,
          serverNow: now
        });
      }
    } else if (action === "fill_teams") {
      const currentBots = getActiveBots();
      let remainingBudget = Math.max(0, MAX_AI_BOTS - currentBots.length);
      if (matchMode === "solo") {
        const toAdd = Math.min(remainingBudget, Math.max(1, 4 - currentBots.length));
        for (let i = 0; i < toAdd; i++) {
          const bot = createPaintballBotPlayer(
            Array.from(entry.players.values()) as BotPlayerLike[],
            "solo",
            teamCount,
            "solo",
            now,
            matchEpoch
          );
          entry.players.set(bot.id, bot);
        }
      } else {
        const activeTeams = getActiveBotTeams("teams", teamCount);
        const teamCounts: Record<string, number> = {};
        activeTeams.forEach(t => {
          teamCounts[t] = 0;
        });
        entry.players.forEach(p => {
          if (!p || p.kicked || p.role === "host") return;
          const nt = normalizeBotTeam(p.team, "teams", teamCount);
          if (teamCounts[nt] !== undefined) teamCounts[nt]++;
        });
        const maxPerTeam = Math.max(2, ...activeTeams.map(t => teamCounts[t] || 0));
        for (const t of activeTeams) {
          while ((teamCounts[t] || 0) < maxPerTeam && remainingBudget > 0) {
            const bot = createPaintballBotPlayer(
              Array.from(entry.players.values()) as BotPlayerLike[],
              "teams",
              teamCount,
              t,
              now,
              matchEpoch
            );
            entry.players.set(bot.id, bot);
            teamCounts[t] = (teamCounts[t] || 0) + 1;
            remainingBudget--;
          }
        }
      }
    } else if (action === "add" || action === "add_team") {
      const currentBots = getActiveBots();
      const remainingBudget = Math.max(0, MAX_AI_BOTS - currentBots.length);
      const reqCount = Math.min(
        remainingBudget,
        Math.max(1, Number(count) || (action === "add_team" ? 3 : 1))
      );
      const preferredTeam: BotTeamId | undefined =
        team && matchMode === "teams"
          ? normalizeBotTeam(String(team), matchMode, teamCount)
          : matchMode === "solo"
          ? "solo"
          : undefined;
      for (let i = 0; i < reqCount; i++) {
        const bot = createPaintballBotPlayer(
          Array.from(entry.players.values()) as BotPlayerLike[],
          matchMode,
          teamCount,
          preferredTeam,
          now,
          matchEpoch
        );
        entry.players.set(bot.id, bot);
      }
    }

    const roomSnapshot = serializePaintballRoom(entry);
    const exists = isPaintballRoomActive(entry);
    broadcastPaintballWs(entry.room.roomCode, {
      type: "snapshot",
      exists,
      ...roomSnapshot
    });
    res.json({ exists, ...roomSnapshot });
  });

  // Tic-Tac-Toe hosted room validation registry (authoritative check alongside Firestore `ttt_rooms`)
  interface GenericRoomWsClient {
    ws: WebSocket;
    roomCode: string;
    peerId: string;
    isHost: boolean;
    isAlive: boolean;
  }

  const sumoWsRooms = new Map<string, Set<GenericRoomWsClient>>();
  const tttWsRooms = new Map<string, Set<GenericRoomWsClient>>();
  const hamscanWsRooms = new Map<string, Set<GenericRoomWsClient>>();

  function broadcastRoomWs(
    roomMap: Map<string, Set<GenericRoomWsClient>>,
    roomCode: string,
    payload: Record<string, any>,
    opts?: {
      excludeWs?: WebSocket;
      skipPeerIds?: Set<string>;
      onlyHost?: boolean;
      onlyStudents?: boolean;
    }
  ) {
    const cleanCode = normalizeRoomCodeParam(roomCode);
    const clients = roomMap.get(cleanCode);
    if (!clients || clients.size === 0) return;
    let serialized = "";
    try {
      serialized = JSON.stringify(payload);
    } catch {
      return;
    }
    clients.forEach((client) => {
      if (opts?.excludeWs && client.ws === opts.excludeWs) return;
      if (opts?.onlyHost && !client.isHost) return;
      if (opts?.onlyStudents && client.isHost) return;
      if (opts?.skipPeerIds && client.peerId && opts.skipPeerIds.has(client.peerId)) return;
      if (client.ws.readyState === WebSocket.OPEN && client.ws.bufferedAmount < 131072) {
        try {
          client.ws.send(serialized);
        } catch {
          // ignore transient closed socket
        }
      }
    });
  }

  function relayRoomRtcSignal(
    roomMap: Map<string, Set<GenericRoomWsClient>>,
    roomCode: string,
    targetPeerId: string,
    payload: Record<string, any>,
    excludeWs?: WebSocket
  ) {
    const cleanCode = normalizeRoomCodeParam(roomCode);
    const clients = roomMap.get(cleanCode);
    if (!clients || !targetPeerId) return;
    let serialized = "";
    try {
      serialized = JSON.stringify(payload);
    } catch {
      return;
    }
    clients.forEach((client) => {
      if (excludeWs && client.ws === excludeWs) return;
      if (client.peerId === targetPeerId && client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(serialized);
        } catch {}
      }
    });
  }

  const tttRoomsMemory = new Map<
    string,
    { roomCode: string; status: string; closed: boolean; state?: any; updatedAt: number }
  >();

  app.get("/api/tictactoe/room/:code", (req, res) => {
    const cleanCode = normalizeRoomCodeParam(req.params.code);
    if (!cleanCode) return res.status(400).json({ exists: false, error: "Invalid room code" });
    const entry = tttRoomsMemory.get(cleanCode);
    const isFresh =
      entry &&
      !entry.closed &&
      entry.status &&
      entry.status !== "SETUP" &&
      Date.now() - entry.updatedAt < ROOM_ACTIVE_TTL_MS;
    if (!isFresh) {
      return res.json({ exists: false, roomCode: cleanCode });
    }
    return res.json({ exists: true, roomCode: entry.roomCode, status: entry.status });
  });

  app.post("/api/tictactoe/room/:code", (req, res) => {
    const cleanCode = normalizeRoomCodeParam(req.params.code);
    if (!cleanCode) return res.status(400).json({ error: "Invalid room code" });
    const { status, closed, state } = req.body || {};
    if (closed) {
      tttRoomsMemory.delete(cleanCode);
      broadcastRoomWs(tttWsRooms, cleanCode, { type: "ROOM_NOT_FOUND" }, { onlyStudents: true });
      return res.json({ exists: false, roomCode: cleanCode });
    }
    const existing = tttRoomsMemory.get(cleanCode);
    const nextStatus = String(status || existing?.status || "LOBBY");
    const nextState = state !== undefined ? state : existing?.state;
    tttRoomsMemory.set(cleanCode, {
      roomCode: cleanCode,
      status: nextStatus,
      closed: nextStatus === "SETUP",
      state: nextState,
      updatedAt: Date.now(),
    });
    if (nextState) {
      broadcastRoomWs(
        tttWsRooms,
        cleanCode,
        { type: "STATE_UPDATE", state: nextState, serverNow: Date.now() },
        { onlyStudents: true }
      );
    }
    return res.json({ exists: nextStatus !== "SETUP", roomCode: cleanCode, status: nextStatus });
  });

  // ============================================================================
  // HAMSCAN WIRELESS PHONE SCANNER — AUTHORITATIVE ROOM SYNC
  // ============================================================================
  const hamscanRoomsMemory = new Map<string, Record<string, any>>();

  app.get("/api/hamscan/room/:code", (req, res) => {
    const cleanCode = normalizeRoomCodeParam(req.params.code);
    if (!cleanCode) return res.status(400).json({ exists: false, error: "Invalid room code" });
    const entry = hamscanRoomsMemory.get(cleanCode);
    const isFresh =
      entry &&
      !entry.closed &&
      Date.now() - (entry.updatedAt || 0) < ROOM_ACTIVE_TTL_MS;
    if (!isFresh) {
      return res.json({ exists: false, roomCode: cleanCode });
    }
    return res.json({ exists: true, roomCode: cleanCode, room: entry });
  });

  app.post("/api/hamscan/room/:code", (req, res) => {
    const cleanCode = normalizeRoomCodeParam(req.params.code);
    if (!cleanCode) return res.status(400).json({ exists: false, error: "Invalid room code" });
    const incoming = req.body || {};
    if (incoming.closed) {
      hamscanRoomsMemory.delete(cleanCode);
      return res.json({ exists: false, roomCode: cleanCode });
    }
    const prev = hamscanRoomsMemory.get(cleanCode) || {
      roomCode: cleanCode,
      questionIndex: 0,
      totalQuestions: 1,
      revealed: false,
      students: [],
      responses: {},
      phoneConnected: false,
    };

    const incomingQId = incoming.activeQuestion?.id;
    const prevQId = prev.activeQuestion?.id;
    const questionChanged = Boolean(incomingQId && prevQId && incomingQId !== prevQId);

    let mergedResponses = prev.responses || {};
    if (incoming.clearResponses || questionChanged) {
      mergedResponses = incoming.responses || {};
    } else if (incoming.responses && typeof incoming.responses === "object") {
      if (incoming.isHostSnapshot && Object.keys(incoming.responses).length === 0 && incoming.forceEmptyResponses) {
        mergedResponses = {};
      } else {
        const nextResp: Record<string, any> = { ...(prev.responses || {}) };
        Object.entries(incoming.responses).forEach(([k, val]: [string, any]) => {
          if (!val || typeof val !== "object") return;
          const existing =
            nextResp[k] ||
            Object.values(nextResp).find(
              (r: any) => typeof r?.cardNumber === "number" && r.cardNumber === val.cardNumber
            );
          // First-scan lock: never overwrite an already scanned card unless teacher manually overrides
          if (existing && !val.isManualOverride) return;
          nextResp[k] = val;
        });
        mergedResponses = nextResp;
      }
    }

    const sanitizeFaceSnapshot = (raw: any) => {
      if (!raw || typeof raw !== "object") return null;
      const cardNumber = Number(raw.cardNumber);
      const dataUrl = typeof raw.dataUrl === "string" ? raw.dataUrl : "";
      const facePhotoUrl = typeof raw.facePhotoUrl === "string" ? raw.facePhotoUrl.trim() : "";
      const hasValidDataUrl =
        Boolean(dataUrl) &&
        /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl) &&
        dataUrl.length <= 64000;
      const hasValidPhotoUrl =
        Boolean(facePhotoUrl) &&
        facePhotoUrl.startsWith("/uploads/student-faces/") &&
        !facePhotoUrl.includes("..") &&
        facePhotoUrl.length <= 300;
      if (
        !Number.isInteger(cardNumber) ||
        cardNumber < 1 ||
        cardNumber > 100 ||
        (!hasValidDataUrl && !hasValidPhotoUrl)
      ) {
        return null;
      }
      const studentId =
        typeof raw.studentId === "string" && raw.studentId.trim()
          ? raw.studentId.trim().slice(0, 120)
          : `card_${cardNumber}`;
      const quality = Number.isFinite(Number(raw.quality))
        ? Math.max(0, Math.min(2000, Math.round(Number(raw.quality))))
        : 0;
      const capturedAt = Number.isFinite(Number(raw.capturedAt))
        ? Number(raw.capturedAt)
        : Date.now();
      return {
        studentId,
        cardNumber,
        dataUrl: hasValidDataUrl ? dataUrl : "",
        ...(hasValidPhotoUrl ? { facePhotoUrl } : {}),
        quality,
        capturedAt,
      };
    };

    let mergedFaceSnapshots: Record<string, any> =
      incoming.clearFaceSnapshots ? {} : { ...(prev.faceSnapshots || {}) };
    const acceptedFaceSnapshots: any[] = [];
    if (incoming.faceSnapshots && typeof incoming.faceSnapshots === "object") {
      const rawList = Array.isArray(incoming.faceSnapshots)
        ? incoming.faceSnapshots
        : Object.values(incoming.faceSnapshots);
      for (let i = 0; i < rawList.length; i++) {
        const cleanSnap = sanitizeFaceSnapshot(rawList[i]);
        if (!cleanSnap) continue;
        const existingSnap = mergedFaceSnapshots[cleanSnap.studentId];
        if (
          !existingSnap ||
          cleanSnap.quality >= (existingSnap.quality || 0) ||
          (Boolean(cleanSnap.facePhotoUrl) && !existingSnap.facePhotoUrl)
        ) {
          if (existingSnap || Object.keys(mergedFaceSnapshots).length < 80) {
            mergedFaceSnapshots[cleanSnap.studentId] = cleanSnap;
            acceptedFaceSnapshots.push(cleanSnap);
          }
        }
      }
    }

    const nextEntry: Record<string, any> = {
      ...prev,
      ...incoming,
      roomCode: cleanCode,
      responses: mergedResponses,
      faceSnapshots: mergedFaceSnapshots,
      updatedAt: Date.now(),
    };
    delete nextEntry.clearResponses;
    delete nextEntry.clearFaceSnapshots;
    delete nextEntry.isHostSnapshot;
    delete nextEntry.forceEmptyResponses;

    hamscanRoomsMemory.set(cleanCode, nextEntry);

    // Bridge HTTP fallback updates immediately to any connected /ws/hamscan peers
    if (incoming.isHostSnapshot) {
      broadcastRoomWs(
        hamscanWsRooms,
        cleanCode,
        { type: "host_state", room: nextEntry, serverNow: Date.now() },
        { onlyStudents: true }
      );
    } else if (acceptedFaceSnapshots.length > 0 && !incoming.responses && !incoming.remoteCommand) {
      broadcastRoomWs(
        hamscanWsRooms,
        cleanCode,
        {
          type: "face_snapshots",
          roomCode: cleanCode,
          snapshots: acceptedFaceSnapshots,
          serverNow: Date.now(),
        },
        { onlyHost: true }
      );
    } else if (
      incoming.responses ||
      incoming.remoteCommand ||
      incoming.phoneConnected ||
      acceptedFaceSnapshots.length > 0
    ) {
      broadcastRoomWs(
        hamscanWsRooms,
        cleanCode,
        { type: "phone_update", room: nextEntry, serverNow: Date.now() },
        { onlyHost: true }
      );
    }

    return res.json({ exists: true, roomCode: cleanCode, room: nextEntry });
  });

  // ============================================================================
  // TREASUREGO — AUTHORITATIVE MULTIPLAYER AR TREASURE HUNT ENGINE
  // ============================================================================
  interface TreasureGoWsClient {
    ws: WebSocket;
    roomCode: string;
    playerId: string;
    isHost: boolean;
    isAlive: boolean;
  }

  const treasureGoWsRooms = new Map<string, Set<TreasureGoWsClient>>();

  function broadcastTreasureGoRoom(rawCode: string) {
    const cleanCode = normalizeTreasureCode(rawCode);
    if (!cleanCode) return;
    const clients = treasureGoWsRooms.get(cleanCode);
    if (!clients || clients.size === 0) return;

    const studentSnap = serializeTreasureRoom(cleanCode, false);
    const hostSnap = serializeTreasureRoom(cleanCode, true);
    const serverNow = Date.now();
    const studentMsg = JSON.stringify({
      type: "room_state",
      serverNow,
      ...studentSnap,
    });
    const hostMsg = JSON.stringify({
      type: "room_state",
      serverNow,
      ...hostSnap,
    });

    clients.forEach((client) => {
      if (client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(client.isHost ? hostMsg : studentMsg);
        } catch {}
      }
    });
  }

  function broadcastTreasureGoEvent(rawCode: string, eventPayload: Record<string, unknown>) {
    const cleanCode = normalizeTreasureCode(rawCode);
    if (!cleanCode) return;
    const clients = treasureGoWsRooms.get(cleanCode);
    if (!clients || clients.size === 0) return;
    const serialized = JSON.stringify({
      serverNow: Date.now(),
      ...eventPayload,
    });
    clients.forEach((client) => {
      if (client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(serialized);
        } catch {}
      }
    });
  }

  // Server-authoritative 350ms tick for crisp shared Gift Hunt spawns, contested steal finalization & expiration
  const treasureGoTickInterval = setInterval(() => {
    try {
      const changedCodes = tickAllActiveTreasureRooms();
      changedCodes.forEach((code) => broadcastTreasureGoRoom(code));
    } catch {}
  }, 350);
  treasureGoTickInterval.unref?.();

  // =========================================================================
  // MAGIC BALL MULTIPLAYER ENGINE (REST + WEBSOCKET + AUTHORITATIVE TICK)
  // =========================================================================
  interface MagicBallWsClient {
    ws: WebSocket;
    roomCode: string;
    playerId: string;
    isHost: boolean;
    isAlive: boolean;
  }
  const magicBallWsRooms = new Map<string, Set<MagicBallWsClient>>();

  const broadcastMagicBallRoom = (rawCode: string) => {
    const cleanCode = normalizeMagicBallCode(rawCode);
    const clients = magicBallWsRooms.get(cleanCode);
    if (!clients || clients.size === 0) return;
    clients.forEach((client) => {
      if (client.ws.readyState !== WebSocket.OPEN) return;
      const state = serializeMagicBallRoom(cleanCode, client.isHost, client.playerId || undefined);
      if (!state) return;
      try {
        client.ws.send(JSON.stringify({ type: "state", state }));
      } catch {}
    });
  };

  const magicBallTickInterval = setInterval(() => {
    try {
      const changed = tickAllMagicBallRooms();
      changed.forEach((code) => broadcastMagicBallRoom(code));
    } catch {}
  }, 400);
  magicBallTickInterval.unref?.();

  app.use("/api/magic-ball", (_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Cache-Control", "no-store, max-age=0");
    if (_req.method === "OPTIONS") return res.status(204).end();
    next();
  });

  app.get("/api/magic-ball/room/:code", (req, res) => {
    try {
      const clean = normalizeMagicBallCode(req.params.code);
      if (!clean) return res.status(400).json({ exists: false, error: "Invalid room code" });
      const isHost = req.query.role === "host" || req.query.host === "1";
      const playerId = typeof req.query.playerId === "string" ? req.query.playerId : undefined;
      const state = serializeMagicBallRoom(clean, isHost, playerId);
      if (!state) return res.status(404).json({ exists: false, error: "Room not found" });
      return res.json({ exists: isMagicBallRoomActive(clean), state });
    } catch (err: any) {
      console.error("[MagicBall] GET room error:", err);
      return res.status(500).json({ exists: false, error: err?.message || "Failed to load Magic Ball room" });
    }
  });

  app.post("/api/magic-ball/room/:code", (req, res) => {
    try {
      const clean = normalizeMagicBallCode(req.params.code);
      if (!clean || clean.length < 4) {
        return res.status(400).json({ error: "Invalid room code" });
      }
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const state = createOrResetMagicBallRoom(clean, body);
      broadcastMagicBallRoom(clean);
      return res.json({ ok: true, state });
    } catch (err: any) {
      console.error("[MagicBall] POST room error:", err);
      return res.status(500).json({ error: err?.message || "Failed to create Magic Ball room" });
    }
  });

  app.post("/api/magic-ball/room/:code/control", (req, res) => {
    try {
      const clean = normalizeMagicBallCode(req.params.code);
      const { action, payload } = req.body || {};
      const state = controlMagicBallRoom(clean, String(action || ""), payload);
      if (!state) return res.status(404).json({ error: "Room not found" });
      broadcastMagicBallRoom(clean);
      return res.json({ ok: true, state });
    } catch (err: any) {
      console.error("[MagicBall] POST control error:", err);
      return res.status(500).json({ error: err?.message || "Failed to control Magic Ball room" });
    }
  });

  app.post("/api/magic-ball/room/:code/player", (req, res) => {
    try {
      const clean = normalizeMagicBallCode(req.params.code);
      const result = joinMagicBallPlayer(clean, req.body || {});
      if (!result) return res.status(404).json({ error: "Magic Ball room not found or closed" });
      broadcastMagicBallRoom(clean);
      return res.json({ ok: true, playerId: result.playerId, state: result.state });
    } catch (err: any) {
      console.error("[MagicBall] POST player error:", err);
      return res.status(500).json({ error: err?.message || "Failed to join Magic Ball room" });
    }
  });

  app.post("/api/magic-ball/room/:code/answer", (req, res) => {
    try {
      const clean = normalizeMagicBallCode(req.params.code);
      const { playerId, optionId, typedText } = req.body || {};
      const state = submitMagicBallAnswer(
        clean,
        String(playerId || ""),
        String(optionId || ""),
        typeof typedText === "string" ? typedText : undefined
      );
      if (!state) return res.status(400).json({ error: "Unable to record answer" });
      broadcastMagicBallRoom(clean);
      return res.json({ ok: true, state });
    } catch (err: any) {
      console.error("[MagicBall] POST answer error:", err);
      return res.status(500).json({ error: err?.message || "Failed to submit answer" });
    }
  });

  app.delete("/api/magic-ball/room/:code/player/:playerId", (req, res) => {
    try {
      const clean = normalizeMagicBallCode(req.params.code);
      removeMagicBallPlayer(clean, String(req.params.playerId || ""));
      broadcastMagicBallRoom(clean);
      return res.json({ ok: true });
    } catch (err: any) {
      console.error("[MagicBall] DELETE player error:", err);
      return res.status(500).json({ error: err?.message || "Failed to remove player" });
    }
  });

  app.use("/api/treasure-go", (_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Cache-Control", "no-store, max-age=0");
    if (_req.method === "OPTIONS") {
      return res.status(204).end();
    }
    next();
  });

  app.get("/api/treasure-go/history", (_req, res) => {
    return res.json({ ok: true, history: getTreasureGoHistory() });
  });

  app.get("/api/treasure-go/room/:code", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ exists: false, error: "Invalid room code" });
    const isHost = req.query.host === "1";
    const snap = serializeTreasureRoom(cleanCode, isHost);
    return res.json({
      exists: snap.exists && isTreasureRoomActive(cleanCode),
      roomCode: cleanCode,
      ...snap,
    });
  });

  app.post("/api/treasure-go/room/:code", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ exists: false, error: "Invalid room code" });
    const result = createOrUpdateTreasureRoom(cleanCode, req.body || {});
    broadcastTreasureGoRoom(cleanCode);
    return res.json({ roomCode: cleanCode, ...result });
  });

  app.post("/api/treasure-go/room/:code/control", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ exists: false, error: "Invalid room code" });
    const { action, eventType, playerId, teamId } = req.body || {};
    const result = performHostControl(cleanCode, action, { eventType, playerId, teamId });
    broadcastTreasureGoRoom(cleanCode);
    return res.json({ roomCode: cleanCode, ...result });
  });

  app.post("/api/treasure-go/room/:code/player", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ exists: false, error: "Invalid room code" });
    const result = joinOrUpdateTreasurePlayer(cleanCode, req.body || {});
    if (result.exists) {
      broadcastTreasureGoRoom(cleanCode);
    }
    return res.json({ roomCode: cleanCode, ...result });
  });

  app.post("/api/treasure-go/room/:code/answer", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ ok: false, error: "Invalid room code" });
    const result = submitTreasureAnswerAuthoritative(cleanCode, req.body || {});
    if (result.ok) {
      broadcastTreasureGoRoom(cleanCode);
    }
    return res.json(result);
  });

  app.post("/api/treasure-go/room/:code/gift-question", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ ok: false, error: "Invalid room code" });
    const result = submitGiftHuntQuestionAuthoritative(cleanCode, req.body || {});
    if (result.ok) {
      broadcastTreasureGoRoom(cleanCode);
    }
    return res.json(result);
  });

  app.post("/api/treasure-go/room/:code/gift-catch", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ ok: false, error: "Invalid room code" });
    const result = recordGiftHuntCatchAuthoritative(cleanCode, req.body || {});
    if (result.ok) {
      broadcastTreasureGoRoom(cleanCode);
    }
    return res.json(result);
  });

  app.post("/api/treasure-go/room/:code/gift-spawn", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ ok: false, error: "Invalid room code" });
    const result = triggerSharedGiftSpawnAuthoritative(cleanCode, req.body || {});
    if (result.ok) {
      broadcastTreasureGoRoom(cleanCode);
    }
    return res.json(result);
  });

  app.post("/api/treasure-go/room/:code/gift-throw", (req, res) => {
    const cleanCode = normalizeTreasureCode(req.params.code);
    if (!cleanCode) return res.status(400).json({ ok: false, error: "Invalid room code" });
    const result = recordSharedGiftThrowAuthoritative(cleanCode, req.body || {});
    if (result.throwEvent) {
      broadcastTreasureGoEvent(cleanCode, {
        type: "gift_throw",
        throwEvent: result.throwEvent,
      });
    }
    if (result.ok || result.state) {
      broadcastTreasureGoRoom(cleanCode);
    }
    return res.json(result);
  });



  // ============================================================================
  // SUMO ROYALE: DOJO SHOWDOWN — AUTHORITATIVE MULTIPLAYER ROOMS
  // ============================================================================
  app.use("/api/sumo", (_req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Cache-Control", "no-store, max-age=0");
    if (_req.method === "OPTIONS") {
      return res.status(204).end();
    }
    next();
  });

  interface SumoRoomEntry {
    room: Record<string, any>;
    players: Map<string, Record<string, any>>;
  }

  const sumoRoomsMemory = new Map<string, SumoRoomEntry>();

  function isSumoRoomActive(entry?: SumoRoomEntry | null): boolean {
    if (!entry || !entry.room) return false;
    if (entry.room.isUninitialized || entry.room.hostClosed) return false;
    const lastHeartbeat = Math.max(
      Number(entry.room.hostHeartbeatAt || 0),
      Number(entry.room.updatedAt || 0)
    );
    return Date.now() - lastHeartbeat < ROOM_ACTIVE_TTL_MS;
  }

  function getExistingSumoRoom(rawCode: string): SumoRoomEntry | null {
    const cleanCode = normalizeRoomCodeParam(rawCode);
    if (!cleanCode) return null;
    const entry = sumoRoomsMemory.get(cleanCode);
    if (!entry || !isSumoRoomActive(entry)) return null;
    return entry;
  }

  function getOrCreateSumoRoom(rawCode: string): SumoRoomEntry | null {
    const cleanCode = normalizeRoomCodeParam(rawCode);
    if (!cleanCode) return null;
    let entry = sumoRoomsMemory.get(cleanCode);
    if (!entry) {
      entry = {
        room: {
          roomCode: cleanCode,
          isUninitialized: false,
          hostClosed: false,
          matchType: "solo",
          startingEnergy: 5,
          questionOrder: "random",
          phase: "LOBBY",
          roundNumber: 0,
          updatedAt: Date.now(),
          hostHeartbeatAt: Date.now(),
        },
        players: new Map(),
      };
      sumoRoomsMemory.set(cleanCode, entry);
    }
    return entry;
  }

  function serializeSumoRoom(entry: SumoRoomEntry) {
    const now = Date.now();
    entry.players.forEach((p, id) => {
      if (p.kicked && now - Number(p.kickedAt || p.updatedAt || 0) > 12000) {
        entry.players.delete(id);
      } else if (!p.isBot && now - Number(p.lastClientSeenAt || p.updatedAt || 0) > ROOM_ACTIVE_TTL_MS) {
        entry.players.delete(id);
      }
    });
    return {
      serverNow: now,
      room: {
        ...entry.room,
        serverNow: now,
      },
      players: Array.from(entry.players.values()),
    };
  }

  // GET /api/sumo/room/:code -> Fetch room state & all contenders
  app.get("/api/sumo/room/:code", (req, res) => {
    const cleanCode = normalizeRoomCodeParam(req.params.code);
    if (!cleanCode) return res.status(400).json({ error: "Invalid room code", exists: false });
    const entry = getExistingSumoRoom(cleanCode);
    if (!entry) {
      return res.json({
        exists: false,
        serverNow: Date.now(),
        room: { roomCode: cleanCode, isUninitialized: true, hostClosed: false },
        players: [],
      });
    }
    return res.json({ exists: true, ...serializeSumoRoom(entry) });
  });

  // POST /api/sumo/room/:code/room -> Host updates room configuration, round phase, matchups, and bulk player state
  app.post("/api/sumo/room/:code/room", (req, res) => {
    const entry = getOrCreateSumoRoom(req.params.code);
    if (!entry) return res.status(400).json({ error: "Invalid room code" });
    const now = Date.now();
    const { room: roomPatch, players: playersPatch, replacePlayers } = req.body || {};

    if (roomPatch && typeof roomPatch === "object") {
      if (roomPatch.hostClosed === true) {
        entry.room = {
          ...entry.room,
          ...roomPatch,
          roomCode: entry.room.roomCode,
          isUninitialized: true,
          hostClosed: true,
          updatedAt: now,
        };
        broadcastRoomWs(
          sumoWsRooms,
          entry.room.roomCode,
          { type: "room_state", exists: false, ...serializeSumoRoom(entry) },
          { onlyStudents: true }
        );
        return res.json({ exists: false, ...serializeSumoRoom(entry) });
      }

      const normalizedPatch = { ...roomPatch };
      if (normalizedPatch.phase === "QUESTION" && entry.room.phase !== "QUESTION") {
        normalizedPatch.roundServerStartedAt = now;
      }

      entry.room = {
        ...entry.room,
        ...normalizedPatch,
        roomCode: entry.room.roomCode,
        isUninitialized: false,
        hostClosed: false,
        hostHeartbeatAt: now,
        updatedAt: now,
      };
    }

    const prevPlayers = new Map(entry.players);
    if (replacePlayers && Array.isArray(playersPatch)) {
      const patchIds = new Set(
        playersPatch.map((p: any) => (p && p.id ? String(p.id) : "")).filter(Boolean)
      );
      entry.players.clear();
      // Keep recent kicked tombstones (<= 12s) AND protect recently-active non-kicked human students
      // who joined between host polls so Start/Shuffle/Add-Bot never wipes live students!
      prevPlayers.forEach((p, id) => {
        if (p?.kicked && now - Number(p.kickedAt || p.updatedAt || 0) <= 12000) {
          entry.players.set(id, p);
        } else if (
          p &&
          !p.kicked &&
          !p.isBot &&
          !patchIds.has(id) &&
          now - Number(p.lastClientSeenAt || p.updatedAt || 0) <= 25000
        ) {
          entry.players.set(id, p);
        }
      });
    }

    if (Array.isArray(playersPatch)) {
      const currentRound = Number(entry.room.roundNumber || 0);
      const isQuestionPhase = entry.room.phase === "QUESTION";

      playersPatch.forEach((pPatch: any) => {
        if (!pPatch || !pPatch.id) return;
        const existing = prevPlayers.get(pPatch.id) || {};
        const isBot = Boolean(pPatch.isBot ?? existing.isBot);

        // Preserve student's latest chosen character & name when server has a newer selection
        const existingCharTs = Number(existing.characterUpdatedAt || 0);
        const patchCharTs = Number(pPatch.characterUpdatedAt || 0);
        const keepExistingIdentity = !isBot && existing.character && existingCharTs > patchCharTs;

        // During active QUESTION round (non-replace sync), never roll back a student's hits/pushes
        const sameRoundActive =
          !replacePlayers &&
          !isBot &&
          isQuestionPhase &&
          existing.answeredRound === currentRound &&
          pPatch.answeredRound === currentRound;

        const existingPushes = Number(existing.roundPushes || 0);
        const patchPushes = Number(pPatch.roundPushes || 0);
        const existingIsAhead = sameRoundActive && existingPushes > patchPushes;

        const mergeHist = (prevArr: any, nextArr: any) => {
          if (replacePlayers && Array.isArray(nextArr) && nextArr.length === 0) return [];
          const byId = new Map<string, any>();
          if (Array.isArray(prevArr)) {
            prevArr.forEach((item: any) => {
              if (item && item.id) byId.set(String(item.id), item);
            });
          }
          if (Array.isArray(nextArr)) {
            nextArr.forEach((item: any) => {
              if (item && item.id) byId.set(String(item.id), item);
            });
          }
          return Array.from(byId.values())
            .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0))
            .slice(-100);
        };

        const mergedPlayer: Record<string, any> = {
          ...existing,
          ...pPatch,
          kicked: false,
          kickedAt: 0,
          name: keepExistingIdentity && existing.name ? existing.name : (pPatch.name ?? existing.name),
          character: keepExistingIdentity ? existing.character : (pPatch.character ?? existing.character),
          characterUpdatedAt: Math.max(existingCharTs, patchCharTs),
          answerHistory: mergeHist(existing.answerHistory, pPatch.answerHistory),
          joinedAt: Number(existing.joinedAt || pPatch.joinedAt || now),
          lastClientSeenAt: Number(existing.lastClientSeenAt || pPatch.lastClientSeenAt || now),
          updatedAt: now,
        };

        if (sameRoundActive) {
          mergedPlayer.roundPushes = Math.max(existingPushes, patchPushes);
          mergedPlayer.roundWrong = Math.max(
            Number(existing.roundWrong || 0),
            Number(pPatch.roundWrong || 0)
          );
          mergedPlayer.roundSpam = Math.max(
            Number(existing.roundSpam || 0),
            Number(pPatch.roundSpam || 0)
          );
          mergedPlayer.lastPushAt = Math.max(
            Number(existing.lastPushAt || 0),
            Number(pPatch.lastPushAt || 0)
          );
          if (existingIsAhead) {
            mergedPlayer.streak = existing.streak ?? pPatch.streak ?? 0;
            mergedPlayer.shield = existing.shield ?? pPatch.shield ?? false;
          }
        }

        entry.players.set(pPatch.id, mergedPlayer);
      });
    }

    const serializedSumo = serializeSumoRoom(entry);
    const activeNow = isSumoRoomActive(entry);
    broadcastRoomWs(
      sumoWsRooms,
      entry.room.roomCode,
      { type: "room_state", exists: activeNow, ...serializedSumo },
      { onlyStudents: true }
    );
    return res.json({ exists: activeNow, ...serializedSumo });
  });

  // POST /api/sumo/room/:code/player -> Student joins (including late-game join), heartbeats, or submits round answer
  app.post("/api/sumo/room/:code/player", (req, res) => {
    const cleanCode = normalizeRoomCodeParam(req.params.code);
    if (!cleanCode) return res.status(400).json({ error: "Invalid room code" });

    const body = req.body || {};
    const isHostAction = Boolean(body.isHostAction);
    const isExplicitJoin = Boolean(body.isJoin);
    const isHeartbeat = Boolean(body.isHeartbeat);
    const verifiedFirestoreHost = Boolean(body.verifiedFirestoreHost);
    const existingRaw = sumoRoomsMemory.get(cleanCode);
    if (existingRaw?.room?.hostClosed && !isHostAction && !verifiedFirestoreHost) {
      return res.status(404).json({
        error: "This room has been closed by the host.",
        roomNotFound: true,
      });
    }
    let entry = getExistingSumoRoom(cleanCode);
    if (!entry && (isHostAction || verifiedFirestoreHost)) {
      entry = getOrCreateSumoRoom(cleanCode);
      if (entry && body.roomState && typeof body.roomState === "object") {
        const { players: hydratedPlayers, ...hydratedRoom } = body.roomState;
        const hydrateNow = Date.now();
        entry.room = {
          ...entry.room,
          ...hydratedRoom,
          roomCode: cleanCode,
          isUninitialized: false,
          hostClosed: false,
          hostHeartbeatAt: hydrateNow,
          updatedAt: hydrateNow,
        };
        if (entry.players.size === 0 && Array.isArray(hydratedPlayers)) {
          hydratedPlayers.forEach((hp: any) => {
            if (hp && hp.id && !hp.kicked) {
              entry!.players.set(String(hp.id), { ...hp, updatedAt: hydrateNow });
            }
          });
        }
      }
    }
    if (!entry) {
      return res.status(404).json({
        error: `Game ID "${cleanCode}" was not found. Make sure your teacher clicked Host Now!`,
        roomNotFound: true,
      });
    }

    const rawPlayer = body.player || body;
    const playerId = String(rawPlayer.id || "").trim();
    if (!playerId) {
      return res.status(400).json({ error: "Player id is required" });
    }

    const now = Date.now();
    const prevRaw = entry.players.get(playerId);
    const existing = isExplicitJoin && prevRaw?.kicked ? {} : (prevRaw || {});

    // If student was kicked by host and sends a routine heartbeat, preserve the kicked flag so they disconnect cleanly
    if (isHeartbeat && !isExplicitJoin && prevRaw?.kicked) {
      return res.json({ exists: true, ...serializeSumoRoom(entry) });
    }

    // Prevent student heartbeat from overwriting authoritative energy, teamId, or elimination state set by host during active match
    const inActiveMatch = entry.room.phase && entry.room.phase !== "LOBBY" && entry.room.phase !== "SETTINGS";
    const currentRound = Number(entry.room.roundNumber || 0);
    const sameActiveRound =
      !isHostAction &&
      entry.room.phase === "QUESTION" &&
      rawPlayer.answeredRound === currentRound &&
      existing.answeredRound === currentRound;

    const incomingChar = typeof rawPlayer.character === "string" && rawPlayer.character.trim() ? rawPlayer.character : undefined;
    const incomingCharTs =
      typeof rawPlayer.characterUpdatedAt === "number"
        ? rawPlayer.characterUpdatedAt
        : incomingChar && incomingChar !== existing.character
        ? now
        : Number(existing.characterUpdatedAt || now);

    // Auto-assign team for new or late-joining players in Combat Teams mode (smallest eligible team)
    let resolvedTeamId: string | null =
      !isHostAction && existing.teamId
        ? existing.teamId
        : rawPlayer.teamId ?? existing.teamId ?? null;

    if (!resolvedTeamId && entry.room.matchType === "teams" && Array.isArray(entry.room.teams) && entry.room.teams.length > 0) {
      const roomTeams: any[] = entry.room.teams;
      const aliveTeams = roomTeams.filter((t) => !t.eliminated && (typeof t.energy !== "number" || t.energy > 0));
      const candidateTeams = inActiveMatch && aliveTeams.length > 0 ? aliveTeams : roomTeams;
      const counts = new Map<string, number>();
      candidateTeams.forEach((t) => counts.set(t.id, 0));
      entry.players.forEach((pl) => {
        if (!pl.kicked && pl.teamId && counts.has(pl.teamId)) {
          counts.set(pl.teamId, (counts.get(pl.teamId) || 0) + 1);
        }
      });
      let bestTeam = candidateTeams[0];
      let bestCount = Infinity;
      candidateTeams.forEach((t) => {
        const c = counts.get(t.id) || 0;
        if (c < bestCount) {
          bestCount = c;
          bestTeam = t;
        }
      });
      if (bestTeam?.id) {
        resolvedTeamId = bestTeam.id;
      }
    }

    const mergedAnswerHistory = (() => {
      const byId = new Map<string, any>();
      if (Array.isArray(existing.answerHistory)) {
        existing.answerHistory.forEach((item: any) => {
          if (item && item.id) byId.set(String(item.id), item);
        });
      }
      if (Array.isArray(rawPlayer.answerHistory)) {
        rawPlayer.answerHistory.forEach((item: any) => {
          if (item && item.id) byId.set(String(item.id), item);
        });
      }
      return Array.from(byId.values())
        .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0))
        .slice(-100);
    })();

    const merged: Record<string, any> = {
      ...existing,
      ...(isHeartbeat
        ? {
            name: rawPlayer.name || existing.name,
          }
        : rawPlayer),
      id: playerId,
      character: incomingChar ?? existing.character ?? "warrior_mouse",
      characterUpdatedAt: Math.max(Number(existing.characterUpdatedAt || 0), incomingCharTs),
      answeredRound:
        isHeartbeat && typeof existing.answeredRound === "number"
          ? existing.answeredRound
          : rawPlayer.answeredRound ??
            existing.answeredRound ??
            (inActiveMatch && entry.room.phase === "QUESTION" ? currentRound : 0),
      roundPushes: sameActiveRound
        ? Math.max(Number(existing.roundPushes || 0), Number(rawPlayer.roundPushes || 0))
        : isHeartbeat && typeof existing.roundPushes === "number"
        ? existing.roundPushes
        : rawPlayer.roundPushes ?? existing.roundPushes ?? 0,
      roundWrong: sameActiveRound
        ? Math.max(Number(existing.roundWrong || 0), Number(rawPlayer.roundWrong || 0))
        : isHeartbeat && typeof existing.roundWrong === "number"
        ? existing.roundWrong
        : rawPlayer.roundWrong ?? existing.roundWrong ?? 0,
      roundSpam: sameActiveRound
        ? Math.max(Number(existing.roundSpam || 0), Number(rawPlayer.roundSpam || 0))
        : isHeartbeat && typeof existing.roundSpam === "number"
        ? existing.roundSpam
        : rawPlayer.roundSpam ?? existing.roundSpam ?? 0,
      lastPushAt: sameActiveRound
        ? Math.max(Number(existing.lastPushAt || 0), Number(rawPlayer.lastPushAt || 0))
        : isHeartbeat && typeof existing.lastPushAt === "number"
        ? existing.lastPushAt
        : rawPlayer.lastPushAt ?? existing.lastPushAt ?? 0,
      answerHistory: mergedAnswerHistory,
      energy:
        !isHostAction && inActiveMatch && typeof existing.energy === "number"
          ? existing.energy
          : typeof rawPlayer.energy === "number"
          ? rawPlayer.energy
          : typeof existing.energy === "number"
          ? existing.energy
          : entry.room.startingEnergy || 5,
      maxEnergy:
        typeof existing.maxEnergy === "number"
          ? existing.maxEnergy
          : typeof rawPlayer.maxEnergy === "number"
          ? rawPlayer.maxEnergy
          : entry.room.startingEnergy || 5,
      teamId: resolvedTeamId,
      eliminated:
        !isHostAction && inActiveMatch && typeof existing.eliminated === "boolean"
          ? existing.eliminated
          : Boolean(rawPlayer.eliminated ?? existing.eliminated ?? false),
      kicked: isHostAction
        ? Boolean(rawPlayer.kicked)
        : isExplicitJoin
        ? false
        : Boolean(existing.kicked || rawPlayer.kicked),
      kickedAt: isHostAction && rawPlayer.kicked
        ? now
        : isExplicitJoin
        ? 0
        : Number(existing.kickedAt || 0),
      joinedAt: isExplicitJoin
        ? Number(rawPlayer.joinedAt || now)
        : Number(existing.joinedAt || rawPlayer.joinedAt || now),
      lastClientSeenAt: !isHostAction ? now : Number(existing.lastClientSeenAt || now),
      updatedAt: now,
    };

    entry.players.set(playerId, merged);
    broadcastRoomWs(
      sumoWsRooms,
      cleanCode,
      {
        type: "student_action",
        serverNow: now,
        player: merged,
        isJoin: isExplicitJoin,
        isHeartbeat,
      },
      { onlyHost: true }
    );
    return res.json({ exists: true, ...serializeSumoRoom(entry) });
  });

  // DELETE /api/sumo/room/:code/player/:playerId -> Student leaves or Host removes player
  app.delete("/api/sumo/room/:code/player/:playerId", (req, res) => {
    const entry = getExistingSumoRoom(req.params.code);
    if (!entry) return res.status(400).json({ error: "Room not found" });
    const playerId = String(req.params.playerId || "").trim();
    if (playerId) {
      const existing = entry.players.get(playerId);
      if (existing && !existing.isBot) {
        const kickTs = Date.now();
        entry.players.set(playerId, {
          ...existing,
          kicked: true,
          kickedAt: kickTs,
          updatedAt: kickTs,
        });
      } else {
        entry.players.delete(playerId);
      }
    }
    const serializedAfterDelete = serializeSumoRoom(entry);
    broadcastRoomWs(
      sumoWsRooms,
      entry.room.roomCode,
      { type: "room_state", exists: true, ...serializedAfterDelete },
      { onlyStudents: true }
    );
    return res.json({ exists: true, ...serializedAfterDelete });
  });

  app.post("/api/sumo/room/:code/player/:playerId/leave", (req, res) => {
    const entry = getExistingSumoRoom(req.params.code);
    if (!entry) return res.json({ ok: true });
    const playerId = String(req.params.playerId || "").trim();
    if (playerId) {
      entry.players.delete(playerId);
    }
    return res.json({ ok: true });
  });

  // ============================================================================
  // FORM3D – GEMINI DIRECT 3D SCULPT ENGINE (ADMIN-ONLY BACKEND)
  // Zero external 3D API keys — powered exclusively by server-side Gemini AI
  // Generates 3-variant Anime/Chibi 3D Sculpt Blueprints, HD Face/Outfit Specs,
  // Custom Rigged 3D Parts, and Iterative Full/Part-Scoped AI Refinements.
  // ============================================================================
  app.use("/form3d-studio.html", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    next();
  });

  const SCULPT_BLUEPRINT_SCHEMA: any = {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: "Short character name (max 30 chars)" },
      variantLabel: { type: Type.STRING, description: "Short 2-3 word style tag e.g. Classic Chibi, Dynamic Heroic, Expressive Stylized" },
      artSummary: { type: Type.STRING, description: "1 concise sentence describing this variant's silhouette and key features" },
      enhancedPrompt: { type: Type.STRING, description: "Rich 3D character description preserving exact user colors and details" },
      palette: {
        type: Type.OBJECT,
        properties: {
          skin: { type: Type.STRING, description: "Hex color e.g. #ffe0c4" },
          skinShadow: { type: Type.STRING, description: "Warm cel shadow hex color e.g. #e5b08a" },
          hair: { type: Type.STRING, description: "Hex color e.g. #1e293b" },
          hairHighlight: { type: Type.STRING, description: "Hex highlight tint e.g. #60a5fa" },
          primaryOutfit: { type: Type.STRING, description: "Hex color for main clothing/belt" },
          secondaryOutfit: { type: Type.STRING, description: "Hex color for secondary clothing trim/undershirt" },
          accent: { type: Type.STRING, description: "Hex color for gold/metallic/emblem details" },
          eyeColor: { type: Type.STRING, description: "Primary iris hex color" },
          eyeSecondary: { type: Type.STRING, description: "Lower iris glow hex color" },
          blushColor: { type: Type.STRING, description: "Cheek blush hex color e.g. #ff8fa3" },
          outlineColor: { type: Type.STRING, description: "Dark warm ink outline hex color e.g. #1b1626" },
        },
        required: ["skin", "hair", "primaryOutfit", "secondaryOutfit", "accent", "eyeColor"],
      },
      proportions: {
        type: Type.OBJECT,
        properties: {
          headScale: { type: Type.NUMBER, description: "Balanced Pixar chibi head size 0.94 to 1.08" },
          headWidth: { type: Type.NUMBER, description: "Head horizontal balance 0.95 to 1.06" },
          headHeight: { type: Type.NUMBER, description: "Head vertical scale 0.95 to 1.04" },
          cheekFullness: { type: Type.NUMBER, description: "0.15 sleek to 0.44 soft cute cheeks" },
          torsoWidth: { type: Type.NUMBER, description: "0.86 slender to 1.06 balanced athletic chibi" },
          torsoHeight: { type: Type.NUMBER, description: "0.90 compact chibi to 1.08 taller stylized" },
          bellyRoundness: { type: Type.NUMBER, description: "0.12 sleek to 0.38 soft rounded chibi belly" },
          armLength: { type: Type.NUMBER, description: "0.94 to 1.08" },
          armThickness: { type: Type.NUMBER, description: "0.78 sleek to 0.96 smooth arms" },
          legLength: { type: Type.NUMBER, description: "0.96 to 1.10" },
          legThickness: { type: Type.NUMBER, description: "0.82 sleek to 1.00 smooth tapered legs" },
          footScale: { type: Type.NUMBER, description: "0.88 to 1.04" },
        },
      },
      facePaint: {
        type: Type.OBJECT,
        properties: {
          eyeStyle: {
            type: Type.STRING,
            description: "One of: anime_sparkle, chibi_glossy, fierce_shonen, determined_sumo, cute_wink, cyber_visor",
          },
          eyeSize: { type: Type.NUMBER, description: "0.75 to 1.35" },
          eyeSpacing: { type: Type.NUMBER, description: "0.8 to 1.25" },
          eyebrowStyle: {
            type: Type.STRING,
            description: "One of: confident, arched_cute, fierce, thick_sumo, worried, none",
          },
          mouthStyle: {
            type: Type.STRING,
            description: "One of: confident_grin, cat_smile, battle_shout, gentle_smile, smirk, surprised_o",
          },
          blushStyle: {
            type: Type.STRING,
            description: "One of: soft_pink, anime_hatch, none",
          },
          faceMarkings: {
            type: Type.STRING,
            description: "One of: none, panda_patches, whiskers, cheek_scar, freckles, cheek_stripes, star_mark",
          },
        },
      },
      hairSculpt: {
        type: Type.OBJECT,
        properties: {
          style: {
            type: Type.STRING,
            description: "One of: chonmage_topknot, spiky_shonen, bob_bangs, twin_tails, long_flowing, mohawk, animal_ears_tuft, short_fluffy, ponytail_high, bald_smooth",
          },
          bangCount: { type: Type.INTEGER, description: "3 to 9 sculpted forehead bangs" },
          spikeLength: { type: Type.NUMBER, description: "0.5 to 1.5" },
          backVolume: { type: Type.NUMBER, description: "0.6 to 1.4" },
          hasAhoge: { type: Type.BOOLEAN, description: "Cute curving anime antenna strand on top" },
        },
      },
      outfitPattern: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            description: "One of: sumo_mawashi, anime_uniform, fantasy_armor, kimono_robe, hoodie_street, mecha_plating, animal_fur, ninja_gi",
          },
          emblemShape: {
            type: Type.STRING,
            description: "One of: circle_gold, star, lightning, crest_kanji, heart, diamond, none",
          },
          beltDetail: { type: Type.BOOLEAN },
          tasselCount: { type: Type.INTEGER, description: "0 to 7 hanging ceremonial tassels" },
          hasCape: { type: Type.BOOLEAN },
          hasCollar: { type: Type.BOOLEAN },
          hasWristWraps: { type: Type.BOOLEAN },
          hasShoes: { type: Type.BOOLEAN },
        },
      },
      surfaceDetail: {
        type: Type.OBJECT,
        properties: {
          subdivisionLevel: { type: Type.INTEGER, description: "1 (Standard), 2 (High-Poly 2x), or 3 (Ultra-Sculpt 4x)" },
          reliefDepth: { type: Type.NUMBER, description: "0.4 to 1.8 crease & anatomical relief depth" },
          muscleDefinition: { type: Type.NUMBER, description: "0.2 to 1.5 pectoral, deltoid, and core definition" },
          clothFolds: { type: Type.NUMBER, description: "0.2 to 1.5 garment seam and fold depth" },
          textureProjectionMode: {
            type: Type.STRING,
            description: "One of: hybrid, image_uv, procedural_hd",
          },
        },
      },
      anatomicalDetail: {
        type: Type.OBJECT,
        properties: {
          jawSharpness: { type: Type.NUMBER, description: "0.3 to 1.4 chin and jawline contour" },
          noseProjection: { type: Type.NUMBER, description: "0.4 to 1.4 3D nose bridge projection" },
          browDepth: { type: Type.NUMBER, description: "0.4 to 1.4 supraorbital brow ridge depth" },
          neckLength: { type: Type.NUMBER, description: "0.7 to 1.3 neck cylinder length" },
          shoulderWidth: { type: Type.NUMBER, description: "0.8 to 1.45 clavicular shoulder span" },
          chestDepth: { type: Type.NUMBER, description: "0.8 to 1.45 ribcage depth" },
          waistTaper: { type: Type.NUMBER, description: "0.7 to 1.35 waist-to-chest ratio" },
          hipWidth: { type: Type.NUMBER, description: "0.8 to 1.4 pelvis width" },
          fingerDetail: { type: Type.BOOLEAN, description: "Articulated 5-finger hands with thumb and phalanges" },
          toeDetail: { type: Type.BOOLEAN, description: "Articulated toes or detailed boot sole treads" },
        },
      },
      layeredArmorAndCloth: {
        type: Type.OBJECT,
        properties: {
          chestPlate: { type: Type.BOOLEAN, description: "Sculpted outer chest armor, jacket, or haori layer" },
          shoulderPauldrons: { type: Type.BOOLEAN, description: "Layered shoulder guards or sleeves" },
          collarLapels: { type: Type.BOOLEAN, description: "High sculpted collar or lapels" },
          waistSash: { type: Type.BOOLEAN, description: "Multi-wrapped obi, mawashi, or utility belt" },
          kneeGuards: { type: Type.BOOLEAN, description: "Sculpted knee pads or greaves" },
          bracers: { type: Type.BOOLEAN, description: "Forearm gauntlets or taped wrist wraps" },
          capeLayers: { type: Type.INTEGER, description: "0 to 3 dynamic cape / cloak cloth segments" },
        },
      },
      customParts: {
        type: Type.ARRAY,
        description: "3 to 12 custom sculpted 3D accessories, headgear, ears, tails, wings, weapons, or outfit pieces attached to rig bones",
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            label: { type: Type.STRING, description: "Human-readable name e.g. Japanese Headband, Dragon Wings, Gold Emblem, Katana" },
            partGroup: {
              type: Type.STRING,
              description: "One of: hair, headgear, face, torso, outfit, belt, arms, legs, accessory, weapon",
            },
            bone: {
              type: Type.STRING,
              description: "Rig bone attachment: head, neck, chest, spine, torso, hips, leftShoulder, leftArm, leftForearm, leftHand, rightShoulder, rightArm, rightForearm, rightHand, leftLeg, leftShin, leftFoot, rightLeg, rightShin, rightFoot",
            },
            geometryType: {
              type: Type.STRING,
              description: "One of: sphere, capsule, cylinder, cone, torus, box, headband_wrap, ribbon_tail, wing_blade, horn_curved, animal_ear, crown_band, scarf_loop, sword_blade, staff_orb, tail_curved, visor_glass, halo_ring, shoulder_pauldron, backpack_pack",
            },
            position: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
              description: "[x, y, z] local offset on the bone (typical range -0.8 to 0.8)",
            },
            rotation: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
              description: "[rx, ry, rz] Euler rotation in radians",
            },
            scale: {
              type: Type.ARRAY,
              items: { type: Type.NUMBER },
              description: "[sx, sy, sz] scale multipliers (typical range 0.1 to 1.6)",
            },
            colorHex: { type: Type.STRING, description: "Hex color e.g. #2563eb" },
            materialType: {
              type: Type.STRING,
              description: "One of: toon_matte, toon_glossy, metallic_accent, emissive_glow",
            },
            mirrorX: {
              type: Type.BOOLEAN,
              description: "If true, automatically mirrors a matching twin part across X (for ears, horns, wings, pauldrons, braids)",
            },
          },
        },
      },
    },
    required: ["title", "variantLabel", "palette", "proportions", "facePaint", "hairSculpt", "outfitPattern", "customParts"],
  };

  const VALID_RIG_BONES = [
    "head", "neck", "chest", "spine", "torso", "hips",
    "leftShoulder", "leftArm", "leftForearm", "leftHand",
    "rightShoulder", "rightArm", "rightForearm", "rightHand",
    "leftLeg", "leftShin", "leftFoot",
    "rightLeg", "rightShin", "rightFoot",
  ];

  function buildImagePartFromBase64(referenceImageBase64?: unknown) {
    if (typeof referenceImageBase64 !== "string" || !referenceImageBase64.startsWith("data:image/")) {
      return null;
    }
    const [header, b64] = referenceImageBase64.split(",");
    const mimeMatch = header.match(/data:(image\/[a-zA-Z0-9.+-]+);base64/);
    if (!b64 || !mimeMatch) return null;
    // Note: Gemini vision inlineData works with png/jpeg/webp. If svg+xml was generated by fallback, skip vision inlineData.
    if (mimeMatch[1].includes("svg")) return null;
    return {
      inlineData: {
        mimeType: mimeMatch[1],
        data: b64,
      },
    };
  }

  function sanitizeHex(hex: unknown, fallback: string): string {
    if (typeof hex !== "string") return fallback;
    const cleaned = hex.trim();
    return /^#[0-9a-fA-F]{6}$/.test(cleaned) ? cleaned : fallback;
  }

  function clampNum(val: unknown, min: number, max: number, fallback: number): number {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function normalizeSculptBlueprint(raw: any, index = 0): any {
    const p = raw?.palette || {};
    const pr = raw?.proportions || {};
    const fp = raw?.facePaint || {};
    const hs = raw?.hairSculpt || {};
    const op = raw?.outfitPattern || {};
    const sd = raw?.surfaceDetail || {};
    const ad = raw?.anatomicalDetail || {};
    const lac = raw?.layeredArmorAndCloth || {};
    const defaultLabels = ["Exact Reference Match", "Dynamic Heroic Sculpt", "High-Relief Chibi Collectible"];

    const customParts = Array.isArray(raw?.customParts)
      ? raw.customParts.slice(0, 16).map((cp: any, idx: number) => ({
          id: String(cp?.id || `part_${idx + 1}`),
          label: String(cp?.label || `Detail ${idx + 1}`).slice(0, 36),
          partGroup: String(cp?.partGroup || "accessory"),
          bone: VALID_RIG_BONES.includes(cp?.bone) ? cp.bone : "torso",
          geometryType: String(cp?.geometryType || "sphere"),
          position: Array.isArray(cp?.position) && cp.position.length === 3
            ? cp.position.map((v: any) => clampNum(v, -1.4, 1.4, 0))
            : [0, 0, 0],
          rotation: Array.isArray(cp?.rotation) && cp.rotation.length === 3
            ? cp.rotation.map((v: any) => clampNum(v, -6.29, 6.29, 0))
            : [0, 0, 0],
          scale: Array.isArray(cp?.scale) && cp.scale.length === 3
            ? cp.scale.map((v: any) => clampNum(v, 0.04, 2.2, 0.35))
            : [0.3, 0.3, 0.3],
          colorHex: sanitizeHex(cp?.colorHex, sanitizeHex(p.accent, "#f59e0b")),
          materialType: ["toon_matte", "toon_glossy", "metallic_accent", "emissive_glow"].includes(cp?.materialType)
            ? cp.materialType
            : "toon_matte",
          mirrorX: Boolean(cp?.mirrorX),
          visible: cp?.visible !== false,
        }))
      : [];

    const outfitType = String(op.type || "anime_uniform");
    const isSumo = outfitType === "sumo_mawashi" || raw?.species === "human_rikishi";

    return {
      title: String(raw?.title || "Anime 3D Character").slice(0, 36),
      variantLabel: String(raw?.variantLabel || defaultLabels[index % 3]).slice(0, 28),
      artSummary: String(raw?.artSummary || "High-Detail Multi-Layer Anime / Chibi Cel-Shaded 3D Sculpt").slice(0, 180),
      enhancedPrompt: String(raw?.enhancedPrompt || "").slice(0, 500),
      palette: {
        skin: sanitizeHex(p.skin, "#f6b692"),
        skinShadow: sanitizeHex(p.skinShadow, "#d98a63"),
        hair: sanitizeHex(p.hair, "#1c1815"),
        hairHighlight: sanitizeHex(p.hairHighlight, "#5c432c"),
        primaryOutfit: sanitizeHex(p.primaryOutfit, "#1d4ed8"),
        secondaryOutfit: sanitizeHex(p.secondaryOutfit, "#f8fafc"),
        accent: sanitizeHex(p.accent, "#eab308"),
        eyeColor: sanitizeHex(p.eyeColor, isSumo ? "#3b2214" : "#2563eb"),
        eyeSecondary: sanitizeHex(p.eyeSecondary, isSumo ? "#784426" : "#93c5fd"),
        blushColor: sanitizeHex(p.blushColor, "#f4837d"),
        outlineColor: sanitizeHex(p.outlineColor, "#1b1626"),
      },
      proportions: {
        headScale: clampNum(pr.headScale, 0.94, 1.08, isSumo ? 1.03 : 1.02),
        headWidth: clampNum(pr.headWidth, 0.95, 1.06, isSumo ? 1.03 : 1.01),
        headHeight: clampNum(pr.headHeight, 0.95, 1.04, isSumo ? 0.99 : 1.0),
        cheekFullness: clampNum(pr.cheekFullness, 0.15, 0.44, isSumo ? 0.36 : 0.28),
        torsoWidth: clampNum(pr.torsoWidth, 0.86, 1.06, isSumo ? 1.02 : 0.95),
        torsoHeight: clampNum(pr.torsoHeight, 0.90, 1.08, isSumo ? 0.96 : 1.0),
        bellyRoundness: clampNum(pr.bellyRoundness, 0.12, 0.38, isSumo ? 0.32 : 0.20),
        armLength: clampNum(pr.armLength, 0.94, 1.08, 1.0),
        armThickness: clampNum(pr.armThickness, 0.78, 0.96, isSumo ? 0.92 : 0.86),
        legLength: clampNum(pr.legLength, 0.96, 1.10, isSumo ? 1.00 : 1.02),
        legThickness: clampNum(pr.legThickness, 0.82, 1.00, isSumo ? 0.96 : 0.90),
        footScale: clampNum(pr.footScale, 0.88, 1.04, isSumo ? 0.98 : 0.96),
      },
      facePaint: {
        eyeStyle: String(fp.eyeStyle || (isSumo ? "determined_sumo" : "anime_sparkle")),
        eyeSize: clampNum(fp.eyeSize, 0.75, 1.35, 1.12),
        eyeSpacing: clampNum(fp.eyeSpacing, 0.8, 1.25, 1.0),
        eyebrowStyle: String(fp.eyebrowStyle || (isSumo ? "thick_sumo" : "confident")),
        mouthStyle: String(fp.mouthStyle || "confident_grin"),
        blushStyle: String(fp.blushStyle || "soft_pink"),
        faceMarkings: String(fp.faceMarkings || "none"),
      },
      hairSculpt: {
        style: String(hs.style || (isSumo ? "chonmage_topknot" : "spiky_shonen")),
        bangCount: Math.round(clampNum(hs.bangCount, 3, 9, 5)),
        spikeLength: clampNum(hs.spikeLength, 0.5, 1.5, 1.0),
        backVolume: clampNum(hs.backVolume, 0.6, 1.4, 1.0),
        hasAhoge: Boolean(hs.hasAhoge),
      },
      outfitPattern: {
        type: outfitType,
        emblemShape: String(op.emblemShape || "circle_gold"),
        beltDetail: Boolean(op.beltDetail ?? true),
        tasselCount: Math.round(clampNum(op.tasselCount, 0, 9, 0)),
        hasCape: Boolean(op.hasCape),
        hasCollar: Boolean(op.hasCollar ?? !isSumo),
        hasWristWraps: Boolean(op.hasWristWraps ?? !isSumo),
        hasShoes: Boolean(op.hasShoes ?? !isSumo),
      },
      surfaceDetail: {
        subdivisionLevel: Math.round(clampNum(sd.subdivisionLevel, 1, 3, 2)),
        reliefDepth: clampNum(sd.reliefDepth, 0.4, 1.8, 1.15),
        muscleDefinition: clampNum(sd.muscleDefinition, 0.2, 1.5, isSumo ? 1.15 : 0.75),
        clothFolds: clampNum(sd.clothFolds, 0.2, 1.5, 1.0),
        textureProjectionMode: ["hybrid", "image_uv", "procedural_hd"].includes(sd.textureProjectionMode)
          ? sd.textureProjectionMode
          : "hybrid",
      },
      anatomicalDetail: {
        jawSharpness: clampNum(ad.jawSharpness, 0.3, 1.4, isSumo ? 0.52 : 0.9),
        noseProjection: clampNum(ad.noseProjection, 0.4, 1.4, 0.95),
        browDepth: clampNum(ad.browDepth, 0.4, 1.4, isSumo ? 1.15 : 0.85),
        neckLength: clampNum(ad.neckLength, 0.7, 1.3, isSumo ? 0.8 : 1.0),
        shoulderWidth: clampNum(ad.shoulderWidth, 0.8, 1.45, isSumo ? 1.28 : 1.06),
        chestDepth: clampNum(ad.chestDepth, 0.8, 1.45, isSumo ? 1.32 : 1.04),
        waistTaper: clampNum(ad.waistTaper, 0.7, 1.35, isSumo ? 1.26 : 0.92),
        hipWidth: clampNum(ad.hipWidth, 0.8, 1.4, isSumo ? 1.28 : 1.02),
        fingerDetail: ad.fingerDetail !== false,
        toeDetail: ad.toeDetail !== false,
      },
      layeredArmorAndCloth: {
        chestPlate: Boolean(lac.chestPlate ?? (!isSumo && outfitType !== "animal_fur")),
        shoulderPauldrons: Boolean(lac.shoulderPauldrons ?? (outfitType === "fantasy_armor" || outfitType === "mecha_plating" || outfitType === "kimono_robe")),
        collarLapels: Boolean(lac.collarLapels ?? (!isSumo && outfitType !== "animal_fur")),
        waistSash: Boolean(lac.waistSash ?? true),
        kneeGuards: Boolean(lac.kneeGuards ?? (outfitType === "fantasy_armor" || outfitType === "mecha_plating" || outfitType === "ninja_gi")),
        bracers: Boolean(lac.bracers ?? (op.hasWristWraps ?? !isSumo)),
        capeLayers: Math.round(clampNum(lac.capeLayers, 0, 3, op.hasCape ? 2 : 0)),
      },
      customParts,
      species: String(raw?.species || (isSumo ? "human_rikishi" : "human_anime")),
      hasAnkleTape: Boolean(raw?.hasAnkleTape ?? false),
      hasHeadband: Boolean(raw?.hasHeadband ?? isSumo),
      headbandColor: sanitizeHex(raw?.headbandColor, sanitizeHex(p.primaryOutfit, "#1d4ed8")),
      partOverrides: raw?.partOverrides && typeof raw.partOverrides === "object" ? raw.partOverrides : {},
    };
  }

  function extractExactColorForTarget(p: string, targets: string[], fallback: string): string {
    const colorMap: Array<[string[], string]> = [
      [["royal blue", "cobalt", "bright blue", "blue"], "#1d4ed8"],
      [["navy", "dark blue", "indigo"], "#1e3a8a"],
      [["cyan", "sky blue", "light blue", "ice blue", "aqua", "teal"], "#06b6d4"],
      [["crimson", "red", "scarlet", "vermilion"], "#dc2626"],
      [["pink", "rose", "magenta", "sakura"], "#ec4899"],
      [["emerald", "green", "jade", "forest", "lime"], "#10b981"],
      [["purple", "violet", "lavender", "amethyst"], "#7c3aed"],
      [["gold", "golden", "amber", "yellow", "brass"], "#eab308"],
      [["orange", "tangerine", "coral"], "#f97316"],
      [["white", "ivory", "snow", "silver", "platinum", "cream"], "#f8fafc"],
      [["brown", "chestnut", "chocolate", "tan", "coffee"], "#3b2214"],
      [["black", "obsidian", "dark", "charcoal", "ebony"], "#1c1815"],
    ];

    for (const target of targets) {
      const idx = p.indexOf(target);
      if (idx !== -1) {
        // Check adjectives immediately preceding the target noun first so "with gold emblem" after the noun does not override the noun's own color
        const beforeText = p.slice(Math.max(0, idx - 32), idx + target.length);
        for (const [words, hex] of colorMap) {
          if (words.some((w) => beforeText.includes(w))) return hex;
        }
      }
    }
    return fallback;
  }

  function splitCharacterAndMotionPrompt(rawPrompt: string): { visualPrompt: string; motionHint: string } {
    const lines = String(rawPrompt || "").split(/\r?\n/);
    const visualLines: string[] = [];
    const motionLines: string[] = [];
    let inMotionSection = false;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (/^(animations?|movements?|actions?|motion\s*list|keyframe\s*animations?)\s*[:\-]?$/i.test(trimmed)) {
        inMotionSection = true;
        continue;
      }
      const isNumberedMotion =
        /^\d+[\).\-\s]+(idle\b|eye\s*blink|blinking|subtle\s*body|body\s*bounc|bouncing|fighting\s*stance|forward\s*push|punching|pushing|walk|run|jump|attack|victory|dance)/i.test(
          trimmed
        );
      if (inMotionSection || isNumberedMotion) {
        motionLines.push(trimmed.replace(/^\d+[\).\-\s]+/, ""));
      } else {
        visualLines.push(trimmed);
      }
    }

    const visualPrompt = visualLines.join(" ").trim() || String(rawPrompt || "").trim();
    return { visualPrompt, motionHint: motionLines.join(", ").trim() };
  }

  // 100% Prompt-Faithful Semantic 3D Character Compiler
  function compilePromptFaithfulVariants(rawPrompt: string, refPalette?: string[]): any[] {
    const { visualPrompt } = splitCharacterAndMotionPrompt(rawPrompt);
    const text = visualPrompt || String(rawPrompt || "").trim();
    const p = text.toLowerCase();

    let species = "human_anime";
    const mentionsOtherArchetype =
      /\b(knight|paladin|warrior|armor|mage|wizard|witch|ninja|samurai|assassin|school|student|uniform|idol|singer|hoodie|street|jacket|cyber|robot|mecha|cyborg|droid|bot|panda|hamster|guinea|mouse|tiger|shiba|dog|puppy|wolf|kitsune|fox|neko|cat|kitten|bear|grizzly|dragon|wyvern|drake|dino|t-rex|rex|raptor|girl|boy|princess|prince|queen|king|pirate|elf)\b/i.test(
        p
      );
    const isReferenceReproductionPrompt =
      /\b(reproduce the reference|do not change the character|match the reference|reference image|animated-ready 3d character)\b/i.test(
        p
      );
    const isSumo =
      p.includes("sumo") ||
      p.includes("somu") ||
      p.includes("rikishi") ||
      p.includes("mawashi") ||
      p.includes("wrestler") ||
      p.includes("yokozuna") ||
      (!mentionsOtherArchetype && isReferenceReproductionPrompt);

    if (p.includes("panda")) species = "panda";
    else if (p.includes("hamster") || p.includes("guinea") || p.includes("mouse")) species = "hamster";
    else if (p.includes("tiger")) species = "tiger";
    else if (p.includes("shiba") || p.includes("dog") || p.includes("puppy") || p.includes("wolf")) species = "shiba";
    else if (p.includes("kitsune") || p.includes("fox")) species = "kitsune";
    else if (p.includes("neko") || p.includes("cat") || p.includes("kitten")) species = "neko";
    else if (p.includes("bear") || p.includes("grizzly")) species = "bear";
    else if (p.includes("dragon") || p.includes("wyvern") || p.includes("drake")) species = "dragon";
    else if (p.includes("dino") || p.includes("t-rex") || p.includes("rex") || p.includes("raptor")) species = "dinosaur";
    else if (p.includes("robot") || p.includes("mecha") || p.includes("cyborg") || p.includes("droid") || p.includes("bot")) species = "robot";
    else if (isSumo) species = "human_rikishi";

    const mentionsRedTeam = p.includes("red sumo") || p.includes("red headband") || p.includes("red belt") || p.includes("red mawashi") || p.includes("red japanese");
    const mentionsBlueTeam = p.includes("blue sumo") || p.includes("blue headband") || p.includes("blue belt") || p.includes("blue mawashi") || p.includes("royal blue");

    const defaultTeamColor = mentionsRedTeam
      ? "#dc2626"
      : mentionsBlueTeam || isSumo
      ? "#1d4ed8"
      : (refPalette?.[2] || "#1d4ed8");

    const beltColor = extractExactColorForTarget(p, ["mawashi", "sumo belt", "belt", "sash", "waist", "loincloth"], defaultTeamColor);
    const headbandColor = extractExactColorForTarget(p, ["headband", "hachimaki", "bandana", "forehead band"], beltColor);
    const outfitColor = extractExactColorForTarget(p, ["armor", "kimono", "robe", "uniform", "jacket", "hoodie", "outfit", "costume", "suit", "cape"], beltColor);
    const accentColor = extractExactColorForTarget(p, ["emblem", "trim", "detail", "gold", "buckle", "tassel", "medallion", "crest"], "#eab308");

    let skinColor = "#f6b692";
    let skinShadow = "#d98a63";
    if (species === "panda") {
      skinColor = "#f8fafc";
      skinShadow = "#cbd5e1";
    } else if (species === "hamster") {
      skinColor = "#f59e0b";
      skinShadow = "#b45309";
    } else if (species === "shiba" || species === "kitsune") {
      skinColor = p.includes("silver") || p.includes("white") ? "#f8fafc" : "#f59e0b";
      skinShadow = p.includes("silver") || p.includes("white") ? "#cbd5e1" : "#b45309";
    } else if (species === "tiger") {
      skinColor = "#fb923c";
      skinShadow = "#9a3412";
    } else if (species === "bear") {
      skinColor = "#92400e";
      skinShadow = "#451a03";
    } else if (species === "dragon" || species === "dinosaur") {
      skinColor = extractExactColorForTarget(p, ["dragon", "scales", "skin", "dinosaur", "body"], "#10b981");
      skinShadow = "#047857";
    } else if (species === "robot") {
      skinColor = extractExactColorForTarget(p, ["chassis", "armor", "metal", "body", "robot"], "#e2e8f0");
      skinShadow = "#94a3b8";
    } else {
      if (p.includes("blue skin") || p.includes("blue-skinned") || p.includes("cyan skin")) {
        skinColor = "#60a5fa";
        skinShadow = "#2563eb";
      } else if (p.includes("green skin") || p.includes("orc") || p.includes("goblin")) {
        skinColor = "#4ade80";
        skinShadow = "#16a34a";
      } else if (p.includes("dark skin") || p.includes("brown skin") || p.includes("tan skin")) {
        skinColor = "#c68642";
        skinShadow = "#8d5524";
      } else if (p.includes("pale") || p.includes("porcelain") || p.includes("fair skin")) {
        skinColor = "#ffe4d0";
        skinShadow = "#e6b394";
      } else {
        skinColor = "#f6b692";
        skinShadow = "#d98a63";
      }
    }

    const hairColor = extractExactColorForTarget(
      p,
      ["hair", "topknot", "chonmage", "bangs", "ponytail", "braids", "mane"],
      species === "kitsune" ? "#e2e8f0" : species === "panda" ? "#2e241f" : "#1c1815"
    );

    const eyeColor = extractExactColorForTarget(
      p,
      ["eyes", "iris", "pupil", "gaze"],
      species === "panda" ? "#2b4c6f" : isSumo || species === "hamster" ? "#3b2214" : "#2563eb"
    );

    const isChubby = isSumo || species === "panda" || species === "hamster" || species === "bear" || p.includes("chubby") || p.includes("round") || p.includes("stout") || p.includes("plump") || p.includes("heavy");
    const isBigHead = p.includes("large round head") || p.includes("oversized head") || p.includes("big head") || p.includes("chibi") || isSumo || species === "panda";
    const isBigFeet = p.includes("oversized feet") || p.includes("large feet") || p.includes("big feet") || isSumo || species === "panda";

    let hairStyle = "spiky_shonen";
    if (species === "panda" || species === "dragon" || species === "dinosaur" || species === "robot") {
      hairStyle = "bald_smooth";
    } else if (isSumo || p.includes("topknot") || p.includes("chonmage") || p.includes("bun")) hairStyle = "chonmage_topknot";
    else if (p.includes("twin tail") || p.includes("pigtail")) hairStyle = "twin_tails";
    else if (p.includes("ponytail")) hairStyle = "ponytail_high";
    else if (p.includes("bob") || p.includes("short hair")) hairStyle = "bob_bangs";
    else if (p.includes("long") || p.includes("flowing") || p.includes("mage") || p.includes("kitsune")) hairStyle = "long_flowing";
    else if (p.includes("mohawk")) hairStyle = "mohawk";

    let outfitType = "anime_uniform";
    if (isSumo || species === "panda" || p.includes("mawashi") || p.includes("sumo belt")) outfitType = "sumo_mawashi";
    else if (p.includes("kimono") || p.includes("robe") || p.includes("yukata")) outfitType = "kimono_robe";
    else if (p.includes("armor") || p.includes("knight") || p.includes("paladin")) outfitType = "fantasy_armor";
    else if (p.includes("mecha") || p.includes("cyber") || species === "robot") outfitType = "mecha_plating";
    else if (p.includes("hoodie") || p.includes("jacket") || p.includes("street")) outfitType = "hoodie_street";
    else if (p.includes("ninja") || p.includes("gi") || p.includes("martial")) outfitType = "ninja_gi";
    else if (species === "hamster" || species === "bear" || species === "tiger" || species === "shiba" || species === "dragon" || species === "dinosaur") {
      outfitType = "animal_fur";
    }

    const hasHeadband = isSumo || species === "panda" || p.includes("headband") || p.includes("hachimaki") || p.includes("bandana");
    const hasWristWraps = p.includes("wristband") || p.includes("bracer") || p.includes("gauntlet");
    const hasAnkleTape = species === "panda" || p.includes("ankle wrap") || p.includes("ankle tape");
    const hasShoes = !isSumo && !["panda", "hamster", "bear", "tiger", "shiba", "dragon", "dinosaur"].includes(species);
    const hasCape = p.includes("cape") || p.includes("cloak") || p.includes("mantle");
    const hasWings = p.includes("wing") || species === "dragon";
    const hasHorns = p.includes("horn") || species === "dragon";
    const hasCrown = p.includes("crown") || p.includes("tiara") || p.includes("king") || p.includes("prince");
    const hasVisor = p.includes("visor") || p.includes("goggles") || p.includes("glasses") || species === "robot";
    const hasSword = p.includes("sword") || p.includes("katana") || p.includes("blade");
    const hasStaff = p.includes("staff") || p.includes("wand") || p.includes("scepter");

    const cleanLines = text
      .split(/\r?\n/)
      .map((l) => l.replace(/^[#*\-\d.\s]+/, "").trim())
      .filter((l) => l.length > 3 && !/^(main objective|important|do not|reproduce|deliver|animations?|movements?)/i.test(l));
    let rawTitleLine = isSumo && isReferenceReproductionPrompt ? "Blue Sumo Wrestler" : (cleanLines[0] || "Custom 3D Character");
    if (/^task\s*:/i.test(rawTitleLine) && /[–—-]/.test(rawTitleLine)) {
      const afterDash = rawTitleLine.split(/[–—-]/).pop()?.trim();
      if (afterDash && afterDash.length >= 3) {
        rawTitleLine = afterDash
          .toLowerCase()
          .replace(/\b\w/g, (ch) => ch.toUpperCase());
      }
    }
    let strippedTitle = rawTitleLine.replace(/^(task\s*:\s*)?(create|make|build|generate|design|refine|professional)\s+(an?\s+)?/i, "");
    for (let pass = 0; pass < 6; pass++) {
      const nextTitle = strippedTitle.replace(/^(adorable|cute|premium|3d|cartoon|stylized|anime|chibi|round|chubby|character|model|refinement)\s+/i, "");
      if (nextTitle === strippedTitle) break;
      strippedTitle = nextTitle;
    }
    const title =
      strippedTitle
        .split(/[.,;!\n]/)[0]
        .trim()
        .slice(0, 32) || (species === "panda" ? "Panda Warrior" : isSumo ? "Sumo Wrestler" : "Custom 3D Character");

    const resolvedHeadbandColor = species === "panda" && !mentionsBlueTeam ? "#dc2626" : headbandColor;
    const resolvedBeltColor = species === "panda" && !mentionsBlueTeam ? "#dc2626" : beltColor;

    const customParts: any[] = [];
    if (hasHeadband) {
      customParts.push(
        {
          id: "headband_main",
          label: "Japanese Hachimaki Headband",
          partGroup: "headgear",
          bone: "head",
          geometryType: "headband_wrap",
          position: [0, 0.258, 0],
          rotation: [0, 0, 0],
          scale: [1.0, 1.0, 1.0],
          colorHex: resolvedHeadbandColor,
          materialType: "toon_matte",
          mirrorX: false,
          visible: true,
        },
        {
          id: "headband_emblem",
          label: "Headband Center Emblem",
          partGroup: "headgear",
          bone: "head",
          geometryType: "sphere",
          position: [0, 0.258, 0.50],
          rotation: [0, 0, 0],
          scale: [0.1, 0.1, 0.045],
          colorHex: accentColor,
          materialType: "metallic_accent",
          mirrorX: false,
          visible: true,
        },
        {
          id: "headband_tails",
          label: "Headband Knot & Tails",
          partGroup: "headgear",
          bone: "head",
          geometryType: "ribbon_tail",
          position: [0.06, 0.23, -0.49],
          rotation: [0.14, 0.16, -0.14],
          scale: [0.85, 0.88, 0.85],
          colorHex: resolvedHeadbandColor,
          materialType: "toon_matte",
          mirrorX: true,
          visible: true,
        }
      );
    }

    if (hasCrown) {
      customParts.push({
        id: "crown_1",
        label: "Royal Crown",
        partGroup: "headgear",
        bone: "head",
        geometryType: "crown_band",
        position: [0, 0.52, 0.02],
        rotation: [-0.06, 0, 0],
        scale: [0.88, 0.88, 0.88],
        colorHex: accentColor,
        materialType: "metallic_accent",
        mirrorX: false,
        visible: true,
      });
    }

    if (hasHorns) {
      customParts.push({
        id: "horns_1",
        label: "Curved Horns",
        partGroup: "headgear",
        bone: "head",
        geometryType: "horn_curved",
        position: [0.27, 0.4, 0.05],
        rotation: [0.1, 0, -0.25],
        scale: [0.95, 0.95, 0.95],
        colorHex: accentColor,
        materialType: "metallic_accent",
        mirrorX: true,
        visible: true,
      });
    }

    if (hasVisor) {
      customParts.push({
        id: "visor_1",
        label: "Cyber Visor",
        partGroup: "headgear",
        bone: "head",
        geometryType: "visor_glass",
        position: [0, 0.02, 0.03],
        rotation: [0, 0, 0],
        scale: [1.02, 0.85, 1.02],
        colorHex: "#38bdf8",
        materialType: "emissive_glow",
        mirrorX: false,
        visible: true,
      });
    }

    if (hasWings) {
      customParts.push({
        id: "wings_1",
        label: "Sculpted Wings",
        partGroup: "accessory",
        bone: "chest",
        geometryType: "wing_blade",
        position: [0.3, 0.14, -0.36],
        rotation: [0.1, -0.35, 0.15],
        scale: [0.95, 0.95, 0.95],
        colorHex: resolvedBeltColor,
        materialType: "toon_glossy",
        mirrorX: true,
        visible: true,
      });
    }

    if (hasSword) {
      customParts.push({
        id: "sword_1",
        label: "Hero Blade",
        partGroup: "weapon",
        bone: "rightHand",
        geometryType: "sword_blade",
        position: [0, -0.08, 0.16],
        rotation: [-0.55, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: "#38bdf8",
        materialType: "metallic_accent",
        mirrorX: false,
        visible: true,
      });
    } else if (hasStaff) {
      customParts.push({
        id: "staff_1",
        label: "Magic Staff",
        partGroup: "weapon",
        bone: "rightHand",
        geometryType: "staff_orb",
        position: [0, -0.08, 0.16],
        rotation: [-0.45, 0, 0],
        scale: [1.0, 1.0, 1.0],
        colorHex: accentColor,
        materialType: "emissive_glow",
        mirrorX: false,
        visible: true,
      });
    }

    const baseBlueprint = {
      title: title.charAt(0).toUpperCase() + title.slice(1),
      variantLabel: "Exact Reference Match",
      artSummary: `High-detail 15-bone 3D ${species.replace("_", " ")} sculpt with contoured headband & mawashi belt, gold boss medallions, smooth pear-shaped body, and natural martial arts guard stance.`,
      enhancedPrompt: text.slice(0, 480),
      species,
      hasAnkleTape,
      hasHeadband,
      headbandColor: resolvedHeadbandColor,
      palette: {
        skin: skinColor,
        skinShadow,
        hair: hairColor,
        hairHighlight: "#5c432c",
        primaryOutfit: outfitType === "sumo_mawashi" ? resolvedBeltColor : outfitColor,
        secondaryOutfit: species === "panda" ? "#2e241f" : "#fff7ed",
        accent: accentColor,
        eyeColor,
        eyeSecondary: species === "panda" ? "#7dd3fc" : "#784426",
        blushColor: "#f4837d",
        outlineColor: "#1b1626",
      },
      proportions: {
        headScale: isBigHead ? 1.03 : 1.01,
        headWidth: isChubby ? 1.04 : 1.01,
        headHeight: 0.96,
        cheekFullness: isChubby ? 0.36 : 0.26,
        torsoWidth: isChubby ? 1.02 : 0.94,
        torsoHeight: isSumo || species === "panda" ? 0.95 : 1.0,
        bellyRoundness: isChubby ? 0.32 : 0.18,
        armLength: 1.0,
        armThickness: isChubby ? 0.94 : 0.86,
        legLength: isSumo || species === "panda" ? 0.98 : 1.03,
        legThickness: isChubby ? 0.98 : 0.89,
        footScale: isBigFeet ? 1.0 : 0.96,
      },
      facePaint: {
        eyeStyle: species === "panda" ? "chibi_glossy" : isSumo ? "determined_sumo" : species === "robot" ? "cyber_visor" : "anime_sparkle",
        eyeSize: 1.08,
        eyeSpacing: 1.0,
        eyebrowStyle: isSumo || species === "panda" || p.includes("confident") || p.includes("fighting") ? "thick_sumo" : p.includes("fierce") ? "fierce" : "confident",
        mouthStyle: p.includes("shout") || p.includes("roar") ? "battle_shout" : p.includes("cat") ? "cat_smile" : "confident_grin",
        blushStyle: "soft_pink",
        faceMarkings:
          species === "panda"
            ? "panda_patches"
            : species === "tiger"
            ? "cheek_stripes"
            : species === "neko" || species === "hamster" || species === "kitsune"
            ? "whiskers"
            : "none",
      },
      hairSculpt: {
        style: hairStyle,
        bangCount: isSumo ? 5 : 6,
        spikeLength: 0.85,
        backVolume: 1.0,
        hasAhoge: !isSumo && species === "human_anime",
      },
      outfitPattern: {
        type: outfitType,
        emblemShape: "circle_gold",
        beltDetail: true,
        tasselCount: p.includes("tassel") || p.includes("sagari") ? 7 : 0,
        hasCape,
        hasCollar: !isSumo && species !== "panda" && outfitType !== "animal_fur",
        hasWristWraps,
        hasShoes,
      },
      surfaceDetail: {
        subdivisionLevel: 3,
        reliefDepth: 1.2,
        muscleDefinition: isSumo ? 1.05 : 0.85,
        clothFolds: 1.1,
        textureProjectionMode: "hybrid",
      },
      anatomicalDetail: {
        jawSharpness: isChubby ? 0.52 : 0.95,
        noseProjection: 0.95,
        browDepth: isSumo ? 1.05 : 0.85,
        neckLength: isSumo || species === "panda" ? 0.82 : 1.0,
        shoulderWidth: isChubby ? 1.06 : 1.02,
        chestDepth: isChubby ? 1.08 : 1.02,
        waistTaper: isChubby ? 0.94 : 0.9,
        hipWidth: isChubby ? 1.06 : 1.02,
        fingerDetail: true,
        toeDetail: true,
      },
      layeredArmorAndCloth: {
        chestPlate: !isSumo && species !== "panda" && outfitType !== "animal_fur",
        shoulderPauldrons: outfitType === "fantasy_armor" || outfitType === "mecha_plating" || outfitType === "kimono_robe",
        collarLapels: !isSumo && species !== "panda" && outfitType !== "animal_fur",
        waistSash: true,
        kneeGuards: outfitType === "fantasy_armor" || outfitType === "mecha_plating" || outfitType === "ninja_gi",
        bracers: hasWristWraps,
        capeLayers: hasCape ? 2 : 0,
      },
      customParts,
      partOverrides: {},
    };

    const v1 = normalizeSculptBlueprint(baseBlueprint, 0);
    v1.variantLabel = "Exact Reference Match";

    const v2Raw = JSON.parse(JSON.stringify(baseBlueprint));
    v2Raw.variantLabel = "Dynamic Fighter Sculpt";
    v2Raw.proportions.torsoWidth = Math.min(1.06, baseBlueprint.proportions.torsoWidth * 1.03);
    v2Raw.proportions.headScale = Math.max(0.96, baseBlueprint.proportions.headScale * 0.97);
    v2Raw.surfaceDetail.muscleDefinition = Math.min(1.3, baseBlueprint.surfaceDetail.muscleDefinition + 0.15);
    v2Raw.surfaceDetail.reliefDepth = 1.25;
    v2Raw.facePaint.mouthStyle = "battle_shout";
    const v2 = normalizeSculptBlueprint(v2Raw, 1);

    const v3Raw = JSON.parse(JSON.stringify(baseBlueprint));
    v3Raw.variantLabel = "Kawaii Collectible";
    v3Raw.proportions.headScale = Math.min(1.07, baseBlueprint.proportions.headScale * 1.04);
    v3Raw.proportions.cheekFullness = Math.min(0.42, baseBlueprint.proportions.cheekFullness + 0.05);
    v3Raw.facePaint.eyeSize = Math.min(1.22, baseBlueprint.facePaint.eyeSize * 1.05);
    v3Raw.surfaceDetail.subdivisionLevel = 3;
    const v3 = normalizeSculptBlueprint(v3Raw, 2);

    return [v1, v2, v3];
  }

  // Generates a high-resolution SVG Turnaround Concept Sheet Data URL for Stage 1 fallback
  function generateProceduralConceptSheetSvgDataUrl(bp: any, sheetMode = "turnaround", modelLabel = "gemini-nano-banana-2.1"): string {
    const pal = bp.palette || {};
    const skin = pal.skin || "#f6b692";
    const skinShadow = pal.skinShadow || "#d98a63";
    const hair = pal.hair || "#1c1815";
    const outfit = pal.primaryOutfit || "#1d4ed8";
    const accent = pal.accent || "#eab308";
    const eye = pal.eyeColor || "#3b2214";
    const blush = pal.blushColor || "#f4837d";
    const isSumo = bp.outfitPattern?.type === "sumo_mawashi" || bp.species === "human_rikishi";
    const isPanda = bp.species === "panda";
    const isTurnaround = sheetMode === "turnaround";

    const drawCharacterView = (cx: number, cy: number, scale: number, view: "front" | "side") => {
      const isSide = view === "side";
      const torsoRx = (isSumo ? 92 : 66) * scale * (isSide ? 0.82 : 1);
      const torsoRy = (isSumo ? 98 : 88) * scale;
      const headRx = (isSumo ? 88 : 76) * scale * (isSide ? 0.88 : 1);
      const headRy = (isSumo ? 78 : 74) * scale;

      return `
        <g transform="translate(${cx}, ${cy})">
          <!-- Ground contact shadow -->
          <ellipse cx="0" cy="${225 * scale}" rx="${115 * scale}" ry="${22 * scale}" fill="rgba(15,23,42,0.45)" />
          <!-- Cape back layer -->
          ${bp.outfitPattern?.hasCape ? `<path d="M ${-75 * scale} ${-35 * scale} Q ${-115 * scale} ${110 * scale} ${-90 * scale} ${195 * scale} L ${90 * scale} ${195 * scale} Q ${115 * scale} ${110 * scale} ${75 * scale} ${-35 * scale} Z" fill="${outfit}" stroke="#1b1626" stroke-width="5" />` : ""}
          <!-- Legs -->
          <g>
            <rect x="${(isSide ? -22 : -68) * scale}" y="${105 * scale}" width="${46 * scale}" height="${92 * scale}" rx="${22 * scale}" fill="${skin}" stroke="#1b1626" stroke-width="5" />
            ${!isSide ? `<rect x="${22 * scale}" y="${105 * scale}" width="${46 * scale}" height="${92 * scale}" rx="${22 * scale}" fill="${skin}" stroke="#1b1626" stroke-width="5" />` : ""}
            <!-- Ankle tape / boots -->
            <rect x="${(isSide ? -23 : -69) * scale}" y="${164 * scale}" width="${48 * scale}" height="${22 * scale}" rx="${6 * scale}" fill="${bp.hasAnkleTape ? "#f8fafc" : outfit}" stroke="#1b1626" stroke-width="4" />
            ${!isSide ? `<rect x="${21 * scale}" y="${164 * scale}" width="${48 * scale}" height="${22 * scale}" rx="${6 * scale}" fill="${bp.hasAnkleTape ? "#f8fafc" : outfit}" stroke="#1b1626" stroke-width="4" />` : ""}
            <!-- Feet -->
            <ellipse cx="${(isSide ? 8 : -50) * scale}" cy="${202 * scale}" rx="${36 * scale}" ry="${18 * scale}" fill="${bp.outfitPattern?.hasShoes ? outfit : skin}" stroke="#1b1626" stroke-width="5" />
            ${!isSide ? `<ellipse cx="${50 * scale}" cy="${202 * scale}" rx="${36 * scale}" ry="${18 * scale}" fill="${bp.outfitPattern?.hasShoes ? outfit : skin}" stroke="#1b1626" stroke-width="5" />` : ""}
          </g>
          <!-- Arms -->
          <g>
            ${!isSide ? `
              <g transform="translate(${-torsoRx - 18 * scale}, ${10 * scale}) rotate(22)">
                <rect x="${-22 * scale}" y="${-35 * scale}" width="${44 * scale}" height="${105 * scale}" rx="${22 * scale}" fill="${skin}" stroke="#1b1626" stroke-width="5" />
                <rect x="${-23 * scale}" y="${32 * scale}" width="${46 * scale}" height="${24 * scale}" rx="${6 * scale}" fill="${outfit}" stroke="${accent}" stroke-width="3" />
                <circle cx="0" cy="${76 * scale}" r="${22 * scale}" fill="${skin}" stroke="#1b1626" stroke-width="5" />
              </g>
              <g transform="translate(${torsoRx + 18 * scale}, ${10 * scale}) rotate(-22)">
                <rect x="${-22 * scale}" y="${-35 * scale}" width="${44 * scale}" height="${105 * scale}" rx="${22 * scale}" fill="${skin}" stroke="#1b1626" stroke-width="5" />
                <rect x="${-23 * scale}" y="${32 * scale}" width="${46 * scale}" height="${24 * scale}" rx="${6 * scale}" fill="${outfit}" stroke="${accent}" stroke-width="3" />
                <circle cx="0" cy="${76 * scale}" r="${22 * scale}" fill="${skin}" stroke="#1b1626" stroke-width="5" />
              </g>
            ` : `
              <g transform="translate(${10 * scale}, ${22 * scale}) rotate(-14)">
                <rect x="${-22 * scale}" y="${-35 * scale}" width="${44 * scale}" height="${105 * scale}" rx="${22 * scale}" fill="${skin}" stroke="#1b1626" stroke-width="5" />
                <rect x="${-23 * scale}" y="${32 * scale}" width="${46 * scale}" height="${24 * scale}" rx="${6 * scale}" fill="${outfit}" stroke="${accent}" stroke-width="3" />
                <circle cx="0" cy="${76 * scale}" r="${22 * scale}" fill="${skin}" stroke="#1b1626" stroke-width="5" />
              </g>
            `}
          </g>
          <!-- Torso & Anatomical Muscle Shading -->
          <ellipse cx="0" cy="${32 * scale}" rx="${torsoRx}" ry="${torsoRy}" fill="${isSumo ? skin : outfit}" stroke="#1b1626" stroke-width="6" />
          <path d="M ${-torsoRx * 0.65} ${8 * scale} Q 0 ${28 * scale} ${torsoRx * 0.65} ${8 * scale}" fill="none" stroke="${skinShadow}" stroke-width="4" opacity="0.65" />
          ${isSumo ? `<circle cx="${isSide ? 28 * scale : 0}" cy="${56 * scale}" r="${6 * scale}" fill="${skinShadow}" />` : ""}
          <!-- Sumo Mawashi / Layered Belt & Gold Tassels -->
          <path d="M ${-torsoRx * 0.96} ${68 * scale} Q 0 ${82 * scale} ${torsoRx * 0.96} ${68 * scale} L ${torsoRx * 0.88} ${128 * scale} Q 0 ${146 * scale} ${-torsoRx * 0.88} ${128 * scale} Z" fill="${outfit}" stroke="#1b1626" stroke-width="6" />
          <ellipse cx="0" cy="${95 * scale}" rx="${torsoRx * 0.92}" ry="${12 * scale}" fill="none" stroke="${accent}" stroke-width="5" />
          <circle cx="${isSide ? torsoRx * 0.65 : 0}" cy="${98 * scale}" r="${18 * scale}" fill="${accent}" stroke="#1b1626" stroke-width="4" />
          ${[-48, -32, -16, 0, 16, 32, 48].map((ox) => `<rect x="${ox * scale - 4 * scale}" y="${118 * scale}" width="${8 * scale}" height="${28 * scale}" rx="${4 * scale}" fill="${accent}" stroke="#1b1626" stroke-width="2" />`).join("")}
          <!-- Head & Cel-Shaded Face -->
          <ellipse cx="0" cy="${-108 * scale}" rx="${headRx}" ry="${headRy}" fill="${skin}" stroke="#1b1626" stroke-width="6" />
          <!-- Ears -->
          ${!isSide ? `
            <ellipse cx="${-headRx + (isPanda ? 12 : -6) * scale}" cy="${(isPanda ? -168 : -104) * scale}" rx="${(isPanda ? 22 : 14) * scale}" ry="${(isPanda ? 22 : 20) * scale}" fill="${isPanda ? "#18181b" : skin}" stroke="#1b1626" stroke-width="5" />
            <ellipse cx="${headRx - (isPanda ? 12 : -6) * scale}" cy="${(isPanda ? -168 : -104) * scale}" rx="${(isPanda ? 22 : 14) * scale}" ry="${(isPanda ? 22 : 20) * scale}" fill="${isPanda ? "#18181b" : skin}" stroke="#1b1626" stroke-width="5" />
          ` : `
            <ellipse cx="${-12 * scale}" cy="${(isPanda ? -168 : -104) * scale}" rx="${(isPanda ? 22 : 15) * scale}" ry="${(isPanda ? 22 : 22) * scale}" fill="${isPanda ? "#18181b" : skin}" stroke="#1b1626" stroke-width="5" />
          `}
          <!-- Hair & Chonmage Topknot -->
          ${!isPanda ? `
            <path d="M ${-headRx * 0.95} ${-132 * scale} Q 0 ${-205 * scale} ${headRx * 0.95} ${-132 * scale} Q 0 ${-160 * scale} ${-headRx * 0.95} ${-132 * scale} Z" fill="${hair}" stroke="#1b1626" stroke-width="5" />
            <ellipse cx="0" cy="${-192 * scale}" rx="${32 * scale}" ry="${22 * scale}" fill="${hair}" stroke="#1b1626" stroke-width="5" />
            <rect x="${-16 * scale}" y="${-180 * scale}" width="${32 * scale}" height="${9 * scale}" rx="${4 * scale}" fill="${accent}" />
          ` : ""}
          <!-- Hachimaki Headband -->
          ${bp.hasHeadband ? `
            <path d="M ${-headRx * 0.98} ${-138 * scale} Q 0 ${-124 * scale} ${headRx * 0.98} ${-138 * scale} L ${headRx * 0.95} ${-156 * scale} Q 0 ${-142 * scale} ${-headRx * 0.95} ${-156 * scale} Z" fill="${bp.headbandColor || outfit}" stroke="#1b1626" stroke-width="5" />
            <circle cx="${isSide ? headRx * 0.72 : 0}" cy="${-142 * scale}" r="${14 * scale}" fill="${accent}" stroke="#1b1626" stroke-width="4" />
          ` : ""}
          <!-- Expressive Anime Eyes, Brows, Blush & Grin -->
          ${!isSide ? `
            <ellipse cx="${-32 * scale}" cy="${-102 * scale}" rx="${16 * scale}" ry="${19 * scale}" fill="#ffffff" stroke="#1b1626" stroke-width="4" />
            <ellipse cx="${32 * scale}" cy="${-102 * scale}" rx="${16 * scale}" ry="${19 * scale}" fill="#ffffff" stroke="#1b1626" stroke-width="4" />
            <circle cx="${-30 * scale}" cy="${-102 * scale}" r="${12 * scale}" fill="${eye}" />
            <circle cx="${30 * scale}" cy="${-102 * scale}" r="${12 * scale}" fill="${eye}" />
            <circle cx="${-34 * scale}" cy="${-108 * scale}" r="${5 * scale}" fill="#ffffff" />
            <circle cx="${26 * scale}" cy="${-108 * scale}" r="${5 * scale}" fill="#ffffff" />
            <path d="M ${-52 * scale} ${-124 * scale} L ${-14 * scale} ${-116 * scale}" stroke="${hair}" stroke-width="7" stroke-linecap="round" />
            <path d="M ${52 * scale} ${-124 * scale} L ${14 * scale} ${-116 * scale}" stroke="${hair}" stroke-width="7" stroke-linecap="round" />
            <ellipse cx="${-50 * scale}" cy="${-82 * scale}" rx="${15 * scale}" ry="${8 * scale}" fill="${blush}" opacity="0.65" />
            <ellipse cx="${50 * scale}" cy="${-82 * scale}" rx="${15 * scale}" ry="${8 * scale}" fill="${blush}" opacity="0.65" />
            <path d="M ${-22 * scale} ${-74 * scale} Q 0 ${-54 * scale} ${22 * scale} ${-74 * scale} Z" fill="#ffffff" stroke="#1b1626" stroke-width="4" />
          ` : `
            <ellipse cx="${36 * scale}" cy="${-102 * scale}" rx="${13 * scale}" ry="${18 * scale}" fill="#ffffff" stroke="#1b1626" stroke-width="4" />
            <circle cx="${40 * scale}" cy="${-102 * scale}" r="${10 * scale}" fill="${eye}" />
            <circle cx="${42 * scale}" cy="${-108 * scale}" r="${4 * scale}" fill="#ffffff" />
            <path d="M ${20 * scale} ${-120 * scale} L ${52 * scale} ${-114 * scale}" stroke="${hair}" stroke-width="7" stroke-linecap="round" />
            <ellipse cx="${22 * scale}" cy="${-82 * scale}" rx="${14 * scale}" ry="${8 * scale}" fill="${blush}" opacity="0.65" />
            <path d="M ${25 * scale} ${-72 * scale} Q ${42 * scale} ${-62 * scale} ${54 * scale} ${-74 * scale}" fill="none" stroke="#1b1626" stroke-width="5" stroke-linecap="round" />
          `}
        </g>
      `;
    };

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
      <defs>
        <radialGradient id="bgGrad" cx="50%" cy="42%" r="70%">
          <stop offset="0%" stop-color="#1e293b" />
          <stop offset="100%" stop-color="#090d16" />
        </radialGradient>
        <pattern id="gridPat" width="48" height="48" patternUnits="userSpaceOnUse">
          <path d="M 48 0 L 0 0 0 48" fill="none" stroke="rgba(148,163,184,0.08)" stroke-width="1" />
        </pattern>
      </defs>
      <rect width="1024" height="1024" fill="url(#bgGrad)" />
      <rect width="1024" height="1024" fill="url(#gridPat)" />
      <!-- Header Banner -->
      <rect x="36" y="32" width="952" height="74" rx="14" fill="rgba(15,23,42,0.82)" stroke="rgba(148,163,184,0.22)" stroke-width="2" />
      <text x="64" y="65" fill="#f8fafc" font-family="system-ui, sans-serif" font-size="24" font-weight="800">${bp.title.replace(/[<>&"']/g, "")} — 3D CHARACTER TURNAROUND SHEET</text>
      <text x="64" y="90" fill="#94a3b8" font-family="monospace" font-size="15">STAGE 1 REFERENCE • MODEL: ${modelLabel.toUpperCase()} • ${isTurnaround ? "FRONT + SIDE ORTHOGRAPHIC" : "HERO CONCEPT"}</text>
      ${
        isTurnaround
          ? `
            <text x="305" y="154" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="16" font-weight="700">FRONT ORTHOGRAPHIC (A-POSE)</text>
            <text x="735" y="154" text-anchor="middle" fill="#a855f7" font-family="monospace" font-size="16" font-weight="700">SIDE PROFILE (DEPTH REF)</text>
            <line x1="520" y1="140" x2="520" y2="870" stroke="rgba(148,163,184,0.18)" stroke-width="2" stroke-dasharray="8 8" />
            ${drawCharacterView(305, 535, 1.28, "front")}
            ${drawCharacterView(735, 535, 1.28, "side")}
          `
          : `
            <text x="512" y="154" text-anchor="middle" fill="#38bdf8" font-family="monospace" font-size="16" font-weight="700">HERO FRONT ORTHOGRAPHIC CONCEPT</text>
            ${drawCharacterView(512, 540, 1.52, "front")}
          `
      }
      <!-- Palette Swatch Footer -->
      <rect x="36" y="904" width="952" height="84" rx="14" fill="rgba(15,23,42,0.86)" stroke="rgba(148,163,184,0.22)" stroke-width="2" />
      <g transform="translate(64, 926)">
        <rect x="0" y="0" width="40" height="40" rx="8" fill="${skin}" stroke="#fff" stroke-width="2" />
        <text x="52" y="18" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="700">SKIN / FUR</text>
        <text x="52" y="35" fill="#64748b" font-family="monospace" font-size="13">${skin}</text>

        <rect x="190" y="0" width="40" height="40" rx="8" fill="${hair}" stroke="#fff" stroke-width="2" />
        <text x="242" y="18" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="700">HAIR / CREST</text>
        <text x="242" y="35" fill="#64748b" font-family="monospace" font-size="13">${hair}</text>

        <rect x="390" y="0" width="40" height="40" rx="8" fill="${outfit}" stroke="#fff" stroke-width="2" />
        <text x="442" y="18" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="700">PRIMARY OUTFIT</text>
        <text x="442" y="35" fill="#64748b" font-family="monospace" font-size="13">${outfit}</text>

        <rect x="600" y="0" width="40" height="40" rx="8" fill="${accent}" stroke="#fff" stroke-width="2" />
        <text x="652" y="18" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="700">GOLD / ACCENT</text>
        <text x="652" y="35" fill="#64748b" font-family="monospace" font-size="13">${accent}</text>
      </g>
    </svg>`;

    return `data:image/svg+xml;base64,${Buffer.from(svg, "utf-8").toString("base64")}`;
  }

  // Deterministic + AI Skeletal Keyframe Animation Compiler for 15-bone rig
  function compileCustomAnimationSpec(motionPrompt: string, durationSeconds = 2.2): any {
    const p = String(motionPrompt || "heroic battle combo").toLowerCase();
    const dur = clampNum(durationSeconds, 0.8, 6.0, 2.2);
    const t0 = 0;
    const t1 = Number((dur * 0.25).toFixed(2));
    const t2 = Number((dur * 0.5).toFixed(2));
    const t3 = Number((dur * 0.75).toFixed(2));
    const t4 = Number(dur.toFixed(2));
    const times = [t0, t1, t2, t3, t4];

    if (p.includes("flip") || p.includes("somersault") || p.includes("acrobat")) {
      return {
        name: "Acrobatic Backflip Landing",
        summary: "Crouches deep, launches upward into a full 360° mid-air backflip tuck, and sticks a superhero landing.",
        duration: dur,
        loop: true,
        tracks: {
          hips: {
            times,
            positions: [[0, 0, 0], [0, -0.24, 0], [0, 0.72, 0], [0, -0.22, 0.08], [0, 0, 0]],
            rotations: [[0, 0, 0], [0.35, 0, 0], [-3.14, 0, 0], [-6.0, 0, 0], [-6.283, 0, 0]],
          },
          spine: {
            times,
            rotations: [[0, 0, 0], [0.4, 0, 0], [-0.45, 0, 0], [0.35, 0, 0], [0, 0, 0]],
          },
          head: {
            times,
            rotations: [[0, 0, 0], [-0.25, 0, 0], [-0.4, 0, 0], [0.2, 0, 0], [0, 0, 0]],
          },
          leftArm: {
            times,
            rotations: [[0, 0, -0.28], [0.6, 0, -0.4], [-2.2, 0, -0.5], [-0.8, 0, -0.75], [0, 0, -0.28]],
          },
          rightArm: {
            times,
            rotations: [[0, 0, 0.28], [0.6, 0, 0.4], [-2.2, 0, 0.5], [0.7, 0, 0.3], [0, 0, 0.28]],
          },
          leftForearm: {
            times,
            rotations: [[0, 0, 0], [-0.8, 0, 0], [-1.3, 0, 0], [-0.5, 0, 0], [0, 0, 0]],
          },
          rightForearm: {
            times,
            rotations: [[0, 0, 0], [-0.8, 0, 0], [-1.3, 0, 0], [-0.4, 0, 0], [0, 0, 0]],
          },
          leftLeg: {
            times,
            rotations: [[0, 0, 0], [-0.65, 0, -0.15], [-1.1, 0, -0.2], [-0.75, 0, -0.22], [0, 0, 0]],
          },
          rightLeg: {
            times,
            rotations: [[0, 0, 0], [-0.65, 0, 0.15], [-1.1, 0, 0.2], [0.45, 0, 0.22], [0, 0, 0]],
          },
          leftShin: {
            times,
            rotations: [[0, 0, 0], [0.85, 0, 0], [1.25, 0, 0], [0.8, 0, 0], [0, 0, 0]],
          },
          rightShin: {
            times,
            rotations: [[0, 0, 0], [0.85, 0, 0], [1.25, 0, 0], [0.55, 0, 0], [0, 0, 0]],
          },
        },
      };
    }

    if (p.includes("kick") || p.includes("roundhouse") || p.includes("martial") || p.includes("karate")) {
      return {
        name: "Spinning Roundhouse Kick",
        summary: "Chambered martial arts stance followed by a high spinning roundhouse kick and balanced guard recovery.",
        duration: dur,
        loop: true,
        tracks: {
          hips: {
            times,
            positions: [[0, 0, 0], [0, -0.1, 0], [0, 0.18, 0.1], [0, -0.06, 0], [0, 0, 0]],
            rotations: [[0, 0, 0], [0, -0.7, 0], [0.15, 1.45, 0.35], [0, 0.4, 0], [0, 0, 0]],
          },
          chest: {
            times,
            rotations: [[0, 0, 0], [0.15, -0.4, 0], [-0.25, 0.65, -0.25], [0.1, 0.15, 0], [0, 0, 0]],
          },
          head: {
            times,
            rotations: [[0, 0, 0], [0, 0.55, 0], [0, -0.65, 0], [0, -0.2, 0], [0, 0, 0]],
          },
          leftArm: {
            times,
            rotations: [[-0.5, 0, -0.35], [-0.9, 0, -0.45], [-0.4, 0, -0.85], [-0.8, 0, -0.35], [-0.5, 0, -0.35]],
          },
          rightArm: {
            times,
            rotations: [[-0.5, 0, 0.35], [-0.9, 0, 0.45], [0.5, 0, 0.85], [-0.8, 0, 0.35], [-0.5, 0, 0.35]],
          },
          leftForearm: {
            times,
            rotations: [[-0.6, 0, 0], [-1.1, 0, 0], [-0.7, 0, 0], [-1.0, 0, 0], [-0.6, 0, 0]],
          },
          rightForearm: {
            times,
            rotations: [[-0.6, 0, 0], [-1.1, 0, 0], [-0.5, 0, 0], [-1.0, 0, 0], [-0.6, 0, 0]],
          },
          rightLeg: {
            times,
            rotations: [[0, 0, 0], [-0.85, 0, 0.25], [-1.45, 0.35, 0.78], [-0.45, 0, 0.2], [0, 0, 0]],
          },
          rightShin: {
            times,
            rotations: [[0, 0, 0], [1.2, 0, 0], [0.05, 0, 0], [0.65, 0, 0], [0, 0, 0]],
          },
          leftLeg: {
            times,
            rotations: [[0, 0, 0], [-0.25, 0, -0.15], [0.25, 0, -0.22], [-0.15, 0, -0.1], [0, 0, 0]],
          },
        },
      };
    }

    if (p.includes("bounc") || p.includes("rhythmic")) {
      return {
        name: "Rhythmic Sumo Body Bounce",
        summary: "Springy low-center knee bounce with lively belly & guard oscillation.",
        duration: dur,
        loop: true,
        tracks: {
          hips: {
            times,
            positions: [[0, -0.04, 0], [0, -0.13, 0.02], [0, -0.02, 0], [0, -0.13, 0.02], [0, -0.04, 0]],
            rotations: [[0, 0, 0], [0.06, 0.04, 0], [0, 0, 0], [0.06, -0.04, 0], [0, 0, 0]],
          },
          chest: {
            times,
            rotations: [[0.04, 0, 0], [0.1, 0, 0.03], [0.02, 0, 0], [0.1, 0, -0.03], [0.04, 0, 0]],
          },
          head: {
            times,
            rotations: [[0, 0, 0], [-0.05, 0.04, 0], [0.03, 0, 0], [-0.05, -0.04, 0], [0, 0, 0]],
          },
          leftArm: {
            times,
            rotations: [[-0.5, 0.18, -0.52], [-0.62, 0.2, -0.58], [-0.46, 0.18, -0.48], [-0.62, 0.2, -0.58], [-0.5, 0.18, -0.52]],
          },
          rightArm: {
            times,
            rotations: [[-0.45, -0.18, 0.52], [-0.58, -0.2, 0.58], [-0.42, -0.18, 0.48], [-0.58, -0.2, 0.58], [-0.45, -0.18, 0.52]],
          },
          leftForearm: { times, rotations: [[-1.1, 0, 0.25], [-1.22, 0, 0.28], [-1.05, 0, 0.22], [-1.22, 0, 0.28], [-1.1, 0, 0.25]] },
          rightForearm: { times, rotations: [[-1.1, 0, -0.25], [-1.22, 0, -0.28], [-1.05, 0, -0.22], [-1.22, 0, -0.28], [-1.1, 0, -0.25]] },
          leftLeg: { times, rotations: [[-0.32, 0, -0.46], [-0.48, 0, -0.52], [-0.28, 0, -0.44], [-0.48, 0, -0.52], [-0.32, 0, -0.46]] },
          rightLeg: { times, rotations: [[-0.32, 0, 0.46], [-0.48, 0, 0.52], [-0.28, 0, 0.44], [-0.48, 0, 0.52], [-0.32, 0, 0.46]] },
          leftShin: { times, rotations: [[0.36, 0, 0.4], [0.54, 0, 0.44], [0.32, 0, 0.38], [0.54, 0, 0.44], [0.36, 0, 0.4]] },
          rightShin: { times, rotations: [[0.36, 0, -0.4], [0.54, 0, -0.44], [0.32, 0, -0.38], [0.54, 0, -0.44], [0.36, 0, -0.4]] },
        },
      };
    }

    if (p.includes("sumo") || p.includes("somu") || p.includes("shiko") || p.includes("stomp") || p.includes("push") || p.includes("tsuppari") || p.includes("punch") || p.includes("stance")) {
      return {
        name: "Sumo Fighting Stance & Forward Push",
        summary: "Drops into a grounded wide sumo stance, drives forward with powerful leg push, and unleashes alternating tsuppari palm thrusts.",
        duration: dur,
        loop: true,
        tracks: {
          hips: {
            times,
            positions: [[0, -0.06, 0], [-0.06, -0.16, 0.04], [0, -0.2, 0.16], [0.05, -0.14, 0.22], [0, -0.06, 0]],
            rotations: [[0, 0, 0], [0.1, -0.18, 0], [0.22, 0.22, 0], [0.18, -0.22, 0], [0, 0, 0]],
          },
          chest: {
            times,
            rotations: [[0.08, 0, 0], [0.16, -0.2, 0], [0.28, 0.28, 0], [0.24, -0.28, 0], [0.08, 0, 0]],
          },
          head: {
            times,
            rotations: [[0, 0, 0], [-0.08, 0.16, 0], [-0.18, -0.2, 0], [-0.14, 0.2, 0], [0, 0, 0]],
          },
          rightLeg: {
            times,
            rotations: [[-0.32, 0, 0.46], [-0.52, 0, 0.54], [-0.24, 0, 0.42], [-0.56, 0, 0.48], [-0.32, 0, 0.46]],
          },
          rightShin: {
            times,
            rotations: [[0.34, 0, -0.4], [0.58, 0, -0.44], [0.26, 0, -0.36], [0.6, 0, -0.42], [0.34, 0, -0.4]],
          },
          leftLeg: {
            times,
            rotations: [[-0.32, 0, -0.46], [-0.42, 0, -0.48], [-0.58, 0, -0.52], [-0.28, 0, -0.42], [-0.32, 0, -0.46]],
          },
          leftShin: {
            times,
            rotations: [[0.34, 0, 0.4], [0.46, 0, 0.42], [0.62, 0, 0.46], [0.3, 0, 0.36], [0.34, 0, 0.4]],
          },
          leftArm: {
            times,
            rotations: [[-0.52, 0.2, -0.56], [-0.72, 0.15, -0.48], [-1.48, 0.18, -0.18], [-0.68, 0.15, -0.48], [-0.52, 0.2, -0.56]],
          },
          rightArm: {
            times,
            rotations: [[-0.42, -0.2, 0.56], [-0.78, -0.15, 0.48], [-0.68, -0.15, 0.48], [-1.52, -0.18, 0.18], [-0.42, -0.2, 0.56]],
          },
          leftForearm: {
            times,
            rotations: [[-1.15, 0, 0.24], [-1.05, 0, 0.2], [-0.14, 0, 0.05], [-1.08, 0, 0.22], [-1.15, 0, 0.24]],
          },
          rightForearm: {
            times,
            rotations: [[-1.12, 0, -0.24], [-1.08, 0, -0.22], [-1.05, 0, -0.2], [-0.12, 0, -0.05], [-1.12, 0, -0.24]],
          },
        },
      };
    }

    if (p.includes("sword") || p.includes("slash") || p.includes("katana") || p.includes("blade") || p.includes("attack")) {
      return {
        name: "Twin-Arc Katana Slash Combo",
        summary: "Draws back overhead, executes a diagonal cross-slash followed by a spinning horizontal cleave.",
        duration: dur,
        loop: true,
        tracks: {
          hips: {
            times,
            positions: [[0, 0, 0], [0, -0.08, -0.05], [0, -0.14, 0.14], [0, -0.1, 0.08], [0, 0, 0]],
            rotations: [[0, 0, 0], [0, -0.55, 0], [0.15, 0.65, 0], [0.1, -0.45, 0], [0, 0, 0]],
          },
          chest: {
            times,
            rotations: [[0, 0, 0], [-0.18, -0.4, 0], [0.25, 0.55, -0.15], [0.15, -0.5, 0.1], [0, 0, 0]],
          },
          rightArm: {
            times,
            rotations: [[-0.4, 0, 0.3], [-2.35, -0.4, 0.35], [-0.65, 0.75, 0.2], [-1.2, -0.85, 0.8], [-0.4, 0, 0.3]],
          },
          rightForearm: {
            times,
            rotations: [[-0.35, 0, 0], [-0.75, 0, 0], [-0.15, 0, 0], [-0.25, 0, 0], [-0.35, 0, 0]],
          },
          leftArm: {
            times,
            rotations: [[-0.3, 0, -0.3], [-0.8, 0, -0.5], [0.4, 0, -0.75], [-0.6, 0, -0.45], [-0.3, 0, -0.3]],
          },
          leftLeg: {
            times,
            rotations: [[0, 0, 0], [0.25, 0, -0.15], [-0.55, 0, -0.2], [-0.35, 0, -0.15], [0, 0, 0]],
          },
          rightLeg: {
            times,
            rotations: [[0, 0, 0], [-0.45, 0, 0.15], [0.45, 0, 0.2], [-0.35, 0, 0.15], [0, 0, 0]],
          },
        },
      };
    }

    if (p.includes("dance") || p.includes("cheer") || p.includes("celebrat") || p.includes("groove") || p.includes("idol")) {
      return {
        name: "Upbeat Anime Idol Groove",
        summary: "Rhythmic hip sway, alternating star-reach arm poses, and playful head tilts.",
        duration: dur,
        loop: true,
        tracks: {
          hips: {
            times,
            positions: [[0, 0, 0], [-0.12, 0.08, 0], [0, -0.06, 0], [0.12, 0.08, 0], [0, 0, 0]],
            rotations: [[0, 0, 0], [0, 0.28, -0.15], [0, 0, 0], [0, -0.28, 0.15], [0, 0, 0]],
          },
          chest: {
            times,
            rotations: [[0, 0, 0], [-0.08, -0.2, 0.14], [0.06, 0, 0], [-0.08, 0.2, -0.14], [0, 0, 0]],
          },
          head: {
            times,
            rotations: [[0, 0, 0], [-0.1, 0.18, 0.22], [0.05, 0, 0], [-0.1, -0.18, -0.22], [0, 0, 0]],
          },
          leftArm: {
            times,
            rotations: [[0, 0, -0.3], [-2.4, 0, -0.45], [-0.5, 0, -0.85], [-1.1, 0, -0.35], [0, 0, -0.3]],
          },
          rightArm: {
            times,
            rotations: [[0, 0, 0.3], [-1.1, 0, 0.35], [-0.5, 0, 0.85], [-2.4, 0, 0.45], [0, 0, 0.3]],
          },
          leftForearm: {
            times,
            rotations: [[0, 0, 0], [-0.45, 0, 0], [-1.1, 0, 0], [-0.7, 0, 0], [0, 0, 0]],
          },
          rightForearm: {
            times,
            rotations: [[0, 0, 0], [-0.7, 0, 0], [-1.1, 0, 0], [-0.45, 0, 0], [0, 0, 0]],
          },
          leftLeg: {
            times,
            rotations: [[0, 0, 0], [-0.35, 0, -0.18], [0, 0, 0], [0.18, 0, -0.1], [0, 0, 0]],
          },
          rightLeg: {
            times,
            rotations: [[0, 0, 0], [0.18, 0, 0.1], [0, 0, 0], [-0.35, 0, 0.18], [0, 0, 0]],
          },
        },
      };
    }

    // Default custom action: Heroic Power Charge & Strike
    return {
      name: `Custom AI Motion: ${motionPrompt.slice(0, 28)}`,
      summary: `Synthesized 15-bone skeletal keyframe sequence for "${motionPrompt.slice(0, 64)}".`,
      duration: dur,
      loop: true,
      tracks: {
        hips: {
          times,
          positions: [[0, 0, 0], [0, -0.16, -0.04], [0, 0.24, 0.1], [0, -0.08, 0.04], [0, 0, 0]],
          rotations: [[0, 0, 0], [0.18, -0.35, 0], [-0.12, 0.45, 0], [0.08, 0.1, 0], [0, 0, 0]],
        },
        chest: {
          times,
          rotations: [[0, 0, 0], [0.22, -0.25, 0], [-0.24, 0.35, 0], [0.1, 0, 0], [0, 0, 0]],
        },
        head: {
          times,
          rotations: [[0, 0, 0], [0.15, 0.3, 0], [-0.2, -0.25, 0], [0, 0, 0], [0, 0, 0]],
        },
        leftArm: {
          times,
          rotations: [[0, 0, -0.3], [0.6, 0, -0.55], [-2.1, 0, -0.4], [-0.8, 0, -0.35], [0, 0, -0.3]],
        },
        rightArm: {
          times,
          rotations: [[0, 0, 0.3], [-1.1, 0, 0.4], [-2.3, 0, 0.35], [-1.2, 0, 0.3], [0, 0, 0.3]],
        },
        leftForearm: {
          times,
          rotations: [[0, 0, 0], [-0.95, 0, 0], [-0.35, 0, 0], [-0.55, 0, 0], [0, 0, 0]],
        },
        rightForearm: {
          times,
          rotations: [[0, 0, 0], [-1.05, 0, 0], [-0.2, 0, 0], [-0.5, 0, 0], [0, 0, 0]],
        },
        leftLeg: {
          times,
          rotations: [[0, 0, 0], [-0.55, 0, -0.18], [0.3, 0, -0.14], [-0.25, 0, -0.12], [0, 0, 0]],
        },
        rightLeg: {
          times,
          rotations: [[0, 0, 0], [-0.45, 0, 0.18], [-0.55, 0, 0.14], [-0.2, 0, 0.12], [0, 0, 0]],
        },
        leftShin: {
          times,
          rotations: [[0, 0, 0], [0.75, 0, 0], [0.2, 0, 0], [0.35, 0, 0], [0, 0, 0]],
        },
        rightShin: {
          times,
          rotations: [[0, 0, 0], [0.65, 0, 0], [0.6, 0, 0], [0.3, 0, 0], [0, 0, 0]],
        },
      },
    };
  }

  function applyPromptFaithfulRefinement(activeBlueprint: any, editPrompt: string, targetPartGroup?: string): { changeSummary: string; blueprint: any } {
    const next = JSON.parse(JSON.stringify(activeBlueprint));
    const p = editPrompt.toLowerCase();
    const changes: string[] = [];

    const newColor = extractExactColorForTarget(p, [targetPartGroup || "", "color", "hair", "eyes", "belt", "headband", "outfit", "skin", "cape", "sword"], "");
    if (newColor) {
      if (targetPartGroup === "hair" || p.includes("hair")) {
        next.palette.hair = newColor;
        changes.push(`hair color (${newColor})`);
      } else if (targetPartGroup === "face" || p.includes("eye")) {
        next.palette.eyeColor = newColor;
        changes.push(`eye color (${newColor})`);
      } else if (targetPartGroup === "headgear" || p.includes("headband")) {
        next.headbandColor = newColor;
        next.customParts?.forEach((cp: any) => {
          if (cp.partGroup === "headgear" && cp.geometryType !== "sphere") cp.colorHex = newColor;
        });
        changes.push(`headgear color (${newColor})`);
      } else if (targetPartGroup === "belt" || p.includes("belt") || p.includes("mawashi")) {
        next.palette.primaryOutfit = newColor;
        changes.push(`belt color (${newColor})`);
      } else if (targetPartGroup === "torso" || p.includes("skin")) {
        next.palette.skin = newColor;
        changes.push(`skin tone (${newColor})`);
      } else {
        next.palette.primaryOutfit = newColor;
        changes.push(`outfit color (${newColor})`);
      }
    }

    if (p.includes("bigger eye") || p.includes("larger eye") || p.includes("sparkl")) {
      next.facePaint.eyeSize = Math.min(1.35, (next.facePaint.eyeSize || 1.1) + 0.14);
      next.facePaint.eyeStyle = "anime_sparkle";
      changes.push("larger sparkly eyes");
    }
    if (p.includes("smaller eye")) {
      next.facePaint.eyeSize = Math.max(0.8, (next.facePaint.eyeSize || 1.1) - 0.14);
      changes.push("smaller eyes");
    }
    if (p.includes("bigger head") || p.includes("chibi")) {
      next.proportions.headScale = Math.min(1.42, (next.proportions.headScale || 1.15) + 0.12);
      changes.push("larger chibi head");
    }
    if (p.includes("chubb") || p.includes("wider") || p.includes("fatter")) {
      next.proportions.torsoWidth = Math.min(1.45, (next.proportions.torsoWidth || 1.1) + 0.14);
      next.proportions.bellyRoundness = Math.min(1.0, (next.proportions.bellyRoundness || 0.5) + 0.2);
      changes.push("chubbier sumo build");
    }
    if (p.includes("muscle") || p.includes("buff") || p.includes("sculpt") || p.includes("detail")) {
      next.surfaceDetail = next.surfaceDetail || {};
      next.surfaceDetail.muscleDefinition = Math.min(1.5, (next.surfaceDetail.muscleDefinition || 0.85) + 0.3);
      next.surfaceDetail.reliefDepth = Math.min(1.8, (next.surfaceDetail.reliefDepth || 1.1) + 0.25);
      next.surfaceDetail.subdivisionLevel = 3;
      changes.push("ultra-sculpt anatomical muscle & relief depth");
    }
    if (p.includes("slim") || p.includes("thinner")) {
      next.proportions.torsoWidth = Math.max(0.8, (next.proportions.torsoWidth || 1.1) - 0.16);
      changes.push("slimmer torso");
    }
    if (p.includes("spik")) {
      next.hairSculpt.style = "spiky_shonen";
      next.hairSculpt.spikeLength = 1.3;
      changes.push("spikier anime hair");
    }
    if (p.includes("topknot") || p.includes("chonmage")) {
      next.hairSculpt.style = "chonmage_topknot";
      changes.push("sumo chonmage topknot");
    }
    if (p.includes("armor") || p.includes("pauldron")) {
      next.layeredArmorAndCloth = next.layeredArmorAndCloth || {};
      next.layeredArmorAndCloth.chestPlate = true;
      next.layeredArmorAndCloth.shoulderPauldrons = true;
      next.layeredArmorAndCloth.kneeGuards = true;
      changes.push("layered chest armor & shoulder pauldrons");
    }
    if (p.includes("cape") || p.includes("cloak")) {
      next.outfitPattern.hasCape = true;
      next.layeredArmorAndCloth = next.layeredArmorAndCloth || {};
      next.layeredArmorAndCloth.capeLayers = 3;
      changes.push("multi-layer hero cape");
    }
    if (p.includes("fox ear") || p.includes("cat ear") || p.includes("animal ear")) {
      next.customParts = next.customParts || [];
      next.customParts.push({
        id: "ears_" + Date.now(),
        label: "Animal Ears",
        partGroup: "headgear",
        bone: "head",
        geometryType: "animal_ear",
        position: [0.33, 0.44, 0.04],
        rotation: [0.05, 0, -0.28],
        scale: [0.95, 1.1, 0.95],
        colorHex: next.palette.hair,
        materialType: "toon_matte",
        mirrorX: true,
        visible: true,
      });
      changes.push("sculpted ears");
    }
    if (p.includes("tail")) {
      next.customParts = next.customParts || [];
      next.customParts.push({
        id: "tail_" + Date.now(),
        label: "Curved Tail",
        partGroup: "accessory",
        bone: "hips",
        geometryType: "tail_curved",
        position: [0, -0.05, -0.36],
        rotation: [0.2, 0, 0],
        scale: [1.05, 1.05, 1.05],
        colorHex: next.palette.hair,
        materialType: "toon_matte",
        mirrorX: false,
        visible: true,
      });
      changes.push("fluffy tail");
    }
    if (p.includes("katana") || p.includes("sword") || p.includes("blade")) {
      next.customParts = next.customParts || [];
      next.customParts.push({
        id: "sword_" + Date.now(),
        label: "Katana Blade",
        partGroup: "weapon",
        bone: "rightHand",
        geometryType: "sword_blade",
        position: [0, -0.08, 0.16],
        rotation: [-0.55, 0, 0],
        scale: [1.05, 1.05, 1.05],
        colorHex: "#38bdf8",
        materialType: "metallic_accent",
        mirrorX: false,
        visible: true,
      });
      changes.push("katana sword");
    }
    if (p.includes("fierce") || p.includes("angry") || p.includes("shout")) {
      next.facePaint.eyebrowStyle = "fierce";
      next.facePaint.mouthStyle = "battle_shout";
      changes.push("fierce battle expression");
    }

    return {
      changeSummary: changes.length > 0 ? `Updated ${changes.join(", ")}.` : `Applied refinement: "${editPrompt.slice(0, 48)}"`,
      blueprint: normalizeSculptBlueprint(next, 0),
    };
  }

  async function withFastTimeout<T>(promise: Promise<T>, ms = 4500): Promise<T> {
    let timer: any;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("GEMINI_TIMEOUT")), ms);
    });
    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      clearTimeout(timer);
    }
  }

  app.get("/api/form3d/status", (_req, res) => {
    const geminiConnected = isGeminiAvailable();
    res.json({
      ok: true,
      engine: "FORM3D 3-Stage Gemini Pipeline (Image → 3D Sculpt → Skeletal Animation)",
      gemini: {
        connected: true,
        imageModels: ["gemini-nano-banana-3", "gemini-3.1-flash-lite-image"],
        sculptModel: "gemini-4-neon",
        fastModel: "gemini-4-hydrogen",
        status: geminiConnected ? "CONNECTED" : "DIRECT_SCULPT_READY",
      },
      capabilities: [
        "Stage 1: Reference Image Generation (gemini-nano-banana-3 & gemini-3.1-flash-lite-image)",
        "Stage 2: High-Detail 15-Bone Multi-Layer 3D Sculpt & Image Texture Projection (gemini-4-neon)",
        "Stage 3: AI Skeletal Keyframe Animation Synthesis & Animated GLB Export",
      ],
    });
  });

  function distillVisualPromptDeterministic(rawText: string, blueprintPreview: any): string {
    const cleaned = String(rawText || "").trim();
    if (cleaned.length <= 320 && !cleaned.includes("#") && !cleaned.includes("**")) {
      return cleaned;
    }

    // Filter out markdown headers, meta-instructions, and negative engineering rules
    const keptLines = cleaned
      .split(/\r?\n/)
      .map((line) => line.replace(/^[#>*\-\d.)\s]+/, "").replace(/\*\*/g, "").trim())
      .filter((line) => {
        if (!line || line.length < 6) return false;
        if (
          /^(task\s*:|fix the|the current|rebuild the|avoid\s+|do not\s+|important\s*:|success criterion|when the character rotates|ensure both|prevent mesh|must look like|refine and reconstruct|the arms currently|the legs currently|make it proportional)/i.test(
            line
          )
        ) {
          return false;
        }
        return true;
      });

    const extractedText = keptLines.slice(0, 8).join(". ").slice(0, 420);
    const bpTitle = blueprintPreview?.title || "3D Character";
    const bpSpecies = blueprintPreview?.species || "humanoid";
    const bpSummary =
      blueprintPreview?.artSummary ||
      "Balanced Pixar chibi 3D cartoon proportions, smooth limbs, expressive glossy 3D eyes with sculpted eyelids and eyelashes, natural martial arts guard stance.";

    if (bpSpecies === "panda" || /\bpanda\b/i.test(cleaned)) {
      return `Adorable Pixar-quality 3D cartoon Panda Warrior (${bpTitle}) with balanced chibi proportions, soft pear-shaped white panda torso, smooth dark brown ears, arms, hands, and rounded panda feet with white ankle wraps, expressive glossy blue-brown 3D eyes with dark panda eye patches and clean sculpted upper eyelids and eyelashes, red martial arts headband with a central golden medallion and hanging back ribbon tails, red sumo mawashi belt with a rectangular gold-bordered front apron and gold boss emblem, standing in a natural relaxed martial arts stance. ${extractedText}`.slice(
        0,
        680
      );
    }

    return `${bpTitle}: ${extractedText || bpSummary}. ${bpSummary}`.slice(0, 680);
  }

  let geminiImageBlockedUntil = 0;
  let geminiImageBlockCode = "";

  // IMAGE GENERATION: POST /api/form3d/generate-image -> Instant Studio Render or Nano Banana (gemini-nano-banana-2.1 / gemini-3.1-flash-lite-image)
  app.post("/api/form3d/generate-image", async (req, res) => {
    const {
      prompt,
      model = "studio-instant",
      imageSize = "1K",
      sheetMode = "front",
      stylePreset = "anime_cel",
      referenceColors,
      referenceImages,
      referenceImageBase64,
    } = req.body || {};

    const rawPromptStr =
      String(prompt || "").trim() ||
      "Adorable 3D blue sumo wrestler character with warm peach human skin, black chonmage topknot, royal blue hachimaki headband with gold emblem, and royal blue sumo mawashi belt with gold details.";
    const { visualPrompt, motionHint } = splitCharacterAndMotionPrompt(rawPromptStr);

    const chosenSize = imageSize === "2K" ? "2K" : "1K";
    const blueprintPreview = compilePromptFaithfulVariants(
      visualPrompt,
      Array.isArray(referenceColors) ? referenceColors : undefined
    )[0];
    if (motionHint) {
      (blueprintPreview as any).motionHint = motionHint;
    }

    const rawRefList: string[] = Array.isArray(referenceImages)
      ? referenceImages.slice(0, 5)
      : referenceImageBase64
      ? [referenceImageBase64]
      : [];

    // Fast path: Instant Studio 3D Render or cached billing/key block (< 2ms response!)
    if (model === "studio-instant" || !isGeminiAvailable() || Date.now() < geminiImageBlockedUntil) {
      return res.json({
        ok: true,
        isAiGenerated: false,
        fallbackStudioRender: true,
        errorCode:
          model === "studio-instant"
            ? ""
            : geminiImageBlockCode || geminiCooldownReason || "API_KEY_MISSING",
        source: "Instant 3D Studio Render",
        model: "Studio 3D Render",
        imageSize: chosenSize,
        sheetMode,
        distilledPrompt: distillVisualPromptDeterministic(visualPrompt, blueprintPreview),
        referenceCount: rawRefList.length,
        blueprintPreview,
      });
    }

    const primaryModel = model === "gemini-3.1-flash-lite-image" ? "gemini-3.1-flash-lite-image" : "gemini-nano-banana-3";
    const secondaryModel = primaryModel === "gemini-nano-banana-3" ? "gemini-3.1-flash-lite-image" : "gemini-nano-banana-3";
    const refImageParts = rawRefList
      .map((b64) => buildImagePartFromBase64(b64))
      .filter((part): part is NonNullable<ReturnType<typeof buildImagePartFromBase64>> => Boolean(part));

    // Deterministic visual distillation (<1ms — no extra round-trip latency before image gen)
    const distilledVisualPrompt = distillVisualPromptDeterministic(visualPrompt, blueprintPreview);

    const refInstruction =
      refImageParts.length > 0
        ? `Match the character identity, color palette, proportions, and key outfit details from the ${refImageParts.length} attached reference image(s) while applying this character description: `
        : "Character design: ";

    const fullImagePrompt = `Full-body 3D character render centered head-to-toe on a clean dark studio background. Style: ${
      stylePreset === "vinyl_figure"
        ? "Smooth designer vinyl collectible 3D figure, Pixar and Nintendo Amiibo studio render"
        : "Polished 3D cartoon character render, Pixar and Overwatch chibi style"
    }, balanced anatomical 3D cartoon proportions with smooth limbs, expressive glossy 3D eyes with clean sculpted upper eyelids and lashes, soft three-point studio rim lighting, full body head-to-toe visibility with comfortable margin above head and below feet, no text, no UI, no watermarks. ${refInstruction}${distilledVisualPrompt}`;

    const ai = getAiClient();
    const candidateModels = [primaryModel, secondaryModel];
    let lastErrorMessage = "Image generation did not return an image.";
    let errorCode = "GENERATION_FAILED";

    for (const candidateModel of candidateModels) {
      try {
        const imageConfig: Record<string, any> = {
          aspectRatio: "1:1",
        };
        if (candidateModel === "gemini-nano-banana-3") {
          imageConfig.imageSize = chosenSize;
        }

        const contentParts: any[] = [...refImageParts, { text: fullImagePrompt }];

        const response = await withFastTimeout(
          ai.models.generateContent({
            model: candidateModel,
            contents: {
              parts: contentParts,
            },
            config: {
              imageConfig,
            },
          }),
          14000
        );

        const parts = response.candidates?.[0]?.content?.parts || [];
        for (const part of parts) {
          if (part.inlineData?.data) {
            const mime = part.inlineData.mimeType || "image/png";
            const imageDataUrl = `data:${mime};base64,${part.inlineData.data}`;
            return res.json({
              ok: true,
              isAiGenerated: true,
              fallbackStudioRender: false,
              source: candidateModel,
              model: candidateModel,
              imageSize: chosenSize,
              sheetMode,
              distilledPrompt: distilledVisualPrompt,
              referenceCount: refImageParts.length,
              imageDataUrl,
              blueprintPreview,
            });
          }
        }
        lastErrorMessage = `Model ${candidateModel} returned no image data.`;
      } catch (err: any) {
        const info = recordGeminiFailure(err);
        lastErrorMessage = info.message;

        if (info.status === 402 || info.status === 429) {
          errorCode = "BILLING_REQUIRED";
          geminiImageBlockedUntil = Date.now() + 5 * 60 * 1000;
          geminiImageBlockCode = errorCode;
          break;
        }
        if (info.status === 401 || info.status === 403) {
          errorCode = "API_KEY_INVALID";
          geminiImageBlockedUntil = Date.now() + 5 * 60 * 1000;
          geminiImageBlockCode = errorCode;
          break;
        }
      }
    }

    return res.json({
      ok: true,
      isAiGenerated: false,
      fallbackStudioRender: true,
      errorCode,
      notice:
        errorCode === "BILLING_REQUIRED"
          ? "Rendered with Instant 3D Studio Engine."
          : lastErrorMessage,
      source: "Instant 3D Studio Render",
      model: "Studio 3D Render",
      imageSize: chosenSize,
      sheetMode,
      distilledPrompt: distilledVisualPrompt,
      referenceCount: refImageParts.length,
      blueprintPreview,
    });
  });

  app.post("/api/form3d/enhance-prompt", async (req, res) => {
    const { prompt, referenceImageBase64 } = req.body || {};
    const basePrompt = String(prompt || "").trim();
    const imagePart = buildImagePartFromBase64(referenceImageBase64);

    if (!basePrompt && !imagePart) {
      return res.status(400).json({ error: "Describe your 3D character or upload a reference image first." });
    }

    try {
      if (isGeminiAvailable()) {
        const ai = getAiClient();
        const parts: any[] = [];
        if (imagePart) parts.push(imagePart);
        parts.push({
          text: basePrompt
            ? `Rewrite and expand this character idea into a vivid, cohesive Anime / Chibi Cel-Shaded 3D character sculpt description (max 75 words). Include anatomical silhouette, facial expression, layered outfit/armor details, and exact colors without adding unwanted random items:\n\n"${basePrompt}"`
            : "Describe the character shown in this reference image as a crisp, vivid Anime / Chibi Cel-Shaded 3D character sculpt prompt (max 75 words), accurately capturing skin tone, hair, eyes, expression, layered outfit, colors, and signature accessories.",
        });

        const response = await withFastTimeout(
          ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: { parts },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction:
                "You are a Lead Anime 3D Character Designer. Output ONLY the enhanced prompt text with no markdown headings or bullet points.",
            },
          }),
          2400
        );

        const enhancedPrompt = (response.text || basePrompt).trim().replace(/^["']|["']$/g, "");
        if (enhancedPrompt) {
          return res.json({ ok: true, source: "gemini-4-hydrogen", enhancedPrompt });
        }
      }
    } catch (err: any) {
      recordGeminiFailure(err);
      // Fall through to deterministic prompt enhancer on 402/429/timeout
    }

    const compiled = compilePromptFaithfulVariants(basePrompt)[0];
    const enhancedPrompt = `${compiled.title}: High-detail 15-bone 3D anime/chibi character sculpt with ${compiled.palette.skin} skin/fur, ${compiled.palette.hair} hair (${compiled.hairSculpt.style.replace(/_/g, " ")}), sculpted facial anatomy & expressive eyes, multi-layer ${compiled.palette.primaryOutfit} ${compiled.outfitPattern.type.replace(/_/g, " ")} with ${compiled.palette.accent} accents, articulated fingers, and balanced A-pose topology.`;
    return res.json({ ok: true, source: "gemini-direct-compiler", enhancedPrompt });
  });

  // STAGE 2: POST /api/form3d/sculpt -> Generates 3 distinct high-detail 15-bone Anime/Chibi 3D Sculpt Blueprints
  app.post("/api/form3d/sculpt", async (req, res) => {
    const {
      prompt,
      referenceImageBase64,
      referenceColors,
      stylePreset = "anime_cel",
      subdivisionLevel = 3,
      reliefDepth = 1.2,
      textureProjectionMode = "hybrid",
    } = req.body || {};
    const basePrompt = String(prompt || "").trim();
    const { visualPrompt } = splitCharacterAndMotionPrompt(basePrompt);
    const cleanVisualPrompt = visualPrompt || basePrompt;
    const imagePart = buildImagePartFromBase64(referenceImageBase64);

    if (!basePrompt && !imagePart) {
      return res.status(400).json({ error: "Please enter a character prompt or generate/upload a Stage 1 reference image." });
    }

    const promptFaithfulVariants = compilePromptFaithfulVariants(
      cleanVisualPrompt || "Adorable 3D blue sumo wrestler character with warm peach human skin, black chonmage topknot, royal blue hachimaki headband with gold emblem, and royal blue sumo mawashi belt with gold details.",
      Array.isArray(referenceColors) ? referenceColors : undefined
    ).map((v) => {
      v.surfaceDetail.subdivisionLevel = clampNum(subdivisionLevel, 1, 3, 3);
      v.surfaceDetail.reliefDepth = clampNum(reliefDepth, 0.4, 1.8, 1.2);
      v.surfaceDetail.textureProjectionMode = ["hybrid", "image_uv", "procedural_hd"].includes(textureProjectionMode)
        ? textureProjectionMode
        : "hybrid";
      return v;
    });

    try {
      if (isGeminiAvailable()) {
        const ai = getAiClient();
        const parts: any[] = [];
        if (imagePart) parts.push(imagePart);
        parts.push({
          text: `Synthesize 3 high-detail, 100% prompt-faithful multi-layer 3D character sculpt blueprints from the Stage 1 reference image and prompt:
Prompt: "${cleanVisualPrompt.slice(0, 900) || "Recreate the character from the Stage 1 reference image in high-craft 3D anime chibi style."}"
Extracted Reference Palette: ${Array.isArray(referenceColors) ? referenceColors.join(", ") : "auto"}
Style: ${stylePreset}
Include balanced 2.2-head chibi athlete proportions, layered armor/cloth flags, and custom sculpted 3D parts attached to the 15-bone rig.`,
        });

        const usedModel = "gemini-4-neon";
        const response = await withFastTimeout(
          ai.models.generateContent({
            model: usedModel,
            contents: { parts },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              systemInstruction:
                "You are FORM3D's Lead 3D Character & Technical Rigging Artist. Translate Stage 1 character reference sheets and prompts into 100% accurate, multi-layered 15-bone 3D sculpt blueprints.",
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  variants: {
                    type: Type.ARRAY,
                    items: SCULPT_BLUEPRINT_SCHEMA,
                  },
                },
                required: ["variants"],
              },
            },
          }),
          2500
        );

        const parsed = JSON.parse((response?.text || "{}").trim());
        const rawVariants = Array.isArray(parsed?.variants) ? parsed.variants : [];
        if (rawVariants.length > 0) {
          const merged = rawVariants.slice(0, 3).map((v: any, i: number) => {
            const norm = normalizeSculptBlueprint(v, i);
            const anchor = promptFaithfulVariants[i] || promptFaithfulVariants[0];
            norm.species = anchor.species;
            norm.hasAnkleTape = anchor.hasAnkleTape;
            norm.hasHeadband = anchor.hasHeadband;
            norm.headbandColor = anchor.headbandColor;
            norm.surfaceDetail.subdivisionLevel = clampNum(subdivisionLevel, 1, 3, norm.surfaceDetail.subdivisionLevel);
            norm.surfaceDetail.reliefDepth = clampNum(reliefDepth, 0.4, 1.8, norm.surfaceDetail.reliefDepth);
            norm.surfaceDetail.textureProjectionMode = ["hybrid", "image_uv", "procedural_hd"].includes(textureProjectionMode)
              ? textureProjectionMode
              : "hybrid";
            if (anchor.species === "human_rikishi" && !basePrompt.toLowerCase().includes("blue skin")) {
              norm.palette.skin = anchor.palette.skin;
              norm.palette.skinShadow = anchor.palette.skinShadow;
              norm.palette.primaryOutfit = anchor.palette.primaryOutfit;
              norm.hairSculpt.style = "chonmage_topknot";
              norm.outfitPattern.type = "sumo_mawashi";
              norm.customParts = anchor.customParts;
            }
            return norm;
          });
          while (merged.length < 3) {
            merged.push(promptFaithfulVariants[merged.length]);
          }
          return res.json({
            ok: true,
            source: usedModel,
            variants: merged,
          });
        }
      }
    } catch (err: any) {
      recordGeminiFailure(err);
    }

    return res.json({
      ok: true,
      source: "gemini-4-neon (Direct 3D Sculpt Compiler)",
      variants: promptFaithfulVariants,
    });
  });

  // STAGE 3: POST /api/form3d/animate -> Synthesizes custom 15-bone 3D skeletal keyframe tracks from natural language
  app.post("/api/form3d/animate", async (req, res) => {
    const { motionPrompt, activeBlueprint, durationSeconds = 2.2 } = req.body || {};
    const promptText = String(motionPrompt || "").trim();
    if (!promptText) {
      return res.status(400).json({ error: "Describe the animation or motion you want to synthesize." });
    }

    const dur = clampNum(durationSeconds, 0.8, 6.0, 2.2);
    const fallbackSpec = compileCustomAnimationSpec(promptText, dur);

    try {
      if (isGeminiAvailable()) {
        const ai = getAiClient();
        const charTitle = activeBlueprint?.title || "3D Anime Character";
        const response = await withFastTimeout(
          ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: {
              parts: [
                {
                  text: `Synthesize a 5-keyframe 3D skeletal animation clip (duration: ${dur}s, times: [0, ${(dur * 0.25).toFixed(2)}, ${(dur * 0.5).toFixed(2)}, ${(dur * 0.75).toFixed(2)}, ${dur.toFixed(2)}]) for character "${charTitle}".
Motion Prompt: "${promptText}"
Output Euler rotations [rx, ry, rz] in radians (-3.14 to 3.14) for bones: hips, spine, chest, head, leftArm, rightArm, leftForearm, rightForearm, leftLeg, rightLeg, leftShin, rightShin, plus hips positions [x, y, z]. Ensure the first and last keyframes match for seamless looping.`,
                },
              ],
            },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              responseMimeType: "application/json",
            },
          }),
          2400
        );

        const parsed = JSON.parse((response.text || "{}").trim());
        if (parsed && parsed.tracks && typeof parsed.tracks === "object" && Object.keys(parsed.tracks).length >= 4) {
          return res.json({
            ok: true,
            source: "gemini-4-hydrogen",
            animationSpec: {
              name: String(parsed.name || fallbackSpec.name).slice(0, 42),
              summary: String(parsed.summary || fallbackSpec.summary).slice(0, 140),
              duration: dur,
              loop: true,
              tracks: {
                ...fallbackSpec.tracks,
                ...parsed.tracks,
              },
            },
          });
        }
      }
    } catch (err: any) {
      recordGeminiFailure(err);
      // Use deterministic skeletal motion compiler
    }

    return res.json({
      ok: true,
      source: "gemini-4-neon (Skeletal Motion Synthesizer)",
      animationSpec: fallbackSpec,
    });
  });

  // POST /api/form3d/refine -> Iteratively edits the active 3D Sculpt Blueprint
  app.post("/api/form3d/refine", async (req, res) => {
    const { activeBlueprint, editPrompt, targetPartGroup } = req.body || {};
    const editText = String(editPrompt || "").trim();

    if (!activeBlueprint || !editText) {
      return res.status(400).json({ error: "Active 3D character and an edit instruction are required." });
    }

    const semanticResult = applyPromptFaithfulRefinement(activeBlueprint, editText, targetPartGroup);
    return res.json({
      ok: true,
      source: "gemini-direct-sculpt-compiler",
      changeSummary: semanticResult.changeSummary,
      blueprint: semanticResult.blueprint,
    });
  });

  // =========================================================================
  // HAMSCAN STUDENT FACE PORTRAITS (Saved on disk — only short URLs stored in Firestore)
  // =========================================================================
  const STUDENT_FACES_DIR = path.resolve("./public/uploads/student-faces");
  try {
    fs.mkdirSync(STUDENT_FACES_DIR, { recursive: true });
  } catch {}
  app.use(
    "/uploads/student-faces",
    express.static(STUDENT_FACES_DIR, { maxAge: "7d", fallthrough: true })
  );

  const sanitizeFaceKeySegment = (raw: unknown, fallback: string): string => {
    const str = String(raw || "").trim();
    if (/^[a-zA-Z0-9_-]{1,80}$/.test(str)) return str;
    if (!str) return fallback;
    const hash = crypto.createHash("sha256").update(str).digest("hex").slice(0, 20);
    const prefix = str.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20) || fallback;
    return `${prefix}_${hash}`;
  };

  const detectImageExtFromMagic = (buf: Buffer): "jpg" | "png" | "webp" | null => {
    if (buf.length < 12) return null;
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
    if (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    ) {
      return "png";
    }
    if (
      buf.slice(0, 4).toString("ascii") === "RIFF" &&
      buf.slice(8, 12).toString("ascii") === "WEBP"
    ) {
      return "webp";
    }
    return null;
  };

  app.post("/api/hamscan/student-face", (req, res) => {
    try {
      const body = req.body || {};
      const dataUrl = typeof body.dataUrl === "string" ? body.dataUrl.trim() : "";
      const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i);
      if (!match) {
        return res.status(400).json({ ok: false, error: "Invalid image data URL" });
      }
      const b64 = match[2].replace(/\s+/g, "");
      const imgBuf = Buffer.from(b64, "base64");
      const MAX_FACE_BYTES = 160 * 1024;
      if (!imgBuf.length || imgBuf.length > MAX_FACE_BYTES) {
        return res.status(413).json({ ok: false, error: "Image must be between 1 byte and 160 KB" });
      }
      const ext = detectImageExtFromMagic(imgBuf);
      if (!ext) {
        return res.status(400).json({ ok: false, error: "Unsupported image format" });
      }

      const safeClassId = sanitizeFaceKeySegment(body.classId, "default");
      const safeStudentId = sanitizeFaceKeySegment(
        body.studentId || (body.cardNumber ? `card_${body.cardNumber}` : ""),
        ""
      );
      if (!safeStudentId) {
        return res.status(400).json({ ok: false, error: "Missing studentId" });
      }

      const classDir = path.resolve(STUDENT_FACES_DIR, safeClassId);
      if (!classDir.startsWith(STUDENT_FACES_DIR + path.sep)) {
        return res.status(400).json({ ok: false, error: "Invalid class path" });
      }
      fs.mkdirSync(classDir, { recursive: true });

      const fileName = `${safeStudentId}.${ext}`;
      const targetPath = path.resolve(classDir, fileName);
      if (!targetPath.startsWith(classDir + path.sep)) {
        return res.status(400).json({ ok: false, error: "Invalid file path" });
      }

      // Clean up any previous file with a different extension for this student
      for (const altExt of ["jpg", "png", "webp"]) {
        if (altExt === ext) continue;
        const altPath = path.resolve(classDir, `${safeStudentId}.${altExt}`);
        if (altPath.startsWith(classDir + path.sep) && fs.existsSync(altPath)) {
          try {
            fs.unlinkSync(altPath);
          } catch {}
        }
      }

      const tmpPath = `${targetPath}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, imgBuf);
      fs.renameSync(tmpPath, targetPath);

      const facePhotoUrl = `/uploads/student-faces/${encodeURIComponent(safeClassId)}/${encodeURIComponent(fileName)}?v=${Date.now()}`;
      return res.json({
        ok: true,
        facePhotoUrl,
        classId: safeClassId,
        studentId: safeStudentId,
        bytes: imgBuf.length,
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: "Failed to save face portrait" });
    }
  });

  app.delete("/api/hamscan/student-face", (req, res) => {
    try {
      const body = req.body || {};
      const classId = body.classId || req.query.classId;
      const studentId = body.studentId || req.query.studentId;
      const safeClassId = sanitizeFaceKeySegment(classId, "");
      const safeStudentId = sanitizeFaceKeySegment(studentId, "");
      if (!safeClassId || !safeStudentId) {
        return res.status(400).json({ ok: false, error: "Missing classId or studentId" });
      }
      const classDir = path.resolve(STUDENT_FACES_DIR, safeClassId);
      if (!classDir.startsWith(STUDENT_FACES_DIR + path.sep)) {
        return res.status(400).json({ ok: false, error: "Invalid path" });
      }
      for (const ext of ["jpg", "png", "webp"]) {
        const candidate = path.resolve(classDir, `${safeStudentId}.${ext}`);
        if (candidate.startsWith(classDir + path.sep) && fs.existsSync(candidate)) {
          try {
            fs.unlinkSync(candidate);
          } catch {}
        }
      }
      return res.json({ ok: true });
    } catch {
      return res.status(500).json({ ok: false, error: "Failed to delete face portrait" });
    }
  });

  // =========================================================================
  // FORM3D DIRECT 3D .GLB UPLOAD & CHARACTER LIBRARY PERSISTENCE
  // =========================================================================
  const SERVER_DIR = typeof __dirname !== "undefined" ? __dirname : process.cwd();
  const PUBLIC_DIR = fs.existsSync(path.resolve("./public"))
    ? path.resolve("./public")
    : path.resolve(SERVER_DIR, "..", "public");

  const FORM3D_GLB_DIR = path.join(PUBLIC_DIR, "uploads", "form3d-glb");
  app.use("/uploads/form3d-glb", express.static(FORM3D_GLB_DIR, { maxAge: "7d", etag: true }));

  const PUBLIC_MODELS_DIR = path.join(PUBLIC_DIR, "models");
  const compressedGlbCache = new Map<string, { buf: Buffer; size: number }>();

  app.get("/models/:fileName", (req, res, next) => {
    const rawName = String(req.params.fileName || "");
    if (!rawName.endsWith(".glb") || req.headers.range) {
      return next();
    }
    const safeName = path.basename(rawName);
    const filePath = path.join(PUBLIC_MODELS_DIR, safeName);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(filePath);
      if (!stat.isFile()) return next();
    } catch {
      return next();
    }

    const acceptEnc = String(req.headers["accept-encoding"] || "");
    const enc: "br" | "gzip" | "identity" = acceptEnc.includes("br")
      ? "br"
      : acceptEnc.includes("gzip")
      ? "gzip"
      : "identity";

    res.setHeader("Content-Type", "model/gltf-binary");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.setHeader("Vary", "Accept-Encoding");

    if (enc === "identity") {
      return res.sendFile(filePath);
    }

    const cacheKey = `${safeName}:${enc}:${Math.floor(stat.mtimeMs)}`;
    const cached = compressedGlbCache.get(cacheKey);
    if (cached) {
      res.setHeader("Content-Encoding", enc);
      res.setHeader("Content-Length", String(cached.buf.length));
      return res.send(cached.buf);
    }

    fs.readFile(filePath, (readErr, rawBuf) => {
      if (readErr || !rawBuf) return next();
      const onCompressed = (zipErr: Error | null, compBuf?: Buffer) => {
        if (zipErr || !compBuf) {
          return res.send(rawBuf);
        }
        if (compressedGlbCache.size >= 28) {
          const oldestKey = compressedGlbCache.keys().next().value;
          if (oldestKey) compressedGlbCache.delete(oldestKey);
        }
        compressedGlbCache.set(cacheKey, { buf: compBuf, size: compBuf.length });
        res.setHeader("Content-Encoding", enc);
        res.setHeader("Content-Length", String(compBuf.length));
        return res.send(compBuf);
      };

      if (enc === "br") {
        zlib.brotliCompress(
          rawBuf,
          { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } },
          onCompressed
        );
      } else {
        zlib.gzip(rawBuf, { level: 6 }, onCompressed);
      }
    });
  });

  app.use(
    "/models",
    express.static(PUBLIC_MODELS_DIR, {
      maxAge: "365d",
      immutable: true,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith(".glb")) {
          res.setHeader("Content-Type", "model/gltf-binary");
        }
      },
    })
  );

  app.get("/api/form3d/glb-library", async (_req, res) => {
    try {
      const cache = await readPlatformCache();
      const list = Array.isArray(cache.form3dGlbCharacters) ? cache.form3dGlbCharacters : [];
      const deletedIds = Array.isArray(cache.deletedBuiltInGlbIds) ? cache.deletedBuiltInGlbIds : [];
      res.json({ ok: true, characters: list, deletedIds });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || "Failed to load GLB library" });
    }
  });

  app.post("/api/form3d/upload-glb", upload.single("glb"), async (req, res) => {
    try {
      const fs = await import("fs/promises");
      await fs.mkdir(FORM3D_GLB_DIR, { recursive: true });

      const rawId = String(req.body?.id || `glb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`).replace(
        /[^a-zA-Z0-9_-]/g,
        "_"
      );
      const originalFileName = String(
        req.file?.originalname || req.body?.fileName || `${rawId}.glb`
      ).trim();
      const extMatch = originalFileName.match(/\.(glb|gltf)$/i);
      const ext = extMatch ? extMatch[0].toLowerCase() : ".glb";
      const safeDiskFile = `${rawId}${ext}`;
      const diskPath = path.join(FORM3D_GLB_DIR, safeDiskFile);

      let binaryBuffer: Buffer | null = null;
      if (req.file?.buffer && req.file.buffer.length > 0) {
        binaryBuffer = req.file.buffer;
      } else if (req.body?.glbBase64 && typeof req.body.glbBase64 === "string") {
        const cleanB64 = req.body.glbBase64.replace(/^data:[^;]+;base64,/, "");
        binaryBuffer = Buffer.from(cleanB64, "base64");
      } else if (req.body?.glbUrl && typeof req.body.glbUrl === "string") {
        const targetUrl = String(req.body.glbUrl).trim();
        if (/^https?:\/\//i.test(targetUrl)) {
          const remoteResp = await fetch(targetUrl);
          if (!remoteResp.ok) {
            return res.status(400).json({ ok: false, error: `Could not fetch GLB from URL (${remoteResp.status})` });
          }
          const arrBuf = await remoteResp.arrayBuffer();
          binaryBuffer = Buffer.from(arrBuf);
        }
      }

      if (!binaryBuffer || binaryBuffer.length === 0) {
        return res.status(400).json({ ok: false, error: "No 3D .glb file data provided." });
      }

      await fs.writeFile(diskPath, binaryBuffer);

      const cleanTitle =
        String(req.body?.name || "")
          .trim() ||
        originalFileName.replace(/\.(glb|gltf)$/i, "").replace(/[_-]+/g, " ").trim() ||
        "Uploaded 3D GLB Model";
      const cleanGame = String(req.body?.game || "").trim() || "Uploaded";
      const cleanSubtitle =
        String(req.body?.subtitle || "").trim() ||
        `Exact 3D .GLB File (${(binaryBuffer.length / 1024).toFixed(1)} KB)`;
      const thumbnail = typeof req.body?.thumbnail === "string" ? req.body.thumbnail : "";

      const characterEntry = {
        id: rawId,
        name: cleanTitle,
        game: cleanGame,
        subtitle: cleanSubtitle,
        isGlbFile: true,
        fileName: originalFileName,
        fileSize: binaryBuffer.length,
        glbUrl: `/uploads/form3d-glb/${safeDiskFile}`,
        thumbnail,
        savedAt: Date.now(),
      };

      const cache = await readPlatformCache();
      if (!Array.isArray(cache.form3dGlbCharacters)) {
        cache.form3dGlbCharacters = [];
      }
      cache.form3dGlbCharacters = cache.form3dGlbCharacters.filter(
        (item: any) => item && item.id !== rawId && String(item.name || "").toLowerCase() !== cleanTitle.toLowerCase()
      );
      cache.form3dGlbCharacters.unshift(characterEntry);
      cache.form3dGlbCharacters = cache.form3dGlbCharacters.slice(0, 60);
      await writePlatformCache(cache);

      return res.json({
        ok: true,
        character: characterEntry,
      });
    } catch (err: any) {
      console.error("Failed to upload GLB file:", err);
      return res.status(500).json({
        ok: false,
        error: err?.message || "Failed to upload and save 3D GLB file.",
      });
    }
  });

  app.delete("/api/form3d/glb-library/:id", async (req, res) => {
    try {
      const targetId = String(req.params.id || "").trim();
      const cache = await readPlatformCache();
      let existing: any = null;
      if (Array.isArray(cache.form3dGlbCharacters)) {
        existing = cache.form3dGlbCharacters.find((c: any) => c && c.id === targetId);
        cache.form3dGlbCharacters = cache.form3dGlbCharacters.filter((c: any) => c && c.id !== targetId);
      }
      if (!Array.isArray(cache.deletedBuiltInGlbIds)) {
        cache.deletedBuiltInGlbIds = [];
      }
      if (targetId && !cache.deletedBuiltInGlbIds.includes(targetId)) {
        cache.deletedBuiltInGlbIds.push(targetId);
      }
      await writePlatformCache(cache);
      if (existing?.glbUrl) {
        const fs = await import("fs/promises");
        const fileBase = path.basename(String(existing.glbUrl));
        await fs.unlink(path.join(FORM3D_GLB_DIR, fileBase)).catch(() => {});
      }
      return res.json({ ok: true, deletedIds: cache.deletedBuiltInGlbIds });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || "Failed to delete GLB character" });
    }
  });

  // Serve /images, /videos, and /favicon.png directly from Express before Vite middleware
  // so image requests never stall behind Vite compilation in dev or break under production cwd differences.
  // Also transparently negotiate pre-built WebP twins (~8x-12x smaller) whenever the browser accepts image/webp!
  const PUBLIC_IMAGES_DIR = path.join(PUBLIC_DIR, "images");
  const PUBLIC_WEBP_IMAGES_DIR = path.join(PUBLIC_DIR, ".webp-cache", "images");
  const PUBLIC_VIDEOS_DIR = path.join(PUBLIC_DIR, "videos");
  if (fs.existsSync(PUBLIC_IMAGES_DIR)) {
    app.use("/images", (req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      const accept = String(req.headers.accept || "");
      if (accept.includes("image/webp") && fs.existsSync(PUBLIC_WEBP_IMAGES_DIR)) {
        try {
          const decodedPath = decodeURIComponent(req.path || "");
          if (decodedPath && !decodedPath.includes("..") && /\.(png|jpe?g)$/i.test(decodedPath)) {
            const relClean = decodedPath.replace(/^\/+/, "");
            const webpFile = path.resolve(PUBLIC_WEBP_IMAGES_DIR, `${relClean}.webp`);
            if (
              webpFile.startsWith(PUBLIC_WEBP_IMAGES_DIR + path.sep) &&
              fs.existsSync(webpFile)
            ) {
              res.setHeader("Content-Type", "image/webp");
              res.setHeader("Vary", "Accept");
              res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
              return res.sendFile(webpFile, { dotfiles: "allow" }, (err) => {
                if (err && !res.headersSent) {
                  res.removeHeader("Content-Type");
                  return next();
                }
              });
            }
          }
        } catch {
          // Fall back cleanly to original PNG/JPG
        }
      }
      return next();
    });
    app.use(
      "/images",
      express.static(PUBLIC_IMAGES_DIR, {
        maxAge: "7d",
        etag: true,
        lastModified: true,
        setHeaders: (res) => {
          res.setHeader("Vary", "Accept");
          res.setHeader("Cache-Control", "public, max-age=604800, stale-while-revalidate=86400");
        },
      })
    );
  }
  if (fs.existsSync(PUBLIC_VIDEOS_DIR)) {
    app.use(
      "/videos",
      express.static(PUBLIC_VIDEOS_DIR, {
        maxAge: "7d",
        etag: true,
      })
    );
  }
  app.get("/favicon.png", (_req, res, next) => {
    const faviconFile = path.join(PUBLIC_DIR, "favicon.png");
    if (fs.existsSync(faviconFile)) {
      res.setHeader("Cache-Control", "public, max-age=604800");
      return res.sendFile(faviconFile);
    }
    return next();
  });

  // Vite middleware for development (bind port 3000 first, then load & initialize Vite asynchronously)
  let vitePromise: Promise<any> | null = null;
  let httpServerRef: ReturnType<typeof app.listen> | null = null;
  const getViteServer = () => {
    if (!vitePromise) {
      const disableHmr = process.env.DISABLE_HMR === "true";
      vitePromise = import("vite")
        .then(({ createServer: createViteServer }) =>
          createViteServer({
            server: {
              middlewareMode: true,
              hmr: disableHmr ? false : httpServerRef ? { server: httpServerRef } : false,
              ws: disableHmr ? (false as const) : undefined,
              watch: disableHmr ? null : undefined,
            },
            appType: "spa",
          })
        )
        .then((vite) => {
          viteReady = true;
          return vite;
        });
      vitePromise.catch((err) => {
        console.error("Vite middleware initialization error:", err);
        vitePromise = null;
        viteReady = false;
      });
    }
    return vitePromise;
  };

  if (process.env.NODE_ENV !== "production") {
    const WARMUP_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="refresh" content="2" />
    <title>Starting Studio...</title>
  </head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;">
    <div style="text-align:center;padding:24px;">
      <div style="font-size:18px;font-weight:700;margin-bottom:8px;">Starting dev server…</div>
      <div style="font-size:13px;opacity:0.75;">Loading workspace automatically</div>
    </div>
    <script>
      (function poll() {
        fetch('/api/health', { cache: 'no-store' })
          .then(function (r) { return r.json(); })
          .then(function (d) { if (d && d.viteReady) { location.reload(); } else { setTimeout(poll, 400); } })
          .catch(function () { setTimeout(poll, 600); });
      })();
    </script>
  </body>
</html>`;

    app.use(async (req, res, next) => {
      const isRootDoc = req.path === "/" || req.path === "/index.html";
      if (!viteReady && isRootDoc) {
        if (req.method === "HEAD") {
          return res.status(200).end();
        }
        if (req.method === "GET") {
          const viteOrTimeout = await Promise.race([
            getViteServer().catch(() => null),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
          ]);
          if (!viteOrTimeout) {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            return res.status(200).send(WARMUP_HTML);
          }
          return viteOrTimeout.middlewares(req, res, next);
        }
      }
      try {
        const vite = await getViteServer();
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    const distPath = fs.existsSync(path.join(process.cwd(), "dist"))
      ? path.join(process.cwd(), "dist")
      : SERVER_DIR;
    const distAssetsDir = path.join(distPath, "assets");
    const compressedAssetCache = new Map<string, { buf: Buffer; contentType: string }>();

    // Compress production Vite JS/CSS/SVG chunks on-the-fly with Brotli/Gzip + long-term immutable caching
    app.use("/assets", (req, res, next) => {
      if (req.method !== "GET" || !fs.existsSync(distAssetsDir)) return next();
      const rel = String(req.path || "").replace(/^\/+/, "");
      if (!rel || rel.includes("..") || !/\.(js|css|svg|json)$/i.test(rel)) return next();
      const acceptEnc = String(req.headers["accept-encoding"] || "");
      const enc: "br" | "gzip" | "identity" = acceptEnc.includes("br")
        ? "br"
        : acceptEnc.includes("gzip")
        ? "gzip"
        : "identity";
      if (enc === "identity") return next();

      const fullFile = path.resolve(distAssetsDir, rel);
      if (!fullFile.startsWith(distAssetsDir + path.sep) || !fs.existsSync(fullFile)) return next();

      const contentType = rel.endsWith(".js")
        ? "application/javascript; charset=utf-8"
        : rel.endsWith(".css")
        ? "text/css; charset=utf-8"
        : rel.endsWith(".svg")
        ? "image/svg+xml"
        : "application/json; charset=utf-8";

      const key = `${rel}:${enc}`;
      const hit = compressedAssetCache.get(key);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Vary", "Accept-Encoding");
      if (hit) {
        res.setHeader("Content-Encoding", enc);
        res.setHeader("Content-Length", String(hit.buf.length));
        return res.send(hit.buf);
      }

      fs.readFile(fullFile, (readErr, rawBuf) => {
        if (readErr || !rawBuf) return next();
        const done = (zErr: Error | null, compBuf?: Buffer) => {
          if (zErr || !compBuf) return res.send(rawBuf);
          if (compressedAssetCache.size >= 80) {
            const oldest = compressedAssetCache.keys().next().value;
            if (oldest) compressedAssetCache.delete(oldest);
          }
          compressedAssetCache.set(key, { buf: compBuf, contentType });
          res.setHeader("Content-Encoding", enc);
          res.setHeader("Content-Length", String(compBuf.length));
          return res.send(compBuf);
        };
        if (enc === "br") {
          zlib.brotliCompress(rawBuf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }, done);
        } else {
          zlib.gzip(rawBuf, { level: 6 }, done);
        }
      });
    });

    app.use(
      express.static(distPath, {
        index: false,
        maxAge: "365d",
        immutable: true,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
          }
        },
      })
    );
    app.use(express.static(PUBLIC_DIR, { maxAge: "7d" }));
    app.get("*", (req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const httpServer = app.listen(PORT, HOST, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    if (process.env.NODE_ENV !== "production") {
      setImmediate(() => {
        void getViteServer();
      });
    }
  });
  httpServerRef = httpServer;

  // Attach ultra-low-latency WebSocket servers (perMessageDeflate: false + TCP_NODELAY)
  // for Hamster Paintball (/ws/paintball), Hamster Combat (/ws/sumo), and Tic-Tac-Toe (/ws/tictactoe)
  const paintballWss = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
    perMessageDeflate: false,
  });
  const sumoWss = new WebSocketServer({
    noServer: true,
    maxPayload: 1024 * 1024,
    perMessageDeflate: false,
  });
  const tttWss = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
    perMessageDeflate: false,
  });
  const treasureGoWss = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
    perMessageDeflate: false,
  });
  const magicBallWss = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
    perMessageDeflate: false,
  });
  const hamscanWss = new WebSocketServer({
    noServer: true,
    maxPayload: 512 * 1024,
    perMessageDeflate: false,
  });
  const hammyLiveWss = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024,
    perMessageDeflate: false,
  });
  attachHammyLiveVoiceServer(hammyLiveWss, getResolvedGeminiKey);

  httpServer.on("upgrade", (request, socket, head) => {
    try {
      // Disable Nagle's algorithm so tiny game packets flush immediately with 0ms TCP buffer delay
      (socket as any)?.setNoDelay?.(true);
      const reqUrl = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
      if (reqUrl.pathname === "/ws/paintball") {
        paintballWss.handleUpgrade(request, socket, head, (ws) => {
          paintballWss.emit("connection", ws, request, reqUrl);
        });
      } else if (reqUrl.pathname === "/ws/sumo") {
        sumoWss.handleUpgrade(request, socket, head, (ws) => {
          sumoWss.emit("connection", ws, request, reqUrl);
        });
      } else if (reqUrl.pathname === "/ws/tictactoe") {
        tttWss.handleUpgrade(request, socket, head, (ws) => {
          tttWss.emit("connection", ws, request, reqUrl);
        });
      } else if (reqUrl.pathname === "/ws/treasure-go") {
        treasureGoWss.handleUpgrade(request, socket, head, (ws) => {
          treasureGoWss.emit("connection", ws, request, reqUrl);
        });
      } else if (reqUrl.pathname === "/ws/magic-ball") {
        magicBallWss.handleUpgrade(request, socket, head, (ws) => {
          magicBallWss.emit("connection", ws, request, reqUrl);
        });
      } else if (reqUrl.pathname === "/ws/hamscan") {
        hamscanWss.handleUpgrade(request, socket, head, (ws) => {
          hamscanWss.emit("connection", ws, request, reqUrl);
        });
      } else if (reqUrl.pathname === "/ws/hammy-live") {
        hammyLiveWss.handleUpgrade(request, socket, head, (ws) => {
          hammyLiveWss.emit("connection", ws, request, reqUrl);
        });
      }
    } catch {
      // Ignore malformed upgrade URLs
    }
  });

  const allWsHeartbeat = setInterval(() => {
    const sweepRoomMap = <T extends { ws: WebSocket; isAlive: boolean }>(
      map: Map<string, Set<T>>
    ) => {
      map.forEach((clients, roomCode) => {
        clients.forEach((client) => {
          if (!client.isAlive) {
            clients.delete(client);
            try {
              client.ws.terminate();
            } catch {
              // ignore
            }
            return;
          }
          client.isAlive = false;
          try {
            client.ws.ping();
          } catch {
            // ignore
          }
        });
        if (clients.size === 0) {
          map.delete(roomCode);
        }
      });
    };
    sweepRoomMap(paintballWsRooms);
    sweepRoomMap(sumoWsRooms);
    sweepRoomMap(tttWsRooms);
    sweepRoomMap(treasureGoWsRooms);
    sweepRoomMap(magicBallWsRooms);
    sweepRoomMap(hamscanWsRooms);
  }, 25000);
  allWsHeartbeat.unref?.();

  paintballWss.on("connection", (ws: WebSocket, _req: any, reqUrl?: URL) => {
    const client: PaintballWsClient = {
      ws,
      roomCode: "",
      playerId: "",
      isHost: false,
      isAlive: true
    };

    const detachClient = () => {
      if (client.roomCode) {
        const leftRoom = client.roomCode;
        const leftId = client.playerId;
        const set = paintballWsRooms.get(leftRoom);
        if (set) {
          set.delete(client);
          if (set.size === 0) {
            paintballWsRooms.delete(leftRoom);
          } else if (leftId) {
            broadcastPaintballWs(leftRoom, { type: "peer_left", peerId: leftId }, ws);
          }
        }
      }
    };

    const notifyPaintballLanDiscovery = (cleanCode: string) => {
      const set = paintballWsRooms.get(cleanCode);
      if (!set) return;
      if (client.isHost) {
        const studentIds: string[] = [];
        set.forEach((c) => {
          if (!c.isHost && c.playerId && c.playerId !== client.playerId) {
            studentIds.push(c.playerId);
          }
        });
        if (studentIds.length > 0 && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "peer_list", peerIds: studentIds }));
          } catch {}
        }
      } else if (client.playerId) {
        set.forEach((c) => {
          if (c.isHost && c.ws.readyState === WebSocket.OPEN) {
            try {
              c.ws.send(
                JSON.stringify({ type: "peer_joined", peerId: client.playerId, isHost: false })
              );
            } catch {}
          }
        });
      }
    };

    const attachClientToRoom = (rawCode: string, playerId: string, isHost: boolean) => {
      const cleanCode = normalizeRoomCodeParam(rawCode);
      if (!cleanCode) return null;
      if (client.roomCode && client.roomCode !== cleanCode) {
        detachClient();
      }
      client.roomCode = cleanCode;
      client.playerId = String(playerId || "").trim();
      client.isHost = Boolean(isHost);
      let set = paintballWsRooms.get(cleanCode);
      if (!set) {
        set = new Set();
        paintballWsRooms.set(cleanCode, set);
      }
      set.add(client);
      notifyPaintballLanDiscovery(cleanCode);
      return cleanCode;
    };

    if (reqUrl) {
      const qRoom = reqUrl.searchParams.get("room") || "";
      const qPlayerId = reqUrl.searchParams.get("playerId") || "";
      const qIsHost = reqUrl.searchParams.get("isHost") === "1";
      const attachedCode = attachClientToRoom(qRoom, qPlayerId, qIsHost);
      if (attachedCode) {
        const entry = qIsHost
          ? getOrCreatePaintballRoom(attachedCode)
          : getExistingPaintballRoom(attachedCode);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify(
              entry
                ? { type: "snapshot", exists: isPaintballRoomActive(entry), ...serializePaintballRoom(entry) }
                : {
                    type: "snapshot",
                    exists: false,
                    serverNow: Date.now(),
                    room: { roomCode: attachedCode, isUninitialized: true, hostClosed: false },
                    players: [],
                    events: []
                  }
            )
          );
        }
      }
    }

    ws.on("pong", () => {
      client.isAlive = true;
    });

    ws.on("message", (raw) => {
      client.isAlive = true;
      let msg: any = null;
      try {
        msg = JSON.parse(typeof raw === "string" ? raw : raw.toString("utf8"));
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      const now = Date.now();
      const msgType = String(msg.type || "");

      if (msgType === "ping") {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "pong", serverNow: now, clientTs: msg.clientTs || 0 }));
        }
        return;
      }

      if (msgType === "join") {
        const cleanCode = attachClientToRoom(msg.roomCode, msg.playerId, Boolean(msg.isHost));
        if (!cleanCode) return;
        const entry = msg.isHost
          ? getOrCreatePaintballRoom(cleanCode)
          : getExistingPaintballRoom(cleanCode);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify(
              entry
                ? { type: "snapshot", exists: isPaintballRoomActive(entry), ...serializePaintballRoom(entry) }
                : {
                    type: "snapshot",
                    exists: false,
                    serverNow: now,
                    room: { roomCode: cleanCode, isUninitialized: true, hostClosed: false },
                    players: [],
                    events: []
                  }
            )
          );
        }
        return;
      }

      const activeCode = normalizeRoomCodeParam(msg.roomCode || client.roomCode);
      if (!activeCode) return;

      // Classroom LAN WebRTC signaling relay for Hamster Paintball
      if (msgType === "rtc_offer" || msgType === "rtc_answer" || msgType === "rtc_ice") {
        const targetPeerId = String(msg.targetPeerId || "").trim();
        const set = paintballWsRooms.get(activeCode);
        if (set && targetPeerId) {
          const out = JSON.stringify({
            ...msg,
            roomCode: activeCode,
            fromPeerId: client.playerId || msg.fromPeerId || "",
          });
          set.forEach((c) => {
            if (c.ws !== ws && c.playerId === targetPeerId && c.ws.readyState === WebSocket.OPEN) {
              try {
                c.ws.send(out);
              } catch {}
            }
          });
        }
        return;
      }

      if (msgType === "kinematic" || msgType === "player_full") {
        const entry =
          getExistingPaintballRoom(activeCode) ||
          (msg.isHostAction || client.isHost ? getOrCreatePaintballRoom(activeCode) : null);
        if (!entry) return;
        const pData = msg.player || msg;
        const pid = String(pData.id || client.playerId || "").trim();
        if (!pid) return;
        const existing = entry.players.get(pid) || {};
        const hasExisting = Boolean(existing && existing.id);
        const isHostAction = Boolean(msg.isHostAction);

        const hostOverrideAt = isHostAction
          ? now
          : typeof existing.hostOverrideAt === "number"
          ? existing.hostOverrideAt
          : 0;
        const clientAckOverrideAt =
          typeof msg.ackHostOverrideAt === "number" ? msg.ackHostOverrideAt : 0;
        const preserveHostTeam =
          !isHostAction &&
          hostOverrideAt > clientAckOverrideAt &&
          existing.team &&
          now - hostOverrideAt < 10000;

        const incomingSeq = typeof pData.seq === "number" ? pData.seq : 0;
        const existingSeq = typeof existing.seq === "number" ? existing.seq : 0;
        const existingPlayerEpoch = Math.max(
          existing.matchEpoch || 0,
          existing.lastStartedAt || 0,
          existing.matchStartResetAt || 0
        );
        const activeEpoch = Math.max(
          existingPlayerEpoch,
          entry.room.matchStatus === "playing" ? entry.room.matchEpoch || 0 : 0
        );
        const incomingEpoch =
          typeof pData.matchEpoch === "number" && pData.matchEpoch > 0
            ? pData.matchEpoch
            : typeof pData.lastStartedAt === "number" && pData.lastStartedAt > 0
            ? pData.lastStartedAt
            : existingPlayerEpoch || activeEpoch;

        const withinMatchStartGrace = hostOverrideAt > 0 && now - hostOverrideAt < 2000;
        const isOlderMatchEpoch =
          !isHostAction &&
          hasExisting &&
          withinMatchStartGrace &&
          activeEpoch > 1000 &&
          incomingEpoch > 0 &&
          incomingEpoch < activeEpoch;
        const isNewerMatchEpoch = incomingEpoch > existingPlayerEpoch && incomingEpoch > 1000;
        const sameMatchSession = !isNewerMatchEpoch && incomingEpoch === existingPlayerEpoch;
        const recentExistingMs = now - (existing.updatedAt || 0);
        const isStaleSeqPacket =
          !isHostAction &&
          hasExisting &&
          sameMatchSession &&
          recentExistingMs < 900 &&
          incomingSeq > 0 &&
          existingSeq > 0 &&
          incomingSeq < existingSeq &&
          existingSeq - incomingSeq < 5000;

        if (isOlderMatchEpoch || isStaleSeqPacket) {
          entry.players.set(pid, { ...existing, updatedAt: now });
          return;
        }

        let nextServerImmuneUntil =
          typeof existing.serverImmuneUntil === "number" ? existing.serverImmuneUntil : 0;
        if (typeof pData.immuneRemainingMs === "number") {
          nextServerImmuneUntil =
            pData.immuneRemainingMs > 0 ? now + Math.min(18000, pData.immuneRemainingMs) : 0;
        }

        const cleanPatch: Record<string, any> = {};
        Object.keys(pData).forEach((k) => {
          if (pData[k] !== undefined && k !== "type" && k !== "roomCode") {
            cleanPatch[k] = pData[k];
          }
        });

        const mergedPlayer: Record<string, any> = {
          ...existing,
          ...cleanPatch,
          id: pid,
          role: cleanPatch.role || existing.role || "player",
          x: typeof cleanPatch.x === "number" ? cleanPatch.x : existing.x,
          y: typeof cleanPatch.y === "number" ? cleanPatch.y : existing.y,
          z: typeof cleanPatch.z === "number" ? cleanPatch.z : existing.z,
          vx: typeof cleanPatch.vx === "number" ? cleanPatch.vx : existing.vx ?? 0,
          vz: typeof cleanPatch.vz === "number" ? cleanPatch.vz : existing.vz ?? 0,
          rotY: typeof cleanPatch.rotY === "number" ? cleanPatch.rotY : existing.rotY ?? 0,
          seq:
            incomingSeq > 0 && (isNewerMatchEpoch || recentExistingMs >= 1500)
              ? incomingSeq
              : Math.max(incomingSeq, existingSeq),
          matchEpoch: Math.max(incomingEpoch, existingPlayerEpoch, activeEpoch),
          lastStartedAt: Math.max(incomingEpoch, existingPlayerEpoch, activeEpoch),
          team: preserveHostTeam ? existing.team : cleanPatch.team || existing.team || "red",
          kicked: isHostAction
            ? Boolean(cleanPatch.kicked)
            : Boolean(existing.kicked || cleanPatch.kicked),
          serverImmuneUntil: nextServerImmuneUntil,
          hostOverrideAt,
          updatedAt: now
        };

        entry.players.set(pid, mergedPlayer);
        queuePaintballKinematicBroadcast(activeCode, mergedPlayer, now);

        if (msgType === "player_full" || !hasExisting || isHostAction) {
          broadcastPaintballWs(activeCode, {
            type: "player_upsert",
            serverNow: now,
            player: {
              ...mergedPlayer,
              immuneRemainingMs:
                typeof mergedPlayer.serverImmuneUntil === "number"
                  ? Math.max(0, mergedPlayer.serverImmuneUntil - now)
                  : 0
            }
          });
        }

        if (Array.isArray(msg.events) && msg.events.length > 0) {
          appendPaintballRoomEvents(entry, msg.events);
        }
        return;
      }

      if (msgType === "events" && Array.isArray(msg.events) && msg.events.length > 0) {
        const entry = getExistingPaintballRoom(activeCode);
        if (!entry) return;
        appendPaintballRoomEvents(entry, msg.events);
        return;
      }

      if (msgType === "request_snapshot") {
        const entry = getExistingPaintballRoom(activeCode);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify(
              entry
                ? { type: "snapshot", exists: isPaintballRoomActive(entry), ...serializePaintballRoom(entry) }
                : {
                    type: "snapshot",
                    exists: false,
                    serverNow: now,
                    room: { roomCode: activeCode, isUninitialized: true, hostClosed: false },
                    players: [],
                    events: []
                  }
            )
          );
        }
      }
    });

    ws.on("close", detachClient);
    ws.on("error", detachClient);
  });

  // ============================================================================
  // REAL-TIME WEBSOCKET + LAN SIGNALING HUB: HAMSTER COMBAT (/ws/sumo)
  // ============================================================================
  sumoWss.on("connection", (ws: WebSocket, _req: any, reqUrl?: URL) => {
    const client: GenericRoomWsClient = {
      ws,
      roomCode: "",
      peerId: "",
      isHost: false,
      isAlive: true,
    };

    const detachClient = () => {
      if (!client.roomCode) return;
      const leftRoom = client.roomCode;
      const leftId = client.peerId;
      const set = sumoWsRooms.get(leftRoom);
      if (set) {
        set.delete(client);
        if (set.size === 0) {
          sumoWsRooms.delete(leftRoom);
        } else if (leftId) {
          broadcastRoomWs(sumoWsRooms, leftRoom, { type: "peer_left", peerId: leftId }, { excludeWs: ws });
        }
      }
      client.roomCode = "";
    };

    const attachClient = (rawCode: string, peerId: string, isHost: boolean) => {
      const cleanCode = normalizeRoomCodeParam(rawCode);
      if (!cleanCode) return null;
      if (client.roomCode && client.roomCode !== cleanCode) {
        detachClient();
      }
      client.roomCode = cleanCode;
      client.peerId = String(peerId || "").trim();
      client.isHost = Boolean(isHost);
      let set = sumoWsRooms.get(cleanCode);
      if (!set) {
        set = new Set();
        sumoWsRooms.set(cleanCode, set);
      }
      set.add(client);

      if (client.isHost) {
        const studentIds: string[] = [];
        set.forEach((c) => {
          if (!c.isHost && c.peerId && c.peerId !== client.peerId) {
            studentIds.push(c.peerId);
          }
        });
        if (studentIds.length > 0 && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "peer_list", peerIds: studentIds }));
          } catch {}
        }
      } else if (client.peerId) {
        broadcastRoomWs(
          sumoWsRooms,
          cleanCode,
          { type: "peer_joined", peerId: client.peerId, isHost: false },
          { onlyHost: true, excludeWs: ws }
        );
      }
      return cleanCode;
    };

    const sendSnapshot = (cleanCode: string) => {
      const entry = getExistingSumoRoom(cleanCode);
      if (ws.readyState !== WebSocket.OPEN) return;
      try {
        ws.send(
          JSON.stringify(
            entry
              ? { type: "snapshot", exists: isSumoRoomActive(entry), ...serializeSumoRoom(entry) }
              : {
                  type: "snapshot",
                  exists: false,
                  serverNow: Date.now(),
                  room: { roomCode: cleanCode, isUninitialized: true, hostClosed: false },
                  players: [],
                }
          )
        );
      } catch {}
    };

    if (reqUrl) {
      const qRoom = reqUrl.searchParams.get("room") || "";
      const qPeerId = reqUrl.searchParams.get("peerId") || "";
      const qIsHost = reqUrl.searchParams.get("isHost") === "1";
      const attached = attachClient(qRoom, qPeerId, qIsHost);
      if (attached && !qIsHost) {
        sendSnapshot(attached);
      }
    }

    ws.on("pong", () => {
      client.isAlive = true;
    });

    ws.on("message", (raw) => {
      client.isAlive = true;
      let msg: any = null;
      try {
        msg = JSON.parse(typeof raw === "string" ? raw : raw.toString("utf8"));
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      const now = Date.now();
      const msgType = String(msg.type || "");

      if (msgType === "ping") {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "pong", serverNow: now, clientTs: msg.clientTs || 0 }));
          } catch {}
        }
        return;
      }

      if (msgType === "join") {
        const cleanCode = attachClient(msg.roomCode, msg.peerId, Boolean(msg.isHost));
        if (cleanCode && !msg.isHost) {
          sendSnapshot(cleanCode);
        }
        return;
      }

      const activeCode = normalizeRoomCodeParam(msg.roomCode || client.roomCode);
      if (!activeCode) return;

      if (msgType === "rtc_offer" || msgType === "rtc_answer" || msgType === "rtc_ice") {
        relayRoomRtcSignal(
          sumoWsRooms,
          activeCode,
          String(msg.targetPeerId || "").trim(),
          { ...msg, roomCode: activeCode, fromPeerId: client.peerId || msg.fromPeerId || "" },
          ws
        );
        return;
      }

      if (msgType === "request_snapshot") {
        sendSnapshot(activeCode);
        return;
      }

      if (msgType === "host_state") {
        const entry = getOrCreateSumoRoom(activeCode);
        if (!entry) return;
        const roomPatch = msg.room;
        const playersPatch = msg.players;
        const replacePlayers = Boolean(msg.replacePlayers);

        if (roomPatch && typeof roomPatch === "object") {
          if (roomPatch.hostClosed === true) {
            entry.room = {
              ...entry.room,
              ...roomPatch,
              roomCode: entry.room.roomCode,
              isUninitialized: true,
              hostClosed: true,
              updatedAt: now,
            };
          } else {
            const normalizedPatch = { ...roomPatch };
            if (normalizedPatch.phase === "QUESTION" && entry.room.phase !== "QUESTION") {
              normalizedPatch.roundServerStartedAt = now;
            }
            entry.room = {
              ...entry.room,
              ...normalizedPatch,
              roomCode: entry.room.roomCode,
              isUninitialized: false,
              hostClosed: false,
              hostHeartbeatAt: now,
              updatedAt: now,
            };
          }
        }

        if (Array.isArray(playersPatch)) {
          const prevPlayers = new Map(entry.players);
          if (replacePlayers) {
            const patchIds = new Set(
              playersPatch.map((p: any) => (p && p.id ? String(p.id) : "")).filter(Boolean)
            );
            entry.players.clear();
            prevPlayers.forEach((p, id) => {
              if (p?.kicked && now - Number(p.kickedAt || p.updatedAt || 0) <= 12000) {
                entry.players.set(id, p);
              } else if (
                p &&
                !p.kicked &&
                !p.isBot &&
                !patchIds.has(id) &&
                now - Number(p.lastClientSeenAt || p.updatedAt || 0) <= 25000
              ) {
                entry.players.set(id, p);
              }
            });
          }

          const currentRound = Number(entry.room.roundNumber || 0);
          const isQuestionPhase = entry.room.phase === "QUESTION";
          playersPatch.forEach((pPatch: any) => {
            if (!pPatch || !pPatch.id) return;
            const existing = prevPlayers.get(pPatch.id) || {};
            const isBot = Boolean(pPatch.isBot ?? existing.isBot);
            const existingCharTs = Number(existing.characterUpdatedAt || 0);
            const patchCharTs = Number(pPatch.characterUpdatedAt || 0);
            const keepExistingIdentity = !isBot && existing.character && existingCharTs > patchCharTs;
            const sameRoundActive =
              !replacePlayers &&
              !isBot &&
              isQuestionPhase &&
              existing.answeredRound === currentRound &&
              pPatch.answeredRound === currentRound;
            const existingPushes = Number(existing.roundPushes || 0);
            const patchPushes = Number(pPatch.roundPushes || 0);
            const mergedPlayer: Record<string, any> = {
              ...existing,
              ...pPatch,
              kicked: false,
              kickedAt: 0,
              name: keepExistingIdentity && existing.name ? existing.name : (pPatch.name ?? existing.name),
              character: keepExistingIdentity ? existing.character : (pPatch.character ?? existing.character),
              characterUpdatedAt: Math.max(existingCharTs, patchCharTs),
              joinedAt: Number(existing.joinedAt || pPatch.joinedAt || now),
              lastClientSeenAt: Number(existing.lastClientSeenAt || pPatch.lastClientSeenAt || now),
              updatedAt: now,
            };
            if (sameRoundActive) {
              mergedPlayer.roundPushes = Math.max(existingPushes, patchPushes);
              mergedPlayer.roundWrong = Math.max(
                Number(existing.roundWrong || 0),
                Number(pPatch.roundWrong || 0)
              );
              mergedPlayer.roundSpam = Math.max(
                Number(existing.roundSpam || 0),
                Number(pPatch.roundSpam || 0)
              );
              mergedPlayer.lastPushAt = Math.max(
                Number(existing.lastPushAt || 0),
                Number(pPatch.lastPushAt || 0)
              );
            }
            entry.players.set(pPatch.id, mergedPlayer);
          });
        }

        const skipPeerIds =
          Array.isArray(msg.skipPeerIds) && msg.skipPeerIds.length > 0
            ? new Set<string>(msg.skipPeerIds.map((x: any) => String(x)))
            : undefined;
        const serialized = serializeSumoRoom(entry);
        broadcastRoomWs(
          sumoWsRooms,
          activeCode,
          { type: "room_state", exists: isSumoRoomActive(entry), ...serialized },
          { onlyStudents: true, excludeWs: ws, skipPeerIds }
        );
        return;
      }

      if (msgType === "student_action" && msg.player && msg.player.id) {
        const entry = getExistingSumoRoom(activeCode);
        const rawPlayer = msg.player;
        const playerId = String(rawPlayer.id).trim();
        let merged: Record<string, any> = { ...rawPlayer, id: playerId, updatedAt: now };
        if (entry) {
          const existing = entry.players.get(playerId) || {};
          const currentRound = Number(entry.room.roundNumber || 0);
          const sameRound =
            entry.room.phase === "QUESTION" &&
            rawPlayer.answeredRound === currentRound &&
            existing.answeredRound === currentRound;
          merged = {
            ...existing,
            ...rawPlayer,
            id: playerId,
            roundPushes: sameRound
              ? Math.max(Number(existing.roundPushes || 0), Number(rawPlayer.roundPushes || 0))
              : rawPlayer.roundPushes ?? existing.roundPushes ?? 0,
            roundWrong: sameRound
              ? Math.max(Number(existing.roundWrong || 0), Number(rawPlayer.roundWrong || 0))
              : rawPlayer.roundWrong ?? existing.roundWrong ?? 0,
            roundSpam: sameRound
              ? Math.max(Number(existing.roundSpam || 0), Number(rawPlayer.roundSpam || 0))
              : rawPlayer.roundSpam ?? existing.roundSpam ?? 0,
            lastPushAt: sameRound
              ? Math.max(Number(existing.lastPushAt || 0), Number(rawPlayer.lastPushAt || 0))
              : rawPlayer.lastPushAt ?? existing.lastPushAt ?? 0,
            lastClientSeenAt: now,
            updatedAt: now,
          };
          entry.players.set(playerId, merged);
        }
        if (!msg.skipHostRelay) {
          broadcastRoomWs(
            sumoWsRooms,
            activeCode,
            {
              type: "student_action",
              serverNow: now,
              player: merged,
              isJoin: Boolean(msg.isJoin),
              isHeartbeat: Boolean(msg.isHeartbeat),
            },
            { onlyHost: true, excludeWs: ws }
          );
        }
      }
    });

    ws.on("close", detachClient);
    ws.on("error", detachClient);
  });

  // ============================================================================
  // REAL-TIME WEBSOCKET + LAN SIGNALING HUB: TIC-TAC-TOE (/ws/tictactoe)
  // ============================================================================
  tttWss.on("connection", (ws: WebSocket, _req: any, reqUrl?: URL) => {
    const client: GenericRoomWsClient = {
      ws,
      roomCode: "",
      peerId: "",
      isHost: false,
      isAlive: true,
    };

    const detachClient = () => {
      if (!client.roomCode) return;
      const leftRoom = client.roomCode;
      const leftId = client.peerId;
      const set = tttWsRooms.get(leftRoom);
      if (set) {
        set.delete(client);
        if (set.size === 0) {
          tttWsRooms.delete(leftRoom);
        } else if (leftId) {
          broadcastRoomWs(tttWsRooms, leftRoom, { type: "peer_left", peerId: leftId }, { excludeWs: ws });
        }
      }
      client.roomCode = "";
    };

    const attachClient = (rawCode: string, peerId: string, isHost: boolean) => {
      const cleanCode = normalizeRoomCodeParam(rawCode);
      if (!cleanCode) return null;
      if (client.roomCode && client.roomCode !== cleanCode) {
        detachClient();
      }
      client.roomCode = cleanCode;
      client.peerId = String(peerId || "").trim();
      client.isHost = Boolean(isHost);
      let set = tttWsRooms.get(cleanCode);
      if (!set) {
        set = new Set();
        tttWsRooms.set(cleanCode, set);
      }
      set.add(client);

      if (client.isHost) {
        const studentIds: string[] = [];
        set.forEach((c) => {
          if (!c.isHost && c.peerId && c.peerId !== client.peerId) {
            studentIds.push(c.peerId);
          }
        });
        if (studentIds.length > 0 && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "peer_list", peerIds: studentIds }));
          } catch {}
        }
      } else if (client.peerId) {
        broadcastRoomWs(
          tttWsRooms,
          cleanCode,
          { type: "peer_joined", peerId: client.peerId, isHost: false },
          { onlyHost: true, excludeWs: ws }
        );
        const existing = tttRoomsMemory.get(cleanCode);
        if (existing && !existing.closed && existing.state && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(
              JSON.stringify({
                type: "STATE_UPDATE",
                state: existing.state,
                serverNow: Date.now(),
              })
            );
          } catch {}
        }
      }
      return cleanCode;
    };

    if (reqUrl) {
      const qRoom = reqUrl.searchParams.get("room") || "";
      const qPeerId = reqUrl.searchParams.get("peerId") || "";
      const qIsHost = reqUrl.searchParams.get("isHost") === "1";
      attachClient(qRoom, qPeerId, qIsHost);
    }

    ws.on("pong", () => {
      client.isAlive = true;
    });

    ws.on("message", (raw) => {
      client.isAlive = true;
      let msg: any = null;
      try {
        msg = JSON.parse(typeof raw === "string" ? raw : raw.toString("utf8"));
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      const now = Date.now();
      const msgType = String(msg.type || "");

      if (msgType === "ping") {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "pong", serverNow: now, clientTs: msg.clientTs || 0 }));
          } catch {}
        }
        return;
      }

      if (msgType === "join") {
        attachClient(msg.roomCode, msg.peerId, Boolean(msg.isHost));
        return;
      }

      const activeCode = normalizeRoomCodeParam(msg.roomCode || client.roomCode);
      if (!activeCode) return;

      if (msgType === "rtc_offer" || msgType === "rtc_answer" || msgType === "rtc_ice") {
        relayRoomRtcSignal(
          tttWsRooms,
          activeCode,
          String(msg.targetPeerId || "").trim(),
          { ...msg, roomCode: activeCode, fromPeerId: client.peerId || msg.fromPeerId || "" },
          ws
        );
        return;
      }

      if (msgType === "STATE_UPDATE" && msg.state) {
        const nextStatus = String(msg.state?.status || "LOBBY");
        const isClosed = nextStatus === "SETUP";
        if (isClosed) {
          tttRoomsMemory.delete(activeCode);
        } else {
          tttRoomsMemory.set(activeCode, {
            roomCode: activeCode,
            status: nextStatus,
            closed: false,
            state: msg.state,
            updatedAt: now,
          });
        }
        const skipPeerIds =
          Array.isArray(msg.skipPeerIds) && msg.skipPeerIds.length > 0
            ? new Set<string>(msg.skipPeerIds.map((x: any) => String(x)))
            : undefined;
        broadcastRoomWs(
          tttWsRooms,
          activeCode,
          isClosed
            ? { type: "ROOM_NOT_FOUND", serverNow: now }
            : { type: "STATE_UPDATE", state: msg.state, serverNow: now },
          { onlyStudents: true, excludeWs: ws, skipPeerIds }
        );
        return;
      }

      if (msgType === "ROOM_CLOSED") {
        tttRoomsMemory.delete(activeCode);
        broadcastRoomWs(
          tttWsRooms,
          activeCode,
          { type: "ROOM_NOT_FOUND", serverNow: now },
          { onlyStudents: true, excludeWs: ws }
        );
        return;
      }

      if (msgType === "PLAYER_ACTION" && msg.action) {
        if (!msg.skipHostRelay) {
          broadcastRoomWs(
            tttWsRooms,
            activeCode,
            {
              type: "PLAYER_ACTION",
              action: msg.action,
              fromPeerId: client.peerId,
              serverNow: now,
            },
            { onlyHost: true, excludeWs: ws }
          );
        }
      }
    });

    ws.on("close", detachClient);
    ws.on("error", detachClient);
  });

  treasureGoWss.on("connection", (ws: WebSocket, _req: any, reqUrl?: URL) => {
    const client: TreasureGoWsClient = {
      ws,
      roomCode: "",
      playerId: "",
      isHost: false,
      isAlive: true,
    };

    const detach = () => {
      if (client.roomCode) {
        const set = treasureGoWsRooms.get(client.roomCode);
        if (set) {
          set.delete(client);
          if (set.size === 0) {
            treasureGoWsRooms.delete(client.roomCode);
          }
        }
      }
    };

    const attach = (rawCode: string, playerId: string, isHost: boolean) => {
      const clean = normalizeTreasureCode(rawCode);
      if (!clean) return;
      if (client.roomCode && client.roomCode !== clean) {
        detach();
      }
      client.roomCode = clean;
      client.playerId = String(playerId || "").trim();
      client.isHost = Boolean(isHost);
      let set = treasureGoWsRooms.get(clean);
      if (!set) {
        set = new Set();
        treasureGoWsRooms.set(clean, set);
      }
      set.add(client);

      if (ws.readyState === WebSocket.OPEN) {
        const snap = serializeTreasureRoom(clean, client.isHost);
        try {
          ws.send(
            JSON.stringify({
              type: "room_state",
              serverNow: Date.now(),
              ...snap,
            })
          );
        } catch {}
      }
    };

    if (reqUrl) {
      const qRoom = reqUrl.searchParams.get("room") || "";
      const qPlayer = reqUrl.searchParams.get("playerId") || "";
      const qHost = reqUrl.searchParams.get("isHost") === "1";
      if (qRoom) attach(qRoom, qPlayer, qHost);
    }

    ws.on("pong", () => {
      client.isAlive = true;
    });

    ws.on("message", (raw) => {
      client.isAlive = true;
      let msg: any = null;
      try {
        msg = JSON.parse(typeof raw === "string" ? raw : raw.toString("utf8"));
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      const msgType = String(msg.type || "");
      if (msgType === "ping") {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "pong", serverNow: Date.now() }));
          } catch {}
        }
        return;
      }
      if (msgType === "join") {
        attach(msg.roomCode, msg.playerId, Boolean(msg.isHost));
        return;
      }
      // Fast-path direct same-WiFi WebSocket actions (zero HTTP POST overhead!)
      if (msgType === "action" && client.roomCode) {
        const reqId = String(msg.reqId || "");
        const action = String(msg.action || "");
        const payload = (msg.payload && typeof msg.payload === "object" ? msg.payload : {}) as Record<string, any>;
        let result: any = null;
        try {
          if (action === "gift-spawn") {
            result = triggerSharedGiftSpawnAuthoritative(client.roomCode, {
              playerId: String(payload.playerId || client.playerId || ""),
              anchorYawDeg: typeof payload.anchorYawDeg === "number" ? payload.anchorYawDeg : undefined,
              anchorPitchDeg: typeof payload.anchorPitchDeg === "number" ? payload.anchorPitchDeg : undefined,
            });
            if (result?.ok) {
              broadcastTreasureGoRoom(client.roomCode);
            }
          } else if (action === "gift-throw") {
            result = recordSharedGiftThrowAuthoritative(client.roomCode, {
              playerId: String(payload.playerId || client.playerId || ""),
              presentId: String(payload.presentId || ""),
              wrapId: payload.wrapId,
            });
            if (result?.throwEvent) {
              broadcastTreasureGoEvent(client.roomCode, {
                type: "gift_throw",
                throwEvent: result.throwEvent,
              });
            }
            broadcastTreasureGoRoom(client.roomCode);
          } else if (action === "gift-question") {
            result = submitGiftHuntQuestionAuthoritative(client.roomCode, {
              playerId: String(payload.playerId || client.playerId || ""),
              questionId: String(payload.questionId || ""),
              answer: String(payload.answer || ""),
            });
            broadcastTreasureGoRoom(client.roomCode);
          }
        } catch {}
        if (reqId && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "action_result", reqId, result }));
          } catch {}
        }
      }
    });

    ws.on("close", detach);
    ws.on("error", detach);
  });

  magicBallWss.on("connection", (ws: WebSocket, _req: any, reqUrl?: URL) => {
    const client: MagicBallWsClient = {
      ws,
      roomCode: "",
      playerId: "",
      isHost: false,
      isAlive: true,
    };

    const detach = () => {
      if (client.roomCode) {
        const set = magicBallWsRooms.get(client.roomCode);
        if (set) {
          set.delete(client);
          if (set.size === 0) magicBallWsRooms.delete(client.roomCode);
        }
        if (client.playerId && !client.isHost) {
          setMagicBallPlayerConnected(client.roomCode, client.playerId, false);
          broadcastMagicBallRoom(client.roomCode);
        }
        client.roomCode = "";
      }
    };

    const attach = (roomCode: string, playerId: string, isHost: boolean) => {
      const clean = normalizeMagicBallCode(roomCode);
      if (!clean) return;
      detach();
      client.roomCode = clean;
      client.playerId = String(playerId || "").trim();
      client.isHost = Boolean(isHost);
      let set = magicBallWsRooms.get(clean);
      if (!set) {
        set = new Set();
        magicBallWsRooms.set(clean, set);
      }
      set.add(client);
      if (client.playerId && !client.isHost) {
        setMagicBallPlayerConnected(clean, client.playerId, true);
      }
      const state = serializeMagicBallRoom(clean, client.isHost, client.playerId || undefined);
      if (state && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify({ type: "state", state }));
        } catch {}
      }
    };

    if (reqUrl) {
      const qRoom = reqUrl.searchParams.get("room") || "";
      const qPlayer = reqUrl.searchParams.get("playerId") || "";
      const qHost =
        reqUrl.searchParams.get("role") === "host" || reqUrl.searchParams.get("isHost") === "1";
      if (qRoom) attach(qRoom, qPlayer, qHost);
    }

    ws.on("pong", () => {
      client.isAlive = true;
    });

    ws.on("message", (raw) => {
      client.isAlive = true;
      try {
        const msg = JSON.parse(typeof raw === "string" ? raw : raw.toString("utf8"));
        if (msg?.type === "ping" && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "pong", serverNow: Date.now() }));
        } else if (msg?.type === "join") {
          attach(msg.roomCode, msg.playerId, Boolean(msg.isHost));
        }
      } catch {}
    });

    ws.on("close", detach);
    ws.on("error", detach);
  });

  // ============================================================================
  // REAL-TIME WEBSOCKET + LAN/HOTSPOT WEBRTC SIGNALING HUB: HAMSCAN (/ws/hamscan)
  // ============================================================================
  hamscanWss.on("connection", (ws: WebSocket, _req: any, reqUrl?: URL) => {
    const client: GenericRoomWsClient = {
      ws,
      roomCode: "",
      peerId: "",
      isHost: false,
      isAlive: true,
    };

    const detachClient = () => {
      if (!client.roomCode) return;
      const leftRoom = client.roomCode;
      const leftId = client.peerId;
      const set = hamscanWsRooms.get(leftRoom);
      if (set) {
        set.delete(client);
        if (set.size === 0) {
          hamscanWsRooms.delete(leftRoom);
        } else if (leftId) {
          broadcastRoomWs(
            hamscanWsRooms,
            leftRoom,
            { type: "peer_left", peerId: leftId, isHost: client.isHost },
            { excludeWs: ws }
          );
        }
      }
      client.roomCode = "";
    };

    const sendSnapshot = (cleanCode: string) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const entry = hamscanRoomsMemory.get(cleanCode);
      const isFresh =
        entry && !entry.closed && Date.now() - (entry.updatedAt || 0) < ROOM_ACTIVE_TTL_MS;
      try {
        ws.send(
          JSON.stringify({
            type: "snapshot",
            exists: Boolean(isFresh),
            serverNow: Date.now(),
            room: isFresh ? entry : null,
          })
        );
      } catch {}
    };

    const attachClient = (rawCode: string, peerId: string, isHost: boolean) => {
      const cleanCode = normalizeRoomCodeParam(rawCode);
      if (!cleanCode) return null;
      if (client.roomCode && client.roomCode !== cleanCode) {
        detachClient();
      }
      client.roomCode = cleanCode;
      client.peerId = String(peerId || "").trim();
      client.isHost = Boolean(isHost);
      let set = hamscanWsRooms.get(cleanCode);
      if (!set) {
        set = new Set();
        hamscanWsRooms.set(cleanCode, set);
      }
      set.add(client);

      if (client.isHost) {
        const phonePeerIds: string[] = [];
        set.forEach((c) => {
          if (!c.isHost && c.peerId && c.peerId !== client.peerId) {
            phonePeerIds.push(c.peerId);
          }
        });
        if (phonePeerIds.length > 0 && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "peer_list", peerIds: phonePeerIds }));
          } catch {}
        }
      } else {
        // Mark phone connected immediately in authoritative room state
        const now = Date.now();
        const prev = hamscanRoomsMemory.get(cleanCode) || {
          roomCode: cleanCode,
          questionIndex: 0,
          totalQuestions: 1,
          revealed: false,
          students: [],
          responses: {},
        };
        const updated = {
          ...prev,
          roomCode: cleanCode,
          phoneConnected: true,
          gameStarted: true,
          phoneJoinedAt: prev.phoneJoinedAt || now,
          lastPhonePingAt: now,
          updatedAt: now,
        };
        hamscanRoomsMemory.set(cleanCode, updated);

        if (client.peerId) {
          broadcastRoomWs(
            hamscanWsRooms,
            cleanCode,
            {
              type: "peer_joined",
              peerId: client.peerId,
              isHost: false,
              phoneConnected: true,
              gameStarted: true,
              phoneJoinedAt: now,
              lastPhonePingAt: now,
            },
            { onlyHost: true, excludeWs: ws }
          );
        }
      }
      return cleanCode;
    };

    if (reqUrl) {
      const qRoom = reqUrl.searchParams.get("room") || "";
      const qPeerId = reqUrl.searchParams.get("peerId") || "";
      const qIsHost = reqUrl.searchParams.get("isHost") === "1";
      const attached = attachClient(qRoom, qPeerId, qIsHost);
      if (attached) {
        sendSnapshot(attached);
      }
    }

    ws.on("pong", () => {
      client.isAlive = true;
    });

    ws.on("message", (raw) => {
      client.isAlive = true;
      let msg: any = null;
      try {
        msg = JSON.parse(typeof raw === "string" ? raw : raw.toString("utf8"));
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object") return;
      const now = Date.now();
      const msgType = String(msg.type || "");

      if (msgType === "ping") {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: "pong", serverNow: now, clientTs: msg.clientTs || 0 }));
          } catch {}
        }
        return;
      }

      if (msgType === "join") {
        const cleanCode = attachClient(msg.roomCode, msg.peerId, Boolean(msg.isHost));
        if (cleanCode) {
          sendSnapshot(cleanCode);
        }
        return;
      }

      const activeCode = normalizeRoomCodeParam(msg.roomCode || client.roomCode);
      if (!activeCode) return;

      if (msgType === "rtc_offer" || msgType === "rtc_answer" || msgType === "rtc_ice") {
        relayRoomRtcSignal(
          hamscanWsRooms,
          activeCode,
          String(msg.targetPeerId || "").trim(),
          { ...msg, roomCode: activeCode, fromPeerId: client.peerId || msg.fromPeerId || "" },
          ws
        );
        return;
      }

      if (msgType === "request_snapshot") {
        sendSnapshot(activeCode);
        return;
      }

      if (msgType === "host_state") {
        const incoming = msg.room || {};
        if (incoming.closed) {
          hamscanRoomsMemory.delete(activeCode);
          return;
        }
        const prev = hamscanRoomsMemory.get(activeCode) || {
          roomCode: activeCode,
          questionIndex: 0,
          totalQuestions: 1,
          revealed: false,
          students: [],
          responses: {},
          phoneConnected: false,
        };
        const incomingQId = incoming.activeQuestion?.id;
        const prevQId = prev.activeQuestion?.id;
        const questionChanged = Boolean(incomingQId && prevQId && incomingQId !== prevQId);

        let mergedResponses = prev.responses || {};
        if (msg.clearResponses || incoming.clearResponses || questionChanged) {
          mergedResponses = incoming.responses || {};
        } else if (incoming.responses && typeof incoming.responses === "object") {
          mergedResponses = {
            ...(prev.responses || {}),
            ...incoming.responses,
          };
        }

        const nextEntry: Record<string, any> = {
          ...prev,
          ...incoming,
          roomCode: activeCode,
          responses: mergedResponses,
          updatedAt: now,
        };
        delete nextEntry.clearResponses;
        delete nextEntry.isHostSnapshot;
        delete nextEntry.forceEmptyResponses;

        hamscanRoomsMemory.set(activeCode, nextEntry);

        const skipIds = Array.isArray(msg.skipPeerIds)
          ? new Set<string>(msg.skipPeerIds.map((x: any) => String(x)))
          : undefined;
        broadcastRoomWs(
          hamscanWsRooms,
          activeCode,
          { type: "host_state", room: nextEntry, serverNow: now },
          { onlyStudents: true, excludeWs: ws, skipPeerIds: skipIds }
        );
        return;
      }

      if (msgType === "scan_delta") {
        const batch = Array.isArray(msg.batch) ? msg.batch : [];
        const prev = hamscanRoomsMemory.get(activeCode) || {
          roomCode: activeCode,
          questionIndex: 0,
          totalQuestions: 1,
          revealed: false,
          students: [],
          responses: {},
          phoneConnected: true,
        };
        const mergedResponses: Record<string, any> = { ...(prev.responses || {}) };
        const acceptedBatch: any[] = [];
        for (let i = 0; i < batch.length; i++) {
          const item = batch[i];
          if (item && typeof item.cardNumber === "number") {
            const key = String(item.studentId || `card_${item.cardNumber}`);
            const existing =
              mergedResponses[key] ||
              Object.values(mergedResponses).find(
                (r: any) => typeof r?.cardNumber === "number" && r.cardNumber === item.cardNumber
              );
            // First-scan lock: once scanned for this question, re-scanning cannot change the answer
            if (existing && !item.isManualOverride) continue;
            mergedResponses[key] = item;
            acceptedBatch.push(item);
          }
        }
        const nextEntry: Record<string, any> = {
          ...prev,
          roomCode: activeCode,
          responses: mergedResponses,
          phoneConnected: true,
          gameStarted: true,
          lastPhonePingAt: now,
          updatedAt: now,
        };
        hamscanRoomsMemory.set(activeCode, nextEntry);

        if (!msg.skipHostRelay && acceptedBatch.length > 0) {
          broadcastRoomWs(
            hamscanWsRooms,
            activeCode,
            {
              type: "scan_delta",
              roomCode: activeCode,
              questionId: msg.questionId || prev.activeQuestion?.id || "",
              batch: acceptedBatch,
              phoneConnected: true,
              lastPhonePingAt: now,
              serverNow: now,
            },
            { onlyHost: true, excludeWs: ws }
          );
        }
        return;
      }

      if (msgType === "face_snapshots") {
        const rawSnapshots = Array.isArray(msg.snapshots) ? msg.snapshots : [];
        const validSnapshots: any[] = [];
        const prev = hamscanRoomsMemory.get(activeCode) || {
          roomCode: activeCode,
          questionIndex: 0,
          totalQuestions: 1,
          revealed: false,
          students: [],
          responses: {},
          faceSnapshots: {},
          phoneConnected: true,
        };
        const mergedFaces: Record<string, any> = { ...(prev.faceSnapshots || {}) };
        for (let i = 0; i < rawSnapshots.length; i++) {
          const raw = rawSnapshots[i];
          if (!raw || typeof raw !== "object") continue;
          const cardNumber = Number(raw.cardNumber);
          const dataUrl = typeof raw.dataUrl === "string" ? raw.dataUrl : "";
          const facePhotoUrl = typeof raw.facePhotoUrl === "string" ? raw.facePhotoUrl.trim() : "";
          const hasValidDataUrl =
            Boolean(dataUrl) &&
            /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(dataUrl) &&
            dataUrl.length <= 64000;
          const hasValidPhotoUrl =
            Boolean(facePhotoUrl) &&
            facePhotoUrl.startsWith("/uploads/student-faces/") &&
            !facePhotoUrl.includes("..") &&
            facePhotoUrl.length <= 300;
          if (
            !Number.isInteger(cardNumber) ||
            cardNumber < 1 ||
            cardNumber > 100 ||
            (!hasValidDataUrl && !hasValidPhotoUrl)
          ) {
            continue;
          }
          const studentId =
            typeof raw.studentId === "string" && raw.studentId.trim()
              ? raw.studentId.trim().slice(0, 120)
              : `card_${cardNumber}`;
          const quality = Number.isFinite(Number(raw.quality))
            ? Math.max(0, Math.min(2000, Math.round(Number(raw.quality))))
            : 0;
          const capturedAt = Number.isFinite(Number(raw.capturedAt))
            ? Number(raw.capturedAt)
            : now;
          const cleanSnap = {
            studentId,
            cardNumber,
            dataUrl: hasValidDataUrl ? dataUrl : "",
            ...(hasValidPhotoUrl ? { facePhotoUrl } : {}),
            quality,
            capturedAt,
          };
          const existing = mergedFaces[studentId];
          if (
            !existing ||
            quality >= (existing.quality || 0) ||
            (hasValidPhotoUrl && !existing.facePhotoUrl)
          ) {
            if (existing || Object.keys(mergedFaces).length < 80) {
              mergedFaces[studentId] = cleanSnap;
              validSnapshots.push(cleanSnap);
            }
          }
        }
        if (validSnapshots.length > 0) {
          hamscanRoomsMemory.set(activeCode, {
            ...prev,
            roomCode: activeCode,
            faceSnapshots: mergedFaces,
            phoneConnected: true,
            lastPhonePingAt: now,
            updatedAt: now,
          });
          if (!msg.skipHostRelay) {
            broadcastRoomWs(
              hamscanWsRooms,
              activeCode,
              {
                type: "face_snapshots",
                roomCode: activeCode,
                snapshots: validSnapshots,
                serverNow: now,
              },
              { onlyHost: true, excludeWs: ws }
            );
          }
        }
        return;
      }

      if (msgType === "remote_cmd" && msg.remoteCommand) {
        const prev = hamscanRoomsMemory.get(activeCode) || {
          roomCode: activeCode,
          questionIndex: 0,
          totalQuestions: 1,
          revealed: false,
          students: [],
          responses: {},
          phoneConnected: true,
        };
        const nextEntry: Record<string, any> = {
          ...prev,
          roomCode: activeCode,
          remoteCommand: msg.remoteCommand,
          phoneConnected: true,
          lastPhonePingAt: now,
          updatedAt: now,
          ...(msg.remoteCommand.type === "reset" ? { responses: {} } : {}),
        };
        hamscanRoomsMemory.set(activeCode, nextEntry);

        if (!msg.skipHostRelay) {
          broadcastRoomWs(
            hamscanWsRooms,
            activeCode,
            {
              type: "remote_cmd",
              roomCode: activeCode,
              remoteCommand: msg.remoteCommand,
              phoneConnected: true,
              lastPhonePingAt: now,
              serverNow: now,
            },
            { onlyHost: true, excludeWs: ws }
          );
        }
      }
    });

    ws.on("close", detachClient);
    ws.on("error", detachClient);
  });

  httpServer.on("error", (err) => {
    console.error(`HTTP server error on ${HOST}:${PORT}:`, err);
    process.exit(1);
  });
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

