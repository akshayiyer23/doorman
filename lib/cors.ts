import type { NextRequest } from "next/server";

// Sites allowed to submit forms to Doorman: this app itself, DOORMAN_PUBLIC_URL,
// and anything listed in DOORMAN_ALLOWED_ORIGINS.
function allowedOrigins(req: NextRequest): Set<string> {
  const list = [req.nextUrl.origin, process.env.DOORMAN_PUBLIC_URL, ...(process.env.DOORMAN_ALLOWED_ORIGINS ?? "").split(",")];
  return new Set(list.map((o) => o?.trim().replace(/\/$/, "")).filter((o): o is string => Boolean(o)));
}

// Requests without an Origin header come from scripts (curl, the eval), not
// browsers. CORS only protects browsers, so those are let through.
export function isAllowedOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  return !origin || allowedOrigins(req).has(origin);
}

export function corsHeaders(req: NextRequest): HeadersInit {
  const origin = req.headers.get("origin");
  if (!origin || !allowedOrigins(req).has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
