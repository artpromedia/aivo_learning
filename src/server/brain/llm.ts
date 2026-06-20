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
}

export interface GenerateResult {
  text: string;
  model: string;
  grounded: boolean; // true when produced by the deterministic fallback (no hallucination risk)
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
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: input.maxTokens ?? 600,
      system: input.system,
      messages: [{ role: "user", content: input.prompt }],
    });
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
