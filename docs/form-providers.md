# Form providers: Tally and Typeform

Doorman's embed works with any HTML form on your own site (`<form data-doorman>`). Hosted form builders are
different: the form lives in an iframe on the provider's domain, so Doorman can't read its fields directly. This doc
covers the two most requested providers: what each one exposes, the design, and the status.

| | Tally | Typeform |
|---|---|---|
| Status | **Built** (v1, client-side) | **Designed, not built** (v2) |
| How the page learns the answers | `Tally.FormSubmitted` browser event, with the answers | Only a `responseId`; answers come via webhook or API |
| Extra server work | None | Webhook endpoint, signature check, correlation ID, polling |
| Estimate | ~1.5 h (done) | ~5–7 h |

Sources: [Tally widget events](https://developers.tally.so/widgets/events.md), [Tally webhooks](https://tally.so/help/webhooks),
[Tally hidden fields](https://tally.so/help/hidden-fields), [Typeform embed callbacks](https://www.typeform.com/developers/embed/callbacks/),
[Typeform webhook security](https://www.typeform.com/developers/webhooks/secure-your-webhooks/),
[Typeform hidden fields](https://www.typeform.com/developers/embed/hidden-fields/). Read December 2026.

## Tally (built)

**What Tally gives us.** When a visitor submits an embedded or popup Tally form, Tally sends the parent page a
`postMessage` whose data contains `Tally.FormSubmitted` and a payload with every answer:
`fields: [{ id, title, type, answer: { value, raw } }]`. So the host page already has the answers in the browser,
just like a normal form.

**Design.** Client-side only, reusing the exact path a normal form takes:

1. Wrap the Tally embed: `<div data-doorman-tally="pricing-page"> <iframe src="https://tally.so/embed/..."></iframe> </div>`.
2. embed.js listens for `message` events. It accepts only `https://tally.so` (or a `*.tally.so` subdomain) as the
   origin, and only from the iframe inside a `data-doorman-tally` wrapper (it compares `event.source` to that iframe's
   window), so another iframe on the page can't impersonate it.
3. Answers are matched to Doorman fields **by question title**, using the same common-name list as HTML forms
   ("Work email", "Company", "First name" + "Last name", ...). Override with map attributes on the wrapper, using
   the question title as the value: `data-doorman-map-team-size="How big is your team?"`.
4. The lead goes to `/api/submit` with the wrapper's form id, and the wrapper is replaced in place with the result
   action. The same `doorman:pending` / `doorman:decided` / `doorman:error` events fire on the wrapper, and
   `data-doorman-ui="none"` gives headless mode.

**Why not webhooks?** Tally webhooks are free and signed (`Tally-Signature`, HMAC-SHA256, base64), but the browser
would then need to learn the result some other way: a correlation id passed as a hidden field, then polling.
The browser event already carries the answers, so the client-side path is simpler, faster, and has no shared secret.

**Tradeoff.** Like any client-side form, a determined person could post fake answers straight to `/api/submit`.
That's no different from Doorman's normal forms, and it's covered by the same protections: per-day spend limit,
cache, honeypot, CORS allow-list. If you need server-verified Tally submissions, the webhook path below (built for
Typeform) would work for Tally too.

**Tested:** the answer mapping (by title, explicit title mapping, first + last name, multi-choice answers) has unit
tests against Tally's documented payload shape. **Not yet tested against a live Tally form**: do that once with a free
Tally account before relying on it (see "What to check" below).

**What to check with a real Tally form**
1. Create a free Tally form with questions titled e.g. "Name", "Work email", "Company", "Role", "Team size".
2. Embed it on a test page inside `<div data-doorman-tally="tally-test">`, with Doorman's `embed.js` script tag.
3. Submit using a sample lead email (`theo@samples.tallyline.example`, which costs 0 enrichment credits). The wrapper
   should switch to the "okay" message, and the lead should show in Supabase with `form_id = tally-test`.

## Typeform (v2, designed)

**What Typeform gives us.** The embed SDK's `onSubmit` callback passes `{ formId, responseId }`, not the answers.
Answers arrive by webhook (signed: header `Typeform-Signature` = `sha256=` + base64 HMAC-SHA256 of the raw body) or
from the Responses API with a personal access token. Hidden fields can be set from the embed
(`hidden: { doorman_session: "..." }` or `data-tf-hidden`). Typeform's docs don't say whether hidden fields are
echoed in the webhook payload. That needs checking against a real webhook before building.

**Design.**

1. embed.js creates a random `doorman_session` id and passes it to the Typeform embed as a hidden field.
2. New route `POST /api/ingest/typeform`: verify `Typeform-Signature` against `TYPEFORM_WEBHOOK_SECRET` over the
   **raw** body, read `form_response.hidden.doorman_session`, map answers to Doorman fields by question ref
   (configurable per form in `forms.yaml`), then run the normal pipeline with a `read_token` derived from the session.
3. On `onSubmit`, embed.js polls `/api/lead/by-session/<session>` (same polling and timeout logic as Clay mode) until
   the decision arrives, then renders the action in place of the Typeform embed.
4. Idempotency: Typeform retries failed webhooks, so the session id is unique in the database.

**Estimate: ~5–7 hours.** Webhook route + signature check (1.5 h), answer mapping config (1 h), session polling
endpoint (1 h), embed.js changes (1 h), tests with recorded payloads (1–2 h), plus checking the hidden-field echo on a
real Typeform webhook.

**Alternative with no webhook:** on `onSubmit`, call the Responses API with the `responseId`. That needs a Typeform
token on the server and adds API latency, but avoids the hidden-field question.
