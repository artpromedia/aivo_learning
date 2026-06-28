/**
 * Structured LLM-trace + cost layer (PRD gap C — AI/LLM observability).
 *
 * Two jobs:
 *   1. Cost: a documented model→price table + a pure `estimateCostUsd()`. The price table is the
 *      Anthropic published per-1M-token rate (input/output) for the models brain/llm.ts can emit,
 *      converted to per-1K so the math reads like the donor ai-svc cost table.
 *   2. Trace: `recordLlmTrace()` emits ONE OTel-compatible JSON line per generation (no PII — prompt
 *      text is never logged; we keep model, token counts, cost, latency, grounded/cacheHit, and the
 *      tenant/learner identifiers) AND bumps in-process metrics via core/observability so /api/health
 *      can surface LLM spend + latency. Best-effort: a logging/metrics failure must NEVER break
 *      generation, so every entry point swallows its own errors.
 *
 * A test seam (`__setTraceSink`) lets tests capture emitted traces without parsing stdout.
 */
import { bumpLlmMetrics } from "../core/observability";

/**
 * Per-model price table. Values are USD per 1,000 tokens (input/output), derived from Anthropic's
 * published per-1M-token rates:
 *   - Claude Opus 4.8 / 4.7 / 4.6 — $5.00 / $25.00 per 1M  → 0.005 / 0.025 per 1K
 *   - Claude Sonnet 4.6          — $3.00 / $15.00 per 1M  → 0.003 / 0.015 per 1K
 *   - Claude Haiku 4.5           — $1.00 /  $5.00 per 1M  → 0.001 / 0.005 per 1K
 * brain/llm.ts defaults to `claude-opus-4-8` (overridable via ANTHROPIC_MODEL). The `deterministic`
 * fallback and the per-student LoRA adapter run on infra we don't bill per-token, so they map to 0.
 * `DEFAULT` is used for any model id not in the table (e.g. a future ANTHROPIC_MODEL) so an unknown
 * model is costed conservatively at the Opus rate rather than silently $0.
 */
export interface ModelPrice {
  /** USD per 1,000 input (prompt) tokens. */
  inputUsd: number;
  /** USD per 1,000 output (completion) tokens. */
  outputUsd: number;
}

export const COST_PER_1K: Record<string, ModelPrice> = {
  // Opus family — $5 / $25 per 1M.
  "claude-opus-4-8": { inputUsd: 0.005, outputUsd: 0.025 },
  "claude-opus-4-7": { inputUsd: 0.005, outputUsd: 0.025 },
  "claude-opus-4-6": { inputUsd: 0.005, outputUsd: 0.025 },
  // Sonnet — $3 / $15 per 1M.
  "claude-sonnet-4-6": { inputUsd: 0.003, outputUsd: 0.015 },
  // Haiku — $1 / $5 per 1M.
  "claude-haiku-4-5": { inputUsd: 0.001, outputUsd: 0.005 },
  // Non-billed local paths.
  deterministic: { inputUsd: 0, outputUsd: 0 },
};

/** Fallback price for an unrecognized model id — conservatively the Opus rate (never silently $0). */
export const DEFAULT_PRICE: ModelPrice = { inputUsd: 0.005, outputUsd: 0.025 };

/** Resolve the price for a model id, falling back to the documented default for unknowns. */
export function priceFor(model: string): ModelPrice {
  return COST_PER_1K[model] ?? DEFAULT_PRICE;
}

/**
 * Pure cost estimate in USD for a single completion. Tokens are clamped to ≥0 so a malformed usage
 * payload can't produce a negative charge. Result is rounded to 6 decimal places (sub-micro-dollar)
 * to keep ledger arithmetic stable.
 */
export function estimateCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  const price = priceFor(model);
  const pt = Math.max(0, promptTokens || 0);
  const ct = Math.max(0, completionTokens || 0);
  const usd = (pt / 1000) * price.inputUsd + (ct / 1000) * price.outputUsd;
  return Math.round(usd * 1e6) / 1e6;
}

/** A single LLM generation's trace. No raw prompt/response text — analytics + cost only. */
export interface LlmTrace {
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
  /** true when produced by the deterministic fallback (no hallucination risk, no model spend). */
  grounded: boolean;
  /** true when the per-learner cached prompt prefix was reused (Anthropic prompt caching). */
  cacheHit: boolean;
  tenantId: string;
  /** Optional — present for learner-bound generations, omitted for tenant-level/system calls. */
  learnerId?: string;
}

/** Input to `recordLlmTrace` — costUsd/totalTokens are derived when omitted so callers can't drift. */
export interface RecordTraceInput {
  model: string;
  promptTokens?: number;
  completionTokens?: number;
  /** Provide to override; otherwise computed from the price table. */
  costUsd?: number;
  latencyMs?: number;
  grounded?: boolean;
  cacheHit?: boolean;
  tenantId: string;
  learnerId?: string;
}

/** Test seam: when set, emitted traces are pushed here INSTEAD of being logged. */
type TraceSink = (trace: LlmTrace) => void;
let traceSink: TraceSink | null = null;

/** Install a sink to capture traces in tests. Pass null to restore JSON-line logging. */
export function __setTraceSink(sink: TraceSink | null): void {
  traceSink = sink;
}

/**
 * Emit one structured trace for a generation. Best-effort: any failure (cost math, logging, metrics)
 * is caught so the caller's generation is never broken. Returns the normalized trace it built (handy
 * for the wiring layer to forward `costUsd` to the budget ledger without recomputing).
 */
export function recordLlmTrace(input: RecordTraceInput): LlmTrace {
  const promptTokens = Math.max(0, input.promptTokens ?? 0);
  const completionTokens = Math.max(0, input.completionTokens ?? 0);
  const costUsd = input.costUsd ?? estimateCostUsd(input.model, promptTokens, completionTokens);
  const trace: LlmTrace = {
    model: input.model,
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    costUsd,
    latencyMs: Math.max(0, input.latencyMs ?? 0),
    grounded: Boolean(input.grounded),
    cacheHit: Boolean(input.cacheHit),
    tenantId: input.tenantId,
    ...(input.learnerId ? { learnerId: input.learnerId } : {}),
  };

  // 1. Emit the trace (test sink wins; otherwise an OTel-compatible single JSON line).
  try {
    if (traceSink) {
      traceSink(trace);
    } else {
      // OTel-style: name + attributes, greppable, no PII. Tokens/cost/latency are the span metrics.
      console.log(
        JSON.stringify({
          ts: new Date().toISOString(),
          name: "llm.generation",
          ...trace,
        }),
      );
    }
  } catch {
    // best-effort — never break generation on a trace error
  }

  // 2. Bump observability metrics (counter + cost/latency histograms). Independent try so a metrics
  // failure doesn't suppress the trace and vice-versa.
  try {
    bumpLlmMetrics({ costUsd: trace.costUsd, latencyMs: trace.latencyMs, model: trace.model, grounded: trace.grounded });
  } catch {
    // best-effort
  }

  return trace;
}
