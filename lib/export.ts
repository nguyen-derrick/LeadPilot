import { checkEmail } from "./quality";
import type { DetailField, Lead, LeadResult } from "./types";

const COLUMNS = [
  "id",
  "name",
  "email",
  "company",
  "title",
  "company_size",
  "source",
  "industry",
  "seniority",
  "use_case",
  "score",
  "intent",
  "rationale",
  "route",
  "owner",
  "sla_hours",
  "email_subject",
  "email_body",
  "email_quality",
  "first_look_score",
  "funding",
  "tools",
  "buying_signal",
] as const;

function cell(value: unknown): string {
  if (value === undefined || value === null) return "";
  const s = String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per lead, with the score, the reason, the owner and the email. */
export function resultsToCsv(
  leads: Lead[],
  results: Record<string, LeadResult>
): string {
  const rows = [COLUMNS.join(",")];

  for (const lead of leads) {
    const r = results[lead.id];
    const added = (field: DetailField) => r?.enrichment?.details?.find((d) => d.field === field)?.value;
    const quality =
      r?.draft !== undefined
        ? checkEmail({ subject: r.draft.subject, body: r.draft.body }, lead).score
        : "";

    rows.push(
      [
        lead.id,
        lead.name,
        lead.email,
        lead.company,
        lead.title,
        lead.sizeUnknown ? "" : lead.companySize,
        lead.source,
        r?.enrichment?.industry,
        r?.enrichment?.seniority,
        r?.enrichment?.useCase,
        r?.score?.score,
        r?.score?.intent,
        r?.score?.rationale,
        r?.route?.target,
        r?.route?.target === "No action" ? "" : r?.route?.owner,
        r?.route?.slaHours ?? "",
        r?.draft?.subject,
        r?.draft?.body,
        quality,
        r?.before?.score,
        added("funding"),
        added("tools"),
        added("signal"),
      ]
        .map(cell)
        .join(",")
    );
  }

  return rows.join("\n");
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
