"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "@phosphor-icons/react";
import { Arrow } from "./icons";
import { markPhrases } from "@/lib/pipeline";
import { ROUTE_LABELS, type Lead, type LeadResult, type RouteDecision, type RouteTarget, type Score, type ScoreFactor } from "@/lib/types";

/* The pieces shared by the best-lead card, the list and the lead page. */

/** Eases a number to its new value, so a score change is seen and not just read. */
function useCount(value: number | undefined) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (value === undefined || start === undefined || start === value || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(value);
      return;
    }
    const began = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - began) / 700);
      setShown(Math.round(start + (value - start) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

/** How far enriching moved the score, with an arrow for the direction. */
export function Change({ before, after, words = false }: { before?: Score; after?: Score; words?: boolean }) {
  if (!before || !after) return null;
  const by = after.score - before.score;
  if (by === 0) return words ? <span className="s-pill">No Change</span> : null;
  return (
    <span className={`s-pill ${by > 0 ? "s-pill-good" : "s-pill-bad"}`}>
      <span aria-hidden="true">{by > 0 ? "▲" : "▼"} {Math.abs(by)}</span>
      <span className="sr-only">{by > 0 ? "Up" : "Down"} {Math.abs(by)}</span>
      {words && " After Enriching"}
    </span>
  );
}

export function ScoreRing({ score, size = 46, draw = false }: { score?: number; size?: number; draw?: boolean }) {
  const shown = useCount(score);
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
      <span aria-hidden="true">{shown ?? "–"}</span>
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
  return <FactorList factors={score.factors} />;
}

export function FactorList({ factors, layout = "columns" }: {
  factors: ScoreFactor[]; layout?: "columns" | "stack" | "flow";
}) {
  return (
    <ul className={`flex flex-wrap gap-x-5 gap-y-1.5 ${{ columns: "sm:grid sm:grid-cols-2", stack: "lg:grid", flow: "" }[layout]}`}>
      {factors.map(({ label, effect }) => (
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

/** "demo request" as "Demo request form". */
export function sourceName({ source }: Lead) {
  return source.charAt(0).toUpperCase() + source.slice(1) + (source === "demo request" ? " form" : "");
}

export function describe(lead: Lead) {
  const known = !/^(?:n\/a|none|\?|unknown|self|)$/i.test(lead.company.trim());
  const title = lead.title && lead.title.charAt(0).toUpperCase() + lead.title.slice(1);
  return [title, known ? lead.company : ""].filter(Boolean).join(", ") || "No company given";
}
