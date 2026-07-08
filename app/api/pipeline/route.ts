import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import {
  DRAFT_SCHEMA,
  DRAFT_SYSTEM,
  ENRICH_SCHEMA,
  ENRICH_SYSTEM,
  SCORE_SCHEMA,
  SCORE_SYSTEM,
  draftUserPrompt,
  enrichUserPrompt,
  scoreUserPrompt,
} from "@/lib/prompts";
import { mockDraft, mockEnrich, mockLatency, mockScore } from "@/lib/mock";
import type { Enrichment, Lead, StageId } from "@/lib/types";

export const runtime = "nodejs";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-4-8";

interface PipelineRequest {
  stage: Exclude<StageId, "route">; // routing runs client-side in TS, never the LLM
  lead: Lead;
  enrichment?: Enrichment;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function POST(req: Request) {
  let body: PipelineRequest;
  try {
    body = (await req.json()) as PipelineRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { stage, lead, enrichment } = body;
  if (!stage || !lead) {
    return NextResponse.json({ error: "stage and lead are required" }, { status: 400 });
  }
  if ((stage === "score" || stage === "draft") && !enrichment) {
    return NextResponse.json(
      { error: `${stage} requires enrichment from the enrich stage` },
      { status: 400 }
    );
  }

  // Demo mode: deterministic mocks with realistic latency
  if (!process.env.ANTHROPIC_API_KEY) {
    await sleep(mockLatency(stage));
    const result =
      stage === "enrich"
        ? mockEnrich(lead)
        : stage === "score"
          ? mockScore(lead, enrichment!)
          : mockDraft(lead, enrichment!);
    return NextResponse.json({ mode: "demo", result });
  }

  const prompt = buildPrompt(stage, lead, enrichment);

  try {
    const result = await callWithRetry(prompt);
    return NextResponse.json({ mode: "live", result });
  } catch (err) {
    const message =
      err instanceof Anthropic.APIError
        ? `Claude API error ${err.status}: ${err.message}`
        : err instanceof Error
          ? err.message
          : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

function buildPrompt(
  stage: PipelineRequest["stage"],
  lead: Lead,
  enrichment?: Enrichment
): { system: string; user: string; schema: Record<string, unknown> } {
  switch (stage) {
    case "enrich":
      return {
        system: ENRICH_SYSTEM,
        user: enrichUserPrompt(lead),
        schema: ENRICH_SCHEMA as unknown as Record<string, unknown>,
      };
    case "score":
      return {
        system: SCORE_SYSTEM,
        user: scoreUserPrompt(lead, enrichment!),
        schema: SCORE_SCHEMA as unknown as Record<string, unknown>,
      };
    case "draft":
      return {
        system: DRAFT_SYSTEM,
        user: draftUserPrompt(lead, enrichment!),
        schema: DRAFT_SCHEMA as unknown as Record<string, unknown>,
      };
  }
}

/**
 * Calls Claude expecting JSON matching the stage schema. Structured outputs
 * (output_config.format) do the heavy lifting; the parse-and-retry-once path
 * guards older SDK/model combinations where the param is unavailable and the
 * schema is enforced by prompt alone.
 */
async function callWithRetry(prompt: {
  system: string;
  user: string;
  schema: Record<string, unknown>;
}): Promise<unknown> {
  const client = new Anthropic();

  const attempt = async (nudge?: string): Promise<unknown> => {
    const params = {
      model: MODEL,
      max_tokens: 1024,
      system: prompt.system,
      messages: [
        {
          role: "user" as const,
          content: nudge
            ? `${prompt.user}\n\n${nudge}`
            : `${prompt.user}\n\nRespond with a single JSON object matching the required schema. No prose.`,
        },
      ],
      output_config: {
        format: {
          type: "json_schema",
          schema: prompt.schema,
        },
      },
    };
    const response = await client.messages.create(
      params as unknown as Anthropic.MessageCreateParamsNonStreaming
    );
    if (response.stop_reason === "refusal") {
      throw new Error("Model declined the request");
    }
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return JSON.parse(extractJson(text));
  };

  try {
    return await attempt();
  } catch (err) {
    if (err instanceof SyntaxError) {
      // Malformed JSON: retry once with a sharper instruction, then fail
      return await attempt(
        "Your previous reply was not valid JSON. Respond with ONLY the JSON object, no code fences, no commentary."
      );
    }
    throw err;
  }
}

/** Tolerate code fences or stray prose around the JSON object. */
function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) return text.slice(start, end + 1);
  return text.trim();
}
