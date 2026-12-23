import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  DRAFT_SYSTEM,
  ENRICH_SYSTEM,
  SCORE_SYSTEM,
  draftUserPrompt,
  enrichUserPrompt,
  scoreUserPrompt,
} from "@/lib/prompts";
import { STAGE_SCHEMAS } from "@/lib/schemas";
import { mockDraft, mockEnrich, mockLatency, mockScore } from "@/lib/mock";
import { routeLead } from "@/lib/rules";
import {
  DEFAULT_RULES,
  TONES,
  type Enrichment,
  type Lead,
  type RouteDecision,
  type RoutingRules,
  type Score,
  type StageId,
  type Tone,
} from "@/lib/types";

export const runtime = "nodejs";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5";

type LlmStage = Exclude<StageId, "route">; // routing is local TS, never the LLM

interface PipelineRequest {
  stage: LlmStage;
  lead: Lead;
  enrichment?: Enrichment;
  score?: Score;
  route?: RouteDecision;
  rules?: RoutingRules;
  tone?: Tone;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: Request) {
  let body: PipelineRequest;
  try {
    body = (await req.json()) as PipelineRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { stage, lead, enrichment, score, rules } = body;
  const tone = TONES.some((t) => t.id === body.tone) ? body.tone! : "direct";

  if (!stage || !lead) {
    return NextResponse.json(
      { error: "stage and lead are required" },
      { status: 400 }
    );
  }
  if (!(stage in STAGE_SCHEMAS)) {
    return NextResponse.json({ error: `Unknown stage "${stage}"` }, { status: 400 });
  }
  if ((stage === "score" || stage === "draft") && !enrichment) {
    return NextResponse.json(
      { error: `${stage} requires enrichment from the enrich stage` },
      { status: 400 }
    );
  }
  if (stage === "draft" && !score) {
    return NextResponse.json(
      { error: "draft requires the score, so the ask can match the routing band" },
      { status: 400 }
    );
  }

  // The draft stage needs to know which band the lead landed in. Recomputing
  // the route here from the same deterministic rules keeps the server from
  // trusting a client-supplied routing decision.
  const route =
    stage === "draft" && score
      ? routeLead(lead, score, rules ?? DEFAULT_RULES)
      : undefined;

  // No key: fixed logic stands in for the model.
  if (!process.env.ANTHROPIC_API_KEY) {
    await sleep(mockLatency(stage));
    const result =
      stage === "enrich"
        ? mockEnrich(lead)
        : stage === "score"
          ? mockScore(lead, enrichment!)
          : mockDraft(lead, enrichment!, score!, route!, tone);
    return NextResponse.json({ mode: "demo", result });
  }

  try {
    const result = await runStage(stage, {
      lead,
      enrichment,
      score,
      route,
      tone,
    });
    return NextResponse.json({ mode: "live", model: MODEL, result });
  } catch (err) {
    return NextResponse.json({ error: describeError(err) }, { status: 502 });
  }
}

function buildPrompt(
  stage: LlmStage,
  ctx: {
    lead: Lead;
    enrichment?: Enrichment;
    score?: Score;
    route?: RouteDecision;
    tone: Tone;
  }
): { system: string; user: string } {
  switch (stage) {
    case "enrich":
      return { system: ENRICH_SYSTEM, user: enrichUserPrompt(ctx.lead) };
    case "score":
      return {
        system: SCORE_SYSTEM,
        user: scoreUserPrompt(ctx.lead, ctx.enrichment!),
      };
    case "draft":
      return {
        system: DRAFT_SYSTEM,
        user: draftUserPrompt(
          ctx.lead,
          ctx.enrichment!,
          ctx.score!,
          ctx.route!,
          ctx.tone
        ),
      };
  }
}

/**
 * Calls Claude with structured outputs. The stage's Zod schema constrains
 * generation and validates the reply, so a stage either returns data of the
 * right shape or throws.
 *
 * Effort is set per stage: enrich and score are short classification calls
 * that do not improve with more thinking, while drafting does.
 */
async function runStage(
  stage: LlmStage,
  ctx: {
    lead: Lead;
    enrichment?: Enrichment;
    score?: Score;
    route?: RouteDecision;
    tone: Tone;
  }
): Promise<unknown> {
  const client = new Anthropic();
  const { system, user } = buildPrompt(stage, ctx);

  const response = await client.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    system,
    messages: [{ role: "user", content: user }],
    output_config: {
      effort: stage === "draft" ? "medium" : "low",
      format: zodOutputFormat(STAGE_SCHEMAS[stage]),
    },
  });

  if (response.stop_reason === "refusal") {
    throw new Error("The model declined this request.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("Response hit the token limit before it finished.");
  }
  if (!response.parsed_output) {
    throw new Error("Model returned output that did not match the stage schema.");
  }
  return response.parsed_output;
}

function describeError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) {
    return "Claude rejected the API key. Check ANTHROPIC_API_KEY.";
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "Rate limited by the Claude API. Try again in a moment.";
  }
  if (err instanceof Anthropic.NotFoundError) {
    return `Model "${MODEL}" is not available to this key.`;
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return "Could not reach the Claude API.";
  }
  if (err instanceof Anthropic.APIError) {
    return `Claude API error ${err.status}: ${err.message}`;
  }
  return err instanceof Error ? err.message : "Unknown error";
}
