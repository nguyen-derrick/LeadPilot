import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLeadsCsv } from "../lib/csv.ts";

test("reads a Clay-style export with its own column names and order", () => {
  const { leads, errors } = parseLeadsCsv(
    'Find People,First Name,Last Name,Job Title,Company Name,Employee Count,Work Email,Notes\n' +
      'x,Priya,Raghavan,VP of Product,Meridian Freight,"1,200",priya@example.com,"Budget approved,\nneed a demo"\n',
  );
  assert.deepEqual(errors, []);
  assert.equal(leads.length, 1);
  const { name, title, company, companySize, email, message } = leads[0];
  assert.deepEqual({ name, title, company, companySize, email, message }, {
    name: "Priya Raghavan", title: "VP of Product", company: "Meridian Freight",
    companySize: 1200, email: "priya@example.com", message: "Budget approved, need a demo",
  });
});

test("still reads the original format, with and without a header", () => {
  const row = "Sam Lee,sam@example.com,Acme,CTO,51-200,pricing page,Hi, what does it cost?";
  for (const text of [row, "name,email,company,title,company_size,source,message\n" + row.replace("Hi, what", '"Hi, what') + '"']) {
    const [lead] = parseLeadsCsv(text).leads;
    assert.equal(lead.name, "Sam Lee");
    assert.equal(lead.companySize, 51);
    assert.equal(lead.source, "pricing page");
    assert.equal(lead.message, "Hi, what does it cost?");
  }
});

test("reports short rows by line number and empty input", () => {
  assert.match(parseLeadsCsv("a,b@example.com,C\nonly,two").errors[0], /Line 2/);
  assert.equal(parseLeadsCsv("  \n ").errors.length, 1);
});
