"use client";

import { useEffect, useRef, useState } from "react";
import { FileCsv, X } from "@phosphor-icons/react";
import { parseLeadsCsv } from "@/lib/csv";
import { usePilot } from "@/lib/store";

/** Laid out like a Clay table export, so the example is also a test of it. */
const SAMPLE = `First Name,Last Name,Job Title,Company Name,Employee Count,Work Email,Latest Funding,Technologies,Notes
Dana,Reyes,VP Product,Copperline,340,dana@example.com,Series B,Mixpanel,"Replacing our reporting tool this quarter. Can we get a demo?"
Sam,Otieno,Student,None,,sam@example.com,,,Doing coursework on analytics`;

export function ImportLeadsDialog({ open, onClose, onImported }: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const { importLeads, live } = usePilot();
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);

  // The built-in dialog keeps focus inside and closes on Escape.
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  const change = (value: string) => {
    setText(value);
    setErrors([]);
  };

  const load = () => {
    const parsed = parseLeadsCsv(text);
    if (parsed.leads.length === 0) {
      setErrors(parsed.errors);
      return;
    }
    importLeads(parsed.leads);
    change("");
    onImported();
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      className="lp-dialog"
      aria-labelledby="import-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id="import-title" className="text-[20px] font-semibold tracking-tight">Import Leads</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="s-theme flex-none"><X size={18} /></button>
      </div>
      <p className="mt-1 text-ink-dim">
        Export a table from Clay, or any spreadsheet, as a CSV file. Columns such as job title, funding and tools are
        matched for you, and anything missing is left empty.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className="s-btn lp-small" onClick={() => file.current?.click()}>
          <FileCsv size={17} aria-hidden="true" /> Choose CSV File
        </button>
        <button type="button" className="s-btn lp-small" onClick={() => change(SAMPLE)}>Use an Example</button>
        <input
          ref={file} type="file" accept=".csv,text/csv" hidden
          onChange={async (e) => {
            const chosen = e.target.files?.[0];
            e.target.value = "";
            if (chosen) change(await chosen.text());
          }}
        />
      </div>

      <label className="mt-4 block">
        <span className="lp-label">Or Paste It Here</span>
        <textarea
          value={text} onChange={(e) => change(e.target.value)} rows={7} spellCheck={false}
          placeholder={"Name,Email,Company,Title,Company Size,Source,Message"}
          className="lp-input mt-1.5 resize-y font-mono" style={{ fontSize: 14 }}
        />
      </label>

      {errors.length > 0 && (
        <ul role="alert" className="mt-3 rounded-xl bg-bad-soft px-4 py-3 text-bad">
          {errors.slice(0, 5).map((err) => <li key={err}>{err}</li>)}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <span className="s-sub mr-auto">{live ? "Leads are sent to Claude to be scored." : "Nothing is saved on a server."}</span>
        <button type="button" onClick={load} disabled={!text.trim()} className="s-btn s-btn-main">Import and Enrich</button>
      </div>
    </dialog>
  );
}
