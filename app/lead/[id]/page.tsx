"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Play } from "@phosphor-icons/react";
import { EmailComposer } from "@/components/email-composer";
import { Sparkle } from "@/components/icons";
import { describe, Message, Owner, peopleCount, Reasons, ScoreRing, Steps } from "@/components/lead-parts";
import { usePilot } from "@/lib/store";

const SENIORITY = {
  "c-level": "Company leader", vp: "Vice president level", director: "Director", manager: "Manager",
  ic: "Team member", student: "Student", unknown: "Not clear",
};

export default function LeadPage() {
  const { id } = useParams<{ id: string }>();
  const { leads, results, runLead, running } = usePilot();
  const lead = leads.find((l) => l.id === id);

  if (!lead) {
    return (
      <div className="py-24 text-center">
        <h1 className="lp-h1">Lead Not Found</h1>
        <p className="mt-2 text-ink-dim">It may have been cleared when the list was reset.</p>
        <Link href="/" className="s-btn s-btn-main mt-5">See All Leads</Link>
      </div>
    );
  }

  const result = results[lead.id];
  const { score, route, enrichment, draft } = result ?? {};

  const why = score && (
    <section className="s-card">
      <h2>Why {score.score} Out of 100</h2>
      <div className="mt-2.5"><Reasons score={score} /></div>
      <p className="mt-3 border-t border-edge pt-3"><b className="font-semibold">Ask Next:</b> {score.missing}</p>
    </section>
  );
  const who = route && (
    <section className="s-card">
      <h2>Who Follows Up</h2>
      <div className="mt-3"><Owner route={route} /></div>
      <Link href="/rules" className="lp-link -mb-2 mt-1 inline-flex min-h-10 items-center text-[14px]">See the Rules</Link>
    </section>
  );
  const facts = enrichment && (
    <section className="s-card">
      <h2 className="flex items-center gap-2">What AI Picked Up <span style={{ color: "var(--brand)" }}><Sparkle size={17} /></span></h2>
      <dl className="mt-2.5 grid grid-cols-[96px_1fr] gap-x-3 gap-y-2">
        <dt className="text-ink-dim">Needs</dt><dd>{enrichment.useCase}</dd>
        <dt className="text-ink-dim">Industry</dt><dd>{enrichment.industry}</dd>
        <dt className="text-ink-dim">Role Level</dt><dd>{SENIORITY[enrichment.seniority] ?? "Not clear"}</dd>
      </dl>
    </section>
  );

  return (
    <div className="pb-8 pt-5">
      <Link href="/" className="lp-link inline-flex min-h-10 items-center gap-1.5">
        <ArrowLeft size={16} weight="bold" aria-hidden="true" /> All Leads
      </Link>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <ScoreRing score={score?.score} size={76} draw />
          <div className="min-w-0">
            <h1 className="lp-h1">{lead.name}</h1>
            <p className="mt-0.5 text-ink-dim">{describe(lead)}, {peopleCount(lead.companySize)}</p>
          </div>
        </div>
        <button type="button" onClick={() => runLead(lead.id)} disabled={running} className="s-btn s-btn-main">
          <Play size={17} weight="fill" aria-hidden="true" /> {score ? "Run It Again" : "Score This Lead"}
        </button>
      </div>

      <div className="s-card mt-5"><Steps result={result} /></div>
      {result?.error && <p role="alert" className="mt-4 rounded-xl bg-bad-soft px-4 py-3 text-bad">{result.error}</p>}

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <div className="grid min-w-0 gap-4">
          <section className="s-card">
            <h2>What They Wrote</h2>
            <div className="mt-2.5"><Message lead={lead} phrases={enrichment?.signals ?? []} /></div>
            <p className="s-sub mt-3 break-words">{lead.email}, from the {lead.source === "demo request" ? "demo request form" : lead.source}</p>
          </section>
          {why}
          {draft && who}
          {draft && facts}
        </div>

        <div className="grid min-w-0 gap-4">
          {draft ? (
            <EmailComposer key={lead.id} lead={lead} draft={draft} busy={running} writing={result?.statuses.draft !== "done"} />
          ) : (
            <section className="s-card">
              <h2>{route ? "No Email for This One" : "Not Scored Yet"}</h2>
              <p className="mt-2 text-ink-dim">
                {route
                  ? "This lead is not ready for a follow-up, so no email is written."
                  : "Score this lead to see who follows up and the email to send."}
              </p>
            </section>
          )}
          {!draft && who}
          {!draft && facts}
        </div>
      </div>
    </div>
  );
}
