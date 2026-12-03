# LeadPilot

AI inbound lead triage. A batch of raw, messy inbound leads runs through a four-stage pipeline — **enrich → score → route → draft** — producing scored, routed, ready-to-send outreach with its own quality audit attached. The Clay/HubSpot/Zapier GTM workflow pattern, rebuilt as one app.

## Architecture

```
                       ┌─────────────────────── Next.js API route ───────────────────────┐
 Lead (raw fields)     │                                                                 │
   name, email,   ──►  │  1. ENRICH (LLM)     2. SCORE (LLM)        4. DRAFT (LLM)       │
   company, title,     │  industry, seniority, 0-100 + intent +      subject + body +    │
   size, source,       │  use case, signals    rationale + what       2 follow-ups,      │
   message             │        │               would move it            by tone         │
                       └────────┼───────────────────┼────────────────────────▲───────────┘
                                ▼                   ▼                        │
                          3. ROUTE (TypeScript rules, client-side) ──────────┘
                             score ≥ 70 & size ≥ 200 → AE      (1h SLA)
                             score ≥ 70 & size < 200 → SMB     (4h SLA)
                             40 ≤ score < 70         → Nurture (48h SLA)
                             score < 40              → No action (no draft is written)
                                        │
                                        ▼
                          5. LINT (TypeScript, every keystroke)
                             six checks on the draft, model-written or hand-edited
```

- **Stages 1, 2, 4** call Claude via `POST /api/pipeline` (the key stays server-side). Each stage is constrained by a Zod schema through structured outputs ([lib/schemas.ts](lib/schemas.ts)), so a stage either returns well-formed data or fails at the boundary.
- **Stage 3 is deliberately not an LLM.** Routing thresholds are deterministic TypeScript ([lib/rules.ts](lib/rules.ts)), editable in the Rules page and persisted to localStorage. Determinism and auditability matter more than cleverness exactly at the step that decides who a human talks to.
- **Demo mode**: with no `ANTHROPIC_API_KEY`, the API route serves deterministic heuristic mocks ([lib/mock.ts](lib/mock.ts)) with realistic latency, so the deployed demo works for anyone with zero setup. A banner shows which mode you are in.

## The email layer

The part of an AI GTM demo that usually does not survive contact with a reader is the email. Three things here are built against that:

**Drafts are a sequence, not a message.** Each lead gets a subject, a first touch, and two follow-ups with explicit angles — day 3 must add information the first email did not contain, day 8 closes the loop and says it will stop. "Just bumping this" is the default failure mode, so the prompt names it.

**The ask is set by the routing band, not by enthusiasm.** AE leads get a specific call with two windows; SMB gets a short walkthrough or a direct answer; Nurture is never asked for a meeting, only sent the one resource that answers their question. Pushing a researcher toward a sales call is how inbound gets burned.

**Every draft is linted** ([lib/quality.ts](lib/quality.ts)) on each keystroke, including the rep's own edits:

| Check | Fails when |
|---|---|
| Under 90 words | the body runs long |
| References their message | nothing in the draft traces back to a distinctive token in what they wrote |
| Exactly one ask | no next step, or more than one question |
| No sales filler | any phrase from the banned list appears |
| Subject earns the open | missing, promotional, or over seven words |
| No hype punctuation | exclamation marks |

The banned-phrase list is imported by the drafting prompt, so the instruction the model gets and the check the output faces cannot drift apart. In demo mode the generator runs the same `evidenceOverlap` helper on its own output and rewrites the opener around a quoted clause if it has not cleared the bar — all 24 seed leads score 6/6.

**Tone** (direct / warm / technical / executive) is a pipeline setting rather than something retyped per email. It changes the system prompt in live mode and the template family in demo mode.

## Pages

- **Inbox** — 24 seeded leads (typos, students, competitor recon, tire kickers, genuine buyers) with clickable stat tiles that double as route filters, search across what they actually wrote, source and sort controls, multi-select with bulk run, and CSV export of the processed queue. The score rationale is shown in the row: a score you cannot interrogate is not a decision.
- **Lead detail** — raw inbound and enrichment signals on the left; score ring, routing with its reason and SLA, and the email composer on the right. Per-stage timings across the top. The composer carries the follow-up sequence, tone, copy and mail-client handoff, and the live quality audit.
- **Rules** — thresholds as a band visualisation plus owners, and an impact preview: every already-scored lead is re-routed under both the defaults and your edits, listing exactly which leads move and where. Changing a threshold without seeing who it moves is guesswork.
- **Prompts** — the system prompts verbatim, per stage, with the output schema and a note on each decision behind them.

## Run it

```bash
npm install
```

```bash
npm run dev            # demo mode (mocks) out of the box
```

Live mode is **local only**. It needs a key in `.env.local`, which is gitignored:

```bash
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-opus-5-5   # optional; this is the default
```

Get a key from the [Claude Console](https://console.anthropic.com/), or sign in with `ant auth login` if you use the Anthropic CLI.

## Deploying

Push to GitHub and import into Vercel. **Set no environment variables.** With no
`ANTHROPIC_API_KEY` present the app runs in demo mode, which is the intended
configuration for the public deployment.

That is a deliberate choice, not a limitation. The demo is publicly reachable and
the pipeline runs on a visitor's click, so a key deployed alongside it would let
anyone on the internet spend it — 3 model calls per lead, 72 for one press of
"Run all". Demo mode makes the deployed app free to run, instant, and identical
for every visitor, which is also what you want from something people are going to
click through once.

The mocks are not stubs: they are deterministic heuristics good enough that every
seed lead produces a draft scoring 6/6 on the same linter the live path answers
to. Keep live mode for local work, where the key stays on your machine.

## Stack

Next.js (App Router) + TypeScript + Tailwind v4, `@anthropic-ai/sdk` v1 with `messages.parse()` and Zod-backed structured outputs on the server route only. No database: state is in-memory plus localStorage, which is the right size for a demo of pipeline mechanics.
