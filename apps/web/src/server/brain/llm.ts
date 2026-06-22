/**
 * LLM gateway. Uses the Anthropic SDK (Claude) when ANTHROPIC_API_KEY is set; otherwise returns
 * a deterministic, grounded fallback so the brain runs and tests with no key — mirroring the
 * legacy AI_MOCK short-circuit. The model is configurable via ANTHROPIC_MODEL.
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

export async function generate(input: GenerateInput): Promise<GenerateResult> {
  if (!hasModelAccess()) {
    return { text: input.fallback, model: "deterministic", grounded: true };
  }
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
    return { text: input.fallback, model: "deterministic", grounded: true };
  }
}

export const brainModelName = () => (hasModelAccess() ? MODEL : "deterministic");
