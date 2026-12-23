import { Clock } from "@phosphor-icons/react";
import { Arrow, Fork, Sparkle } from "./icons";
import { markPhrases } from "@/lib/pipeline";
import { ROUTE_LABELS, type Lead, type LeadResult, type RouteDecision, type RouteTarget, type Score, type StageId } from "@/lib/types";

/* The pieces shared by the best-lead card, the list and the lead page. */

const STEPS: { id: StageId; name: string; short: string; kind: "llm" | "code" }[] = [
  { id: "enrich", name: "Reads the Message", short: "Read", kind: "llm" },
  { id: "score", name: "Scores the Lead", short: "Score", kind: "llm" },
  { id: "route", name: "Picks Who Follows Up", short: "Assign", kind: "code" },
  { id: "draft", name: "Writes the Email", short: "Write", kind: "llm" },
];

const STATUS_TEXT = { queued: "waiting", running: "working", done: "done", failed: "did not finish" };

/** The four steps, lit up as they happen. A star is AI, a fork is a rule. */
export function Steps({ result }: { result?: LeadResult }) {
  return (
    <ol className="lp-steps" aria-label="Steps for This Lead">
      {STEPS.map(({ id, name, short, kind }) => {
        // Leads with no follow-up stop before the email.
        const skipped = id === "draft" && result?.route?.target === "No action";
        const status = skipped ? "queued" : (result?.statuses[id] ?? "queued");
        return (
          <li key={id} className="lp-step">
            <span className="lp-dot" data-kind={kind} data-status={status}>
              {kind === "llm" ? <Sparkle size={19} /> : <Fork size={19} />}
            </span>
            <span className="lp-step-text">
              <b>
                <span className="hidden md:inline" style={{ font: "inherit", color: "inherit" }}>{name}</span>
                <span className="md:hidden" style={{ font: "inherit", color: "inherit" }}>{short}</span>
              </b>
              <span>{skipped ? "Skipped" : kind === "llm" ? "AI" : "Rule"}</span>
              {!skipped && <span className="sr-only">, {STATUS_TEXT[status]}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function ScoreRing({ score, size = 46, draw = false }: { score?: number; size?: number; draw?: boolean }) {
  const width = size > 60 ? 9 : 10;
  const r = 50 - width / 2;
  const full = 2 * Math.PI * r;
  const tone = score === undefined ? "text-edge-strong" : score >= 70 ? "text-brand" : score >= 40 ? "text-warn" : "text-ink-faint";
  return (
    <span
      className={`lp-ring ${tone} ${draw ? "lp-ring-draw" : ""}`}
      style={{ width: size, height: size, fontSize: size > 60 ? size * 0.34 : 15 }}
      role="img"
      aria-label={score === undefined ? "No score yet" : `Score ${score} out of 100`}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={r} strokeWidth={width} />
        {score !== undefined && (
          <circle
            className="lp-arc" cx="50" cy="50" r={r} strokeWidth={width}
            strokeDasharray={full} strokeDashoffset={full * (1 - score / 100)}
            style={{ "--full": full } as React.CSSProperties}
          />
        )}
      </svg>
      <span aria-hidden="true">{score ?? "–"}</span>
    </span>
  );
}

const ROUTE_PILL: Record<RouteTarget, string> = {
  AE: "s-pill-good",
  SMB: "s-pill-good",
  Nurture: "s-pill-warn",
  "No action": "",
};

export function RoutePill({ target }: { target: RouteTarget }) {
  return <span className={`s-pill ${ROUTE_PILL[target]}`}>{ROUTE_LABELS[target]}</span>;
}

export function within(hours: number) {
  return `Within ${hours} hour${hours === 1 ? "" : "s"}`;
}

export function initials(name: string) {
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w) && !/^(?:dr|mr|mrs|ms|prof)\.?$/i.test(w));
  return words.slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";
}

/** Who follows up, how soon, and the rule that decided it. */
export function Owner({ route }: { route: RouteDecision }) {
  if (route.target === "No action") {
    return (
      <div>
        <p className="font-semibold">No follow-up needed</p>
        <p className="s-sub mt-0.5">{route.reason}</p>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-well text-[14px] font-semibold text-ink-dim" aria-hidden="true">
        {initials(route.owner)}
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-semibold">{route.owner}</span>
          {route.slaHours !== null && (
            <span className="s-pill s-pill-good">
              <Clock size={14} weight="bold" aria-hidden="true" />
              {within(route.slaHours)}
            </span>
          )}
        </p>
        <p className="s-sub mt-0.5">{route.reason}</p>
      </div>
    </div>
  );
}

/** Their message, with the phrases that shaped the score picked out. */
export function Message({ lead, phrases }: { lead: Lead; phrases: string[] }) {
  return (
    <blockquote className="text-[15px] leading-relaxed text-ink">
      “
      {markPhrases(lead.message, phrases).map((part, i) =>
        part.hit ? <mark key={i} className="lp-mark">{part.text}</mark> : <span key={i}>{part.text}</span>
      )}
      ”
    </blockquote>
  );
}

/** Reasons with an arrow each, or the one-line reason for older results. */
export function Reasons({ score }: { score: Score }) {
  if (!score.factors?.length) return <p>{score.rationale}</p>;
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 sm:grid sm:grid-cols-2">
      {score.factors.map(({ label, effect }) => (
        <li key={label} className="flex items-baseline gap-2">
          <span className={`flex-none ${effect === "up" ? "text-good" : "text-bad"}`}>
            <Arrow up={effect === "up"} />
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
}

export function describe(lead: Lead) {
  const known = !/^(?:n\/a|none|\?|unknown|self|)$/i.test(lead.company.trim());
  const title = lead.title && lead.title.charAt(0).toUpperCase() + lead.title.slice(1);
  return [title, known ? lead.company : ""].filter(Boolean).join(", ") || "No company given";
}

export function peopleCount(n: number) {
  return `${n.toLocaleString("en-US")} ${n === 1 ? "person" : "people"}`;
}
