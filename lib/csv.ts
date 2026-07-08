import type { Lead, LeadSource } from "./types";

/**
 * Parses pasted lead lists. Header row optional; expected columns:
 *   name,email,company,title,company_size,source,message
 * Values containing commas can be double-quoted.
 */
export function parseLeadsCsv(text: string): { leads: Lead[]; errors: string[] } {
  const errors: string[] = [];
  const leads: Lead[] = [];

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { leads, errors: ["Nothing to parse."] };

  let startIdx = 0;
  if (/name.*email/i.test(lines[0])) startIdx = 1;

  for (let i = startIdx; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 3) {
      errors.push(`Line ${i + 1}: expected at least name,email,company`);
      continue;
    }
    const [name, email, company, title = "", sizeRaw = "0", sourceRaw = "contact form", ...rest] =
      cols;
    const size = Number(sizeRaw.replace(/[^\d]/g, "")) || 1;
    const source = normalizeSource(sourceRaw);
    leads.push({
      id: `L-${Date.now().toString(36)}-${i}`,
      name: name || "Unknown",
      email: email || "unknown@example.com",
      company: company || "Unknown",
      title,
      companySize: size,
      source,
      message: rest.join(", ") || "(no message)",
    });
  }

  if (leads.length === 0 && errors.length === 0) errors.push("No data rows found.");
  return { leads, errors };
}

function normalizeSource(raw: string): LeadSource {
  const s = raw.toLowerCase();
  if (s.includes("demo")) return "demo request";
  if (s.includes("ebook") || s.includes("download")) return "ebook download";
  if (s.includes("pric")) return "pricing page";
  return "contact form";
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let curr = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        curr += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(curr.trim());
      curr = "";
    } else {
      curr += ch;
    }
  }
  out.push(curr.trim());
  return out;
}
