"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "@phosphor-icons/react";
import {
  IntentChip,
  RouteChip,
  ScoreRing,
  StageChip,
} from "@/components/chips";
import { EmailComposer } from "@/components/email-composer";
import { ToneSelect } from "@/components/tone-select";
import { usePilot } from "@/lib/store";
import { STAGES, type LeadResult } from "@/lib/types";

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const { leads, results, runLead } = usePilot();

  const lead = leads.find((l) => l.id === params.id);
  if (!lead) {
    return (
      <div className="py-24 text-center">
        <p className="text-sm text-ink-dim">That lead is not in the queue.</p>
        <Link href="/" className="btn btn-ghost mt-3">
          Back to inbox
        </Link>
      </div>
    );
  }

  const r = results[lead.id];
  const anyRunning = r
    ? Object.values(r.statuses).some((s) => s === "running")
    : false;
  const total = r?.timings
    ? Object.values(r.timings).reduce((a, b) => a + (b ?? 0), 0)
    : 0;

  const initials = lead.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Link href="/" aria-label="Back to inbox" className="btn btn-ghost mt-1 px-2 py-1.5">
            <ArrowLeft size={14} weight="bold" />
          </Link>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-canvas-2 text-[13px] font-semibold text-ink-dim">
            {initials || "?"}
          </span>
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight text-ink">
              {lead.name}
            </h1>
            <p className="mt-0.5 text-[13px] text-ink-dim">
              {lead.title} · {lead.company} ·{" "}
              {lead.companySize.toLocaleString("en-US")} people
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToneSelect />
          <button
            onClick={() => runLead(lead.id)}
            disabled={anyRunning}
            className="btn btn-primary"
          >
            {anyRunning
              ? "Running…"
              : r?.statuses.draft === "done"
                ? "Re-run pipeline"
                : "Run pipeline"}
          </button>
        </div>
      </div>

      {/* Stage timeline */}
      <div className="card flex flex-wrap items-center gap-x-2 gap-y-2 px-4 py-3">
        {STAGES.map((s, i) => (
          <div key={s.id} className="flex items-center gap-2">
            <div className="flex flex-col gap-1">
              <StageChip
                label={s.label}
                status={r?.statuses[s.id] ?? "queued"}
                ms={r?.timings?.[s.id]}
              />
              <span className="pl-1 font-mono text-[9px] text-ink-faint">
                {r?.timings?.[s.id] != null
                  ? `${r.timings[s.id]} ms`
                  : s.kind === "code"
                    ? "rules"
                    : "—"}
              </span>
            </div>
            {i < STAGES.length - 1 && (
              <span className="text-ink-faint" aria-hidden>
                →
              </span>
            )}
          </div>
        ))}
        {total > 0 && (
          <span className="ml-auto font-mono text-[11px] text-ink-faint">
            {total} ms total
          </span>
        )}
      </div>

      {r?.error && (
        <div className="rounded-xl border border-bad/40 bg-bad-soft px-4 py-3 text-[12px] text-bad">
          {r.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Left: what actually arrived */}
        <section className="space-y-4">
          <div className="card p-4">
            <h2 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">
              Raw inbound
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              <Field label="Email" value={lead.email} mono />
              <Field label="Source" value={lead.source} />
              <Field label="Company" value={lead.company} />
              <Field
                label="Headcount"
                value={lead.companySize.toLocaleString("en-US")}
                mono
              />
            </dl>
            <div className="mt-4 rounded-lg border border-edge bg-canvas-2 p-3">
              <div className="text-[10px] uppercase tracking-wide text-ink-faint">
                Their message
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
                {lead.message}
              </p>
            </div>
          </div>

          <Card title="Enrichment" loading={r?.statuses.enrich === "running"}>
            {r?.enrichment ? (
              <div className="space-y-3">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                  <Field label="Industry" value={r.enrichment.industry} />
                  <Field label="Seniority" value={r.enrichment.seniority} />
                </dl>
                <div>
                  <dt className="text-[10px] uppercase tracking-wide text-ink-faint">
                    Likely use case
                  </dt>
                  <dd className="mt-1 text-[13px] leading-relaxed text-ink">
                    {r.enrichment.useCase}
                  </dd>
                </div>
                {r.enrichment.signals.length > 0 && (
                  <div>
                    <dt className="text-[10px] uppercase tracking-wide text-ink-faint">
                      Signals in their own words
                    </dt>
                    <dd className="mt-1.5 flex flex-wrap gap-1">
                      {r.enrichment.signals.map((s) => (
                        <span
                          key={s}
                          className="chip border-violet/25 bg-violet-soft text-violet"
                        >
                          {s}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
              </div>
            ) : (
              <Empty />
            )}
          </Card>
        </section>

        {/* Right: what the pipeline decided */}
        <section className="space-y-4">
          <Card title="Score" loading={r?.statuses.score === "running"}>
            {r?.score ? (
              <div className="flex items-start gap-4">
                <ScoreRing score={r.score.score} intent={r.score.intent} />
                <div className="min-w-0 flex-1 space-y-2">
                  <IntentChip intent={r.score.intent} />
                  <p className="text-[13px] leading-relaxed text-ink">
                    {r.score.rationale}
                  </p>
                  <p className="text-[11px] leading-relaxed text-ink-dim">
                    <span className="font-medium text-ink-faint">
                      Would move this score:{" "}
                    </span>
                    {r.score.missing}
                  </p>
                </div>
              </div>
            ) : (
              <Empty />
            )}
          </Card>

          <Card
            title="Routing"
            badge="deterministic rules, not the model"
            loading={r?.statuses.route === "running"}
          >
            {r?.route ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <RouteChip target={r.route.target} />
                  <span className="text-[13px] text-ink">{r.route.owner}</span>
                  {r.route.slaHours != null && (
                    <span className="chip border-edge bg-canvas-2 text-ink-dim">
                      {r.route.slaHours}h SLA
                    </span>
                  )}
                </div>
                <p className="font-mono text-[11px] leading-relaxed text-ink-faint">
                  {r.route.reason}
                </p>
              </div>
            ) : (
              <Empty />
            )}
          </Card>

          {r?.statuses.draft === "running" ? (
            <Card title="First touch" loading>
              <Empty />
            </Card>
          ) : r?.draft ? (
            <EmailComposer
              lead={lead}
              draft={r.draft}
              rerunning={anyRunning}
              onRerun={() => runLead(lead.id)}
            />
          ) : (
            <NoDraft result={r} />
          )}
        </section>
      </div>
    </div>
  );
}

function NoDraft({ result }: { result?: LeadResult }) {
  if (result?.route?.target === "No action") {
    return (
      <div className="card border-dashed p-6 text-center">
        <p className="text-[13px] font-medium text-ink">No draft, on purpose.</p>
        <p className="mx-auto mt-1 max-w-sm text-[12px] leading-relaxed text-ink-dim">
          This lead scored below the nurture floor, so the pipeline stops before
          drafting. Writing an email nobody should send is the expensive kind of
          automation.
        </p>
      </div>
    );
  }
  return (
    <Card title="First touch">
      <Empty />
    </Card>
  );
}

function Card({
  title,
  badge,
  loading,
  children,
}: {
  title: string;
  badge?: string;
  loading?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">
          {title}
        </h2>
        {badge && (
          <span className="chip border-edge bg-canvas-2 text-[10px] text-ink-faint">
            {badge}
          </span>
        )}
      </div>
      <div className="mt-3">
        {loading ? (
          <div className="space-y-2">
            <div className="skeleton h-3 w-3/4 rounded" />
            <div className="skeleton h-3 w-1/2 rounded" />
            <div className="skeleton h-3 w-2/3 rounded" />
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  mono,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-wide text-ink-faint">
        {label}
      </dt>
      <dd
        className={`mt-0.5 truncate text-ink ${mono ? "font-mono text-[11px]" : "text-[13px]"}`}
        title={value}
      >
        {value}
      </dd>
    </div>
  );
}

function Empty() {
  return (
    <p className="text-[12px] text-ink-faint">Run the pipeline to populate this.</p>
  );
}
