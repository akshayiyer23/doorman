/**
 * A stand-in for a Clay table, so you can test Clay mode without Clay credits.
 * It receives Doorman's webhook, waits, then POSTs made-up enrichment to the
 * signed callback URL, exactly like the HTTP API column in docs/clay-setup.md.
 *
 *   npx tsx scripts/fake-clay.ts            # listens on http://localhost:8788/webhook
 *   CLAY_WEBHOOK_URL=http://localhost:8788/webhook   (in the Doorman server's env)
 *
 * The lead's email picks the scenario:
 *   anything@...         great-fit data after 2s
 *   slow@...             answers after 18s (Doorman should time out at 15s, then cache the late data)
 *   nomatch@...          answers with empty columns (Clay found nothing)
 *   replay@...           answers, then sends the same callback again (should get 409)
 *   ic@...               an individual contributor at a great company (capped at okay)
 */
import { createServer } from "node:http";

const PORT = Number(process.env.PORT ?? 8788);
const AUTH = process.env.CLAY_WEBHOOK_AUTH;

const GREAT = {
  title: "VP of Data",
  seniority: "VP",
  company_name: "Acme Example",
  company_domain: "acme-example.com",
  employees: "180",
  industry: "Computer Software",
  keywords: "analytics, saas, b2b",
  funding_stage: "Series A",
};

function scenario(email: string) {
  const who = email.split("@")[0];
  if (who === "slow") return { delayMs: 18_000, body: GREAT, replay: false };
  if (who === "nomatch") return { delayMs: 1_500, body: Object.fromEntries(Object.keys(GREAT).map((k) => [k, ""])), replay: false };
  if (who === "replay") return { delayMs: 1_500, body: GREAT, replay: true };
  if (who === "ic") return { delayMs: 1_500, body: { ...GREAT, title: "Data Analyst", seniority: "Entry" }, replay: false };
  return { delayMs: 2_000, body: GREAT, replay: false };
}

async function callBack(url: string, body: object, label: string) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  console.log(`  ${label}: HTTP ${res.status} ${await res.text()}`);
}

createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/webhook") return res.writeHead(404).end();
  if (AUTH && req.headers["x-clay-webhook-auth"] !== AUTH) {
    console.log("rejected webhook: wrong x-clay-webhook-auth");
    return res.writeHead(401).end();
  }
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    const row = JSON.parse(raw);
    const { delayMs, body, replay } = scenario(row.email);
    console.log(`row for ${row.email} (lead ${row.lead_id}); calling back in ${delayMs}ms`);
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ ok: true }));
    setTimeout(async () => {
      await callBack(row.callback_url, body, "callback");
      if (replay) await callBack(row.callback_url, body, "replay");
    }, delayMs);
  });
}).listen(PORT, () => console.log(`fake Clay listening on http://localhost:${PORT}/webhook`));
