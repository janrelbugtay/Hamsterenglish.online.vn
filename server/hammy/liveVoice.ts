import { GoogleGenAI, Modality } from "@google/genai";
import type { IncomingMessage } from "http";
import type { WebSocket, WebSocketServer } from "ws";
import { verifyFirebaseIdToken, VerifiedHammyUser } from "./firebaseAuth";
import { buildHammySystemInstruction, HammyContextSnapshot } from "./orchestrator";
import { findToolByName, toLiveApiFunctionDeclarations } from "./toolRegistry";

export const HAMMY_LIVE_MODEL = "gemini-4-live";

let cachedLiveAi: { key: string; client: GoogleGenAI } | null = null;

function getLiveAiClient(getResolvedGeminiKey: () => string): GoogleGenAI {
  const apiKey = getResolvedGeminiKey();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  if (cachedLiveAi && cachedLiveAi.key === apiKey) {
    return cachedLiveAi.client;
  }
  // CRITICAL: @google/genai 3.x defaults to v1, while Gemini Live requires v1beta!
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  cachedLiveAi = { key: apiKey, client };
  return client;
}

function safeSend(ws: WebSocket, payload: Record<string, any>) {
  if (ws.readyState === 1) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket race
    }
  }
}

export function attachHammyLiveVoiceServer(
  hammyLiveWss: WebSocketServer,
  getResolvedGeminiKey: () => string
) {
  hammyLiveWss.on("connection", (ws: WebSocket, _request: IncomingMessage, reqUrl: URL) => {
    let verifiedUser: VerifiedHammyUser | null = null;
    let liveSession: any = null;
    let isClosed = false;
    let isConnecting = false;

    const cleanup = () => {
      if (isClosed) return;
      isClosed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }
    };

    const startGeminiLiveSession = async (
      user: VerifiedHammyUser,
      context?: HammyContextSnapshot,
      voiceName?: string
    ) => {
      if (isClosed || isConnecting || liveSession) return;
      isConnecting = true;
      try {
        const liveAi = getLiveAiClient(getResolvedGeminiKey);
        const systemText = [
          buildHammySystemInstruction(user, context),
          "",
          "VOICE CONVERSATION STYLE:",
          "- Speak naturally, warmly, and concisely (1-3 short sentences per turn) like JARVIS meets a friendly ESL hamster companion.",
          "- Match the speaker's language automatically (English or Vietnamese).",
          "- When you call a tool that needs teacher approval (like saving a game or updating Class Dollars), briefly tell the teacher to review and tap Approve on screen.",
        ].join("\n");

        const allowedVoiceNames = ["Puck", "Charon", "Kore", "Fenrir", "Aoede"];
        const chosenVoice = voiceName && allowedVoiceNames.includes(voiceName) ? voiceName : "Puck";

        liveSession = await liveAi.live.connect({
          model: HAMMY_LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: chosenVoice },
              },
            },
            systemInstruction: { parts: [{ text: systemText }] },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [
              {
                functionDeclarations: toLiveApiFunctionDeclarations(user.isAdmin) as any,
              },
            ],
          },
          callbacks: {
            onopen: () => {
              safeSend(ws, {
                type: "ready",
                model: HAMMY_LIVE_MODEL,
                voice: chosenVoice,
                isAdmin: user.isAdmin,
              });
            },
            onmessage: (message: any) => {
              if (isClosed) return;

              // 1. Handle real-time tool calls from Gemini Live
              const toolCalls = message?.toolCall?.functionCalls;
              if (Array.isArray(toolCalls) && toolCalls.length > 0) {
                for (const fc of toolCalls) {
                  const toolName = String(fc?.name || "");
                  const callId = String(fc?.id || `live-${Date.now()}`);
                  const rawArgs = (fc?.args && typeof fc.args === "object" ? fc.args : {}) as Record<string, any>;
                  const def = findToolByName(toolName, user.isAdmin);

                  if (!def) {
                    try {
                      liveSession?.sendToolResponse({
                        functionResponses: [
                          { id: callId, name: toolName, response: { ok: false, error: "Permission denied." } },
                        ],
                      });
                    } catch {}
                    continue;
                  }

                  const validation = def.validate(rawArgs);
                  if (!validation.ok) {
                    const errMsg = "error" in validation ? validation.error : "Invalid parameters.";
                    try {
                      liveSession?.sendToolResponse({
                        functionResponses: [
                          { id: callId, name: toolName, response: { ok: false, error: errMsg } },
                        ],
                      });
                    } catch {}
                    continue;
                  }

                  safeSend(ws, {
                    type: "tool_call",
                    callId,
                    toolName,
                    department: def.department,
                    requiresApproval: def.requiresApproval,
                    executionTarget: def.executionTarget,
                    args: validation.args,
                    preview: def.requiresApproval && def.buildPreview ? def.buildPreview(validation.args) : undefined,
                  });
                }
              }

              const serverContent = message?.serverContent;
              if (!serverContent) return;

              if (serverContent.interrupted) {
                safeSend(ws, { type: "interrupted" });
              }

              if (serverContent.inputTranscription?.text) {
                safeSend(ws, {
                  type: "input_transcript",
                  text: serverContent.inputTranscription.text,
                  finished: Boolean(serverContent.inputTranscription.finished),
                });
              }

              if (serverContent.outputTranscription?.text) {
                safeSend(ws, {
                  type: "output_transcript",
                  text: serverContent.outputTranscription.text,
                  finished: Boolean(serverContent.outputTranscription.finished),
                });
              }

              const parts = serverContent.modelTurn?.parts;
              if (Array.isArray(parts)) {
                for (const part of parts) {
                  if (part?.inlineData?.data && part?.inlineData?.mimeType?.startsWith("audio/")) {
                    safeSend(ws, {
                      type: "audio",
                      mimeType: part.inlineData.mimeType,
                      data: part.inlineData.data,
                    });
                  }
                }
              }

              if (serverContent.turnComplete) {
                safeSend(ws, { type: "turn_complete" });
              }
            },
            onerror: (err: any) => {
              safeSend(ws, {
                type: "error",
                message: err?.message || "Gemini Live voice connection encountered an error.",
              });
            },
            onclose: (evt: any) => {
              if (!isClosed) {
                safeSend(ws, {
                  type: "closed",
                  reason: evt?.reason || "Voice session ended.",
                });
              }
              liveSession = null;
            },
          },
        });
      } catch (err: any) {
        safeSend(ws, {
          type: "error",
          message: err?.message || "Unable to connect to Gemini Live voice. Switching to browser voice fallback.",
          fallbackRecommended: true,
        });
      } finally {
        isConnecting = false;
      }
    };

    // Support optional query token bootstrap
    const queryToken = reqUrl.searchParams.get("token");
    if (queryToken) {
      verifyFirebaseIdToken(queryToken)
        .then((u) => {
          verifiedUser = u;
          safeSend(ws, { type: "authenticated", uid: u.uid, isAdmin: u.isAdmin });
        })
        .catch(() => {
          safeSend(ws, { type: "error", message: "Authentication failed for Live Voice." });
        });
    }

    ws.on("message", async (raw) => {
      if (isClosed) return;
      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === "start") {
        try {
          if (!verifiedUser) {
            if (!msg.idToken) {
              safeSend(ws, { type: "error", message: "Please sign in to start Hammy Live Voice." });
              return;
            }
            verifiedUser = await verifyFirebaseIdToken(String(msg.idToken));
          }
          if (!verifiedUser.isAdmin) {
            safeSend(ws, { type: "error", message: "Hammy Live Voice is currently available to the platform admin only." });
            return;
          }
          await startGeminiLiveSession(verifiedUser, msg.context, msg.voiceName);
        } catch (err: any) {
          safeSend(ws, {
            type: "error",
            message: err?.message || "Unable to verify session for Hammy Live Voice.",
          });
        }
        return;
      }

      if (!liveSession) return;

      if (msg.type === "audio" && typeof msg.data === "string" && msg.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        } catch {
          // ignore transient send error
        }
      } else if (msg.type === "audio_end") {
        try {
          liveSession.sendRealtimeInput({ audioStreamEnd: true });
        } catch {}
      } else if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim()) {
        try {
          liveSession.sendClientContent({
            turns: [{ role: "user", parts: [{ text: msg.text.trim() }] }],
            turnComplete: true,
          });
        } catch {}
      } else if (msg.type === "tool_response" && msg.callId && msg.toolName) {
        try {
          liveSession.sendToolResponse({
            functionResponses: [
              {
                id: String(msg.callId),
                name: String(msg.toolName),
                response: msg.response ?? { ok: true },
              },
            ],
          });
        } catch {}
      }
    });

    ws.on("close", cleanup);
    ws.on("error", cleanup);
  });
}
