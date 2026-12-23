"use client";

import { Fork, Sparkle } from "./icons";
import { isSkipped, stepStatus, WORKFLOW, type StepId } from "@/lib/workflow";
import type { LeadResult } from "@/lib/types";

const STATUS_TEXT = { queued: "not run yet", running: "working", done: "done", failed: "did not finish" };

/** The six steps. Each lights up as it runs, and opens underneath when tapped. */
export function WorkflowStrip({ result, open, onOpen }: { result?: LeadResult; open: StepId; onOpen: (s: StepId) => void }) {
  return (
    <ol className="lp-flow" aria-label="The Workflow">
      {WORKFLOW.map((step) => {
        const status = stepStatus(step, result);
        const skipped = isSkipped(step.id, result);
        return (
          <li key={step.id} data-status={status}>
            <button type="button" aria-expanded={open === step.id} aria-controls="open-step" onClick={() => onOpen(step.id)}>
              <span className="lp-dot" data-kind={step.kind === "ai" ? "llm" : "code"} data-status={status}>
                {step.kind === "ai" ? <Sparkle size={19} /> : <Fork size={19} />}
              </span>
              <span className="lp-flow-text">
                <b>{step.name}</b>
                <span>{skipped ? "Skipped" : step.kind === "ai" ? "AI" : "Rule"}</span>
                {!skipped && <span className="sr-only">, {STATUS_TEXT[status]}</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
