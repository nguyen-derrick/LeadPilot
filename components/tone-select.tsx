"use client";

import { usePilot } from "@/lib/store";
import { TONES, type Tone } from "@/lib/types";

/**
 * Tone is a pipeline setting rather than something retyped per email, so it
 * lives next to the run controls and applies to every draft written after it
 * changes.
 */
export function ToneSelect({ compact = false }: { compact?: boolean }) {
  const { tone, setTone } = usePilot();
  const active = TONES.find((t) => t.id === tone);

  return (
    <label className="flex items-center gap-1.5" title={active?.hint}>
      {!compact && (
        <span className="text-[11px] text-ink-faint">Tone</span>
      )}
      <select
        value={tone}
        onChange={(e) => setTone(e.target.value as Tone)}
        aria-label="Email tone"
        className="input w-auto py-1.5"
      >
        {TONES.map((t) => (
          <option key={t.id} value={t.id}>
            {t.label}
          </option>
        ))}
      </select>
    </label>
  );
}
