"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, UploadSimple } from "@phosphor-icons/react";
import { AiStep } from "./ai-step";
import { CopyButton } from "./copy-button";
import { Checks } from "./email-composer";
import { EnrichTable } from "./enrich-table";
import { FactorList, Message, Owner, RoutePill, sourceName } from "./lead-parts";
import { ToneTabs } from "./tone-tabs";
import { peopleCount, SAMPLE_FACTS } from "@/lib/details";
import { newReasons } from "@/lib/pipeline";
import { checkEmail } from "@/lib/quality";
import { routeLead } from "@/lib/rules";
import { usePilot } from "@/lib/store";
import { ROUTE_LABELS, type Lead, type LeadResult, type RouteTarget, type RoutingRules } from "@/lib/types";
import { isSkipped, WORKFLOW, type StepId } from "@/lib/workflow";

/** The open step for the lead on screen: what goes in, the prompt or rule, what comes out. */
export function StepPanel({ step, lead, result, onImport }: {
  step: StepId; lead: Lead; result: LeadResult; onImport?: () => void;
}) {
  const { name, kind, summary } = WORKFLOW.find((s) => s.id === step)!;
  return (
    <div id="open-step" role="region" aria-label={`${name} Step`} className="px-4 pb-5 pt-4 md:px-6">
      <h3 className="sr-only">{name}</h3>
      <p className="mb-3.5 text-ink-dim"><b className="font-semibold text-ink">{kind === "ai" ? "AI Step." : "Plain Rule."}</b> {summary}</p>
      {isSkipped(step, result) ? (
        <p className="rounded-xl bg-well px-4 py-5">
          Skipped. Nobody follows up with this lead, so {step === "write" ? "no email is written" : "there is no email to check"}.
        </p>
      ) : (
        <Body step={step} lead={lead} result={result} onImport={onImport} />
      )}
    </div>
  );
}

function Body({ step, lead, result, onImport }: { step: StepId; lead: Lead; result: LeadResult; onImport?: () => void }) {
  const { rules, running } = usePilot();
  const { enrichment, score, before, route, draft, statuses } = result;

  if (step === "import") {
    const imported = !(lead.id in SAMPLE_FACTS);
    return (
      <Rule
        input={
          <dl className="grid grid-cols-[88px_1fr] gap-x-3 gap-y-1.5">
            {([
              ["Name", lead.name], ["Job Title", lead.title || "Not given"], ["Company", lead.company],
              ["Size", peopleCount(lead)], ["Email", lead.email], ["Source", imported ? "Imported list" : sourceName(lead)],
            ] as const).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-ink-dim">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>
            ))}
          </dl>
        }
        rule={
          <>
            <ul className="grid gap-1.5">
              {[["Work Email", "Email"], ["Job Title", "Title"], ["Employee Count", "Company Size"], ["Latest Funding", "Funding"], ["Technologies", "Tools"]].map(([from, to]) => (
                <li key={from} className="flex items-center gap-2">
                  <span className="lp-chip">{from}</span><ArrowRight size={14} className="text-ink-dim" aria-label="becomes" />{to}
                </li>
              ))}
            </ul>
            <p className="s-sub mt-2">These are typical column names in a Clay table.</p>
          </>
        }
        output={
          <>
            <p className="mb-1 font-semibold">What They Wrote</p>
            <Message lead={lead} phrases={enrichment?.signals ?? []} />
            {onImport && <button type="button" className="s-btn lp-small mt-3" onClick={onImport}><UploadSimple size={17} aria-hidden="true" /> Import Your Own</button>}
          </>
        }
      />
    );
  }

  if (step === "enrich") {
    return (
      <AiStep stage="enrich" lead={lead} result={result}>
        <EnrichTable lead={lead} result={result} />
      </AiStep>
    );
  }

  if (!score || !route) return <p className="rounded-xl bg-well px-4 py-5">Enrich this lead to see this step.</p>;

  if (step === "score") {
    const added = before ? newReasons(before, score) : [];
    return (
      <AiStep stage="score" lead={lead} result={result}>
        <ScoreScale before={before?.score} score={score.score} rules={rules} />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <h4 className="lp-label mb-1.5">From the Message</h4>
            {(before ?? score).factors?.length ? <FactorList factors={(before ?? score).factors!} layout="stack" /> : <p>{(before ?? score).rationale}</p>}
          </div>
          <div>
            <h4 className="lp-label mb-1.5">From the Added Details</h4>
            {added.length ? <FactorList factors={added} layout="stack" /> : <p className="text-ink-dim">{before ? "Nothing that changes the score." : "Enrich this lead to add them."}</p>}
          </div>
        </div>
        <p className="mt-4 border-t border-edge pt-3"><b className="font-semibold">Ask Next:</b> {score.missing}</p>
      </AiStep>
    );
  }

  if (step === "assign") {
    const was = before && routeLead(lead, before, rules).target;
    return (
      <Rule
        input={
          <dl className="grid gap-3">
            <div><dt className="text-ink-dim">Score</dt><dd className="text-[26px] font-bold leading-tight">{score.score}</dd></div>
            <div><dt className="text-ink-dim">Company Size</dt><dd className="text-[26px] font-bold leading-tight">{lead.sizeUnknown ? "Not known" : lead.companySize.toLocaleString("en-US")}</dd></div>
          </dl>
        }
        rule={<RuleTable rules={rules} target={route.target} />}
        output={
          <>
            {was && was !== route.target && (
              <p className="mb-3 flex flex-wrap items-center gap-1.5">
                <RoutePill target={was} /><ArrowRight size={14} aria-label="moved to" className="text-ink-dim" /><RoutePill target={route.target} />
              </p>
            )}
            <Owner route={route} />
            <Link href="/rules" className="s-btn lp-small mt-3">Change the Rules</Link>
          </>
        }
      />
    );
  }

  if (!draft) return <p className="rounded-xl bg-well px-4 py-5">The email is on its way.</p>;

  if (step === "write") {
    const writing = statuses.draft !== "done";
    return (
      <AiStep stage="draft" lead={lead} result={result}>
        <div className={`rounded-2xl border border-edge px-4 py-3.5 ${writing ? "lp-busy" : ""}`} aria-busy={writing}>
          <h4 className="text-[16px] font-semibold">{draft.subject}</h4>
          <div className="mt-2 grid gap-2.5 leading-relaxed">
            {draft.body.split(/\n{2,}/).map((part, i) => <p key={i} className="whitespace-pre-line">{part}</p>)}
          </div>
          <p className="s-sub mt-3">{draft.followUps.length} follow-ups ready for day {draft.followUps.map((f) => f.day).join(" and day ")}</p>
        </div>
        <p className="lp-label mb-1.5 mt-3">Rewrite in Another Tone</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-full sm:w-auto sm:flex-1"><ToneTabs leadId={lead.id} disabled={running} /></div>
          <CopyButton label="Copy" text={`Subject: ${draft.subject}\n\n${draft.body}`} />
          <Link href={`/lead/${lead.id}#email`} className="s-btn lp-small">Edit</Link>
        </div>
      </AiStep>
    );
  }

  const report = checkEmail({ subject: draft.subject, body: draft.body }, lead);
  return (
    <Rule
      wide
      input={<><p className="font-semibold">{draft.subject}</p><p className="mt-1.5 whitespace-pre-line text-[14px] leading-relaxed">{draft.body}</p></>}
      rule={<Checks report={report} />}
      output={
        <>
          <p className="text-[26px] font-bold leading-tight">{report.passed} of {report.total}</p>
          <p>{report.passed === report.total ? "checks passed. This email is ready to send." : "checks passed. Fix the rest before sending."}</p>
          <Link href={`/lead/${lead.id}#email`} className="s-btn lp-small mt-3">Edit the Email</Link>
        </>
      }
    />
  );
}

/** In, rule, out: the shape of every step that is not AI. */
function Rule({ input, rule, output, wide = false }: { input: ReactNode; rule: ReactNode; output: ReactNode; wide?: boolean }) {
  return (
    <div className="lp-rule" data-wide={wide || undefined}>
      {([["What Goes In", input], ["The Rule", rule], ["What Comes Out", output]] as const).map(([title, body]) => (
        <section key={title}><h4 className="lp-label mb-2">{title}</h4>{body}</section>
      ))}
    </div>
  );
}

function RuleTable({ rules, target }: { rules: RoutingRules; target: RouteTarget }) {
  const { qualifiedScore: high, nurtureScore: low, enterpriseSize: size } = rules;
  const rows = [
    ["AE", `Score ${high} or more, ${size.toLocaleString("en-US")} people or more`],
    ["SMB", `Score ${high} or more, smaller company`],
    ["Nurture", `Score ${low} to ${high - 1}`],
    ["No action", `Score under ${low}`],
  ] as const;
  return (
    <ul className="grid gap-1.5">
      {rows.map(([id, when]) => (
        <li key={id} className="lp-rule-row" aria-current={id === target || undefined}>
          <span>{when}</span><b>{ROUTE_LABELS[id]}</b>
        </li>
      ))}
    </ul>
  );
}

/** The score on a line, with the rule cutoffs and where it was before enriching. */
function ScoreScale({ before, score, rules }: { before?: number; score: number; rules: RoutingRules }) {
  const { nurtureScore: low, qualifiedScore: high } = rules;
  const moved = before !== undefined && before !== score;
  return (
    <div role="img" aria-label={`Score ${score} out of 100${moved ? `, ${score > before ? "up" : "down"} from ${before}` : ""}. A sales call starts at ${high}.`}>
      <h4 className="lp-label" aria-hidden="true">{moved ? `From ${before} to ${score}` : `${score} Out of 100`}</h4>
      <div className="lp-scale" aria-hidden="true">
        <span className="bg-well" style={{ width: `${low}%` }} />
        <span className="bg-warn-soft" style={{ width: `${high - low}%` }} />
        <span className="bg-good-soft" style={{ width: `${100 - high}%` }} />
        {moved && (
          <>
            <i className="lp-trail" data-down={score < before || undefined} style={{ left: `${Math.min(before, score)}%`, width: `${Math.abs(score - before)}%` }} />
            <i className="lp-pin" data-old style={{ left: `${before}%` }} />
          </>
        )}
        <i className="lp-pin" style={{ left: `${score}%` }} />
      </div>
      <div className="relative h-5 text-[13px] text-ink-dim" aria-hidden="true">
        <span className="absolute left-0">No Follow-Up</span>
        <span className="absolute" style={{ left: `${low}%` }}>Stay in Touch</span>
        <span className="absolute right-0">Sales Call</span>
      </div>
    </div>
  );
}
