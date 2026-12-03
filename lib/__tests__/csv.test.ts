import { describe, expect, it } from "vitest";
import { parseLeadsCsv } from "@/lib/csv";

const HEADER = "name,email,company,title,company_size,source,message";
const ROW =
  "Dana Reyes,dana@acme.io,Acme,VP Engineering,400,pricing page,We need pricing by Q1.";

describe("parseLeadsCsv", () => {
  it("parses a full row", () => {
    const { leads, errors } = parseLeadsCsv(`${HEADER}\n${ROW}`);
    expect(errors).toEqual([]);
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({
      name: "Dana Reyes",
      email: "dana@acme.io",
      company: "Acme",
      title: "VP Engineering",
      companySize: 400,
      source: "pricing page",
      message: "We need pricing by Q1.",
    });
  });

  it("works without a header row", () => {
    expect(parseLeadsCsv(ROW).leads).toHaveLength(1);
  });

  it("does not mistake a data row for a header", () => {
    const { leads } = parseLeadsCsv(`${HEADER}\n${ROW}\n${ROW}`);
    expect(leads).toHaveLength(2);
  });

  it("keeps commas inside quoted fields", () => {
    const { leads } = parseLeadsCsv(
      `Dana,dana@acme.io,Acme,VP,400,demo,"We use Amplitude, Heap, and a homegrown pipeline."`
    );
    expect(leads[0].message).toBe("We use Amplitude, Heap, and a homegrown pipeline.");
  });

  it("unescapes doubled quotes", () => {
    const { leads } = parseLeadsCsv(
      `Dana,dana@acme.io,Acme,VP,400,demo,"They call it ""single source of truth""."`
    );
    expect(leads[0].message).toBe('They call it "single source of truth".');
  });

  it("strips formatting from headcount and never lands on zero", () => {
    // A zero headcount would route everyone to SMB silently, so the floor is 1.
    const { leads } = parseLeadsCsv(
      `A,a@x.io,X,VP,"1,200",demo,hi\nB,b@x.io,X,VP,,demo,hi\nC,c@x.io,X,VP,unknown,demo,hi`
    );
    expect(leads.map((l) => l.companySize)).toEqual([1200, 1, 1]);
  });

  describe("source normalisation", () => {
    const sourceOf = (raw: string) =>
      parseLeadsCsv(`A,a@x.io,X,VP,10,${raw},hi`).leads[0].source;

    it.each([
      ["Demo Request", "demo request"],
      ["book a demo", "demo request"],
      ["Ebook Download", "ebook download"],
      ["whitepaper download", "ebook download"],
      ["Pricing Page", "pricing page"],
      ["pricing", "pricing page"],
      ["webinar", "contact form"],
      ["", "contact form"],
    ])("maps %o to %o", (raw, expected) => {
      expect(sourceOf(raw)).toBe(expected);
    });
  });

  it("fills in the optional columns", () => {
    const { leads, errors } = parseLeadsCsv("Dana,dana@acme.io,Acme");
    expect(errors).toEqual([]);
    expect(leads[0]).toMatchObject({
      title: "",
      companySize: 1,
      source: "contact form",
      message: "(no message)",
    });
  });

  it("reports the line number of a short row and keeps the good ones", () => {
    // Partial success matters: a 200-row paste should not be thrown away
    // because row 3 is malformed.
    const { leads, errors } = parseLeadsCsv(`${HEADER}\n${ROW}\nbroken,row\n${ROW}`);
    expect(leads).toHaveLength(2);
    expect(errors).toEqual(["Line 3: expected at least name,email,company"]);
  });

  it("ignores blank lines and trailing whitespace", () => {
    const { leads, errors } = parseLeadsCsv(`${HEADER}\n\n  ${ROW}  \n\n`);
    expect(errors).toEqual([]);
    expect(leads).toHaveLength(1);
    expect(leads[0].name).toBe("Dana Reyes");
  });

  it("explains an empty paste instead of returning nothing", () => {
    expect(parseLeadsCsv("   \n  ").errors).toEqual(["Nothing to parse."]);
  });

  it("explains a header with no data rows", () => {
    expect(parseLeadsCsv(HEADER).errors).toEqual(["No data rows found."]);
  });

  it("gives every lead a distinct id", () => {
    const { leads } = parseLeadsCsv([HEADER, ROW, ROW, ROW].join("\n"));
    expect(new Set(leads.map((l) => l.id)).size).toBe(3);
  });
});
