import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { requireEnv } from "./env";

// HMAC-SHA256 over "<leadId>.<expiresAt>". Anyone who changes the lead id or
// the expiry (or guesses a URL) fails verification.
function signature(leadId: string, expiresAt: number): string {
  return createHmac("sha256", requireEnv("DOORMAN_SIGNING_SECRET")).update(`${leadId}.${expiresAt}`).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// The URL Clay's last column POSTs to. Signed so only Doorman could have made
// it, and expiring so a leaked URL stops working. (Single use is enforced in
// the database: see the callback route.)
export function signedCallbackUrl(baseUrl: string, leadId: string, ttlMs: number, now = Date.now()): string {
  const expiresAt = now + ttlMs;
  const url = new URL(`/api/clay/callback/${leadId}`, baseUrl);
  url.searchParams.set("exp", String(expiresAt));
  url.searchParams.set("sig", signature(leadId, expiresAt));
  // Vercel preview deployments sit behind a login wall Clay can't pass. When
  // "Protection Bypass for Automation" is on, Vercel exposes this secret and the
  // query parameter lets the callback through. Doorman's own signature still applies.
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (bypass) url.searchParams.set("x-vercel-protection-bypass", bypass);
  return url.toString();
}

export type CallbackCheck = "ok" | "bad_signature" | "expired";

export function verifyCallback(leadId: string, exp: string | null, sig: string | null, now = Date.now()): CallbackCheck {
  const expiresAt = Number(exp);
  if (!exp || !sig || !Number.isSafeInteger(expiresAt)) return "bad_signature";
  if (!safeEqual(sig, signature(leadId, expiresAt))) return "bad_signature";
  return now > expiresAt ? "expired" : "ok";
}

// Lets the visitor's browser poll for its own lead and nobody else's.
export function newReadToken(): string {
  return randomBytes(24).toString("base64url");
}
