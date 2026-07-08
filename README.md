# LeadPilot

AI inbound lead triage. A batch of raw, messy inbound leads runs through a four-stage pipeline — **enrich → score → route → draft** — producing scored, routed, ready-to-send outreach. The Clay/HubSpot/Zapier GTM workflow pattern, rebuilt as one app.

## Architecture

```
                       ┌─────────────────────────── Next.js API route ──────────────────────────┐
 Lead (raw fields)     │                                                                        │
   name, email,   ──►  │  1. ENRICH (LLM)      2. SCORE (LLM)         4. DRAFT (LLM)            │
   company, title,     │  industry, seniority,  0-100 + intent +       ≤80-word first touch,    │
   size, source,       │  likely use case       one-line rationale     references their message │
   message             │        │                    │                        ▲                 │
                       └────────┼────────────────────┼────────────────────────┼─────────────────┘
                                ▼                    ▼                        │
                          3. ROUTE (TypeScript rules, client-side) ───────────┘
                             score ≥ 70 & size ≥ 200 → AE
                             score ≥ 70 & size < 200 → SMB
                             40 ≤ score < 70         → Nurture
                             score < 40              → No action (no draft is written)
```

- **Stages 1, 2, 4** call Claude via `POST /api/pipeline` (key stays server-side). Each stage forces structured JSON with a schema; malformed output gets one retry with a sharper instruction, then the stage is marked failed.
- **Stage 3 is deliberately not an LLM.** Routing thresholds are deterministic TypeScript ([lib/rules.ts](lib/rules.ts)), editable in the Rules page, persisted to localStorage. Determinism and auditability matter more than cleverness exactly at the step that decides who a human talks to.
- **Demo mode**: with no `ANTHROPIC_API_KEY` set, the API route serves deterministic heuristic mocks ([lib/mock.ts](lib/mock.ts)) with realistic latency, so the deployed demo works for anyone with zero setup. A banner shows which mode you are in.

## Pages

- **Inbox** — 24 seeded leads (typos, students, competitor recon, tire kickers, genuine buyers) with per-stage status chips; run one or run all (3 concurrent). Paste your own leads as CSV.
- **Lead detail** — raw input left; enrichment, score + rationale, routing decision, and an editable draft right, with skeleton loading while stages run.
- **Rules** — routing thresholds and owner assignment.
- **Prompts** — the actual system prompts for each stage, verbatim, with design notes. The prompt engineering is the portfolio piece; it should be visible.

## Prompt design decisions

- **Enrich** carries an anti-hallucination rule ("do not invent specifics the text cannot support") and a closed seniority enum so downstream code can rely on it.
- **Score** ships a calibration rubric with explicit bands. Without bands, models cluster everything at 60–80 and the routing thresholds become meaningless. A dedicated clause zeroes out competitor recon, which tends to be the most technically fluent message in any queue.
- **Draft** enforces an 80-word cap, requires referencing the lead's own message in sentence one, and bans the usual sales-email reflexes.

## Run it

```bash
npm install
npm run dev            # demo mode (mocks) out of the box
```

Live mode:

```bash
# .env.local
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-opus-4-8   # optional; any Claude model id
```

Deploy: push to GitHub, import into Vercel, add the env vars (or none, for a pure demo deployment).

## Stack

Next.js (App Router) + TypeScript + Tailwind v4, `@anthropic-ai/sdk` on the server route only. No database: state is in-memory + localStorage, which is the right size for a demo of pipeline mechanics.
