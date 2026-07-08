"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { RouteChip, ScoreBadge, StageChip } from "@/components/chips";
import { usePilot } from "@/lib/store";
import { STAGES } from "@/lib/types";

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const { leads, results, runLead, updateDraft } = usePilot();

  const lead = leads.find((l) => l.id === params.id);
  if (!lead) {
    return (
      <div className="py-20 text-center text-sm text-ink-dim">
        Lead not found.{" "}
        <Link href="/" className="text-accent underline-offset-2 hover:underline">
          Back to inbox
        </Link>
      </div>
    );
  }

  const r = results[lead.id];
  const anyRunning = r && Object.values(r.statuses).some((s) => s === "running");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="rounded-md border border-edge px-2.5 py-1 text-xs text-ink-dim transition-colors hover:text-ink"
          >
            ← Inbox
          </Link>
          <h1 className="text-lg font-medium tracking-tight text-ink">{lead.name}</h1>
          <div className="flex gap-1">
            {STAGES.map((s) => (
              <StageChip key={s.id} label={s.label} status={r?.statuses[s.id] ?? "queued"} />
            ))}
          </div>
        </div>
        <button
          onClick={() => runLead(lead.id)}
          disabled={anyRunning}
          className="rounded-md bg-accent px-4 py-1.5 text-xs font-medium text-surface transition-transform active:scale-[0.98] disabled:opacity-50"
        >
          {anyRunning ? "Running…" : r?.statuses.draft === "done" ? "Re-run pipeline" : "Run pipeline"}
        </button>
      </div>

      {r?.error && (
        <div className="rounded-lg border border-bad/40 bg-bad/10 p-3 text-xs text-bad">
          {r.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Left: raw input */}
        <section className="space-y-4">
          <div className="rounded-lg border border-edge bg-panel/60 p-4">
            <h2 className="text-xs text-ink-faint">Raw inbound</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <Field label="Email" value={lead.email} mono />
              <Field label="Company" value={lead.company} />
              <Field label="Title" value={lead.title} />
              <Field label="Size" value={lead.companySize.toLocaleString("en-US")} mono />
              <Field label="Source" value={lead.source} />
              <Field label="ID" value={lead.id} mono />
            </dl>
            <div className="mt-4 border-t border-edge pt-3">
              <div className="text-xs text-ink-faint">Message</div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                {lead.message}
              </p>
            </div>
          </div>
        </section>

        {/* Right: pipeline output */}
        <section className="space-y-4">
          <Card title="Enrichment" loading={r?.statuses.enrich === "running"}>
            {r?.enrichment ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <Field label="Industry" value={r.enrichment.industry} />
                <Field label="Seniority" value={r.enrichment.seniority} />
                <div className="col-span-2">
                  <Field label="Likely use case" value={r.enrichment.useCase} />
                </div>
              </dl>
            ) : (
              <Empty />
            )}
          </Card>

          <Card title="Score" loading={r?.statuses.score === "running"}>
            {r?.score ? (
              <div className="flex items-start gap-4">
                <div className="text-center">
                  <div className="font-mono text-3xl tracking-tight">
                    <ScoreBadge score={r.score.score} />
                  </div>
                  <div className="mt-0.5 text-[11px] uppercase text-ink-faint">
                    {r.score.intent} intent
                  </div>
                </div>
                <p className="flex-1 text-sm leading-relaxed text-ink-dim">
                  {r.score.rationale}
                </p>
              </div>
            ) : (
              <Empty />
            )}
          </Card>

          <Card title="Routing (rules, not LLM)" loading={r?.statuses.route === "running"}>
            {r?.route ? (
              <div className="flex items-center gap-3 text-sm">
                <RouteChip target={r.route.target} />
                <span className="text-ink">{r.route.owner}</span>
                <span className="text-xs text-ink-faint">{r.route.reason}</span>
              </div>
            ) : (
              <Empty />
            )}
          </Card>

          <Card title="First-touch draft" loading={r?.statuses.draft === "running"}>
            {r?.draft ? (
              r.route?.target === "No action" ? (
                <p className="text-sm text-ink-faint">
                  No draft: routed to “No action”, so nobody should spend time
                  emailing this one.
                </p>
              ) : (
                <textarea
                  value={r.draft.email}
                  onChange={(e) => updateDraft(lead.id, e.target.value)}
                  rows={7}
                  className="w-full resize-y rounded-md border border-edge bg-surface p-3 text-sm leading-relaxed text-ink focus-visible:border-accent focus-visible:outline-none"
                />
              )
            ) : (
              <Empty />
            )}
          </Card>
        </section>
      </div>
    </div>
  );
}

function Card({
  title,
  loading,
  children,
}: {
  title: string;
  loading?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-edge bg-panel/60 p-4">
      <h2 className="text-xs text-ink-faint">{title}</h2>
      <div className="mt-3">
        {loading ? (
          <div className="space-y-2">
            <div className="h-3.5 w-3/4 animate-pulse-soft rounded bg-edge" />
            <div className="h-3.5 w-1/2 animate-pulse-soft rounded bg-edge" />
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-ink-faint">{label}</dt>
      <dd className={`mt-0.5 text-ink ${mono ? "font-mono text-xs" : "text-sm"}`}>{value}</dd>
    </div>
  );
}

function Empty() {
  return <p className="text-sm text-ink-faint">Run the pipeline to populate.</p>;
}
