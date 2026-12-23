# LeadPilot

AI workflow that enriches each new sales lead, scores it, and drafts the first email. Clear rules, not AI, choose who follows up, so each handoff can be explained.

Built by [Derrick Nguyen](https://derricknguyen.vercel.app/).

## What You See

- **Leads.** The best lead is on top. Press **Enrich This Lead** and the added details fill in one by one, each with its source, then the score moves up or down with the reasons. Every other lead is ranked below, with filters, search and CSV export.
- **The workflow.** Six steps: Import, Enrich, Score, Assign, Write, Check. Tap one to see what goes in, the prompt or rule, and what comes out for the lead on screen.
- **Lead page.** The same workflow for one lead, plus an editor for the first email and two follow-ups.
- **Rules.** The cutoffs that decide who follows up. Move one to see which leads would change hands.
- **Prompts.** The full prompt for each AI step, filled in for any lead, with notes on the choices behind it.

All 24 leads, and the details added to them, are sample data. Nothing is looked up on the web.

## How It Works

| Step | Done by | What it does |
|---|---|---|
| Import | Rules | Matches the columns of a form, a spreadsheet or a Clay table |
| Enrich | AI and lookups | AI reads the industry, role level, need and key phrases. Lookups add email type, funding, tools and buying signals |
| Score | AI | Gives a score from 0 to 100, with reasons |
| Assign | Rules | Picks who follows up and how soon |
| Write | AI | Drafts the first email and two follow-ups |
| Check | Rules | Runs six checks on the email |

Every lead starts with a first look, scored on its message alone. Enriching adds who they are, and the same scoring runs again. A detail that is not found never lowers a score.

The default rules:

| Score | Company size | Goes to | Reply within |
|---|---|---|---|
| 70 or more | 200 or more | Large Accounts | 1 hour |
| 70 or more | Under 200 | Small Accounts | 4 hours |
| 40 to 69 | Any | Stay in Touch | 48 hours |
| Under 40 | Any | No follow-up, and no email is written | |

Each first email goes through six fixed checks: length, a mention of the lead's own message, one clear ask, no sales filler, a clear subject and calm punctuation. Follow-ups skip the second and third. The checks also run on edits made by hand.

## Import Leads From Clay

Export a Clay table as CSV, choose **Import Leads**, then pick the file or paste its contents. Columns such as First Name, Job Title, Company Name, Employee Count, Work Email and Notes are matched automatically, in any order. Any other spreadsheet saved as CSV works too.

Columns Clay has already filled in, such as Latest Funding, Industry and Technologies, are used as they are. For everything else, an imported lead only gets what can be worked out from its own row: work or personal email, role level, and signals in the message. The rest says Not Found.

## Run It

```bash
npm install
npm run dev
```

With no key, fixed logic in `lib/mock.ts` stands in for the model. It gives the same answer every time and costs nothing, which is how the public version runs.

To use the Claude API, add a key to `.env.local`:

```bash
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-opus-5-5   # optional
```

Keep the key on your own machine. On a public site, every visitor's click would use it.

## Checks

```bash
npm test            # unit tests
npm run typecheck
npm run build
```

## Where Things Are

| Path | What it holds |
|---|---|
| `lib/pipeline.ts` | Ranking, and the sample leads processed ahead of time |
| `lib/details.ts` | The added details, and where each one is looked up |
| `lib/workflow.ts` | The six steps |
| `lib/rules.ts` | Who follows up |
| `lib/prompts.ts` | The prompts and answer formats |
| `lib/quality.ts` | The email checks |
| `lib/csv.ts` | The Clay and CSV import |
| `lib/persisted.ts` | Checks on data saved in the browser |
| `app/api/pipeline/route.ts` | The server route that calls Claude |
| `app/shell.css`, `components/shell.tsx` | The frame shared by all of Derrick's tools |

Results and imported leads are saved in the browser tab. Rules, tone and theme are remembered between visits. Nothing is saved on a server.

Built with the Claude API, Next.js, React, TypeScript and Tailwind CSS.
