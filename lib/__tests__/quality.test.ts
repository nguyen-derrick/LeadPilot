import { describe, expect, it } from "vitest";
import { checkEmail, countWords, evidenceOverlap, WORD_LIMIT } from "@/lib/quality";
import type { Lead } from "@/lib/types";

const lead: Lead = {
  id: "T-1",
  name: "Sofia Lindqvist",
  email: "sofia@arclightgames.io",
  company: "Arclight Games",
  title: "Head of Growth",
  companySize: 45,
  source: "pricing page",
  message:
    "Looked at your pricing, the events-based tiers are confusing tbh. We do ~40M events/mo across two mobile titles. What would that actually cost? Currently on Amplitude, contract up in March.",
};

/** A draft that should clear every check. */
const good = {
  subject: "your 40M events question",
  body: [
    "Hi Sofia,",
    "",
    "You asked what 40M events would actually cost across two mobile titles, so here is the number rather than a meeting invite. Given your Amplitude contract ends in March, I can price the overlap too.",
    "",
    "Want the exact figure, or 20 minutes to talk it through?",
    "",
    "Alex",
    "Traceview",
  ].join("\n"),
};

const levelOf = (email: { subject: string; body: string }, id: string) =>
  checkEmail(email, lead).checks.find((c) => c.id === id)!.level;

describe("countWords", () => {
  it("counts words and treats blank as zero", () => {
    expect(countWords("one two three")).toBe(3);
    expect(countWords("  padded   out  ")).toBe(2);
    expect(countWords("")).toBe(0);
    expect(countWords("   ")).toBe(0);
  });
});

describe("evidenceOverlap", () => {
  it("finds distinctive words the draft shares with the message", () => {
    expect(evidenceOverlap("Your Amplitude contract", lead.message)).toContain("amplitude");
  });

  it("ignores stopwords, so filler cannot fake specificity", () => {
    // Every word here appears in the lead's message but carries no signal.
    expect(evidenceOverlap("what would that be on the", lead.message)).toEqual([]);
  });

  it("does not count short tokens", () => {
    expect(evidenceOverlap("we do", lead.message)).toEqual([]);
  });
});

describe("checkEmail", () => {
  it("passes a well-formed draft on every check", () => {
    const report = checkEmail(good, lead);
    expect(report.checks.every((c) => c.level === "pass")).toBe(true);
    expect(report.score).toBe(100);
    expect(report.passed).toBe(report.total);
  });

  it("fails an empty draft rather than scoring it", () => {
    const report = checkEmail({ subject: "", body: "" }, lead);
    expect(report.score).toBe(0);
    expect(report.wordCount).toBe(0);
  });

  describe("length", () => {
    it("warns just over the cap and fails well over it", () => {
      const filler = (n: number) => Array.from({ length: n }, () => "word").join(" ");
      expect(levelOf({ ...good, body: filler(WORD_LIMIT) }, "length")).toBe("pass");
      expect(levelOf({ ...good, body: filler(WORD_LIMIT + 10) }, "length")).toBe("warn");
      expect(levelOf({ ...good, body: filler(WORD_LIMIT + 40) }, "length")).toBe("fail");
    });
  });

  describe("references their message", () => {
    it("fails a draft that could have been sent to anyone", () => {
      const generic =
        "Hi Sofia,\n\nThanks for getting in touch. We help teams like yours.\n\nFree to talk?\n\nAlex";
      expect(levelOf({ subject: "hello", body: generic }, "specific")).toBe("fail");
    });

    it("warns on a single hook and passes on two", () => {
      const one = "Hi Sofia,\n\nAbout Amplitude.\n\nTalk soon?\n\nAlex";
      const two = "Hi Sofia,\n\nAbout Amplitude and your mobile titles.\n\nTalk soon?\n\nAlex";
      expect(levelOf({ subject: "hi", body: one }, "specific")).toBe("warn");
      expect(levelOf({ subject: "hi", body: two }, "specific")).toBe("pass");
    });
  });

  describe("one ask", () => {
    it("fails with no next step at all", () => {
      const body = "Hi Sofia,\n\nYour Amplitude contract and mobile titles are noted.\n\nAlex";
      expect(levelOf({ ...good, body }, "one-ask")).toBe("fail");
    });

    it("warns when the reader is given several questions", () => {
      const body =
        "Hi Sofia,\n\nAmplitude and mobile titles: what is your volume? Who owns the budget? When do you decide?\n\nAlex";
      expect(levelOf({ ...good, body }, "one-ask")).toBe("warn");
    });

    it("passes a statement CTA with no question mark", () => {
      const body =
        "Hi Sofia,\n\nAmplitude and mobile titles noted. I'll send the pricing docs today.\n\nAlex";
      expect(levelOf({ ...good, body }, "one-ask")).toBe("pass");
    });
  });

  describe("sales filler", () => {
    it("catches the classics", () => {
      const body =
        "Hi Sofia,\n\nI hope this finds you well. Wanted to circle back on Amplitude and mobile titles.\n\nFree?\n\nAlex";
      expect(levelOf({ ...good, body }, "no-filler")).toBe("fail");
    });

    it("warns on a single offender", () => {
      const body =
        "Hi Sofia,\n\nWe help you leverage Amplitude data across mobile titles.\n\nFree to talk?\n\nAlex";
      expect(levelOf({ ...good, body }, "no-filler")).toBe("warn");
    });
  });

  describe("subject", () => {
    it("fails a missing or promotional subject", () => {
      expect(levelOf({ ...good, subject: "" }, "subject")).toBe("fail");
      expect(levelOf({ ...good, subject: "FREE analytics for you" }, "subject")).toBe("fail");
      expect(levelOf({ ...good, subject: "Act now" }, "subject")).toBe("fail");
    });

    it("warns when it runs long", () => {
      expect(
        levelOf({ ...good, subject: "a subject line that simply keeps going and going here" }, "subject")
      ).toBe("warn");
    });
  });

  describe("hype punctuation", () => {
    it("warns on one exclamation mark and fails on more", () => {
      expect(levelOf({ ...good, body: good.body.replace(".", "!") }, "tone")).toBe("warn");
      expect(
        levelOf({ ...good, body: good.body.replace(/\./g, "!") }, "tone")
      ).toBe("fail");
    });
  });
});
