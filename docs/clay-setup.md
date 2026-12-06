# Clay mode setup

In Clay mode, Doorman hands enrichment to **your Clay table** instead of calling Apollo itself. Scoring,
routing, Slack, and follow-up drafts work exactly as in Apollo mode, because Clay's results are turned into the
same data shape before scoring.

```
visitor submits ──► Doorman saves lead as "pending" ──► POST row to your Clay table's webhook
                                                              │
browser checks back every 1s                    Clay enriches the row (your enrichment columns)
          │                                                   │
          ▼                                                   ▼
 decided? show the screen ◄── Doorman scores + routes ◄── last column: HTTP API POST to {{callback_url}}

 No callback within 15s?  The next check decides the lead as "okay fit" (nothing is lost).
 Clay answers late?        The data is still cached, so this person is instant and free next time.
```

The callback URL Doorman gives Clay is:

- **signed** with `DOORMAN_SIGNING_SECRET`: a URL for another lead, or with a changed expiry, is rejected (401)
- **expiring**: it stops working 10 minutes after the lead submitted
- **single use**: the first call is accepted; any replay gets `409 already_used`

You don't need Clay to try this. `npx tsx scripts/fake-clay.ts` runs a stand-in table locally (see the top of
that file).

---

## Before you start

> **Clay plan required.** Clay mode needs a Clay plan that includes both the **Webhook** source (to receive
> leads) and the **HTTP API** column (to call Doorman back). Not every plan has them; Clay's free trial does.
> Without them, keep `enrichment: apollo` in `icp.yaml`. Everything else in Doorman works the same, and you
> can still exercise Clay mode end to end for free with `npx tsx scripts/fake-clay.ts`.

- A Clay plan that includes **webhook sources** and the **HTTP API** column (see the note above).
- Doorman deployed somewhere **Clay can reach**. `localhost` won't work. This guide uses a Vercel preview
  deployment (see [Part 2](#part-2-vercel-preview-deployment)).
- Migration `supabase/migrations/0006_clay.sql` run in Supabase.

## Part 1: Build the Clay table

### Step 1. Create the table with a webhook source

1. In Clay, create a new **workbook** → **table**.
2. Choose **Import / Add source → Webhook** ("Pull in data from a webhook").
3. Copy the **webhook URL**. This is `CLAY_WEBHOOK_URL`.
4. If Clay offers an **auth token** for the webhook, set one and copy it. This is `CLAY_WEBHOOK_AUTH`. Doorman
   sends it in the `x-clay-webhook-auth` header. Leave `CLAY_WEBHOOK_AUTH` empty if you skip this.

### Step 2. Send one test row so Clay creates the columns

Clay creates columns from the first webhook it receives. Once the Vercel preview is up (Part 2), submit the
Tallyline form there once with a **work email**. Doorman sends this JSON to the webhook:

| Column | Example | Notes |
|---|---|---|
| `lead_id` | `3f1c2a9e-…` | Doorman's id for the lead |
| `callback_url` | `https://…/api/clay/callback/3f1c…?exp=…&sig=…` | Where the last column posts the result. Never edit it. |
| `name` | `Ada Example` | |
| `email` | `ada@acme.com` | Use this for person enrichment |
| `domain` | `acme.com` | The email's domain; use this for company enrichment |
| `company` | `Acme` | As typed by the visitor |
| `role` | `Head of Data` | As typed; may be empty |
| `team_size` | `51-200` | As typed; may be empty |
| `need` | `Our dashboards disagree…` | As typed; may be empty |

The form will show "okay fit" after 15 seconds, because Clay can't call back yet. That's expected.

### Step 3. Add enrichment columns

Add whichever Clay enrichments you like. Doorman only cares about the **values** you send back in Step 4. A
typical setup:

1. **Enrich person** from `email` (or a waterfall of providers). You want: job **title**, **seniority**.
2. **Enrich company** from `domain`. You want: company **name**, **employee count**, **industry**,
   **keywords/tags**, **latest funding stage**.

Run them on the test row and check the values look right.

> **Cost check:** note how many credits one row used across your enrichment columns. Put that number in
> `icp.yaml → pricing.clay_credits_per_lead`, and your price per credit in `pricing.clay_credit_usd`. The eval
> uses these to report cost per lead.

### Step 4. Add the HTTP API column that calls Doorman back

1. Add column → **HTTP API**.
2. **Method:** `POST`
3. **Endpoint / URL:** insert the `callback_url` column as a reference (type `/` and pick it). Insert it as the
   whole URL, nothing added before or after.
4. **Headers:** `Content-Type: application/json`
5. **Body:** JSON with exactly these keys. Replace each `{{…}}` with a reference to your enrichment column (type
   `/` inside the quotes and pick the column):

   ```json
   {
     "title": "{{Job Title}}",
     "seniority": "{{Seniority}}",
     "company_name": "{{Company Name}}",
     "company_domain": "{{Company Domain}}",
     "employees": "{{Employee Count}}",
     "industry": "{{Industry}}",
     "keywords": "{{Keywords}}",
     "funding_stage": "{{Latest Funding Stage}}"
   }
   ```

   Doorman is forgiving about the values:
   - All keys are optional. Empty, `null`, and `N/A` count as "no data".
   - `employees` can be `1200`, `1,200`, or a range like `51-200`.
   - `seniority` can be Clay-style (`VP`, `C-Level`, `Vice President`, `Director`, `Entry`…). If it's
     missing, Doorman guesses it from `title`.
   - `keywords` is a comma-separated list.
6. **Run settings:** make it run **automatically**, and only **after** the enrichment columns finish. If your
   Clay plan has "Only run if", require `callback_url` to be non-empty.
7. Run it on the test row. The column's response should be one of these:

| Response | Meaning |
|---|---|
| `200 {"status":"decided","path":"great"}` | Worked. The lead is scored and routed. |
| `200 {"status":"late","cached":true}` | Worked, but after the 15s fallback (the test row in Step 2 will show this). The data is cached for next time. |
| `409 {"error":"already_used"}` | This row already called back once. Each callback URL is single use. |
| `401 {"error":"bad_signature"}` | The URL was edited or belongs to another lead. Use the `callback_url` column as-is. |
| `401 {"error":"expired"}` | More than 10 minutes passed since the lead submitted. |
| `400 {"error":"invalid_json"}` | The body isn't valid JSON. Check the quotes around each `{{…}}`. |
| A Vercel login page / `401` HTML | Vercel's preview protection blocked Clay. See Part 2, step 4. |

### Step 5. Turn on auto-run for new rows

Make sure the table (and every column, including HTTP API) runs automatically on new rows. Otherwise new leads
just sit in Clay and every one of them falls back to "okay fit" after 15 seconds.

---

## Part 2: Vercel preview deployment

Clay needs a public HTTPS URL to call back. A Vercel preview deployment gives you one.

No global install needed: `npx vercel@latest <command>` runs the current CLI.

1. **Log in:** `npx vercel@latest login`.
2. **Link the project:** in the `doorman` folder, run `npx vercel@latest link` and create a new project.
3. **Add environment variables** for the **Preview** environment. Pipe each value in so it never shows up in
   your shell history: `printf %s "$VALUE" | npx vercel@latest env add NAME --environment preview --sensitive`.
   Or use **Project → Settings → Environment Variables**:

   | Variable | Value |
   |---|---|
   | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | same as `.env.local` |
   | `APOLLO_API_KEY`, `ANTHROPIC_API_KEY` | same as `.env.local` |
   | `SLACK_WEBHOOK_URL`, `NEXT_PUBLIC_CAL_LINK` | same as `.env.local` |
   | `DOORMAN_SIGNING_SECRET` | same as `.env.local` |
   | `CLAY_WEBHOOK_URL`, `CLAY_WEBHOOK_AUTH` | from Part 1, Step 1 |
   | `DOORMAN_EVAL_SECRET` | any long random string (`openssl rand -hex 32`); used in Stage 6 |

   **Don't set `DOORMAN_PUBLIC_URL` on Vercel.** When it's unset, Doorman builds callback URLs from the
   deployment's own address, which is what you want. (`.env.local` sets it to `localhost`, which Clay can't reach.)

4. **Let Clay through preview protection.** Vercel puts preview deployments behind a login wall, and Clay can't
   log in. Go to **Project → Settings → Deployment Protection → Protection Bypass for Automation** and
   **create a secret**. Vercel exposes it to the app as `VERCEL_AUTOMATION_BYPASS_SECRET`, and Doorman adds it
   to each callback URL automatically. Nothing changes in Clay.
   - Anyone with access to your Clay table can see this secret inside `callback_url`. It only gets past Vercel's
     login wall. Doorman's own signature still protects the callback.
   - Prefer not to? Use the production deployment for Clay instead. Vercel's default "Standard Protection" only
     protects previews.
5. **Switch to Clay mode** for this deployment: set `enrichment: clay` in `icp.yaml`.
6. **Deploy:** `npx vercel@latest deploy --environment preview`. **Pass `--environment preview` explicitly.** On a
   new project with no Git connection, a plain `vercel deploy` can create a *production* deployment, which has
   none of the Preview variables. Open the URL it prints; you'll pass Vercel's login because you're signed in.
   The repo's `.vercelignore` keeps `.env.local` and `data/` out of the upload.
7. Do Part 1, Step 2 (send the test row) using this URL.

## Troubleshooting

- **Every Clay lead ends up "okay fit" with `fallback_reason = clay_timeout`:** Clay is slower than 15 seconds,
  or the HTTP API column isn't running. Check the column's response in Clay. If Clay is just slow, raise
  `limits.clay_timeout_ms` in `icp.yaml`, but the visitor waits that long.
- **`fallback_reason = clay_error`:** Doorman couldn't reach the webhook. Check `CLAY_WEBHOOK_URL` and
  `CLAY_WEBHOOK_AUTH` in Vercel, then redeploy. Env changes need a new deployment.
- **`fallback_reason = spend_limit`:** today's `limits.max_enrichments_per_day` was reached.
- **A lead stuck in `pending`:** it's finished as "okay fit" the next time anyone submits a form or a browser
  checks a lead's status.
