"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SEED_LEADS } from "./leads";
import { isLead, isResult, KEYS, readRules, readTone } from "./persisted";
import { firstLook, mergeSaved, messageOnly, processSamples, rankLeads } from "./pipeline";
import { routeLead } from "./rules";
import {
  DEFAULT_RULES,
  emptyResult,
  type DetailField,
  type Draft,
  type Enrichment,
  type Lead,
  type LeadResult,
  type RoutingRules,
  type Score,
  type StageId,
  type StageStatus,
  type Tone,
} from "./types";

/** Leads processed at the same time. */
const CONCURRENCY = 3;

/** How long one source is shown while a lead is enriched on screen. */
const PROBE_MS = 230;

/** A pause that visitors who asked for less motion do not sit through. */
const pause = (ms: number) =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ? Promise.resolve() : new Promise((r) => setTimeout(r, ms));

const STATUS = (enrich: StageStatus, score: StageStatus, route: StageStatus, draft: StageStatus) => ({
  enrich,
  score,
  route,
  draft,
});

interface PilotState {
  leads: Lead[];
  results: Record<string, LeadResult>;
  rules: RoutingRules;
  /** True when a Claude key is set, so runs call the model. */
  live: boolean;
  running: boolean;
  /** Progress of the current batch, or null when none is running. */
  progress: { done: number; total: number } | null;
  /** The lead on screen: the one picked, or the best one. */
  selectedId: string | undefined;
  select: (id: string) => void;
  /** The source being checked right now, while a lead is enriched on screen. */
  probe: { id: string; field: DetailField; source: string } | null;
  /** Runs every step for one lead, filling in its details one by one. */
  enrichLead: (id: string) => Promise<void>;
  /** Takes one lead back to its first look. */
  undoLead: (id: string) => void;
  runMany: (ids: string[]) => Promise<void>;
  runAll: () => Promise<void>;
  cancelRun: () => void;
  redraft: (id: string, tone: Tone) => Promise<void>;
  setRules: (r: RoutingRules) => void;
  updateDraft: (leadId: string, patch: Partial<Draft>) => void;
  importLeads: (leads: Lead[]) => void;
  resetAll: () => void;
}

const Ctx = createContext<PilotState | null>(null);

class Cancelled extends Error {}

function save(storage: "local" | "session", key: string, value: unknown) {
  try {
    (storage === "local" ? localStorage : sessionStorage).setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage. Everything still works for this visit.
  }
}

export function PilotProvider({ live, children }: { live: boolean; children: ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>(SEED_LEADS);
  const [results, setResults] = useState<Record<string, LeadResult>>(() => processSamples(DEFAULT_RULES, "direct"));
  const [rules, setRulesState] = useState<RoutingRules>(DEFAULT_RULES);
  const [runningIds, setRunningIds] = useState<string[]>([]);
  const [progress, setProgress] = useState<PilotState["progress"]>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [probe, setProbe] = useState<PilotState["probe"]>(null);
  const [restored, setRestored] = useState(false);

  // Refs, so a run in flight always reads the latest values.
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const leadsRef = useRef(leads);
  leadsRef.current = leads;
  const resultsRef = useRef(results);
  resultsRef.current = results;
  const toneRef = useRef<Tone>("direct");
  /** Goes up on every stop or reset. Work started under an older number is dropped. */
  const runRef = useRef(0);

  // Bring back this visitor's rules, tone, leads and results.
  useEffect(() => {
    try {
      const savedRules = readRules(JSON.parse(localStorage.getItem(KEYS.rules) ?? "null"));
      const savedTone = readTone(JSON.parse(localStorage.getItem(KEYS.tone) ?? "null"));
      setRulesState(savedRules);
      if (savedTone) toneRef.current = savedTone;

      const savedLeads: unknown = JSON.parse(sessionStorage.getItem(KEYS.leads) ?? "null");
      if (Array.isArray(savedLeads) && savedLeads.length > 0 && savedLeads.every(isLead)) setLeads(savedLeads);

      // Saved state can come from an older version of the app, so anything
      // that is not the shape this one renders is dropped.
      const savedResults: unknown = JSON.parse(sessionStorage.getItem(KEYS.results) ?? "null");
      const valid = Object.fromEntries(
        Object.entries(savedResults && typeof savedResults === "object" ? savedResults : {}).filter(
          (entry): entry is [string, LeadResult] => isResult(entry[1])
        )
      );
      setResults(mergeSaved(valid, savedRules, toneRef.current));
    } catch {
      // Unreadable storage. The sample leads are already on screen.
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    // Never save over a visit's data before it has been read back.
    if (!restored) return;
    save("session", KEYS.results, results);
    save("session", KEYS.leads, leads);
  }, [restored, results, leads]);

  const setRules = useCallback((r: RoutingRules) => {
    setRulesState(r);
    save("local", KEYS.rules, r);
  }, []);

  const selectedId = useMemo(() => {
    if (picked && leads.some((l) => l.id === picked)) return picked;
    const ranked = rankLeads(leads, results);
    return (ranked.find((r) => r.rank === 1) ?? ranked[0])?.lead.id;
  }, [picked, leads, results]);
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;

  const patch = useCallback((id: string, update: (prev: LeadResult) => LeadResult) => {
    setResults((prev) => ({ ...prev, [id]: update(prev[id] ?? emptyResult()) }));
  }, []);

  /** One AI step on the server. */
  const callStage = useCallback(
    async (
      stage: Exclude<StageId, "route">,
      lead: Lead,
      extra: { enrichment?: Enrichment; score?: Score; tone?: Tone } = {}
    ) => {
      const res = await fetch("/api/pipeline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stage, lead, rules: rulesRef.current, ...extra }),
      }).catch(() => {
        throw new Error("No connection. Check your internet and run this lead again.");
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "This step did not finish.");
      return data.result;
    },
    []
  );

  /**
   * Runs `work` for one lead. If it is stopped or cannot finish, the lead goes
   * back to the result it had before, so nothing is lost.
   */
  const guarded = useCallback(
    async (id: string, work: (alive: () => void) => Promise<void>) => {
      const run = runRef.current;
      const before = resultsRef.current[id];
      const alive = () => {
        if (runRef.current !== run) throw new Cancelled();
      };
      setRunningIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      try {
        await work(alive);
      } catch (err) {
        setProbe((p) => (p?.id === id ? null : p));
        // After a reset the lead may be gone, and reset has already tidied up.
        if (!leadsRef.current.some((l) => l.id === id)) return;
        const error = err instanceof Cancelled ? undefined : err instanceof Error ? err.message : "Something went wrong.";
        const base = before ?? (error ? { statuses: STATUS("failed", "queued", "queued", "queued") } : emptyResult());
        patch(id, () => ({ ...base, error }));
      } finally {
        setRunningIds((prev) => prev.filter((x) => x !== id));
      }
    },
    [patch]
  );

  const runLead = useCallback(
    async (id: string, onScreen = false) => {
      const lead = leadsRef.current.find((l) => l.id === id);
      if (!lead) return;
      const tone = toneRef.current;
      const first = firstLook(lead, rulesRef.current, tone);

      await guarded(id, async (alive) => {
        // The lead on screen starts again from its first look. The others keep
        // their old result until each step replaces it.
        patch(id, (r) => ({
          ...(onScreen ? first : r),
          error: undefined,
          statuses: STATUS("running", "queued", "queued", "queued"),
        }));
        const enrichment = (await callStage("enrich", lead)) as Enrichment;
        alive();
        if (onScreen) {
          const read = messageOnly(enrichment);
          const details = enrichment.details ?? [];
          for (const [i, d] of details.entries()) {
            for (const source of d.source ? [...d.tried, d.source] : d.tried) {
              setProbe({ id, field: d.field, source });
              await pause(PROBE_MS);
              alive();
            }
            patch(id, (r) => ({ ...r, enrichment: { ...read, details: details.slice(0, i + 1) } }));
          }
          setProbe(null);
        }
        patch(id, (r) => ({ ...r, enrichment, statuses: STATUS("done", "running", "queued", "queued") }));

        // With a key, Claude scores the message alone too, so the two compare.
        const [score, before] = (await Promise.all([
          callStage("score", lead, { enrichment }),
          live ? callStage("score", lead, { enrichment: messageOnly(enrichment) }) : first.score,
        ])) as [Score, Score];
        alive();
        if (onScreen) {
          patch(id, (r) => ({ ...r, score, before, statuses: STATUS("done", "done", "running", "queued") }));
          await pause(450);
          alive();
        }
        // Who follows up is a rule, so it runs here and never waits on a model.
        const route = routeLead(lead, score, rulesRef.current);
        if (route.target === "No action") {
          patch(id, () => ({ enrichment, score, before, route, statuses: STATUS("done", "done", "done", "done") }));
          return;
        }
        patch(id, (r) => ({ ...r, score, before, route, statuses: STATUS("done", "done", "done", "running") }));

        const draft = (await callStage("draft", lead, { enrichment, score, tone })) as Omit<Draft, "tone">;
        alive();
        patch(id, (r) => ({
          ...r,
          draft: { ...draft, tone },
          edited: false,
          statuses: STATUS("done", "done", "done", "done"),
        }));
      });
    },
    [callStage, guarded, live, patch]
  );

  /** Writes the email again in another tone. The score and owner stay put. */
  const redraft = useCallback(
    async (id: string, tone: Tone) => {
      toneRef.current = tone;
      save("local", KEYS.tone, tone);
      const lead = leadsRef.current.find((l) => l.id === id);
      const current = resultsRef.current[id];
      if (!lead || !current?.enrichment || !current.score) return;
      const { enrichment, score } = current;
      await guarded(id, async (alive) => {
        patch(id, (r) => ({ ...r, error: undefined, statuses: { ...r.statuses, draft: "running" } }));
        const draft = (await callStage("draft", lead, { enrichment, score, tone })) as Omit<Draft, "tone">;
        alive();
        patch(id, (r) => ({
          ...r,
          draft: { ...draft, tone },
          edited: false,
          statuses: { ...r.statuses, draft: "done" },
        }));
      });
    },
    [callStage, guarded, patch]
  );

  const runMany = useCallback(
    async (ids: string[], onScreenId?: string) => {
      if (ids.length === 0) return;
      const run = ++runRef.current;
      const queue = [...ids];
      setProgress({ done: 0, total: ids.length });
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, ids.length) }, async () => {
          while (queue.length > 0 && runRef.current === run) {
            const id = queue.shift()!;
            await runLead(id, id === onScreenId);
            if (runRef.current === run) setProgress((p) => p && { ...p, done: p.done + 1 });
          }
        })
      );
      if (runRef.current === run) setProgress(null);
    },
    [runLead]
  );

  /** Best lead first. The lead on screen stays put until the end, then the new best one takes over. */
  const runAll = useCallback(async () => {
    setPicked(selectedRef.current ?? null);
    const run = runRef.current + 1;
    await runMany(rankLeads(leadsRef.current, resultsRef.current).map((r) => r.lead.id));
    if (runRef.current === run) setPicked(null);
  }, [runMany]);

  const enrichLead = useCallback(
    async (id: string) => {
      setPicked(id);
      await runLead(id, true);
    },
    [runLead]
  );

  const undoLead = useCallback(
    (id: string) => {
      const lead = leadsRef.current.find((l) => l.id === id);
      if (!lead) return;
      setPicked(id);
      patch(id, () => firstLook(lead, rulesRef.current, toneRef.current));
    },
    [patch]
  );

  const cancelRun = useCallback(() => {
    runRef.current += 1;
    setProgress(null);
  }, []);

  const updateDraft = useCallback(
    (leadId: string, change: Partial<Draft>) => {
      patch(leadId, (r) => (r.draft ? { ...r, draft: { ...r.draft, ...change }, edited: true } : r));
    },
    [patch]
  );

  /** Adds the leads to the top of the list, opens the first one and processes them all. */
  const importLeads = useCallback(
    (incoming: Lead[]) => {
      leadsRef.current = [...incoming, ...leadsRef.current];
      setLeads(leadsRef.current);
      resultsRef.current = {
        ...resultsRef.current,
        ...Object.fromEntries(incoming.map((l) => [l.id, firstLook(l, rulesRef.current, toneRef.current)])),
      };
      setResults(resultsRef.current);
      setPicked(incoming[0]?.id ?? null);
      void runMany(incoming.map((l) => l.id), incoming[0]?.id);
    },
    [runMany]
  );

  const resetAll = useCallback(() => {
    runRef.current += 1;
    toneRef.current = "direct";
    leadsRef.current = SEED_LEADS;
    setProgress(null);
    setRunningIds([]);
    setPicked(null);
    setProbe(null);
    setLeads(SEED_LEADS);
    setRules(DEFAULT_RULES);
    save("local", KEYS.tone, "direct");
    setResults(processSamples(DEFAULT_RULES, "direct"));
  }, [setRules]);

  const running = runningIds.length > 0;
  const value = useMemo<PilotState>(
    () => ({
      leads, results, rules, live, running, progress, selectedId, select: setPicked, probe,
      enrichLead, undoLead, runMany, runAll, cancelRun, redraft, setRules, updateDraft, importLeads, resetAll,
    }),
    [
      leads, results, rules, live, running, progress, selectedId, probe,
      enrichLead, undoLead, runMany, runAll, cancelRun, redraft, setRules, updateDraft, importLeads, resetAll,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePilot(): PilotState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePilot must be used inside PilotProvider");
  return ctx;
}
