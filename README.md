# LeadPilot

AI pipeline that scores each new sales lead and drafts the first email. Clear rules, not AI, choose who follows up, so each handoff can be explained.

Built by [Derrick Nguyen](https://derricknguyen.vercel.app/).

## What You See

- **Leads.** The best lead is on top, with a score out of 100, the reasons behind it, who follows up and by when, and an email ready to send. Every other lead is ranked below, with filters, search and CSV export.
- **Lead page.** The original message with key phrases highlighted, the full reasoning, and an editor for the first email and two follow-ups.
- **Rules.** The cutoffs that decide who follows up. Move one to see which leads would change hands.
- **Prompts.** The exact instructions Claude gets at each step, and why they are written that way.

All 24 leads are sample data for a made-up company.

## How It Works

| Step | Done by | What it does |
|---|---|---|
| Read | AI | Works out the industry, role level, need and key phrases |
| Score | AI | Gives a score from 0 to 100, with reasons |
| Assign | Rules | Picks who follows up and how soon |
| Write | AI | Drafts the first email and two follow-ups |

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
| `lib/rules.ts` | Who follows up |
| `lib/prompts.ts` | The prompts and answer formats |
| `lib/quality.ts` | The email checks |
| `lib/csv.ts` | The Clay and CSV import |
| `lib/persisted.ts` | Checks on data saved in the browser |
| `app/api/pipeline/route.ts` | The server route that calls Claude |
| `app/shell.css`, `components/shell.tsx` | The frame shared by all of Derrick's tools |

Results and imported leads are saved in the browser tab. Rules, tone and theme are remembered between visits. Nothing is saved on a server.

Built with the Claude API, Next.js, TypeScript and Tailwind CSS.
