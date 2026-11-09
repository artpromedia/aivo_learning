/**
 * Structured LLM-trace + cost layer (PRD gap C — AI/LLM observability).
 *
 * Two jobs:
 *   1. Cost: on the governed path (CC-06) the cost is the CENTRAL receipt's `cost_cents` from ai-svc,
 *      passed in explicitly — the web never learns which vendor served, so it never prices a hosted
 *      answer itself. The documented model→price table + pure `estimateCostUsd()` remain as the
 *      conservative estimator for direct callers of `recordLlmTrace` that omit `costUsd`.
 *   2. Trace: `recordLlmTrace()` emits ONE OTel-compatible JSON line per generation (no PII — prompt
 *      text is never logged; we keep model family, token counts, cost, latency, grounded/cacheHit,
 *      the routing attribution — route, central receipt id, request id, fallback reason — and the
 *      tenant/learner identifiers) AND bumps in-process metrics via core/observability so /api/health
 *      can surface LLM spend + latency. Best-effort: a logging/metrics failure must NEVER break
 *      generation, so every entry point swallows its own errors.
 *
 * A test seam (`__setTraceSink`) lets tests capture emitted traces without parsing stdout.
 */
import { bumpLlmMetrics } from "../core/observability";

/**
 * Per-model price table (estimator only). Values are USD per 1,000 tokens (input/output), derived
 * from published per-1M-token rates for the hosted models ai-svc's cascade can fall back to:
 *   - Opus 4.8 / 4.7 / 4.6   — $5.00 / $25.00 per 1M  → 0.005 / 0.025 per 1K
 *   - Sonnet 4.6             — $3.00 / $15.00 per 1M  → 0.003 / 0.015 per 1K
 *   - Haiku 4.5              — $1.00 /  $5.00 per 1M  → 0.001 / 0.005 per 1K
 * The governed path (brain/llm.ts) never uses this table: it records the central receipt's cost
 * explicitly, and it only ever sees a model FAMILY (`aivo-…` | `hosted`), never a vendor id. The
 * `deterministic` floor and self-hosted AIVO families run on infra we don't bill per-token → 0.
 * `DEFAULT` is used for any id not in the table so an unknown model is costed conservatively at the
 * Opus rate rather than silently $0.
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

/**
 * Which route produced the traced generation. `unspecified` is only for direct callers of
 * `recordLlmTrace` that predate attribution — the governed gateway always stamps a real route.
 */
export type TraceRoute = "self-hosted" | "hosted-fallback" | "deterministic-fallback" | "unspecified";

/** A single LLM generation's trace. No raw prompt/response text — analytics + cost + attribution only. */
export interface LlmTrace {
  /** Model FAMILY (`aivo-…` | `hosted` | `deterministic`) — never a vendor model id. */
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
  latencyMs: number;
  /** true when produced by the deterministic fallback (no hallucination risk, no model spend). */
  grounded: boolean;
  /** true when the central receipt reported a prompt-cache hit for the governed prefix. */
  cacheHit: boolean;
  /** Routing attribution (CC-06): route + central receipt id; request id for log correlation. */
  route: TraceRoute;
  receiptId: string | null;
  requestId?: string;
  /** Why the deterministic floor served (local, non-secret reason). */
  fallbackReason?: string;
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
  route?: TraceRoute;
  receiptId?: string | null;
  requestId?: string;
  fallbackReason?: string;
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
    route: input.route ?? (input.grounded ? "deterministic-fallback" : "unspecified"),
    receiptId: input.receiptId ?? null,
    ...(input.requestId ? { requestId: input.requestId } : {}),
    ...(input.fallbackReason ? { fallbackReason: input.fallbackReason } : {}),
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
