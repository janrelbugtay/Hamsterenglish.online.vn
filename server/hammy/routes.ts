import type { Express, Request, Response } from "express";
import type { GoogleGenAI } from "@google/genai";
import { extractBearerToken, verifyFirebaseIdToken } from "./firebaseAuth";
import { runHammyOrchestration, HammyOrchestrateRequest } from "./orchestrator";
import { getAllowedToolsForUser, getIdempotentResult, setIdempotentResult } from "./toolRegistry";
import { registerDeveloperFeedbackRoutes } from "./developerFeedbackRoutes";

export function registerHammyRoutes(
  app: Express,
  deps: {
    getAiClient: () => GoogleGenAI;
    formatGeminiError: (err: any) => { status: number; message: string; isBillingOrQuota: boolean };
  }
) {
  registerDeveloperFeedbackRoutes(app);

  // Verify user identity & expose role-filtered tool catalog (Admin only)
  app.get("/api/hammy/session", async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      if (!token) {
        return res.status(401).json({ ok: false, error: "Sign in required to use HAMMY AI." });
      }
      const user = await verifyFirebaseIdToken(token);
      if (!user.isAdmin) {
        return res.status(403).json({
          ok: false,
          error: "HAMMY AI functions are currently restricted to the platform admin (Teacher Jan).",
        });
      }
      const tools = getAllowedToolsForUser(user.isAdmin).map((t) => ({
        name: t.name,
        label: t.label,
        department: t.department,
        requiresApproval: t.requiresApproval,
        requiresAdmin: t.requiresAdmin,
      }));
      return res.json({
        ok: true,
        user: {
          uid: user.uid,
          email: user.email,
          name: user.name,
          isAdmin: user.isAdmin,
        },
        tools,
      });
    } catch (err: any) {
      return res.status(401).json({
        ok: false,
        error: err?.message || "Invalid authentication token.",
      });
    }
  });

  // Main centralized orchestration endpoint (Admin only)
  app.post("/api/hammy/orchestrate", async (req: Request, res: Response) => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      if (!token) {
        return res.status(401).json({ ok: false, error: "Please sign in to talk with HAMMY AI." });
      }
      const user = await verifyFirebaseIdToken(token);
      if (!user.isAdmin) {
        return res.status(403).json({
          ok: false,
          error: "HAMMY AI functions are currently restricted to the platform admin (Teacher Jan).",
        });
      }

      const body = (req.body || {}) as HammyOrchestrateRequest & { requestKey?: string };
      const message = String(body.message || "").trim();
      const hasAttachments = Array.isArray(body.attachments) && body.attachments.length > 0;
      const hasToolResults = Array.isArray(body.toolResults) && body.toolResults.length > 0;

      if (!message && !hasAttachments && !hasToolResults) {
        return res.status(400).json({ ok: false, error: "Please enter a message or attach a file." });
      }

      if (body.requestKey) {
        const cached = getIdempotentResult(`${user.uid}:${body.requestKey}`);
        if (cached) {
          return res.json(cached);
        }
      }

      const ai = deps.getAiClient();
      const result = await runHammyOrchestration(ai, user, body);

      if (body.requestKey) {
        setIdempotentResult(`${user.uid}:${body.requestKey}`, result, 5 * 60 * 1000);
      }

      return res.json(result);
    } catch (err: any) {
      console.error("[HAMMY AI] Orchestration error:", err);
      const formatted = deps.formatGeminiError(err);
      return res.status(formatted.status || 500).json({
        ok: false,
        error: formatted.message || "Hammy ran into an issue while processing your request.",
      });
    }
  });
}
