/**
 * LLM gateway — a three-tier ladder, highest-personalization first:
 *   1. Per-student LoRA adapter (open model) — only when the learner has a `ready` adapter served and
 *      LORA_SERVING_URL is set. Called via an OpenAI-compatible endpoint (plain fetch; no new dep).
 *   2. Claude + per-student context (the default) — Anthropic SDK when ANTHROPIC_API_KEY is set, with
 *      the stable learner profile sent as a cached prompt prefix. Model configurable via ANTHROPIC_MODEL.
 *   3. Deterministic, grounded fallback — so the brain runs and tests with no key/endpoint.
 * Any tier's failure transparently falls through to the next.
 *
 * Every learner-bound generation is screened by guardrails.ts upstream — this layer only produces
 * candidate text.
 */
import { recordLlmTrace, estimateCostUsd } from "./llmTrace";
import { checkBudget, addSpend, BudgetExceeded } from "./llmBudget";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-4-8";

export interface GenerateInput {
  system: string;
  prompt: string;
  maxTokens?: number;
  fallback: string; // deterministic text used when no API key / on error
  /**
   * Stable per-learner profile card ("Claude + per-student context"). When present it is sent as the
   * FIRST system block with `cache_control: ephemeral`, so it forms a reusable cached prefix across
   * this learner's turns (prompt caching). Keep it byte-stable — volatile state belongs in `prompt`.
   */
  cachedContext?: string;
  /**
   * Per-student LoRA adapter (open-model path). When set AND reachable, generation is served by this
   * learner's fine-tuned adapter; any error falls back to Claude → deterministic. The adapter encodes
   * the student in its weights, so the big cached profile prefix is not sent on this path.
   */
  adapter?: { servingUrl: string; model: string; apiKey?: string };
  /**
   * Observability context (PRD gap C). When `tenantId` is set, generation is budget-checked before a
   * paid Anthropic call and every turn (including the deterministic fallback) records a cost/latency
   * trace + ledger entry. Omitted for internal/system calls — those skip the budget cap and trace.
   */
  tenantId?: string;
  learnerId?: string;
}

export interface GenerateResult {
  text: string;
  model: string;
  grounded: boolean; // true when produced by the deterministic fallback (no hallucination risk)
}

type CacheControl = { type: "ephemeral" };
type SystemBlock = { type: "text"; text: string; cache_control?: CacheControl };
export interface MessageRequest {
  model: string;
  max_tokens: number;
  system: SystemBlock[];
  messages: { role: "user"; content: string }[];
}

/**
 * Build the Messages API request. Pure + exported so the cache-prefix placement is unit-testable
 * without an API key. The stable learner profile goes FIRST (with the cache breakpoint) so it is the
 * reusable prefix; the smaller, more volatile persona follows it; the per-turn prompt is the suffix.
 */
export function buildMessageRequest(input: GenerateInput): MessageRequest {
  const system: SystemBlock[] = [];
  if (input.cachedContext?.trim()) {
    system.push({ type: "text", text: input.cachedContext, cache_control: { type: "ephemeral" } });
  }
  system.push({ type: "text", text: input.system });
  return {
    model: MODEL,
    max_tokens: input.maxTokens ?? 600,
    system,
    messages: [{ role: "user", content: input.prompt }],
  };
}

export function hasModelAccess(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export interface AdapterRequest {
  model: string;
  max_tokens: number;
  messages: { role: "system" | "user"; content: string }[];
}

/** Build the OpenAI-compatible request for the per-student adapter. Pure + exported for testing. */
export function buildAdapterRequest(input: GenerateInput): AdapterRequest {
  return {
    model: input.adapter!.model,
    max_tokens: input.maxTokens ?? 600,
    messages: [
      { role: "system", content: input.system },
      { role: "user", content: input.prompt },
    ],
  };
}

/** Tier 1: per-student adapter via an OpenAI-compatible endpoint. Returns null to fall through. */
async function generateViaAdapter(input: GenerateInput): Promise<GenerateResult | null> {
  const a = input.adapter!;
  const res = await fetch(`${a.servingUrl.replace(/\/$/, "")}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(a.apiKey ? { authorization: `Bearer ${a.apiKey}` } : {}) },
    body: JSON.stringify(buildAdapterRequest(input)),
  });
  if (!res.ok) throw new Error(`adapter serving ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim();
  return text ? { text, model: a.model, grounded: false } : null;
}

/**
 * Best-effort observability: emit a trace and (for a real cost) add to the tenant ledger. Wrapped so
 * a logging/ledger failure NEVER breaks generation. No-op when there is no tenant context.
 */
function observe(
  input: GenerateInput,
  args: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    latencyMs: number;
    grounded: boolean;
    cacheHit: boolean;
    /**
     * Explicit USD cost override. Pass 0 for self-hosted/local serving (LoRA adapters) where there is
     * no per-token bill — otherwise the arbitrary adapter model id falls to DEFAULT_PRICE (Opus) and
     * over-charges the tenant budget. Omit for metered providers so cost is derived from the price table.
     */
    costUsd?: number;
  },
): void {
  if (!input.tenantId) return;
  try {
    const trace = recordLlmTrace({
      model: args.model,
      promptTokens: args.promptTokens,
      completionTokens: args.completionTokens,
      latencyMs: args.latencyMs,
      grounded: args.grounded,
      cacheHit: args.cacheHit,
      costUsd: args.costUsd,
      tenantId: input.tenantId,
      learnerId: input.learnerId,
    });
    if (trace.costUsd > 0) addSpend(input.tenantId, trace.costUsd);
  } catch (err) {
    console.error("[brain/llm] trace/ledger failed (ignored):", err);
  }
}

export async function generate(input: GenerateInput): Promise<GenerateResult> {
  // Pre-flight budget cap (PRD gap C): if the tenant has already burned its daily cap, fail fast
  // BEFORE spending more money on a paid call. Only paid tiers (adapter/Claude) are gated — the
  // deterministic fallback below costs nothing and must still run with no key. A non-BudgetExceeded
  // error in the check is swallowed (best-effort) so a ledger bug can't break generation.
  const paidPathPossible = Boolean(input.adapter) || hasModelAccess();
  if (input.tenantId && paidPathPossible) {
    try {
      checkBudget(input.tenantId);
    } catch (err) {
      if (err instanceof BudgetExceeded) throw err;
      console.error("[brain/llm] budget check failed (ignored):", err);
    }
  }

  // Tier 1 — per-student LoRA adapter (open model). Falls through on any error.
  if (input.adapter) {
    const t0 = Date.now();
    try {
      const r = await generateViaAdapter(input);
      if (r) {
        // Adapter serving is OpenAI-compatible; usage isn't surfaced here, so estimate from text
        // length (no per-token bill on our own infra — cost stays 0 via the price table mapping,
        // but we still record latency + a token estimate for observability).
        observe(input, {
          model: r.model,
          promptTokens: approxTokens(input.system) + approxTokens(input.prompt) + approxTokens(input.cachedContext),
          completionTokens: approxTokens(r.text),
          latencyMs: Date.now() - t0,
          grounded: false,
          cacheHit: false,
          // Self-hosted adapter on our own infra → no per-token bill. Force cost 0 so the arbitrary
          // adapter model id doesn't fall to DEFAULT_PRICE (Opus) and over-charge the tenant budget.
          costUsd: 0,
        });
        return r;
      }
    } catch (err) {
      console.error("[brain/llm] adapter generation failed, falling back:", err);
    }
  }
  // Tier 2 — Claude + per-student context (default).
  if (hasModelAccess()) {
    const t0 = Date.now();
    try {
      const { default: Anthropic } = await import("@anthropic-ai/sdk");
      const client = new Anthropic();
      const res = await client.messages.create(buildMessageRequest(input));
      // Real token usage from the SDK response drives cost. Cached-prefix reads count as input.
      const u = res.usage as
        | { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number }
        | undefined;
      const cacheRead = u?.cache_read_input_tokens ?? 0;
      const cacheWrite = u?.cache_creation_input_tokens ?? 0;
      if (cacheRead || cacheWrite) {
        console.debug(`[brain/llm] cache read=${cacheRead} write=${cacheWrite}`);
      }
      const text = res.content
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("")
        .trim();
      observe(input, {
        model: MODEL,
        promptTokens: (u?.input_tokens ?? 0) + cacheRead + cacheWrite,
        completionTokens: u?.output_tokens ?? 0,
        latencyMs: Date.now() - t0,
        grounded: false,
        cacheHit: cacheRead > 0,
      });
      return { text: text || input.fallback, model: MODEL, grounded: false };
    } catch (err) {
      console.error("[brain/llm] generation failed, using fallback:", err);
    }
  }
  // Tier 3 — deterministic, grounded fallback. Always available (no key). Cost is 0; we still trace.
  observe(input, {
    model: "deterministic",
    promptTokens: 0,
    completionTokens: 0,
    latencyMs: 0,
    grounded: true,
    cacheHit: false,
  });
  return { text: input.fallback, model: "deterministic", grounded: true };
}

/** Rough token estimate (~4 chars/token) for paths where the provider doesn't surface usage. */
function approxTokens(text?: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

export { BudgetExceeded, estimateCostUsd };

export const brainModelName = () => (hasModelAccess() ? MODEL : "deterministic");
