import { after, type NextRequest } from "next/server";
import { loadConfig } from "@/lib/config";
import { corsHeaders, isAllowedOrigin } from "@/lib/cors";
import { isPersonalEmail } from "@/lib/email";
import { finishInputFor, loadLead } from "@/lib/leads";
import { finishLead } from "@/lib/pipeline";
import { buildAction } from "@/lib/result";
import { safeEqual } from "@/lib/sign";
import { sweepStalePending } from "@/lib/sweep";

export async function OPTIONS(req: NextRequest) {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

// The embed polls this every second while a Clay-mode lead is pending.
// It's also where the 15s Clay timeout happens: no cron job needed, the next
// poll after the deadline decides the lead as "okay fit".
export async function GET(req: NextRequest, ctx: RouteContext<"/api/lead/[id]">) {
  const headers = { ...corsHeaders(req), "Cache-Control": "no-store" };
  if (!isAllowedOrigin(req)) return Response.json({ error: "origin_not_allowed" }, { status: 403, headers });

  const { id } = await ctx.params;
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const notFound = () => Response.json({ error: "not_found" }, { status: 404, headers });
  after(() => sweepStalePending(req.nextUrl.origin).catch(() => 0));

  try {
    let stored = await loadLead(id);
    // Same answer for "no such lead" and "wrong token", so ids can't be probed.
    if (!stored?.readToken || !safeEqual(token, stored.readToken)) return notFound();

    const config = loadConfig(stored.lead.form_id);
    const origin = req.nextUrl.origin;

    if (stored.status === "pending" && Date.now() - stored.createdAtMs > config.limits.clay_timeout_ms) {
      const finished = await finishLead({
        ...finishInputFor(stored, origin, config),
        enrichment: { ok: false, fallbackReason: "clay_timeout", credits: stored.creditsUsed, ms: Date.now() - stored.createdAtMs },
      });
      if (finished) {
        after(finished.runActions);
        return Response.json({ status: "decided", action: finished.action }, { headers });
      }
      stored = await loadLead(id); // Clay's callback won the race; show its decision
      if (!stored) return notFound();
    }

    if (stored.status !== "decided" || !stored.path) {
      return Response.json({ status: "pending", retryAfterMs: 1000 }, { headers });
    }
    const action = buildAction(
      stored.path,
      {
        personalEmail: isPersonalEmail(stored.lead.email, config.personal_email_domains),
        origin,
        envCalLink: process.env.NEXT_PUBLIC_CAL_LINK,
      },
      config.actions,
    );
    return Response.json({ status: "decided", action }, { headers });
  } catch (err) {
    console.error("[doorman] lead status check failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "status_failed" }, { status: 500, headers });
  }
}
