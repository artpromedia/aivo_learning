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

export async function generate(input: GenerateInput): Promise<GenerateResult> {
  // Tier 1 — per-student LoRA adapter (open model). Falls through on any error.
  if (input.adapter) {
    try {
      const r = await generateViaAdapter(input);
      if (r) return r;
    } catch (err) {
      console.error("[brain/llm] adapter generation failed, falling back:", err);
    }
  }
  // Tier 2 — Claude + per-student context (default).
  if (hasModelAccess()) {
    try {
      const { default: Anthropic } = await import("@anthropic-ai/sdk");
      const client = new Anthropic();
      const res = await client.messages.create(buildMessageRequest(input));
      // Cache-hit telemetry (best-effort): confirms the per-learner prefix is being reused.
      const u = res.usage as { cache_read_input_tokens?: number; cache_creation_input_tokens?: number } | undefined;
      if (u && (u.cache_read_input_tokens || u.cache_creation_input_tokens)) {
        console.debug(`[brain/llm] cache read=${u.cache_read_input_tokens ?? 0} write=${u.cache_creation_input_tokens ?? 0}`);
      }
      const text = res.content
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("")
        .trim();
      return { text: text || input.fallback, model: MODEL, grounded: false };
    } catch (err) {
      console.error("[brain/llm] generation failed, using fallback:", err);
    }
  }
  // Tier 3 — deterministic, grounded fallback.
  return { text: input.fallback, model: "deterministic", grounded: true };
}

export const brainModelName = () => (hasModelAccess() ? MODEL : "deterministic");
