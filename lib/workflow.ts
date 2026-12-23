import type { Decision } from "./prompts";
import type { LeadResult, StageId, StageStatus } from "./types";

export type StepId = "import" | "enrich" | "score" | "assign" | "write" | "check";

export interface Step {
  id: StepId;
  name: string;
  kind: "ai" | "rule";
  /** One line at the top of the open step. */
  summary: string;
  /** The pipeline stage behind it. Import and Check run in the browser. */
  stage?: StageId;
}

export const WORKFLOW: Step[] = [
  { id: "import", name: "Import", kind: "rule", summary: "Leads come from a form, a spreadsheet or a Clay table. Columns are matched by name." },
  { id: "enrich", name: "Enrich", kind: "ai", stage: "enrich", summary: "AI reads the message, then lookups fill in the rest." },
  { id: "score", name: "Score", kind: "ai", stage: "score", summary: "AI gives a number from 0 to 100, with the reasons behind it." },
  { id: "assign", name: "Assign", kind: "rule", stage: "route", summary: "Rules pick who follows up and how soon. The same score always gets the same answer." },
  { id: "write", name: "Write", kind: "ai", stage: "draft", summary: "AI writes the first email and two follow-ups, in the tone you pick." },
  { id: "check", name: "Check", kind: "rule", summary: "Six fixed checks read every email before it goes out, edits included." },
];

/** Nobody follows up, so no email is written or checked. */
export function isSkipped(step: StepId, result?: LeadResult) {
  return (step === "write" || step === "check") && result?.route?.target === "No action" && result.statuses.route === "done";
}

export function stepStatus(step: Step, result?: LeadResult): StageStatus {
  if (step.id === "import") return "done";
  if (!result || isSkipped(step.id, result)) return "queued";
  if (step.id === "check") return result.statuses.draft === "done" && result.draft ? "done" : "queued";
  const status = result.statuses[step.stage!];
  // After a first look the message has been read, but nothing has been added yet.
  return step.id === "enrich" && status === "done" && !result.enrichment?.details ? "queued" : status;
}

/** Splits the instructions around the words each design choice points at. */
export function markDecisions(system: string, decisions: Decision[]): { text: string; mark?: number }[] {
  const spans = decisions
    .map((d, i) => ({ start: d.quote ? system.indexOf(d.quote) : -1, length: d.quote?.length ?? 0, mark: i + 1 }))
    .filter((s) => s.start >= 0)
    .sort((a, b) => a.start - b.start);
  const parts: { text: string; mark?: number }[] = [];
  let at = 0;
  for (const { start, length, mark } of spans) {
    if (start > at) parts.push({ text: system.slice(at, start) });
    parts.push({ text: system.slice(start, start + length), mark });
    at = start + length;
  }
  if (at < system.length) parts.push({ text: system.slice(at) });
  return parts;
}

/** Splits the lead half of a prompt so everything filled in for this lead stands out. */
export function markFilled(user: string): { text: string; filled: boolean }[] {
  return user.split("\n").flatMap((line, i) => {
    const breakBefore = i ? "\n" : "";
    const at = line.indexOf(": ");
    if (at < 0) return [{ text: breakBefore + line, filled: false }];
    return [
      { text: breakBefore + line.slice(0, at + 2), filled: false },
      { text: line.slice(at + 2), filled: true },
    ];
  });
}
