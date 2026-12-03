import { describe, expect, it } from "vitest";
import { routeLead } from "@/lib/rules";
import { DEFAULT_RULES, type Lead, type Score } from "@/lib/types";

const lead = (companySize: number): Lead => ({
  id: "T-1",
  name: "Test Person",
  email: "t@example.com",
  company: "Example",
  title: "Head of Product",
  companySize,
  source: "demo request",
  message: "We need funnels.",
});

const score = (n: number): Score => ({
  score: n,
  intent: n >= 70 ? "high" : n >= 40 ? "medium" : "low",
  rationale: "test",
  missing: "test",
});

const target = (s: number, size: number) =>
  routeLead(lead(size), score(s), DEFAULT_RULES).target;

describe("routeLead", () => {
  it("sends large sales-ready leads to an AE", () => {
    expect(target(85, 900)).toBe("AE");
  });

  it("sends small sales-ready leads to SMB", () => {
    expect(target(85, 45)).toBe("SMB");
  });

  it("nurtures the middle band", () => {
    expect(target(55, 900)).toBe("Nurture");
  });

  it("drops anything below the nurture floor", () => {
    expect(target(12, 5000)).toBe("No action");
  });

  // Off-by-one at a threshold silently misroutes real leads, so pin every edge.
  describe("boundaries are inclusive at the threshold", () => {
    const { qualifiedScore, nurtureScore, enterpriseSize } = DEFAULT_RULES;

    it("treats exactly the qualified score as sales-ready", () => {
      expect(target(qualifiedScore, 10)).toBe("SMB");
      expect(target(qualifiedScore - 1, 10)).toBe("Nurture");
    });

    it("treats exactly the nurture floor as nurture", () => {
      expect(target(nurtureScore, 10)).toBe("Nurture");
      expect(target(nurtureScore - 1, 10)).toBe("No action");
    });

    it("treats exactly the enterprise size as AE", () => {
      expect(target(qualifiedScore, enterpriseSize)).toBe("AE");
      expect(target(qualifiedScore, enterpriseSize - 1)).toBe("SMB");
    });
  });

  it("company size never rescues a low score", () => {
    // Fit is not intent: a huge company browsing an ebook is still not a lead.
    expect(target(20, 100000)).toBe("No action");
  });

  it("assigns the configured owner and an SLA for every routed band", () => {
    expect(routeLead(lead(900), score(85), DEFAULT_RULES)).toMatchObject({
      owner: DEFAULT_RULES.aeOwner,
      slaHours: 1,
    });
    expect(routeLead(lead(45), score(85), DEFAULT_RULES)).toMatchObject({
      owner: DEFAULT_RULES.smbOwner,
      slaHours: 4,
    });
    expect(routeLead(lead(45), score(55), DEFAULT_RULES)).toMatchObject({
      owner: DEFAULT_RULES.nurtureOwner,
      slaHours: 48,
    });
  });

  it("gives no owner and no SLA to a dropped lead", () => {
    const decision = routeLead(lead(45), score(5), DEFAULT_RULES);
    expect(decision.slaHours).toBeNull();
    expect(decision.owner).toBe("—");
  });

  it("states the numbers it decided on, so the call is auditable", () => {
    expect(routeLead(lead(900), score(85), DEFAULT_RULES).reason).toContain("85");
    expect(routeLead(lead(900), score(85), DEFAULT_RULES).reason).toContain("900");
  });

  it("honours edited thresholds", () => {
    const strict = { ...DEFAULT_RULES, qualifiedScore: 90 };
    expect(routeLead(lead(900), score(85), strict).target).toBe("Nurture");
  });
});
