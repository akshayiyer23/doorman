# Weekly Clay signal re-rank

Doorman routes every lead in real time. "Okay" leads don't get a calendar, and some of them are better than their
score says: a company that just raised, is hiring a data team, or brought in a new head of analytics. Once a week,
send those okay leads through a Clay table that looks for buying signals, then bring the ranking back so sales
works the best five first.

The loop moves CSV files in and out of Clay, so it needs no Clay webhooks and works on plans without the Webhook source
or HTTP API column.

```
npm run clay:export ──► okay-leads-YYYY-MM-DD.csv ──► Clay table (signals + score) ──► ranked.csv
                                                                                          │
Slack: "Top 5 okay leads to work this week" ◄── npm run clay:digest ◄── npm run clay:import
```

Clay details below are from [Clay University](https://university.clay.com/) (read December 2026). Clay changes
its menus, so where the docs didn't confirm an exact name, this guide says "check in your workspace".

---

## The weekly routine

```bash
npm run clay:export -- --days 7          # 1. writes data/exports/okay-leads-YYYY-MM-DD.csv
#                                          2. import it into your Clay table, let it run, export ranked.csv
npm run clay:import -- ~/Downloads/ranked.csv --dry-run   # 3a. check the matches first
npm run clay:import -- ~/Downloads/ranked.csv             # 3b. save the scores
npm run clay:digest -- --dry-run          # 4a. preview the Slack message
npm run clay:digest                       # 4b. post it
```

- `--include-eval` on export keeps eval leads (left out by default). Demo-page sample leads are never exported.
- Export skips reserved test domains (`*.example`, `example.com`, `*.test`, `*.invalid`) so fake rows never reach a
  paid Clay table. `--include-test-domains` keeps them.
- Export keeps one row per work email, the most recent decision, and prints how many duplicates it removed.
- `DOORMAN_SLACK_MUTE=1 npm run clay:digest` runs everything but doesn't post.
- One-time setup: run `supabase/migrations/0007_signals.sql` in the Supabase SQL editor.

The export has one row per person: `first_name, last_name, work_email, company, domain, title, doorman_score,
decided_at`. It's in the gitignored `data/` folder because it's real people.

---

## Build the Clay table (one time, ~30 minutes)

### Step 1. Import the CSV

1. In Clay, from your workspace home, click **+ Create new** and search for **CSV**.
2. Upload `okay-leads-YYYY-MM-DD.csv`.
3. Choose **Save and don't run** for now, so nothing spends credits before you've tested.

Next week, open the same table, then **Tools → Import**, and choose **Replace current table** to load the new week's
leads into the same columns.

> **Cost safety, before any enrichment column:** Turn **Auto-run** off (table toolbar, and per column under
> **Run settings**). The enrichment panel shows the Data Credit cost next to each enrichment before you add it.
> Write those numbers down. You'll need the per-row total for `pricing` in icp.yaml later.

### Step 2. Make a 5-row test view

Create a filtered view that shows only 5 rows (for example, filter `doorman_score` ≥ some value until exactly 5
remain). Clay only enriches the rows a filtered view shows, so you can try every column below on 5 leads first.
Clay also offers testing a new column on 10 rows; 5 via a view is cheaper.

### Step 3. Add the five signal columns

Each signal ends in a column with a simple value the score formula can read. Every column here except the formulas
uses Clay credits. The enrichment panel shows the exact cost, which varies by data provider.

**(1) Funding raised in the last 12 months** · costs credits
- Add a company enrichment that returns funding rounds, keyed on `domain`. Clay's docs list funding data from
  integrations such as **CB Insights** ("funding history"), **PitchBook**, and **Enrich CRM**. Pick one your plan
  includes, and check in your workspace for the exact action name.
- Map out the latest funding date (and amount, if offered) as its own column, e.g. `Latest Funding Date`.

**(2) Open job postings for data/analytics roles** · costs credits
- Clay's docs list job-opening data from integrations such as **TheirStack** ("current job openings") and
  **PredictLeads** (open jobs), plus a built-in **Job postings** signal. Use one keyed on `domain`.
- Filter for titles containing data, analytics, BI, analytics engineer, or data engineer, and output a count as
  `Data Job Openings`.

**(3) New data/analytics leader hired in the last 6 months** · costs credits
- Clay's built-in **Signals** include **New hires** (last three months) and **Job change**. Check in your
  workspace whether your plan can add a signal as a table column; if it can, look for new hires at the company
  with titles like Head/Director/VP of Data or Analytics.
- If it can't, or you need the full 6 months, use **Find People** at the company filtered by title (data/analytics
  leadership) and by current role duration under 6 months, and output `New Data Leader` = yes/no.

**(4) 6-month headcount growth** · costs credits
- Clay's docs didn't name a headcount-growth field. Many company enrichments include headcount over time, so check in
  your workspace for one that outputs 6-month growth as a percentage, keyed on `domain`, and map it to
  `Headcount Growth 6m %`.
- If no provider has it, skip it, give its 15 points to signal (2), and change the formula below to match.

**(5) Data team or modern data stack (Claygent)** · costs credits (AI)
- Add a **Claygent** column (Clay's AI web researcher). Prompt:

  > For the company at {{domain}}: does this company have a data team or a modern data stack (for example a data
  > warehouse like Snowflake, BigQuery, Databricks or Redshift; dbt; a BI tool; or job posts or team pages for data
  > roles)? Answer exactly one word: yes, no, or unknown. Then give the single best source URL.

- If the Claygent setup lets you define outputs, make two: `Data Stack` (yes/no/unknown) and `Data Stack Source` (URL).
  The docs don't confirm separate structured outputs, so check in your workspace. If you get one text answer, add
  a formula column `Data Stack` that takes its first word.
- Claygent's builder lets you test up to 10 inputs for free. Do that before running it on the table.

### Step 4. The signal score formula (Clay lists formulas among features that don't use an action)

Clay formulas are JavaScript. Type `/` to insert a column reference (it appears as `{{Column Name}}`).

**Weights (they add up to 100):**

| Signal | Points | Why |
|---|---|---|
| Raised money in the last 12 months | 25 | New budget, and new pressure to report numbers to investors |
| Hiring for data/analytics | 25 | They're building the team that would buy |
| New data/analytics leader in the last 6 months | 20 | New leaders re-pick their tools in the first months |
| Headcount growth over 6 months | 15 (scaled) | Growth means more teams and more conflicting dashboards |
| Has a data team or modern data stack | 15 | Ready to adopt a metrics layer |

Add a formula column named **`signal_score`**:

```javascript
(() => {
  const days = (d) => (d ? (Date.now() - new Date(d).getTime()) / 86400000 : Infinity);
  const growth = parseFloat({{Headcount Growth 6m %}}) || 0;
  let s = 0;
  if (days({{Latest Funding Date}}) <= 365) s += 25;
  if ((parseInt({{Data Job Openings}}) || 0) > 0) s += 25;
  if (String({{New Data Leader}}).toLowerCase() === "yes") s += 20;
  s += growth >= 20 ? 15 : growth >= 10 ? 10 : growth > 0 ? 5 : 0;
  if (String({{Data Stack}}).toLowerCase().startsWith("yes")) s += 15;
  return s;
})()
```

Add a formula column named **`signal_reasons`** (this is what shows in Slack):

```javascript
[
  ({{Latest Funding Date}} && (Date.now() - new Date({{Latest Funding Date}}).getTime()) / 86400000 <= 365) ? "raised in the last 12 months" : null,
  (parseInt({{Data Job Openings}}) || 0) > 0 ? `${parseInt({{Data Job Openings}})} open data/analytics roles` : null,
  String({{New Data Leader}}).toLowerCase() === "yes" ? "new data/analytics leader" : null,
  (parseFloat({{Headcount Growth 6m %}}) || 0) > 0 ? `headcount +${parseFloat({{Headcount Growth 6m %}})}% in 6 months` : null,
  String({{Data Stack}}).toLowerCase().startsWith("yes") ? "has a data team or modern data stack" : null,
].filter(Boolean).join("; ")
```

If the editor rejects a line, paste the description of the rule into Clay's **AI formula generator** and click
**Generate**. Then check its output on your 5 test rows by hand.

### Step 5. Test on 5 rows, then run everything

1. In the 5-row view, run each column in order: (1) → (5), then the two formulas.
2. Check by hand: are the funding dates and job counts right for those companies? Does the score add up?
3. Note the total credits used for 5 rows. Divide by 5 to get credits per lead, and put that in
   `icp.yaml → pricing.clay_credits_per_lead`.
4. Then switch back to the full view and run the columns on all rows.

### Step 6. Sort and export

1. Sort the table by `signal_score`, descending.
2. Download the table as CSV. Clay's docs say a CSV export doesn't use credits. Check in your workspace for the
   exact menu (usually under the table's export/download options).
3. The file must contain `work_email` and `signal_score`; `signal_reasons` is optional but recommended. The import ignores other
   columns, and header case and spaces don't matter ("Work Email" works).
4. Run `npm run clay:import -- path/to/ranked.csv --dry-run`, check the matches, then run it again without
   `--dry-run`.

## What the import does

- Matches rows to okay leads by email (case-insensitive). If a person submitted twice, both rows get the score.
- Lists, by CSV line, every row whose email isn't an okay lead in Doorman.
- Lists and skips any score that isn't a number from 0 to 100.
- Keeps the higher score when the CSV lists an email twice.
- Writes `signal_score`, `signal_reasons`, and `signal_updated_at`. The digest only uses scores from the last 8 days,
  so last month's ranking never shows up as this week's.
