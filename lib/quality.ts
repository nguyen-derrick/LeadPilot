import type { EmailMessage, Lead } from "./types";

/**
 * Six fixed checks on every outgoing email: short, specific to the lead, one
 * ask, no sales filler, a clear subject and calm punctuation. They run on each
 * keystroke, on AI drafts and on hand edits alike.
 */

export const WORD_LIMIT = 90;
export const SUBJECT_WORD_LIMIT = 7;

/** Phrases that mark an email as template-generated to anyone who reads inbound. */
export const BANNED_PHRASES: { pattern: RegExp; label: string }[] = [
  { pattern: /\bhope (?:this|you)\b[^.!?]*\b(?:finds you well|are well|doing well)\b/i, label: "hope this finds you well" },
  { pattern: /\bi(?:'m| am) reaching out\b/i, label: "I'm reaching out" },
  { pattern: /\bjust (?:wanted|wanna|checking)\b/i, label: "just wanted to" },
  { pattern: /\bcircle back\b/i, label: "circle back" },
  { pattern: /\btouch base\b/i, label: "touch base" },
  { pattern: /\bquick question\b/i, label: "quick question" },
  { pattern: /\bi'?d love to\b/i, label: "I'd love to" },
  { pattern: /\bleverage\b/i, label: "leverage" },
  { pattern: /\bsynerg/i, label: "synergy" },
  { pattern: /\bgame[- ]?chang/i, label: "game-changer" },
  { pattern: /\brevolutionar/i, label: "revolutionary" },
  { pattern: /\bcutting[- ]edge\b/i, label: "cutting-edge" },
  { pattern: /\bbest[- ]in[- ]class\b/i, label: "best-in-class" },
  { pattern: /\bworld[- ]class\b/i, label: "world-class" },
  { pattern: /\bseamless(?:ly)?\b/i, label: "seamless" },
  { pattern: /\bunlock\b/i, label: "unlock" },
  { pattern: /\bsupercharge\b/i, label: "supercharge" },
  { pattern: /\bper my last\b/i, label: "per my last email" },
  { pattern: /\bat your earliest convenience\b/i, label: "at your earliest convenience" },
  { pattern: /\bpick your brain\b/i, label: "pick your brain" },
];

/** Subject-line patterns that get filtered or ignored. */
const SPAMMY_SUBJECT = /\b(?:free|act now|limited time|urgent|guarantee[d]?|!!|100%|\$\$\$)\b/i;

/** Words too common to count as evidence the draft read the lead's message. */
const STOPWORDS = new Set(
  ("a about also an and any are as at be been but by can could do does for from get got had has have how i if in into is it its just like make me more most much my need no not of on one only or our out over own she so some such than that the their them then there these they this to too us use used using very was we were what when where which who will with would you your yours we're we've i'm its it's dont don't cant can't im ive thats theres hey hi hello thanks thank regards best looking forward").split(
    " "
  )
);

export type CheckLevel = "pass" | "warn" | "fail";

export interface QualityCheck {
  id: string;
  label: string;
  level: CheckLevel;
  detail: string;
}

export interface QualityReport {
  checks: QualityCheck[];
  /** 0-100. Fails cost more than warnings. */
  score: number;
  wordCount: number;
  passed: number;
  total: number;
}

export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** Distinctive lowercase tokens from the lead's own message. */
export function distinctiveTokens(message: string): Set<string> {
  const out = new Set<string>();
  for (const raw of message.toLowerCase().split(/[^a-z0-9/+.-]+/)) {
    const token = raw.replace(/^[.-]+|[.-]+$/g, "");
    if (token.length < 4 || STOPWORDS.has(token)) continue;
    out.add(token);
  }
  return out;
}

/**
 * Does the draft prove it read their message? We look for an overlap on a
 * distinctive token (a tool name, a metric, a domain word) rather than just
 * the company name, which any mail merge can produce.
 *
 * Exported because the demo-mode generator checks its own output with this
 * before returning it. The generator and the linter sharing one definition of
 * "specific" is the only way they cannot drift apart.
 */
export function evidenceOverlap(body: string, message: string): string[] {
  const theirs = distinctiveTokens(message);
  const hits: string[] = [];
  for (const raw of body.toLowerCase().split(/[^a-z0-9/+.-]+/)) {
    const token = raw.replace(/^[.-]+|[.-]+$/g, "");
    if (theirs.has(token) && !hits.includes(token)) hits.push(token);
  }
  return hits;
}

/**
 * A follow-up sits in the same thread as the first email, so it does not have
 * to quote the lead again or ask for anything. The other checks still apply.
 */
export function checkEmail(email: EmailMessage, lead: Lead, isFollowUp = false): QualityReport {
  const body = email.body ?? "";
  const subject = email.subject ?? "";
  let checks: QualityCheck[] = [];

  // 1. Length
  const words = countWords(body);
  // Checks that look for the absence of something (filler, hype) would all
  // pass on an empty draft, scoring it as if it were half decent. An email
  // with no body fails them instead: there is nothing there to be good.
  const hasBody = words > 0;
  checks.push({
    id: "length",
    label: "Under 90 words",
    level: words === 0 ? "fail" : words <= WORD_LIMIT ? "pass" : words <= WORD_LIMIT + 20 ? "warn" : "fail",
    detail:
      words === 0
        ? "Empty draft"
        : `${words} words${words > WORD_LIMIT ? `, ${words - WORD_LIMIT} over` : ""}`,
  });

  // 2. Evidence it read the message
  const evidence = evidenceOverlap(body, lead.message);
  checks.push({
    id: "specific",
    label: "Mentions their message",
    level: evidence.length >= 2 ? "pass" : evidence.length === 1 ? "warn" : "fail",
    detail: evidence.length
      ? `Mentions ${evidence.slice(0, 3).join(", ")}`
      : "Nothing here comes from what they wrote",
  });

  // 3. Exactly one ask
  const questions = (body.match(/\?/g) ?? []).length;
  const hasCta =
    questions > 0 ||
    /\b(?:here'?s|i'?ll send|sending|link|docs?|calendar|book|grab a time)\b/i.test(body);
  checks.push({
    id: "one-ask",
    label: "One clear ask",
    level: !hasCta ? "fail" : questions > 1 ? "warn" : "pass",
    detail: !hasCta
      ? "No clear next step"
      : questions > 1
        ? `${questions} questions, pick one`
        : questions === 1
          ? "One question"
          : "Clear next step",
  });

  // 4. Banned phrases
  const found = BANNED_PHRASES.filter((p) => p.pattern.test(body)).map((p) => p.label);
  checks.push({
    id: "no-filler",
    label: "No sales filler",
    level: !hasBody ? "fail" : found.length === 0 ? "pass" : found.length === 1 ? "warn" : "fail",
    detail: !hasBody
      ? "No body to check"
      : found.length
        ? `Found: ${found.slice(0, 3).join(", ")}`
        : "None found",
  });

  // 5. Subject line
  const subjectWords = countWords(subject);
  const subjectBad = SPAMMY_SUBJECT.test(subject) || /!$/.test(subject.trim());
  checks.push({
    id: "subject",
    label: "Short, clear subject",
    level:
      subjectWords === 0 || subjectBad
        ? "fail"
        : subjectWords <= SUBJECT_WORD_LIMIT
          ? "pass"
          : "warn",
    detail:
      subjectWords === 0
        ? "Missing subject"
        : subjectBad
          ? "Reads as promotional"
          : `${subjectWords} words`,
  });

  // 6. No shouting
  const exclamations = (body.match(/!/g) ?? []).length;
  checks.push({
    id: "tone",
    label: "Calm punctuation",
    level: !hasBody ? "fail" : exclamations === 0 ? "pass" : exclamations === 1 ? "warn" : "fail",
    detail: !hasBody
      ? "No body to check"
      : exclamations
        ? `${exclamations} exclamation mark${exclamations > 1 ? "s" : ""}`
        : "No exclamation marks",
  });

  if (isFollowUp) checks = checks.filter((c) => c.id !== "specific" && c.id !== "one-ask");

  const weight = (c: QualityCheck) => (c.level === "pass" ? 1 : c.level === "warn" ? 0.5 : 0);
  const raw = checks.reduce((sum, c) => sum + weight(c), 0);
  const score = Math.round((raw / checks.length) * 100);

  return {
    checks,
    score,
    wordCount: words,
    passed: checks.filter((c) => c.level === "pass").length,
    total: checks.length,
  };
}
