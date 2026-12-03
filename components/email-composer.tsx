"use client";

import { useMemo, useState } from "react";
import { Check, Copy, EnvelopeSimple } from "@phosphor-icons/react";
import { CheckGlyph } from "./chips";
import { checkEmail, WORD_LIMIT } from "@/lib/quality";
import { usePilot } from "@/lib/store";
import type { Draft, Lead } from "@/lib/types";

type TabId = "first" | "f0" | "f1";

/**
 * The composer shows the draft and its audit side by side. The checks run on
 * every keystroke against the hand-edited text too, so the rep's own edits
 * are held to the same bar as the model's output.
 */
export function EmailComposer({
  lead,
  draft,
  onRerun,
  rerunning,
}: {
  lead: Lead;
  draft: Draft;
  onRerun: () => void;
  rerunning: boolean;
}) {
  const { updateDraft } = usePilot();
  const [tab, setTab] = useState<TabId>("first");
  const [copied, setCopied] = useState(false);

  const active = useMemo(() => {
    if (tab === "first") return { subject: draft.subject, body: draft.body };
    const idx = tab === "f0" ? 0 : 1;
    const f = draft.followUps[idx];
    return f ? { subject: f.subject, body: f.body } : { subject: "", body: "" };
  }, [tab, draft]);

  const report = useMemo(() => checkEmail(active, lead), [active, lead]);

  const setActive = (patch: { subject?: string; body?: string }) => {
    if (tab === "first") {
      updateDraft(lead.id, patch);
      return;
    }
    const idx = tab === "f0" ? 0 : 1;
    const followUps = draft.followUps.map((f, i) =>
      i === idx ? { ...f, ...patch } : f
    );
    updateDraft(lead.id, { followUps });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        `Subject: ${active.subject}\n\n${active.body}`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard blocked; the text is selectable in the textarea */
    }
  };

  const mailto = `mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(
    active.subject
  )}&body=${encodeURIComponent(active.body)}`;

  const activeFollowUp =
    tab === "f0" ? draft.followUps[0] : tab === "f1" ? draft.followUps[1] : null;

  const tabs: { id: TabId; label: string }[] = [
    { id: "first", label: "First touch" },
    { id: "f0", label: `Day ${draft.followUps[0]?.day ?? 3}` },
    { id: "f1", label: `Day ${draft.followUps[1]?.day ?? 8}` },
  ];

  const barTone =
    report.score >= 85 ? "bg-ok" : report.score >= 60 ? "bg-warn" : "bg-bad";

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-panel-2 px-4 py-2.5">
        <div className="flex items-center gap-0.5 rounded-lg border border-edge bg-panel p-0.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={`rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors ${
                tab === t.id ? "bg-canvas-2 text-ink" : "text-ink-dim hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="chip border-edge bg-panel text-ink-dim">
            {draft.tone}
          </span>
          <button onClick={copy} className="btn btn-ghost px-2 py-1 text-[11px]">
            {copied ? <Check size={12} weight="bold" /> : <Copy size={12} />}
            {copied ? "Copied" : "Copy"}
          </button>
          <a href={mailto} className="btn btn-ghost px-2 py-1 text-[11px]">
            <EnvelopeSimple size={12} />
            Open
          </a>
          <button
            onClick={onRerun}
            disabled={rerunning}
            className="btn btn-ghost px-2 py-1 text-[11px]"
          >
            {rerunning ? "Rewriting…" : "Rewrite"}
          </button>
        </div>
      </div>

      {activeFollowUp && (
        <p className="border-b border-edge bg-canvas-2/60 px-4 py-2 text-[11px] leading-relaxed text-ink-dim">
          <span className="font-medium text-ink">Why this exists: </span>
          {activeFollowUp.angle}
        </p>
      )}

      <div className="space-y-3 p-4">
        <label className="block">
          <span className="text-[11px] font-medium text-ink-faint">Subject</span>
          <input
            value={active.subject}
            onChange={(e) => setActive({ subject: e.target.value })}
            className="input mt-1 font-medium"
          />
        </label>

        <label className="block">
          <div className="flex items-baseline justify-between">
            <span className="text-[11px] font-medium text-ink-faint">Body</span>
            <span
              className={`font-mono text-[10px] tabular-nums ${
                report.wordCount > WORD_LIMIT ? "text-bad" : "text-ink-faint"
              }`}
            >
              {report.wordCount}/{WORD_LIMIT} words
            </span>
          </div>
          <textarea
            value={active.body}
            onChange={(e) => setActive({ body: e.target.value })}
            rows={11}
            spellCheck
            className="input mt-1 resize-y leading-relaxed"
          />
        </label>
      </div>

      {/* The audit. Visible by default: a check nobody sees changes nothing. */}
      <div className="border-t border-edge bg-panel-2 px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-medium text-ink-dim">
            Quality checks
          </span>
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-24 overflow-hidden rounded-full bg-canvas-2">
              <span
                className={`block h-full rounded-full transition-all duration-500 ${barTone}`}
                style={{ width: `${report.score}%` }}
              />
            </span>
            <span className="font-mono text-[11px] tabular-nums text-ink">
              {report.passed}/{report.total}
            </span>
          </div>
        </div>

        <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
          {report.checks.map((c) => (
            <li key={c.id} className="flex items-start gap-2">
              <CheckGlyph level={c.level} />
              <span className="min-w-0 text-[11px] leading-snug">
                <span className="text-ink">{c.label}</span>
                <span className="text-ink-faint"> · {c.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
