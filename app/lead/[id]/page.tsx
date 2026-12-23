"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react";
import { EmailComposer } from "@/components/email-composer";
import { Message } from "@/components/lead-parts";
import { Workbench } from "@/components/workbench";
import { rankLeads } from "@/lib/pipeline";
import { usePilot } from "@/lib/store";

export default function LeadPage() {
  const { id } = useParams<{ id: string }>();
  const { leads, results, running } = usePilot();
  const row = rankLeads(leads, results).find((r) => r.lead.id === id);

  if (!row) {
    return (
      <div className="py-24 text-center">
        <h1 className="lp-h1">Lead Not Found</h1>
        <p className="mt-2 text-ink-dim">It may have been cleared when the list was reset.</p>
        <Link href="/" className="s-btn s-btn-main mt-5">See All Leads</Link>
      </div>
    );
  }

  const { lead, result } = row;
  const { score, route, enrichment, draft } = result ?? {};

  return (
    <div className="pb-8 pt-5">
      <Link href="/" className="lp-link mb-2 inline-flex min-h-10 items-center gap-1.5">
        <ArrowLeft size={16} weight="bold" aria-hidden="true" /> All Leads
      </Link>

      <Workbench key={lead.id} row={row} />

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <section className="s-card min-w-0">
          <h2>What They Wrote</h2>
          <div className="mt-2.5"><Message lead={lead} phrases={enrichment?.signals ?? []} /></div>
          <p className="s-sub mt-3 break-words">{lead.email}</p>
          {enrichment && <p className="mt-3 border-t border-edge pt-3"><b className="font-semibold">Needs:</b> {enrichment.useCase}</p>}
          {score && <p className="mt-2"><b className="font-semibold">Ask Next:</b> {score.missing}</p>}
        </section>

        <div id="email" className="min-w-0 scroll-mt-20">
          {draft ? (
            <EmailComposer key={lead.id} lead={lead} draft={draft} busy={running} writing={result?.statuses.draft !== "done"} />
          ) : (
            <section className="s-card">
              <h2>{route ? "No Email for This One" : "Not Scored Yet"}</h2>
              <p className="mt-2 text-ink-dim">
                {route
                  ? "This lead is not ready for a follow-up, so no email is written."
                  : "Enrich this lead to see who follows up and the email to send."}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
