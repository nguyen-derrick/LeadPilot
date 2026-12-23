"use client";

import { useState } from "react";
import { Stop, UploadSimple } from "@phosphor-icons/react";
import { Sparkle } from "@/components/icons";
import { ImportLeadsDialog } from "@/components/import-leads";
import { LeadList, type View } from "@/components/lead-list";
import { AboutTool, Intro } from "@/components/shell";
import { Workbench } from "@/components/workbench";
import { SAMPLE_FACTS } from "@/lib/details";
import { rankLeads } from "@/lib/pipeline";
import { usePilot } from "@/lib/store";

export default function LeadsPage() {
  const { leads, results, live, running, progress, selectedId, runAll, cancelRun } = usePilot();
  const [importing, setImporting] = useState(false);
  const [view, setView] = useState<View>("all");

  const imported = leads.some((l) => !(l.id in SAMPLE_FACTS));
  const ranked = rankLeads(leads, results);
  const current = ranked.find((r) => r.lead.id === selectedId) ?? ranked[0];

  return (
    <>
      <Intro
        title={"Know Which Sales\u00a0Lead to\u00a0Call\u00a0First"}
        actions={
          <>
            <button type="button" className="s-btn" onClick={() => setImporting(true)}>
              <UploadSimple size={18} aria-hidden="true" /> Import Leads
            </button>
            {progress ? (
              <button type="button" className="s-btn" onClick={cancelRun}>
                <Stop size={17} weight="fill" aria-hidden="true" /> Stop, {progress.done} of {progress.total} Done
              </button>
            ) : (
              <button type="button" className="s-btn" onClick={runAll} disabled={running}>
                <span className="text-brand"><Sparkle size={17} /></span> Enrich All {leads.length}
              </button>
            )}
          </>
        }
      >
        AI workflow that enriches each new sales lead, scores it, and drafts the first email. Clear rules, not AI, choose
        who follows up, so each handoff can be explained.
      </Intro>

      <Workbench row={current} ranked={ranked} onImport={() => setImporting(true)} />

      <p className="s-sub mt-3">
        {imported
          ? "The first 24 leads and their added details are sample data. Imported leads only use what is in their own row."
          : "All leads and added details are sample data."}{" "}
        {live
          ? "First looks use fixed logic, and enriching a lead calls the Claude API."
          : "This public version uses fixed logic, not live AI. With a key, the same prompts go to the Claude API."}
      </p>

      <LeadList ranked={ranked} currentId={current.lead.id} view={view} setView={setView} />

      <AboutTool
        steps={[
          ["Enrich", "AI reads the message, and lookups add details such as funding and tools."],
          ["Score and Assign", "AI gives a score with reasons. Rules pick who follows up."],
          ["Write and Check", "AI drafts the email, then six checks review the wording."],
        ]}
        skills={[
          ["Skills", [
            "Prompt Engineering", "AI Workflow Design", "Structured Outputs", "Lead Enrichment", "Lead Scoring",
            "Email Outreach", "Go-to-Market", "UX Design", "Process Thinking", "Clear Communication", "Problem Solving",
            "Attention to Detail",
          ]],
          ["Software and Libraries", [
            "Claude API", "Claude Opus", "Claude Code", "Clay", "Next.js", "React", "TypeScript", "Tailwind CSS", "Vitest",
            "GitHub Actions", "Vercel",
          ]],
        ]}
      />

      <ImportLeadsDialog open={importing} onClose={() => setImporting(false)} onImported={() => setView("imported")} />
    </>
  );
}
