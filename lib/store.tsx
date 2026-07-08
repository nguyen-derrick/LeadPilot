"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { SEED_LEADS } from "./leads";
import { routeLead } from "./rules";
import {
  DEFAULT_RULES,
  type Draft,
  type Enrichment,
  type Lead,
  type LeadResult,
  type RoutingRules,
  type Score,
  type StageStatus,
} from "./types";

interface PilotState {
  leads: Lead[];
  results: Record<string, LeadResult>;
  rules: RoutingRules;
  running: boolean;
  runLead: (id: string) => Promise<void>;
  runAll: () => Promise<void>;
  setRules: (r: RoutingRules) => void;
  updateDraft: (leadId: string, email: string) => void;
  importLeads: (leads: Lead[]) => void;
  resetDemo: () => void;
}

const Ctx = createContext<PilotState | null>(null);

const idle = (): LeadResult => ({
  statuses: { enrich: "queued", score: "queued", route: "queued", draft: "queued" },
});

export function PilotProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>(SEED_LEADS);
  const [results, setResults] = useState<Record<string, LeadResult>>({});
  const [rules, setRulesState] = useState<RoutingRules>(DEFAULT_RULES);
  const [running, setRunning] = useState(false);
  const rulesRef = useRef(rules);
  rulesRef.current = rules;

  // Restore rule edits and the last session's results so deep links and
  // refreshes don't land on an empty pipeline
  useEffect(() => {
    try {
      const saved = localStorage.getItem("leadpilot.rules");
      if (saved) setRulesState({ ...DEFAULT_RULES, ...JSON.parse(saved) });
      const savedLeads = sessionStorage.getItem("leadpilot.leads");
      if (savedLeads) setLeads(JSON.parse(savedLeads));
      const savedResults = sessionStorage.getItem("leadpilot.results");
      if (savedResults) {
        const parsed = JSON.parse(savedResults) as Record<string, LeadResult>;
        // anything caught mid-flight by the refresh is stale, not running
        for (const r of Object.values(parsed)) {
          for (const key of Object.keys(r.statuses) as (keyof typeof r.statuses)[]) {
            if (r.statuses[key] === "running") r.statuses[key] = "queued";
          }
        }
        setResults(parsed);
      }
    } catch {
      // ignore corrupt storage
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem("leadpilot.results", JSON.stringify(results));
      sessionStorage.setItem("leadpilot.leads", JSON.stringify(leads));
    } catch {
      // storage full or unavailable; the app still works in-memory
    }
  }, [results, leads]);

  const setRules = useCallback((r: RoutingRules) => {
    setRulesState(r);
    try {
      localStorage.setItem("leadpilot.rules", JSON.stringify(r));
    } catch {
      // storage unavailable (private mode); rules still work in-memory
    }
  }, []);

  const patch = useCallback((leadId: string, updater: (prev: LeadResult) => LeadResult) => {
    setResults((prev) => ({ ...prev, [leadId]: updater(prev[leadId] ?? idle()) }));
  }, []);

  const setStage = useCallback(
    (leadId: string, stage: keyof LeadResult["statuses"], status: StageStatus) => {
      patch(leadId, (r) => ({ ...r, statuses: { ...r.statuses, [stage]: status } }));
    },
    [patch]
  );

  const callStage = useCallback(
    async (stage: "enrich" | "score" | "draft", lead: Lead, enrichment?: Enrichment) => {
      const res = await fetch("/api/pipeline", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ stage, lead, enrichment }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Stage ${stage} failed`);
      return data.result;
    },
    []
  );

  const runLead = useCallback(
    async (id: string) => {
      const lead = leads.find((l) => l.id === id);
      if (!lead) return;

      patch(id, () => idle());
      try {
        setStage(id, "enrich", "running");
        const enrichment = (await callStage("enrich", lead)) as Enrichment;
        patch(id, (r) => ({
          ...r,
          enrichment,
          statuses: { ...r.statuses, enrich: "done", score: "running" },
        }));

        const score = (await callStage("score", lead, enrichment)) as Score;
        patch(id, (r) => ({
          ...r,
          score,
          statuses: { ...r.statuses, score: "done", route: "running" },
        }));

        // Routing is local TypeScript rules, never an LLM call
        const route = routeLead(lead, score, rulesRef.current);
        patch(id, (r) => ({
          ...r,
          route,
          statuses: { ...r.statuses, route: "done", draft: "running" },
        }));

        if (route.target === "No action") {
          patch(id, (r) => ({
            ...r,
            draft: { email: "" },
            statuses: { ...r.statuses, draft: "done" },
          }));
        } else {
          const draft = (await callStage("draft", lead, enrichment)) as Draft;
          patch(id, (r) => ({
            ...r,
            draft,
            statuses: { ...r.statuses, draft: "done" },
          }));
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Pipeline failed";
        patch(id, (r) => {
          const statuses = { ...r.statuses };
          for (const key of Object.keys(statuses) as (keyof typeof statuses)[]) {
            if (statuses[key] === "running") statuses[key] = "failed";
          }
          return { ...r, error: message, statuses };
        });
      }
    },
    [leads, callStage, patch, setStage]
  );

  const runAll = useCallback(async () => {
    if (running) return;
    setRunning(true);
    try {
      const queue = [...leads.map((l) => l.id)];
      const workers = Array.from({ length: 3 }, async () => {
        while (queue.length > 0) {
          const next = queue.shift();
          if (next) await runLead(next);
        }
      });
      await Promise.all(workers);
    } finally {
      setRunning(false);
    }
  }, [leads, runLead, running]);

  const updateDraft = useCallback(
    (leadId: string, email: string) => {
      patch(leadId, (r) => ({ ...r, draft: { email } }));
    },
    [patch]
  );

  const importLeads = useCallback((incoming: Lead[]) => {
    setLeads((prev) => [...incoming, ...prev]);
  }, []);

  const resetDemo = useCallback(() => {
    setLeads(SEED_LEADS);
    setResults({});
  }, []);

  return (
    <Ctx.Provider
      value={{
        leads,
        results,
        rules,
        running,
        runLead,
        runAll,
        setRules,
        updateDraft,
        importLeads,
        resetDemo,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function usePilot(): PilotState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePilot must be used inside PilotProvider");
  return ctx;
}
