"use client";

import { useState } from "react";
import { Check, EnvelopeSimple, Warning } from "@phosphor-icons/react";
import { CopyButton } from "./copy-button";
import { Sparkle } from "./icons";
import { ToneTabs } from "./tone-tabs";
import { checkEmail, WORD_LIMIT, type QualityReport } from "@/lib/quality";
import { usePilot } from "@/lib/store";
import type { Draft, Lead } from "@/lib/types";

/** The first email and its two follow-ups, all editable, checked as you type. */
export function EmailComposer({ lead, draft, busy, writing }: {
  lead: Lead; draft: Draft; busy: boolean; writing: boolean;
}) {
  const { updateDraft } = usePilot();
  /** 0 is the first email. 1 and 2 are the follow-ups. */
  const [tab, setTab] = useState(0);
  const followUp = tab > 0 ? draft.followUps[tab - 1] : undefined;
  const { subject, body } = followUp ?? draft;
  const report = checkEmail({ subject, body }, lead, tab > 0);

  const edit = (change: { subject?: string; body?: string }) =>
    updateDraft(
      lead.id,
      followUp ? { followUps: draft.followUps.map((f) => (f === followUp ? { ...f, ...change } : f)) } : change
    );

  const mailto = `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <section className="lp-email p-4 md:p-5" aria-label="Email Draft">
      <span className="lp-badge" aria-hidden="true"><Sparkle size={25} twin /></span>
      <h2 className="s-h2" style={{ color: "var(--brand)" }}>AI Email Draft</h2>

      <div className="lp-tabs mt-3" role="group" aria-label="Which Email">
        {["First Email", ...draft.followUps.map((f) => `Day ${f.day}`)].map((label, i) => (
          <button key={label} type="button" aria-pressed={tab === i} onClick={() => setTab(i)}>{label}</button>
        ))}
      </div>
      {followUp && <p className="s-sub mt-2">{followUp.angle}</p>}

      <div className={writing ? "lp-busy" : ""} aria-busy={writing}>
        <label className="mt-3 block">
          <span className="lp-label">Subject</span>
          <input value={subject} onChange={(e) => edit({ subject: e.target.value })} className="lp-input mt-1" />
        </label>
        <label className="mt-3 block">
          <span className="flex justify-between">
            <span className="lp-label">Message</span>
            <span className={`text-[14px] ${report.wordCount > WORD_LIMIT ? "text-bad" : "text-ink-dim"}`}>
              {report.wordCount} of {WORD_LIMIT} words
            </span>
          </span>
          <textarea
            value={body} onChange={(e) => edit({ body: e.target.value })} rows={11} spellCheck
            className="lp-input lp-grow mt-1 resize-y leading-relaxed"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:w-auto">
          <p className="lp-label mb-1">Rewrite in Another Tone</p>
          <ToneTabs leadId={lead.id} disabled={busy} />
        </div>
        <div className="flex gap-2">
          <CopyButton label="Copy Email" text={`Subject: ${subject}\n\n${body}`} />
          <a href={mailto} className="s-btn lp-small"><EnvelopeSimple size={17} aria-hidden="true" /> Open in Mail</a>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-edge bg-panel px-4 py-3">
        <h3 className="font-semibold">{report.passed} of {report.total} Checks Passed</h3>
        <div className="mt-2"><Checks report={report} /></div>
      </div>
    </section>
  );
}

/** Each fixed check, with what it found in this email. */
export function Checks({ report }: { report: QualityReport }) {
  return (
    <ul className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
      {report.checks.map((c) => (
        <li key={c.id} className="flex items-start gap-2 text-[14px] leading-snug">
          {c.level === "pass"
            ? <Check size={16} weight="bold" className="mt-px flex-none text-good" aria-label="Passed" />
            : <Warning size={16} weight="bold" className={`mt-px flex-none ${c.level === "warn" ? "text-warn" : "text-bad"}`} aria-label="Needs a look" />}
          <span>{c.label}<span className="block text-ink-dim">{c.detail}</span></span>
        </li>
      ))}
    </ul>
  );
}
