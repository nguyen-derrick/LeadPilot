import { describe, expect, it } from "vitest";
import { resultsToCsv } from "@/lib/export";
import { SEED_LEADS } from "@/lib/leads";
import { mockDraft, mockEnrich, mockScore } from "@/lib/mock";
import { checkEmail } from "@/lib/quality";
import { routeLead } from "@/lib/rules";
import { DEFAULT_RULES, emptyResult, type Lead, type LeadResult } from "@/lib/types";

const lead = (over: Partial<Lead> = {}): Lead => ({
  id: "X-1",
  name: "Dana Reyes",
  email: "dana@acme.io",
  company: "Acme",
  title: "VP Engineering",
  companySize: 400,
  source: "pricing page",
  message: "Our Amplitude contract is up in March and we need pricing by end of Q1.",
  ...over,
});

function processed(l: Lead): LeadResult {
  const enrichment = mockEnrich(l);
  const score = mockScore(l, enrichment);
  const route = routeLead(l, score, DEFAULT_RULES);
  return {
    ...emptyResult(),
    statuses: { enrich: "done", score: "done", route: "done", draft: "done" },
    enrichment,
    score,
    route,
    draft: mockDraft(l, enrichment, score, route, "direct"),
  };
}

/** Split a CSV row the way a spreadsheet would, honouring quotes. */
function cells(row: string): string[] {
  const out: string[] = [];
  let curr = "";
  let inQuotes = false;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        curr += '"';
        i++;
      } else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      out.push(curr);
      curr = "";
    } else curr += ch;
  }
  out.push(curr);
  return out;
}

/** Rows as a spreadsheet sees them: a quoted newline does not end a record. */
function records(csv: string): string[] {
  const out: string[] = [];
  let curr = "";
  let inQuotes = false;
  for (const ch of csv) {
    if (ch === '"') inQuotes = !inQuotes;
    if (ch === "\n" && !inQuotes) {
      out.push(curr);
      curr = "";
    } else curr += ch;
  }
  out.push(curr);
  return out;
}

const HEADER_COUNT = 19;

describe("resultsToCsv", () => {
  it("writes a header and one record per lead", () => {
    const leads = [lead({ id: "A" }), lead({ id: "B" })];
    const rows = records(
      resultsToCsv(leads, { A: processed(leads[0]), B: processed(leads[1]) })
    );
    expect(rows).toHaveLength(3);
    expect(cells(rows[0])).toHaveLength(HEADER_COUNT);
    expect(cells(rows[0])[0]).toBe("id");
  });

  it("gives every record the same column count as the header", () => {
    // The whole point of an export is that it opens cleanly. A ragged row is
    // worse than a missing one, because nothing complains until the import.
    const results = Object.fromEntries(SEED_LEADS.map((l) => [l.id, processed(l)]));
    const rows = records(resultsToCsv(SEED_LEADS, results));
    expect(rows).toHaveLength(SEED_LEADS.length + 1);
    for (const row of rows) expect(cells(row)).toHaveLength(HEADER_COUNT);
  });

  it("survives the email body's newlines, commas and quotes", () => {
    const l = lead();
    const rows = records(resultsToCsv([l], { [l.id]: processed(l) }));
    const body = cells(rows[1])[17];
    expect(body).toContain("\n");
    expect(body).toBe(processed(l).draft!.body);
  });

  it("escapes a field that itself contains quotes", () => {
    const l = lead({ company: 'Acme "Labs", Inc.' });
    const row = records(resultsToCsv([l], { [l.id]: processed(l) }))[1];
    expect(cells(row)[3]).toBe('Acme "Labs", Inc.');
  });

  it("carries the linter score so the export is reviewable", () => {
    const l = lead();
    const result = processed(l);
    const expected = checkEmail(
      { subject: result.draft!.subject, body: result.draft!.body },
      l
    ).score;
    const row = records(resultsToCsv([l], { [l.id]: result }))[1];
    expect(cells(row)[18]).toBe(String(expected));
    expect(expected).toBe(100);
  });

  it("exports an unprocessed lead with blanks, not the string 'undefined'", () => {
    const l = lead();
    const row = records(resultsToCsv([l], {}))[1];
    const values = cells(row);
    expect(values.slice(0, 7)).toEqual([
      "X-1",
      "Dana Reyes",
      "dana@acme.io",
      "Acme",
      "VP Engineering",
      "400",
      "pricing page",
    ]);
    expect(values.slice(7)).toEqual(Array(HEADER_COUNT - 7).fill(""));
  });

  it("leaves the owner and SLA blank for a lead nobody is chasing", () => {
    const l = lead({ message: "Are you hiring? Here is my resume." });
    const result = processed(l);
    const row = records(resultsToCsv([l], { [l.id]: result }))[1];
    expect(cells(row)[13]).toBe("No action");
    expect(cells(row)[14]).toBe("");
    expect(cells(row)[15]).toBe("");
  });

  it("returns just the header for an empty queue", () => {
    expect(records(resultsToCsv([], {}))).toHaveLength(1);
  });
});
