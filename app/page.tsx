"use client";

import { useState } from "react";
import { Play, Stop, UploadSimple } from "@phosphor-icons/react";
import { BestLead } from "@/components/best-lead";
import { ImportLeadsDialog } from "@/components/import-leads";
import { LeadList, type View } from "@/components/lead-list";
import { AboutTool, Intro } from "@/components/shell";
import { rankLeads } from "@/lib/pipeline";
import { usePilot } from "@/lib/store";

export default function LeadsPage() {
  const { leads, results, live, running, progress, runAll, cancelRun } = usePilot();
  const [importing, setImporting] = useState(false);
  const [view, setView] = useState<View>("all");

  const ranked = rankLeads(leads, results);
  const best = ranked.find((r) => r.rank === 1);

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
              <button type="button" className="s-btn s-btn-main" onClick={runAll} disabled={running}>
                <Play size={17} weight="fill" aria-hidden="true" /> Run It Again
              </button>
            )}
          </>
        }
      >
        AI pipeline that scores each new sales lead and drafts the first email. Clear rules, not AI, choose who follows
        up, so each handoff can be explained.
      </Intro>

      {best?.result && <BestLead key={best.lead.id} lead={best.lead} result={best.result} total={leads.length} />}

      <p className="s-sub mt-3">
        {live
          ? "Connected to the Claude API. The leads you see on arrival use fixed logic; run them again for live results."
          : "This public version uses fixed logic, not live AI. With a key, the same steps call the Claude API."}
      </p>

      <LeadList ranked={ranked} bestId={best?.lead.id} view={view} setView={setView} />

      <AboutTool
        steps={[
          ["Bring In Leads", "Import a CSV file from Clay or any spreadsheet."],
          ["Score Each One", "AI reads the message and gives a score with reasons."],
          ["Pick Who Follows Up", "Rules use the score and company size."],
          ["Draft the Email", "AI writes it, then six checks review the wording."],
        ]}
        tools={["Claude API", "Clay", "Lead Scoring", "Lead Routing", "Email Outreach", "Go-to-Market"]}
      />

      <ImportLeadsDialog open={importing} onClose={() => setImporting(false)} onImported={() => setView("imported")} />
    </>
  );
}
