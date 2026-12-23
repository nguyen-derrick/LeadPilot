"use client";

import { isLead, isResult, KEYS } from "./persisted";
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
import { routeLead } from "./rules";
import {
  DEFAULT_RULES,
  emptyResult,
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

const CONCURRENCY = 3;

interface PilotState {
  leads: Lead[];
  results: Record<string, LeadResult>;
  rules: RoutingRules;
  tone: Tone;
  running: boolean;
  runningCount: number;
  runLead: (id: string, tone?: Tone) => Promise<void>;
  runMany: (ids: string[]) => Promise<void>;
  runAll: () => Promise<void>;
  cancelRun: () => void;
  setRules: (r: RoutingRules) => void;
  setTone: (t: Tone) => void;
  updateDraft: (leadId: string, patch: Partial<Draft>) => void;
  importLeads: (leads: Lead[]) => void;
  resetDemo: () => void;
}

const Ctx = createContext<PilotState | null>(null);

export function PilotProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>(SEED_LEADS);
  const [results, setResults] = useState<Record<string, LeadResult>>({});
  const [rules, setRulesState] = useState<RoutingRules>(DEFAULT_RULES);
  const [tone, setToneState] = useState<Tone>("direct");
  const [runningIds, setRunningIds] = useState<string[]>([]);

  // Refs so long-running pipeline work always reads current settings without
  // re-creating the callbacks (and therefore restarting in-flight runs).
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const toneRef = useRef(tone);
  toneRef.current = tone;
  const leadsRef = useRef(leads);
  leadsRef.current = leads;
  const cancelRef = useRef(false);

  // Restore rule edits and the last session's results so deep links and
  // refreshes do not land on an empty pipeline.
  useEffect(() => {
    try {
      const savedRules = localStorage.getItem(KEYS.rules);
      if (savedRules) setRulesState({ ...DEFAULT_RULES, ...JSON.parse(savedRules) });
      const savedTone = localStorage.getItem(KEYS.tone);
      if (savedTone) setToneState(JSON.parse(savedTone) as Tone);

      const savedLeads = sessionStorage.getItem(KEYS.leads);
      if (savedLeads) {
        const parsed: unknown = JSON.parse(savedLeads);
        if (Array.isArray(parsed) && parsed.every(isLead)) setLeads(parsed);
      }

      const savedResults = sessionStorage.getItem(KEYS.results);
      if (savedResults) {
        const parsed: unknown = JSON.parse(savedResults);
        const restored: Record<string, LeadResult> = {};
        if (parsed && typeof parsed === "object") {
          for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
            // Drop anything that is not the shape this build renders. Storage
            // outlives deploys, so what comes back is as untrusted as a model
            // response -- and a half-migrated result white-screens the page
            // that reads it.
            if (!isResult(value)) continue;
            value.timings ??= {};
            // Anything caught mid-flight by the refresh is stale, not running.
            for (const key of Object.keys(value.statuses) as StageId[]) {
              if (value.statuses[key] === "running") value.statuses[key] = "queued";
            }
            restored[id] = value;
          }
        }
        setResults(restored);
      }
    } catch {
      // ignore corrupt storage
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(KEYS.results, JSON.stringify(results));
      sessionStorage.setItem(KEYS.leads, JSON.stringify(leads));
    } catch {
      // storage full or unavailable; the app still works in-memory
    }
  }, [results, leads]);

  const setRules = useCallback((r: RoutingRules) => {
    setRulesState(r);
    try {
      localStorage.setItem(KEYS.rules, JSON.stringify(r));
    } catch {
      /* private mode: rules still apply in-memory */
    }
  }, []);

  const setTone = useCallback((t: Tone) => {
    setToneState(t);
    try {
      localStorage.setItem(KEYS.tone, JSON.stringify(t));
    } catch {
      /* private mode */
    }
  }, []);

  const patch = useCallback(
    (leadId: string, updater: (prev: LeadResult) => LeadResult) => {
      setResults((prev) => ({
        ...prev,
        [leadId]: updater(prev[leadId] ?? emptyResult()),
      }));
    },
    []
  );

  const callStage = useCallback(
    async (
      stage: "enrich" | "score" | "draft",
      lead: Lead,
      extra: { enrichment?: Enrichment; score?: Score; tone?: Tone } = {}
    ) => {
      const res = await fetch("/api/pipeline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stage,
          lead,
          rules: rulesRef.current,
          ...extra,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Stage ${stage} failed`);
      return data.result;
    },
    []
  );

  const runLead = useCallback(
    async (id: string, toneOverride?: Tone) => {
      const lead = leadsRef.current.find((l) => l.id === id);
      if (!lead) return;
      const activeTone = toneOverride ?? toneRef.current;

      setRunningIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      patch(id, () => emptyResult());

      const timings: Record<string, number> = {};
      const timed = async <T,>(stage: StageId, fn: () => Promise<T>): Promise<T> => {
        const t0 = performance.now();
        const out = await fn();
        timings[stage] = Math.round(performance.now() - t0);
        return out;
      };

      try {
        patch(id, (r) => ({ ...r, statuses: { ...r.statuses, enrich: "running" } }));
        const enrichment = (await timed("enrich", () =>
          callStage("enrich", lead)
        )) as Enrichment;
        if (cancelRef.current) throw new Error("Run cancelled");
        patch(id, (r) => ({
          ...r,
          enrichment,
          timings: { ...r.timings, ...timings },
          statuses: { ...r.statuses, enrich: "done", score: "running" },
        }));

        const score = (await timed("score", () =>
          callStage("score", lead, { enrichment })
        )) as Score;
        if (cancelRef.current) throw new Error("Run cancelled");
        patch(id, (r) => ({
          ...r,
          score,
          timings: { ...r.timings, ...timings },
          statuses: { ...r.statuses, score: "done", route: "running" },
        }));

        // Stage 3: local TypeScript rules, never an LLM call.
        const t0 = performance.now();
        const route = routeLead(lead, score, rulesRef.current);
        timings.route = Math.max(1, Math.round(performance.now() - t0));
        patch(id, (r) => ({
          ...r,
          route,
          timings: { ...r.timings, ...timings },
          statuses: {
            ...r.statuses,
            route: "done",
            draft: route.target === "No action" ? "done" : "running",
          },
        }));

        if (route.target === "No action") {
          // Nobody should spend time emailing this one, so nothing is written.
          patch(id, (r) => ({ ...r, draft: undefined, completedAt: Date.now() }));
        } else {
          const draft = (await timed("draft", () =>
            callStage("draft", lead, { enrichment, score, tone: activeTone })
          )) as Omit<Draft, "tone">;
          patch(id, (r) => ({
            ...r,
            draft: { ...draft, tone: activeTone },
            edited: false,
            timings: { ...r.timings, ...timings },
            statuses: { ...r.statuses, draft: "done" },
            completedAt: Date.now(),
          }));
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Pipeline failed";
        patch(id, (r) => {
          const statuses = { ...r.statuses };
          for (const key of Object.keys(statuses) as StageId[]) {
            if (statuses[key] === "running") statuses[key] = "failed";
          }
          return { ...r, error: message, statuses, timings: { ...r.timings, ...timings } };
        });
      } finally {
        setRunningIds((prev) => prev.filter((x) => x !== id));
      }
    },
    [callStage, patch]
  );

  /** Bounded-concurrency worker pool over an explicit list of leads. */
  const runMany = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      cancelRef.current = false;
      const queue = [...ids];
      const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
        while (queue.length > 0 && !cancelRef.current) {
          const next = queue.shift();
          if (next) await runLead(next);
        }
      });
      await Promise.all(workers);
      cancelRef.current = false;
    },
    [runLead]
  );

  const runAll = useCallback(
    () => runMany(leadsRef.current.map((l) => l.id)),
    [runMany]
  );

  const cancelRun = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const updateDraft = useCallback(
    (leadId: string, patchDraft: Partial<Draft>) => {
      patch(leadId, (r) =>
        r.draft ? { ...r, draft: { ...r.draft, ...patchDraft }, edited: true } : r
      );
    },
    [patch]
  );

  const importLeads = useCallback((incoming: Lead[]) => {
    setLeads((prev) => [...incoming, ...prev]);
  }, []);

  const resetDemo = useCallback(() => {
    cancelRef.current = true;
    setLeads(SEED_LEADS);
    setResults({});
    setRunningIds([]);
    try {
      sessionStorage.removeItem(KEYS.results);
      sessionStorage.removeItem(KEYS.leads);
    } catch {
      /* ignore */
    }
    // Let in-flight workers observe the cancel before new runs are allowed.
    setTimeout(() => {
      cancelRef.current = false;
    }, 0);
  }, []);

  const value = useMemo<PilotState>(
    () => ({
      leads,
      results,
      rules,
      tone,
      running: runningIds.length > 0,
      runningCount: runningIds.length,
      runLead,
      runMany,
      runAll,
      cancelRun,
      setRules,
      setTone,
      updateDraft,
      importLeads,
      resetDemo,
    }),
    [
      leads,
      results,
      rules,
      tone,
      runningIds,
      runLead,
      runMany,
      runAll,
      cancelRun,
      setRules,
      setTone,
      updateDraft,
      importLeads,
      resetDemo,
    ]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePilot(): PilotState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePilot must be used inside PilotProvider");
  return ctx;
}
