"use client";

import Link from "next/link";
import { CopyButton } from "./copy-button";
import { Sparkle } from "./icons";
import { describe, Message, Owner, peopleCount, Reasons, ScoreRing, Steps } from "./lead-parts";
import { ToneTabs } from "./tone-tabs";
import { usePilot } from "@/lib/store";
import type { Lead, LeadResult } from "@/lib/types";

/** The answer: who to call first, why, who calls, and what to send. */
export function BestLead({ lead, result, total }: { lead: Lead; result: LeadResult; total: number }) {
  const { running } = usePilot();
  const { score, route, draft, enrichment, statuses, error } = result;
  if (!score || !route) return null;
  const writing = statuses.draft !== "done";

  return (
    <section className="s-card" aria-labelledby="best-lead" style={{ padding: 0 }}>
      <div className="border-b border-edge px-4 py-3.5 md:px-6">
        <Steps result={result} />
      </div>

      <div className="grid gap-x-9 gap-y-6 px-4 py-4 md:px-6 md:py-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-[18px]">
          <div className="flex items-center gap-4">
            <ScoreRing score={score.score} size={88} draw />
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-brand">Best of {total} Leads</p>
              <h2 id="best-lead" className="text-[23px] font-bold leading-tight tracking-tight">
                <Link href={`/lead/${lead.id}`} className="hover:underline">{lead.name}</Link>
              </h2>
              <p className="mt-0.5 text-ink-dim">{describe(lead)}, {peopleCount(lead.companySize)}</p>
            </div>
          </div>

          <div>
            <h3 className="lp-label mb-1.5">Why {score.score} Out of 100</h3>
            <Reasons score={score} />
          </div>

          <div className="rounded-2xl border border-edge px-4 py-3">
            <h3 className="lp-label mb-1.5">Who Follows Up</h3>
            <Owner route={route} />
          </div>

          <div>
            <h3 className="lp-label mb-1">What They Wrote</h3>
            <Message lead={lead} phrases={enrichment?.signals ?? []} />
          </div>
        </div>

        {draft && (
          <div className="lp-email flex min-w-0 flex-col">
            <span className="lp-badge" aria-hidden="true"><Sparkle size={25} twin /></span>
            <div className={`flex-1 px-4 pb-3 pt-3.5 ${writing ? "lp-busy" : ""}`} aria-busy={writing}>
              <h3 className="text-[14px] font-semibold text-brand">AI Email Draft</h3>
              <p className="mt-1 pr-8 text-[16px] font-semibold">{draft.subject}</p>
              <div className="mt-2 grid gap-2.5 leading-relaxed">
                {draft.body.split(/\n{2,}/).map((part, i) => <p key={i} className="whitespace-pre-line">{part}</p>)}
              </div>
              <Link href={`/lead/${lead.id}`} className="lp-link mt-1.5 inline-flex min-h-10 items-center">
                {draft.followUps.length} follow-ups ready for day {draft.followUps.map((f) => f.day).join(" and day ")}
              </Link>
            </div>
            <div className="px-3 pb-3 sm:px-4 sm:pb-4">
              <p className="lp-label mb-1.5">Rewrite in Another Tone</p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-full sm:w-auto sm:flex-1"><ToneTabs leadId={lead.id} disabled={running} /></div>
                <CopyButton label="Copy" text={`Subject: ${draft.subject}\n\n${draft.body}`} />
                <Link href={`/lead/${lead.id}`} className="s-btn lp-small">
                  Edit
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
      {error && <p className="border-t border-edge px-6 py-3 text-bad" role="alert">{error}</p>}
    </section>
  );
}
