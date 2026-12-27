import type { Express, Request, Response } from "express";
import { GoogleGenAI } from "@google/genai";

export type CambridgeCourseKey = "flyers" | "ket" | "pet" | "ielts";
export type CambridgeAccentPref = "auto" | "uk" | "au";

interface VoiceProfile {
  voice: "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";
  language: "en-GB" | "en-AU";
  accentLabel: string;
  speakerLabel: string;
  style: string;
}

interface CachedAudioEntry {
  wavBuffer: Buffer;
  voice: string;
  accentLabel: string;
  speakerLabel: string;
  createdAt: number;
}

const MAX_CACHE_ENTRIES = 320;
const audioCache = new Map<string, CachedAudioEntry>();
const inFlightRequests = new Map<string, Promise<CachedAudioEntry>>();

// Circuit breaker to avoid hammering Gemini TTS when credits are depleted or rate-limited.
let ttsPauseUntil = 0;
let ttsPauseStatus = 502;
let ttsPauseCode = "TTS_UNAVAILABLE";
let ttsPauseMessage = "Unable to generate Cambridge studio voice right now.";

interface ClassifiedTtsError {
  status: number;
  code: string;
  message: string;
  pauseMs: number;
}

function classifyTtsError(err: any): ClassifiedTtsError {
  const rawMsg = String(err?.message || "");
  const numericStatus =
    typeof err?.status === "number"
      ? err.status
      : typeof err?.statusCode === "number"
        ? err.statusCode
        : 0;

  if (
    numericStatus === 402 ||
    /\b402\b|payment_required|prepayment credits|credits are depleted/i.test(rawMsg)
  ) {
    return {
      status: 402,
      code: "CREDITS_DEPLETED",
      message:
        "AI Studio prepayment credits are depleted. Switched to built-in British voice.",
      pauseMs: 10 * 60 * 1000,
    };
  }

  if (
    numericStatus === 429 ||
    /\b429\b|RESOURCE_EXHAUSTED|rate limit|quota/i.test(rawMsg)
  ) {
    return {
      status: 429,
      code: "RATE_LIMITED",
      message:
        "Cambridge studio voice quota reached temporarily. Switched to built-in British voice.",
      pauseMs: 60 * 1000,
    };
  }

  if (
    numericStatus === 401 ||
    numericStatus === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMsg)
  ) {
    return {
      status: 403,
      code: "API_KEY_ERROR",
      message:
        "Gemini API key is missing or unauthorized. Check Settings > Secrets.",
      pauseMs: 5 * 60 * 1000,
    };
  }

  return {
    status: 502,
    code: "TTS_UNAVAILABLE",
    message: "Unable to generate Cambridge studio voice right now.",
    pauseMs: 15 * 1000,
  };
}

// Dedicated module-scope v1beta client for Gemini 3.8 TTS (SDK 3.x defaults to v1).
let singletonAudioAi: GoogleGenAI | null = null;
let singletonApiKey = "";

function getAudioAiClient(resolveApiKey: () => string): GoogleGenAI | null {
  const apiKey = resolveApiKey();
  if (!apiKey) return null;
  if (!singletonAudioAi || singletonApiKey !== apiKey) {
    singletonApiKey = apiKey;
    // Reset cooldown when a new API key is configured.
    ttsPauseUntil = 0;
    singletonAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return singletonAudioAi;
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function normalizeCourse(rawCourse?: string, section?: string, clipId?: string): CambridgeCourseKey {
  const combined = `${rawCourse || ""} ${section || ""} ${clipId || ""}`.toLowerCase();
  if (combined.includes("flyers")) return "flyers";
  if (/\bket\b|a2 key/.test(combined)) return "ket";
  if (/\bpet\b|b1 preliminary/.test(combined)) return "pet";
  return "ielts";
}

function normalizeAccentPref(raw?: string): CambridgeAccentPref {
  if (raw === "uk" || raw === "au") return raw;
  return "auto";
}

/**
 * Builds an authentic Cambridge Assessment English studio voice direction
 * tailored to Flyers, KET, PET, or IELTS and its exact exam part/section.
 */
function resolveCambridgeVoiceProfile(params: {
  course: CambridgeCourseKey;
  section: string;
  topic: string;
  clipId: string;
  text: string;
  accentPref: CambridgeAccentPref;
}): VoiceProfile {
  const { course, section, clipId, text, accentPref } = params;
  const seed = stableHash(`${course}:${clipId || text}`);
  const secLower = section.toLowerCase();

  // Official Cambridge IELTS blends British RP with authentic Australian/Commonwealth voices;
  // Flyers, KET, and PET use clear Southern British Received Pronunciation (RP) by default.
  const hasDollarCue = /\bdollars?\b/i.test(text);
  const useAustralian =
    accentPref === "au" ||
    (accentPref === "auto" &&
      course === "ielts" &&
      (hasDollarCue || ((secLower.includes("section 1") || secLower.includes("section 3")) && seed % 3 === 0)));

  const language: "en-GB" | "en-AU" = useAustralian ? "en-AU" : "en-GB";
  const accentLabel = useAustralian ? "Australian Studio" : "British RP";

  if (course === "flyers") {
    const speakers: Array<{ voice: VoiceProfile["voice"]; speakerLabel: string; persona: string }> = [
      {
        voice: "Kore",
        speakerLabel: "Cambridge UK Examiner (Female)",
        persona:
          "Warm, friendly Southern British English (Received Pronunciation) Cambridge A2 Flyers examiner.",
      },
      {
        voice: "Puck",
        speakerLabel: "Cambridge UK Narrator (Male)",
        persona:
          "Kind, approachable Southern British English voice actor for Cambridge Young Learners A2 Flyers.",
      },
      {
        voice: "Zephyr",
        speakerLabel: "Cambridge UK Teacher (Female)",
        persona:
          "Bright, encouraging British English Cambridge Young Learners narrator with crisp articulation.",
      },
      {
        voice: "Charon",
        speakerLabel: "Cambridge UK Examiner (Male)",
        persona:
          "Calm, steady British Received Pronunciation storyteller for Cambridge A2 Flyers exams.",
      },
    ];
    const picked = speakers[seed % speakers.length];

    let partDirection =
      "Clear, unhurried A2 young-learner pace with warm British intonation and natural pauses at commas.";
    if (secLower.includes("part 1")) {
      partDirection =
        "Descriptive picture-scene British narration, friendly and unhurried so young learners catch names and actions clearly.";
    } else if (secLower.includes("part 2")) {
      partDirection =
        "Clear, helpful British announcement tone with well-spaced times, days, and key nouns for A2 form-filling.";
    } else if (secLower.includes("part 5")) {
      partDirection =
        "Gentle, encouraging British examiner giving a clear colouring or writing instruction with natural polite cadence.";
    }

    return {
      voice: picked.voice,
      language,
      accentLabel,
      speakerLabel: picked.speakerLabel,
      style: `${picked.persona} ${partDirection} Authentic Cambridge exam CD studio recording quality—natural human speech, never robotic or theatrical.`,
    };
  }

  if (course === "ket") {
    const speakers: Array<{ voice: VoiceProfile["voice"]; speakerLabel: string; persona: string }> = [
      {
        voice: "Kore",
        speakerLabel: "Cambridge KET Speaker (Female)",
        persona: "Natural, friendly Southern British English speaker in a Cambridge A2 Key (KET) studio recording.",
      },
      {
        voice: "Charon",
        speakerLabel: "Cambridge KET Speaker (Male)",
        persona: "Clear, polite British English speaker in a Cambridge A2 Key (KET) listening exam.",
      },
      {
        voice: "Zephyr",
        speakerLabel: "Cambridge KET Speaker (Female)",
        persona: "Articulate, everyday British English speaker for Cambridge A2 Key listening practice.",
      },
      {
        voice: "Puck",
        speakerLabel: "Cambridge KET Speaker (Male)",
        persona: "Relaxed, natural young British English conversational speaker for Cambridge A2 Key.",
      },
    ];
    const picked = speakers[seed % speakers.length];

    let partDirection =
      "Measured A2 exam pace with natural British rhythm, crisp consonants, and clear sentence stress.";
    if (secLower.includes("part 2")) {
      partDirection =
        "Helpful British museum, school, or station announcer speaking cleanly so prices, dates, and times stand out naturally.";
    } else if (secLower.includes("part 4")) {
      partDirection =
        "Authentic British everyday notice or speaker opinion with natural rising/falling conversational intonation.";
    }

    return {
      voice: picked.voice,
      language,
      accentLabel,
      speakerLabel: picked.speakerLabel,
      style: `${picked.persona} ${partDirection} Clean Cambridge Assessment studio audio, completely natural human voice.`,
    };
  }

  if (course === "pet") {
    const speakers: Array<{ voice: VoiceProfile["voice"]; speakerLabel: string; persona: string }> = [
      {
        voice: "Zephyr",
        speakerLabel: "Cambridge PET Presenter (Female)",
        persona: "Articulate, expressive British English speaker in a Cambridge B1 Preliminary (PET) recording.",
      },
      {
        voice: "Charon",
        speakerLabel: "Cambridge PET Speaker (Male)",
        persona: "Natural, composed British English studio speaker for Cambridge B1 Preliminary (PET).",
      },
      {
        voice: "Kore",
        speakerLabel: "Cambridge PET Speaker (Female)",
        persona: "Warm, natural Southern British English conversationalist in a Cambridge B1 Preliminary test.",
      },
      {
        voice: "Fenrir",
        speakerLabel: "Cambridge PET Interviewee (Male)",
        persona: "Confident, natural British radio guest voice for Cambridge B1 Preliminary listening.",
      },
    ];
    const picked = speakers[seed % speakers.length];

    let partDirection =
      "Steady, natural B1 exam pace with realistic British connected speech, thoughtful comma pauses, and studio clarity.";
    if (secLower.includes("part 2")) {
      partDirection =
        "Reflective, authentic British conversational tone expressing genuine personal opinion and subtle contrast.";
    } else if (secLower.includes("part 3")) {
      partDirection =
        "Welcoming British tour guide or community radio announcer delivering structured visitor information clearly.";
    } else if (secLower.includes("part 4")) {
      partDirection =
        "Polished BBC Radio 4 style interviewee speaking warmly and naturally about real-world experiences.";
    }

    return {
      voice: picked.voice,
      language,
      accentLabel,
      speakerLabel: picked.speakerLabel,
      style: `${picked.persona} ${partDirection} Authentic Cambridge exam recording quality, never rushed or synthetic.`,
    };
  }

  // Cambridge IELTS Listening (Sections 1–4)
  const ieltsSpeakers: Array<{ voice: VoiceProfile["voice"]; speakerLabel: string; persona: string }> =
    useAustralian
      ? [
          {
            voice: "Kore",
            speakerLabel: "IELTS Australian Speaker (Female)",
            persona: "Natural, educated Australian English speaker in an official Cambridge IELTS Listening recording.",
          },
          {
            voice: "Puck",
            speakerLabel: "IELTS Australian Speaker (Male)",
            persona: "Clear, natural Australian English speaker in an official Cambridge IELTS Listening exam.",
          },
        ]
      : [
          {
            voice: "Charon",
            speakerLabel: "IELTS British Speaker (Male)",
            persona: "Articulate British Received Pronunciation speaker in an official Cambridge IELTS Listening recording.",
          },
          {
            voice: "Kore",
            speakerLabel: "IELTS British Speaker (Female)",
            persona: "Crisp, natural British Received Pronunciation speaker in an official Cambridge IELTS Listening recording.",
          },
          {
            voice: "Fenrir",
            speakerLabel: "IELTS British Lecturer (Male)",
            persona: "Composed, authoritative British university lecturer in a Cambridge IELTS Academic Listening recording.",
          },
          {
            voice: "Zephyr",
            speakerLabel: "IELTS British Presenter (Female)",
            persona: "Clear, refined British BBC/Cambridge studio presenter in an official IELTS Listening recording.",
          },
        ];

  let picked = ieltsSpeakers[seed % ieltsSpeakers.length];
  if (secLower.includes("section 4") && !useAustralian) {
    // Prefer composed academic lecturer voices for Section 4
    picked = seed % 2 === 0 ? ieltsSpeakers[2] : ieltsSpeakers[3];
  }

  let sectionDirection =
    "Natural Cambridge IELTS exam pace—clear, articulate, unhurried yet authentic everyday speech.";
  if (secLower.includes("section 1")) {
    sectionDirection =
      "Polite everyday booking or enquiry conversation at genuine IELTS Part 1 speed, crisp pronunciation of dates, times, and fees.";
  } else if (secLower.includes("section 2")) {
    sectionDirection =
      "Welcoming public facility guide or tour briefing at genuine IELTS Part 2 speed with clear spatial phrasing.";
  } else if (secLower.includes("section 3")) {
    sectionDirection =
      "Thoughtful university seminar or tutor discussion at genuine IELTS Part 3 speed, natural academic engagement.";
  } else if (secLower.includes("section 4")) {
    sectionDirection =
      "Authoritative, measured university lecture delivery at genuine IELTS Part 4 speed with crisp emphasis on academic vocabulary.";
  }

  return {
    voice: picked.voice,
    language,
    accentLabel,
    speakerLabel: picked.speakerLabel,
    style: `${picked.persona} ${sectionDirection} Authentic Cambridge IELTS studio broadcast recording—natural human prosody, no robotic cadence.`,
  };
}

function setCachedEntry(key: string, entry: CachedAudioEntry) {
  if (audioCache.has(key)) {
    audioCache.delete(key);
  }
  audioCache.set(key, entry);
  while (audioCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey) audioCache.delete(oldestKey);
    else break;
  }
}

export function registerListenUpTtsRoutes(
  app: Express,
  deps: { getResolvedGeminiKey: () => string }
) {
  app.post("/api/listen-up/tts", async (req: Request, res: Response) => {
    try {
      const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (!rawText) {
        return res.status(400).json({ error: "Missing listening transcript text." });
      }
      if (rawText.length > 420) {
        return res.status(400).json({ error: "Transcript text is too long for a single clip." });
      }

      const section = typeof req.body?.section === "string" ? req.body.section.trim().slice(0, 80) : "";
      const topic = typeof req.body?.topic === "string" ? req.body.topic.trim().slice(0, 80) : "";
      const clipId = typeof req.body?.clipId === "string" ? req.body.clipId.trim().slice(0, 80) : "";
      const course = normalizeCourse(
        typeof req.body?.course === "string" ? req.body.course : undefined,
        section,
        clipId
      );
      const accentPref = normalizeAccentPref(
        typeof req.body?.accent === "string" ? req.body.accent : undefined
      );

      const profile = resolveCambridgeVoiceProfile({
        course,
        section,
        topic,
        clipId,
        text: rawText,
        accentPref,
      });

      const cacheKey = `${course}|${profile.language}|${profile.voice}|${section.toLowerCase()}|${rawText}`;
      const cached = audioCache.get(cacheKey);
      if (cached) {
        // Refresh LRU order
        setCachedEntry(cacheKey, cached);
        res.setHeader("Content-Type", "audio/wav");
        res.setHeader("Cache-Control", "public, max-age=86400");
        res.setHeader("X-Cambridge-Voice", cached.voice);
        res.setHeader("X-Cambridge-Accent", cached.accentLabel);
        res.setHeader("X-Cambridge-Speaker", cached.speakerLabel);
        res.setHeader("X-Cambridge-Cache", "HIT");
        return res.status(200).send(cached.wavBuffer);
      }

      const audioAi = getAudioAiClient(deps.getResolvedGeminiKey);
      if (!audioAi) {
        return res.status(503).json({
          error: "Cambridge studio voice service is not configured on the server.",
          code: "NOT_CONFIGURED",
          fallbackToBrowser: true,
        });
      }

      if (Date.now() < ttsPauseUntil) {
        return res.status(ttsPauseStatus).json({
          error: ttsPauseMessage,
          code: ttsPauseCode,
          fallbackToBrowser: true,
        });
      }

      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          try {
            const interaction: any = await (audioAi.interactions as any).create({
              model: "gemini-3.8-flash-lite-tts",
              input: [
                {
                  type: "text",
                  text: rawText,
                  annotations: [
                    {
                      type: "speech_metadata",
                      style: profile.style,
                    },
                  ],
                },
              ],
              response_format: { type: "audio" },
              generation_config: {
                speech_config: [
                  {
                    language: profile.language,
                    voice: profile.voice,
                  },
                ],
              },
              store: false,
            });

            const base64Audio: string | undefined =
              interaction?.output_audio?.data ||
              interaction?.outputs?.find((o: any) => o?.type === "audio" && o?.data)?.data;

            if (!base64Audio) {
              throw new Error("Gemini TTS returned an empty audio payload.");
            }

            const wavBuffer = Buffer.from(base64Audio, "base64");
            if (wavBuffer.length < 64) {
              throw new Error("Gemini TTS returned an invalid WAV buffer.");
            }

            const entry: CachedAudioEntry = {
              wavBuffer,
              voice: profile.voice,
              accentLabel: profile.accentLabel,
              speakerLabel: profile.speakerLabel,
              createdAt: Date.now(),
            };
            setCachedEntry(cacheKey, entry);
            return entry;
          } finally {
            inFlightRequests.delete(cacheKey);
          }
        })();

        inFlightRequests.set(cacheKey, pending);
      }

      const generated = await pending;
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("X-Cambridge-Voice", generated.voice);
      res.setHeader("X-Cambridge-Accent", generated.accentLabel);
      res.setHeader("X-Cambridge-Speaker", generated.speakerLabel);
      res.setHeader("X-Cambridge-Cache", "MISS");
      return res.status(200).send(generated.wavBuffer);
    } catch (err: any) {
      const classified = classifyTtsError(err);
      const wasPaused = Date.now() < ttsPauseUntil && ttsPauseCode === classified.code;
      ttsPauseUntil = Date.now() + classified.pauseMs;
      ttsPauseStatus = classified.status;
      ttsPauseCode = classified.code;
      ttsPauseMessage = classified.message;

      if (!wasPaused) {
        console.warn(
          `[ListenUp TTS] ${classified.code} (HTTP ${classified.status}) — pausing studio TTS for ${Math.round(classified.pauseMs / 1000)}s and falling back to browser voice.`
        );
      }

      return res.status(classified.status).json({
        error: classified.message,
        code: classified.code,
        fallbackToBrowser: true,
      });
    }
  });
}
