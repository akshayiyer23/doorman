import { after, type NextRequest } from "next/server";
import { loadConfig } from "@/lib/config";
import { writeCache } from "@/lib/enrich/cache";
import { normalizeClayResult } from "@/lib/enrich/clay";
import { claimCallback, finishInputFor, loadLead } from "@/lib/leads";
import { finishLead } from "@/lib/pipeline";
import { verifyCallback } from "@/lib/sign";

// Clay's last column (HTTP API) POSTs the enriched row here. The URL is:
//   signed   - only Doorman could have made it (HMAC of lead id + expiry)
//   expiring - useless 10 minutes after the lead was submitted
//   single use - the first call marks it used; replays get 409
export async function POST(req: NextRequest, ctx: RouteContext<"/api/clay/callback/[id]">) {
  const { id } = await ctx.params;
  const check = verifyCallback(id, req.nextUrl.searchParams.get("exp"), req.nextUrl.searchParams.get("sig"));
  if (check !== "ok") return Response.json({ error: check }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  try {
    const stored = await claimCallback(id);
    if (!stored) {
      // Either the lead doesn't exist or this URL was already used.
      const exists = Boolean(await loadLead(id));
      return Response.json({ error: exists ? "already_used" : "not_found" }, { status: exists ? 409 : 404 });
    }

    let data;
    try {
      data = normalizeClayResult(body);
    } catch {
      return Response.json({ error: "invalid_fields" }, { status: 400 });
    }

    // Cache even late results: the next time this person submits, it's instant and free.
    await writeCache(stored.lead.email, "clay", body, data);

    if (stored.status !== "pending") {
      return Response.json({ status: "late", cached: true, note: "lead was already decided (timeout); data cached for next time" });
    }

    const config = loadConfig(stored.lead.form_id);
    const ms = Date.now() - stored.createdAtMs;
    const finished = await finishLead({
      ...finishInputFor(stored, req.nextUrl.origin, config),
      enrichment: data
        ? { ok: true, source: "clay", data, credits: stored.creditsUsed, ms }
        : { ok: false, fallbackReason: "clay_no_match", credits: stored.creditsUsed, ms },
    });
    if (!finished) return Response.json({ status: "late", cached: true });

    after(finished.runActions);
    return Response.json({ status: "decided", path: finished.action.path });
  } catch (err) {
    console.error("[doorman] Clay callback failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "callback_failed" }, { status: 500 });
  }
}
