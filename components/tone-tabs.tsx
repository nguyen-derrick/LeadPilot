"use client";

import { usePilot } from "@/lib/store";
import { TONES } from "@/lib/types";

/** Picking a tone writes this email again, and sets the tone for later runs. */
export function ToneTabs({ leadId, disabled }: { leadId: string; disabled?: boolean }) {
  const { results, redraft } = usePilot();
  const tone = results[leadId]?.draft?.tone;
  return (
    <div className="lp-tabs" role="group" aria-label="Email Tone">
      {TONES.map((t) => (
        <button key={t.id} type="button" title={t.hint} disabled={disabled} aria-pressed={tone === t.id} onClick={() => redraft(leadId, t.id)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
