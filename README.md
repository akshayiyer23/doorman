# Doorman

**Decide what every demo-form lead sees next, in about a second, on the form you already have.**

> **73% baseline → 90% tuned → 80% on a holdout set · ~1.2s decisions · ~2¢ per lead**
> <sub>Accuracy vs. hand labels on real leads. Speed is submit → decision, measured from the browser's side. Cost assumes $0.025 per Apollo credit; set yours in `icp.yaml`. [How we measured it ↓](#how-we-measured-it)</sub>

Inspired by [Greenware](https://github.com/eliasstravik/greenware) (MIT). Doorman does the scoring itself, so you
don't need Clay. It's a separate codebase written from scratch, borrowing ideas, not code.

<!-- Screenshot or GIF of the demo: add docs/assets/demo.gif and uncomment.
![Doorman routing a demo request](docs/assets/demo.gif) -->

---

## What it does

Someone fills in your "Book a demo" form. Before the page even changes, Doorman:

1. **Enriches** the lead with Apollo: title, seniority, company size, industry, funding. It's cached, so the same
   person is never paid for twice.
2. **Scores** them 0–100 against your ideal customer profile, written as rules in one YAML file, plus a few hard
   rules ("individual contributors are never a great fit").
3. **Routes** them to one of three paths, and replaces your form *in place* with the matching action:

| Path | Visitor sees | Your team gets |
|---|---|---|
| **Great** | Your booking calendar, prefilled with their name and email | A Slack alert with who they are and a one-line "why" written by Claude |
| **Okay** | A thank-you message | 3 follow-up email **drafts** in your database (never sent automatically) |
| **Bad** | A polite redirect to your docs or free trial | Nothing to do |

Every lead, score, path, timing, and cost is logged in your own Supabase. Nothing about the score, the reason, or the
enrichment is ever sent to the browser.

```mermaid
flowchart LR
  F["Your form<br/>data-doorman"] -->|submit| D{{Doorman}}
  D --> E["Enrich<br/>Apollo · cached · daily cap"]
  E --> S["Score<br/>icp.yaml rules + hard caps"]
  S -->|"≥ 70"| G["Great<br/>calendar in place<br/>+ Slack alert"]
  S -->|"40–69"| O["Okay<br/>thank-you<br/>+ 3 follow-up drafts"]
  S -->|"< 40 or personal email"| B["Bad<br/>polite redirect"]
  O -. "weekly CSV" .-> C["Clay table<br/>funding · hiring · new leaders<br/>headcount · data stack"]
  C -. "ranked CSV" .-> R["clay:import → clay:digest<br/>Slack: top 5 okay leads this week"]
```

**The weekly Clay loop (optional, no Clay webhooks needed):** okay leads go out as a CSV to a Clay table that looks for
buying signals. The ranking comes back, and Slack gets the five okay leads most worth a rep's time this week.
[Guide → docs/clay-signals.md](docs/clay-signals.md)

---

## How it compares

| | **Doorman** | Static thank-you page | Form-builder rules | Clay-only routers, e.g. [Greenware](https://github.com/eliasstravik/greenware) | Custom backend |
|---|---|---|---|---|---|
| Free & open source | ✅ MIT | ✅ | Depends on plan | ✅ MIT | You own it |
| Keeps your existing form | ✅ one attribute + script tag | ✅ | ❌ rebuild it in the builder | ✅ | ✅ |
| Works without Clay | ✅ Apollo built in | ✅ | ✅ | ⚠️ built around Clay (any webhook that answers works) | ✅ |
| Built-in ICP scoring | ✅ one YAML file | ❌ | ⚠️ only on what the visitor typed | You build it in Clay | You build it |
| Measured accuracy | ✅ [published](docs/results.md), with a holdout set | ❌ | ❌ | Not published | You'd need an eval |
| Different action per lead | ✅ calendar, message, redirect, reject | ❌ same page for everyone | ✅ | ✅ | ✅ |
| Booking calendar in place | ✅ | ❌ | Varies | ✅ | You build it |
| Slack alert for great fits | ✅ | ❌ | Via integrations | Via Clay | You build it |
| Follow-up drafts | ✅ drafts only, never sent | ❌ | ❌ | Via Clay | You build it |
| Signal re-ranking of okay leads | ✅ weekly Clay CSV loop | ❌ | ❌ | Possible in Clay | You build it |
| Spend limits + enrichment cache | ✅ daily cap, 90-day cache | n/a | n/a | Clay credits (the same author's [Stockpile](https://github.com/eliasstravik/stockpile) adds a cache) | You build it |
| Tally / Typeform | ⚠️ Tally yes, Typeform designed but not built | n/a | ✅ | ✅ both | You build it |

**Where Greenware is the better pick:** you already run enrichment and routing logic in Clay and want it all to stay
there; you need **Typeform** today; or you want provider webhooks verified server-side rather than Doorman's
client-side Tally path.

---

## Route your first form in 20 minutes

**1. Deploy and create the database** (~10 min)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fakshayiyer23%2Fdoorman&env=SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,APOLLO_API_KEY&envDescription=Supabase%20for%20lead%20storage%2C%20Apollo%20for%20enrichment.%20Everything%20else%20is%20optional.&envLink=https%3A%2F%2Fgithub.com%2Fakshayiyer23%2Fdoorman%2Fblob%2Fmain%2F.env.example&project-name=doorman)

Then in Supabase, open **SQL Editor** and run each file in [`supabase/migrations/`](supabase/migrations) in order
(`0001` → `0007`).

| Variable | Needed? | What it's for |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | **Required** | Lead log, enrichment cache, spend limit |
| `APOLLO_API_KEY` | **Required** for enrichment | Without it, every lead falls back to "okay" |
| `ANTHROPIC_API_KEY` | Optional | One-line "why" notes (Claude Haiku). Without it, a template sentence is used |
| `SLACK_WEBHOOK_URL` | Optional | Great-fit alerts and the weekly digest |
| `NEXT_PUBLIC_CAL_LINK` | Optional | Your Cal.com `username/event` for the great-fit calendar |
| `DOORMAN_ALLOWED_ORIGINS` | For other sites | Comma-separated sites allowed to embed Doorman |
| `DOORMAN_SIGNING_SECRET`, `CLAY_WEBHOOK_URL`, `CLAY_WEBHOOK_AUTH` | Real-time Clay mode only | See [docs/clay-setup.md](docs/clay-setup.md) |
| `DOORMAN_EVAL_SECRET` | For the eval | Lets `scripts/eval.ts` mark eval leads |

All variables, with notes: [`.env.example`](.env.example).

**2. Describe your ideal customer** (~5 min)

Edit [`icp.yaml`](icp.yaml): company size bands, target industries, seniority points, funding stages, thresholds, and
what each path shows. Doorman won't load a config whose weights don't add up to 100 or that has a misspelled rule,
and the error names the line to fix. Several forms can each use their own ICP via [`forms.yaml`](forms.yaml).

**3. Connect your form** (~5 min)

```html
<form data-doorman="pricing-page">
  <input name="work_email" type="email">  <!-- common names are recognized automatically -->
  <input name="company">
  ...your existing fields...
</form>
<script src="https://YOUR-DOORMAN.vercel.app/embed.js" async></script>
```

Odd field names? Map them on the form, e.g. `data-doorman-map-company="org"`, or put `data-doorman-field="email"` on
an input. Want your own UI? Add `data-doorman-ui="none"` and listen for `doorman:decided`. A complete unstyled example
is in [`examples/plain-html/`](examples/plain-html). For Tally, see [docs/form-providers.md](docs/form-providers.md).

To try it without spending credits, use the built-in sample leads (`maya@`, `theo@`, `rosa@samples.tallyline.example`
for great, okay, and bad) or the "Try a sample lead" buttons on the demo page.

---

## How we measured it

Full numbers and method: **[docs/results.md](docs/results.md)**.

- **Labels first.** 30 real leads were labeled *great / okay / bad* by hand from a written ICP description, before
  Doorman saw them. Doorman then ran each one through a deployed preview, like a real visitor.
- **Baseline (73%, 22/30)** was the first, untouched run. Every miss was one step too generous: an okay lead promoted
  to great, or a bad lead kept at okay.
- **Tuned (90%, 27/30)** came from three general rules (a company-size cap, a software-industry gate, a local-business
  rule), with no per-lead exceptions. This number is optimistic, because it was tuned on the same 30 leads.
- **Holdout (80%, 12/15)** used 15 new leads, labeled independently and run once with the rules frozen. **That's the
  number to trust.**
- **Speed and cost** are from cold runs (real Apollo lookups, nothing cached): p50 1.2s, p95 2.0s, 0.87 Apollo credits
  plus about $0.00006 of Claude per lead.
- **Limitations:** small samples (one lead is 3–7 points), one person labeled them, and Apollo sometimes describes a
  company wrong, which no rule can fix (see below). Per-lead details stay in a gitignored folder, because the leads are
  real people.

---

## FAQ

**Do I have to replace my form?**
No. Add `data-doorman` to the form you have and include one script tag. Your fields, styling, and validation stay;
Doorman swaps in the result after submit.

**Do I need Clay?**
No. Doorman enriches with Apollo and scores leads itself. Clay is optional in two ways: a weekly CSV re-rank of okay
leads that works on any Clay plan, and a real-time mode that needs a Clay plan with the Webhook source and HTTP API
column.

**What does it cost per lead?**
About 2¢ in our eval: at most 1 Apollo credit (0.87 on average) at whatever your credit costs, plus about $0.00006 of
Claude Haiku for the one-line note on great and okay leads. Personal emails, repeat visitors (cached for 90 days), and
demo sample leads cost nothing. A daily limit (20 lookups by default) caps the worst case.

**Does it store leads?**
Yes, in **your** Supabase project: what the visitor typed, the enrichment (cached by email), score, path, timings,
cost, and the follow-up drafts. There's no Doorman cloud: it runs on your Vercel and your Supabase. The only outside
calls are the enrichment lookup, the optional Claude note, and your Slack.

**Is it safe to put on a public site?**
That's the design goal:
- The browser only receives the action to show. Scores, reasons, and enrichment for real emails never leave the server.
- The daily spend limit and the cache bound what a bot can cost you, and a honeypot field drops obvious bots.
- Only sites you list can call the API.
- Sample leads never touch Apollo or Slack.
- Everything a visitor types is escaped before it reaches Slack.
- Real-time Clay callbacks are signed, expiring, and single-use.

---

## Limitations and v2

- **Apollo label errors.** Apollo sometimes describes a company wrong (wrong industry, odd headcount). In the eval, one
  lead looked like a perfect account in Apollo's data but wasn't. **v2:** a cheap Claude Haiku check that classifies
  the company's industry from its website and overrides Apollo when they disagree.
- **Typeform** is designed but not built (it needs a webhook flow; see [docs/form-providers.md](docs/form-providers.md)).
  **Tally** support is built and unit-tested, but not yet tested against a live Tally form.
- **Real-time Clay mode** needs a Clay plan with the Webhook source and HTTP API column. It's built and tested against
  a local stand-in (`scripts/fake-clay.ts`), but not yet against a real Clay table.
- **One industry rule cost great leads.** "Only software companies can be great" blocked two real data buyers at
  non-software companies across the two eval sets. That's recorded, not tuned away, because fixing it honestly needs a
  fresh holdout set.

---

## Docs

[Results](docs/results.md) · [Weekly Clay re-rank](docs/clay-signals.md) · [Real-time Clay mode](docs/clay-setup.md) ·
[Tally & Typeform](docs/form-providers.md) · [Build log: what broke and how it was fixed](docs/build-log.md)

---

Built by **Akshay Iyer** · [LinkedIn](https://www.linkedin.com/in/akshay-iyer-ab64ba259/) · [MIT License](LICENSE)
