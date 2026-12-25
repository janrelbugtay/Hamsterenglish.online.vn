import crypto from "crypto";
import fs from "fs";
import path from "path";

export const HAMMY_ADMIN_EMAIL = "janrelbugtay03@gmail.com";

const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

let cachedProjectId: string | null = null;
let cachedCerts: Record<string, string> | null = null;
let cachedCertsExpiresAt = 0;

function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  try {
    const configPath = path.resolve(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      if (parsed?.projectId) {
        cachedProjectId = String(parsed.projectId);
        return cachedProjectId;
      }
    }
  } catch {
    // Fallback below
  }
  cachedProjectId = process.env.FIREBASE_PROJECT_ID || "plucky-aegis-408915";
  return cachedProjectId;
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  const resp = await fetch(GOOGLE_CERTS_URL, {
    headers: { Accept: "application/json" },
  });
  if (!resp.ok) {
    if (cachedCerts) return cachedCerts;
    throw new Error(`Unable to fetch Firebase public keys (${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(86400, Number(maxAgeMatch[1]))) : 3600;
  cachedCerts = certs;
  cachedCertsExpiresAt = now + maxAgeSec * 1000;
  return certs;
}

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

export interface VerifiedHammyUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  isAnonymous: boolean;
  isAdmin: boolean;
}

/**
 * Verifies a Firebase Auth ID token (RS256 JWT) using Google's public x509 certificates.
 * Works on all Firebase projects (including Starter Tier without Admin SDK IAM roles).
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedHammyUser> {
  const trimmed = String(idToken || "").trim();
  if (!trimmed) {
    throw new Error("Missing authentication token.");
  }

  const parts = trimmed.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed authentication token.");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: Record<string, any>;

  try {
    header = JSON.parse(base64UrlToBuffer(headerB64).toString("utf-8"));
    payload = JSON.parse(base64UrlToBuffer(payloadB64).toString("utf-8"));
  } catch {
    throw new Error("Unable to decode authentication token.");
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported authentication token algorithm.");
  }

  let certs = await getGooglePublicCerts(false);
  let pem = certs[header.kid];
  if (!pem) {
    certs = await getGooglePublicCerts(true);
    pem = certs[header.kid];
  }
  if (!pem) {
    throw new Error("Unknown signing key for authentication token.");
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, "utf-8");
  const signature = base64UrlToBuffer(signatureB64);
  const validSig = crypto.verify("RSA-SHA256", signingInput, pem, signature);
  if (!validSig) {
    throw new Error("Invalid authentication token signature.");
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  const clockSkewSec = 300;

  if (payload.aud !== projectId) {
    throw new Error("Token audience does not match this Firebase project.");
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("Token issuer does not match this Firebase project.");
  }
  if (typeof payload.exp !== "number" || payload.exp + clockSkewSec < nowSec) {
    throw new Error("Authentication session expired. Please refresh or sign in again.");
  }
  if (typeof payload.iat !== "number" || payload.iat - clockSkewSec > nowSec) {
    throw new Error("Authentication token issue time is invalid.");
  }
  const uid = String(payload.sub || payload.user_id || "").trim();
  if (!uid) {
    throw new Error("Authentication token is missing user ID.");
  }

  const email = String(payload.email || "").trim().toLowerCase();
  const emailVerified = Boolean(payload.email_verified);
  const signInProvider = String(payload.firebase?.sign_in_provider || "");
  const isAnonymous = signInProvider === "anonymous" || !email;
  const isAdmin = Boolean(emailVerified && email === HAMMY_ADMIN_EMAIL.toLowerCase());

  return {
    uid,
    email,
    emailVerified,
    name: String(payload.name || email.split("@")[0] || "Teacher").trim(),
    isAnonymous,
    isAdmin,
  };
}

export function extractBearerToken(authHeader?: string | string[] | null): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw || typeof raw !== "string") return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}
