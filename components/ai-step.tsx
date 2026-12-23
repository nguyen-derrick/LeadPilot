"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CopyButton } from "./copy-button";
import { Sparkle } from "./icons";
import { buildPrompt, PROMPT_NOTES } from "@/lib/prompts";
import type { Lead, LeadResult, StageId } from "@/lib/types";
import { markDecisions, markFilled } from "@/lib/workflow";

/** What the step returned, in the shape the code reads. Null before it has run. */
function answerOf(stage: StageId, result: LeadResult): object | null {
  if (stage === "enrich" && result.enrichment?.details) {
    const { industry, seniority, useCase, signals } = result.enrichment;
    return { industry, seniority, useCase, signals };
  }
  if (stage === "score" && result.score) {
    return { ...result.score, factors: result.score.factors?.map(({ label, effect }) => ({ label, effect })) };
  }
  if (stage === "draft" && result.draft) {
    const { subject, body, followUps } = result.draft;
    return { subject, body, followUps };
  }
  return null;
}

/**
 * One AI step, opened up: its result, the prompt filled in for this lead, the
 * answer it returns, and the choices behind the wording. The prompt comes from
 * the same function the server calls.
 */
export function AiStep({ stage, lead, result, tall = false, children }: {
  stage: Exclude<StageId, "route">; lead: Lead; result: LeadResult; tall?: boolean; children?: ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [part, setPart] = useState<"lead" | "instructions">("lead");
  const box = useRef<HTMLDivElement>(null);
  const note = PROMPT_NOTES.find((n) => n.stage === stage)!;
  const { enrichment, score, route, draft } = result;
  // Scrolls the prompt, not the page, to the words the chosen note points at.
  useEffect(() => {
    if (active === null) return;
    const mark = box.current?.querySelector<HTMLElement>(`[data-mark="${active}"]`);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (mark && box.current) box.current.scrollTo({ top: mark.offsetTop - box.current.clientHeight / 3, behavior: still ? "auto" : "smooth" });
  }, [active, part]);

  if ((stage !== "enrich" && !enrichment) || (stage === "draft" && (!score || !route))) return <>{children}</>;

  const { system, user } = buildPrompt(stage, { lead, enrichment, score, route, tone: draft?.tone ?? "direct" });
  const answer = answerOf(stage, result);
  const keys = Object.keys((note.schema as { properties: object }).properties);

  const show = (n: number) => {
    setActive(n);
    setPart("instructions");
  };

  const choices = (
    <section className="min-w-0">
      <h4 className="lp-label">Choices Behind the Prompt</h4>
      <ol className="mt-1 grid gap-x-3 sm:grid-cols-2">
        {note.decisions.map((d, i) => (
          <li key={d.title}>
            <button type="button" className="lp-choice" aria-pressed={active === i + 1} onClick={() => show(i + 1)}>
              <span className="lp-num" aria-hidden="true">{i + 1}</span>
              <span><b>{d.title}</b><span>{d.text}</span></span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );

  return (
    <div className="lp-ai" data-tall={tall || undefined}>
      <div className="min-w-0">{children ?? choices}</div>

      <section className="lp-prompt" aria-label="The Prompt">
        <span className="lp-badge" aria-hidden="true"><Sparkle size={25} twin /></span>
        <div className="flex flex-wrap items-center gap-2 pr-11">
          <h4 className="mr-auto text-[15px] font-semibold text-brand">The Prompt</h4>
          {!tall && (
            <div className="lp-tabs order-1 w-full sm:order-none sm:w-auto" role="group" aria-label="Part of the Prompt">
              <button type="button" aria-pressed={part === "lead"} onClick={() => setPart("lead")}>This Lead</button>
              <button type="button" aria-pressed={part === "instructions"} onClick={() => setPart("instructions")}>Instructions</button>
            </div>
          )}
          <CopyButton key={stage} label="Copy" text={`${system}\n\n${user}`} />
        </div>
        <div ref={box} className="lp-prompt-text" tabIndex={0} role="region" aria-label="Prompt Text">
          {tall && <p className="lp-part">This Lead</p>}
          {(tall || part === "lead") && (
            <pre>{markFilled(user).map((p, i) => (p.filled ? <mark key={i} className="lp-mark">{p.text}</mark> : p.text))}</pre>
          )}
          {tall && <p className="lp-part">Instructions</p>}
          {(tall || part === "instructions") && <pre>
            {markDecisions(system, note.decisions).map((p, i) =>
              p.mark ? (
                <mark key={i} className="lp-quote" data-mark={p.mark} data-active={active === p.mark || undefined}>
                  <span className="lp-num" aria-hidden="true">{p.mark}</span>{p.text}
                </mark>
              ) : p.text
            )}
          </pre>}
        </div>
      </section>

      {children && choices}

      <section className="min-w-0">
        <h4 className="lp-label">The Answer, in a Fixed Format Code Can Read</h4>
        <pre className="lp-json mt-1.5" tabIndex={0}>
          {answer ? JSON.stringify(answer, null, 2) : `{ ${keys.map((k) => `"${k}": …`).join(",\n  ")} }`}
        </pre>
      </section>
    </div>
  );
}
