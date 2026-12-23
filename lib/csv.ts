import type { Lead, LeadSource } from "./types";

type Column = "name" | "first" | "last" | "email" | "company" | "title" | "size" | "source" | "message" | "funding" | "industry" | "tools";

/** Column order when the list has no header row. */
const DEFAULT_ORDER: Column[] = ["name", "email", "company", "title", "size", "source", "message"];

/** Header names we understand, including the usual ones in a Clay table export. */
const HEADERS: Record<Column, string[]> = {
  name: ["name", "full name", "person name", "contact name"],
  first: ["first name"],
  last: ["last name"],
  email: ["email", "work email", "email address", "business email"],
  company: ["company", "company name", "organization", "account name"],
  title: ["title", "job title", "headline"],
  size: ["company size", "employee count", "employees", "headcount", "number of employees", "size"],
  source: ["source", "lead source"],
  message: ["message", "notes", "comments", "comment"],
  // Columns Clay adds when a table has already been enriched there.
  funding: ["funding", "funding stage", "latest funding", "latest funding stage", "last funding round", "total funding", "total funding raised"],
  industry: ["industry", "company industry", "primary industry"],
  tools: ["technologies", "tech stack", "technology stack", "tools", "tools used"],
};

/**
 * Reads a pasted lead list. With a header row, columns can be in any order and
 * extra columns are ignored, so a table exported from Clay works as it is.
 * Without one, the order is DEFAULT_ORDER. Quote values that contain commas.
 */
export function parseLeadsCsv(text: string): { leads: Lead[]; errors: string[] } {
  const errors: string[] = [];
  const leads: Lead[] = [];

  const rows = splitCsv(text);
  if (rows.length === 0) return { leads, errors: ["Nothing to parse."] };

  const header = readHeader(rows[0].cols);
  const order = header ?? DEFAULT_ORDER;

  for (const { cols, line } of header ? rows.slice(1) : rows) {
    if (cols.length < 3) {
      errors.push(`Line ${line}: expected at least name,email,company`);
      continue;
    }
    const get = (column: Column) => {
      const at = order.indexOf(column);
      return at < 0 ? "" : (cols[at] ?? "");
    };
    const size = readSize(get("size"));
    const extra = Object.fromEntries(
      (["funding", "industry", "tools"] as const).map((c) => [c, get(c).trim()]).filter(([, value]) => value)
    );
    leads.push({
      id: `L-${Date.now().toString(36)}-${line}`,
      name: get("name") || [get("first"), get("last")].filter(Boolean).join(" ") || "Unknown",
      email: get("email") || "unknown@example.com",
      company: get("company") || "Unknown",
      title: get("title"),
      companySize: size ?? 1,
      source: normalizeSource(get("source")),
      // Without a header, any extra commas belong to the message.
      message: (header ? get("message") : cols.slice(6).join(", ")) || "(no message)",
      ...(size === null && { sizeUnknown: true }),
      ...(Object.keys(extra).length > 0 && { extra }),
    });
  }

  if (leads.length === 0 && errors.length === 0) errors.push("No data rows found.");
  return { leads, errors };
}

/** Returns which column each cell holds, or null when the row is not a header. */
function readHeader(cols: string[]): (Column | null)[] | null {
  const found = cols.map((cell) => {
    const key = cell.toLowerCase().replace(/[_-]+/g, " ").trim();
    return (Object.keys(HEADERS) as Column[]).find((c) => HEADERS[c].includes(key)) ?? null;
  });
  const has = (c: Column) => found.includes(c);
  return has("email") && (has("name") || has("first") || has("company")) ? found : null;
}

/** "1,200" is 1200. A range such as "51-200" uses its lower end. Null when there is no number. */
function readSize(raw: string): number | null {
  return Number(raw.replace(/,/g, "").match(/\d+/)?.[0]) || null;
}

function normalizeSource(raw: string): LeadSource {
  const s = raw.toLowerCase();
  if (s.includes("demo")) return "demo request";
  if (s.includes("ebook") || s.includes("download")) return "ebook download";
  if (s.includes("pric")) return "pricing page";
  return "contact form";
}

/** Splits CSV text into rows. Quoted values may hold commas and line breaks. */
function splitCsv(text: string): { cols: string[]; line: number }[] {
  const rows: { cols: string[]; line: number }[] = [];
  let cols: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const endRow = () => {
    cols.push(cell.trim());
    if (cols.some(Boolean)) rows.push({ cols, line: start });
    cols = [];
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === "," && !quoted) {
      cols.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      line++;
      if (quoted) cell += " ";
      else {
        endRow();
        start = line;
      }
    } else if (ch !== "\r" && ch !== "\uFEFF") cell += ch;
  }
  endRow();
  return rows;
}
