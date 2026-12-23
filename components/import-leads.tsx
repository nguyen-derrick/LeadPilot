"use client";

import { useEffect, useRef, useState } from "react";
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
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // Escape to close and focus-on-open: a dialog you can only dismiss with the
  // mouse is a dialog that traps keyboard users.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    areaRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const load = () => {
    const { leads, errors: parseErrors } = parseLeadsCsv(text);
    if (leads.length === 0) {
      setErrors(parseErrors.length ? parseErrors : ["No parseable rows."]);
      return;
    }
    importLeads(leads);
    setText("");
    setErrors([]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Paste leads as CSV"
    >
      <div
        className="animate-rise w-full max-w-xl rounded-xl border border-edge-strong bg-panel p-5 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">Import Leads</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-dim">
              Columns:{" "}
              <code className="font-mono text-ink">
                name,email,company,title,company_size,source,message
              </code>
              . Exporting from Clay? Paste the whole CSV with its header row; the
              columns are matched for you.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="btn btn-quiet -mr-1 -mt-1 px-2 py-1 text-base leading-none"
          >
            ×
          </button>
        </div>

        <textarea
          ref={areaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={SAMPLE}
          spellCheck={false}
          rows={9}
          className="input resize-y font-mono text-[11.5px] leading-relaxed"
        />

        {errors.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-lg border border-bad/40 bg-bad-soft p-3 text-[11px] text-bad">
            {errors.slice(0, 5).map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} className="btn btn-ghost">
            Cancel
          </button>
          <button
            onClick={load}
            disabled={text.trim().length === 0}
            className="btn btn-primary"
          >
            Add to queue
          </button>
        </div>
      </div>
    </div>
  );
}
