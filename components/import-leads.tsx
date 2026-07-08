"use client";

import { useState } from "react";
import { parseLeadsCsv } from "@/lib/csv";
import { usePilot } from "@/lib/store";

const SAMPLE = `name,email,company,title,company_size,source,message
Dana Reyes,dana@copperlinehq.com,Copperline,VP Product,340,demo request,"Replacing our BI hack, want funnels by Q2, budget approved"
Sam Otieno,s.otieno@gmail.com,none,student,1,ebook download,doing coursework on analytics`;

export function ImportLeadsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { importLeads } = usePilot();
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<string[]>([]);

  if (!open) return null;

  const load = () => {
    const { leads, errors } = parseLeadsCsv(text);
    if (leads.length === 0) {
      setErrors(errors.length ? errors : ["No parseable rows."]);
      return;
    }
    importLeads(leads);
    setText("");
    setErrors([]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Paste leads CSV"
    >
      <div
        className="w-full max-w-xl rounded-lg border border-edge-strong bg-panel p-5 shadow-2xl shadow-black/50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium text-ink">Paste leads</h2>
          <button
            onClick={onClose}
            className="text-ink-faint transition-colors hover:text-ink"
            aria-label="Close"
          >
            ×
          </button>
        </div>
        <p className="mb-3 text-xs leading-relaxed text-ink-dim">
          Columns:{" "}
          <code className="font-mono text-ink">
            name,email,company,title,company_size,source,message
          </code>
          . Header row optional; quote fields containing commas.
        </p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={SAMPLE}
          spellCheck={false}
          rows={8}
          className="w-full resize-y rounded-md border border-edge bg-surface p-3 font-mono text-xs text-ink placeholder:text-ink-faint focus-visible:border-accent focus-visible:outline-none"
        />
        <div className="mt-3 flex justify-end gap-2">
          <button
            onClick={load}
            disabled={text.trim().length === 0}
            className="rounded-md bg-accent px-4 py-1.5 text-xs font-medium text-surface transition-transform active:scale-[0.98] disabled:opacity-40"
          >
            Add to queue
          </button>
        </div>
        {errors.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-md border border-bad/40 bg-bad/10 p-3 text-xs text-bad">
            {errors.slice(0, 5).map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
