/**
 * Observability primitives (Phase 3, PROMPT 6) — correlation IDs, a structured logger, and an
 * in-process metrics registry (request counts by status + latency). Zero-dependency; in production
 * these would feed OpenTelemetry/Prometheus, but the instrumentation points are real and the
 * registry is queryable via /api/health.
 */
export function newCorrelationId(): string {
  return `cid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface LogFields { level: "info" | "warn" | "error"; msg: string; correlationId?: string | null; [k: string]: unknown; }
export function logEvent(fields: LogFields): void {
  // structured JSON line — greppable, correlation-id tagged
  const line = JSON.stringify({ ts: new Date().toISOString(), ...fields });
  if (fields.level === "error") console.error(line);
  else if (fields.level === "warn") console.warn(line);
  else console.log(line);
}

interface Metrics { requests: number; byStatus: Record<string, number>; totalLatencyMs: number; errors: number; }
const metrics: Metrics = { requests: 0, byStatus: {}, totalLatencyMs: 0, errors: 0 };

/** Record one request's outcome (called from the route guard). */
export function recordRequest(status: number, latencyMs: number): void {
  metrics.requests += 1;
  metrics.byStatus[String(status)] = (metrics.byStatus[String(status)] ?? 0) + 1;
  metrics.totalLatencyMs += latencyMs;
  if (status >= 500) metrics.errors += 1;
}

export function getMetrics(): Metrics & { avgLatencyMs: number; errorRate: number } {
  return {
    ...metrics,
    avgLatencyMs: metrics.requests > 0 ? Math.round((metrics.totalLatencyMs / metrics.requests) * 100) / 100 : 0,
    errorRate: metrics.requests > 0 ? Math.round((metrics.errors / metrics.requests) * 1000) / 1000 : 0,
  };
}

export function _resetMetrics(): void {
  metrics.requests = 0; metrics.byStatus = {}; metrics.totalLatencyMs = 0; metrics.errors = 0;
}

/**
 * LLM-generation metrics (PRD gap C — AI/LLM observability). A counter of generations plus
 * cost/latency histograms (here, sum + count so an average is queryable — same lightweight
 * Counter/Histogram shape the request metrics above use). Fed by brain/llmTrace.recordLlmTrace;
 * surfaced via getLlmMetrics on /api/health.
 */
interface LlmMetrics {
  generations: number;
  groundedGenerations: number; // deterministic-fallback turns (no model spend)
  byModel: Record<string, number>;
  totalCostUsd: number;
  totalLatencyMs: number;
}
const llmMetrics: LlmMetrics = { generations: 0, groundedGenerations: 0, byModel: {}, totalCostUsd: 0, totalLatencyMs: 0 };

/** Record one LLM generation's cost/latency. Called best-effort from recordLlmTrace. */
export function bumpLlmMetrics(s: { costUsd: number; latencyMs: number; model: string; grounded: boolean }): void {
  llmMetrics.generations += 1;
  if (s.grounded) llmMetrics.groundedGenerations += 1;
  llmMetrics.byModel[s.model] = (llmMetrics.byModel[s.model] ?? 0) + 1;
  llmMetrics.totalCostUsd += Math.max(0, s.costUsd) || 0;
  llmMetrics.totalLatencyMs += Math.max(0, s.latencyMs) || 0;
}

export function getLlmMetrics(): LlmMetrics & { avgCostUsd: number; avgLatencyMs: number } {
  return {
    ...llmMetrics,
    totalCostUsd: Math.round(llmMetrics.totalCostUsd * 1e6) / 1e6,
    avgCostUsd: llmMetrics.generations > 0 ? Math.round((llmMetrics.totalCostUsd / llmMetrics.generations) * 1e6) / 1e6 : 0,
    avgLatencyMs: llmMetrics.generations > 0 ? Math.round((llmMetrics.totalLatencyMs / llmMetrics.generations) * 100) / 100 : 0,
  };
}

export function _resetLlmMetrics(): void {
  llmMetrics.generations = 0; llmMetrics.groundedGenerations = 0; llmMetrics.byModel = {}; llmMetrics.totalCostUsd = 0; llmMetrics.totalLatencyMs = 0;
}

/**
 * Marketing-collector aggregate counters (R11). BOUNDED by construction: the
 * only labels are the schema's enumerated event names (accepted) and its
 * constant rejection reason codes (rejected) — never a client-controlled field
 * name or value — and the label maps refuse to grow past MAX_COLLECTOR_LABELS,
 * so an unexpected label cannot inflate memory. Per-process and reset on
 * restart; surfaced via getMarketingCollectorMetrics on /api/health. This is
 * the production aggregation that exists today (see
 * docs/privacy/marketing-analytics-collector.md) — there is no downstream
 * dashboard behind it.
 */
interface MarketingCollectorMetrics {
  accepted: number;
  rejected: number;
  acceptedByEvent: Record<string, number>;
  rejectedByReason: Record<string, number>;
}
const MAX_COLLECTOR_LABELS = 64;
const OTHER_LABEL = "_other";
const collectorMetrics: MarketingCollectorMetrics = { accepted: 0, rejected: 0, acceptedByEvent: {}, rejectedByReason: {} };

function bumpBounded(map: Record<string, number>, label: string): void {
  const key = Object.hasOwn(map, label) || Object.keys(map).length < MAX_COLLECTOR_LABELS ? label : OTHER_LABEL;
  map[key] = (map[key] ?? 0) + 1;
}

/** Count one collector outcome under a constant label (event name or reason code). */
export function recordMarketingCollectorOutcome(outcome: "accepted" | "rejected", label: string): void {
  if (outcome === "accepted") {
    collectorMetrics.accepted += 1;
    bumpBounded(collectorMetrics.acceptedByEvent, label);
  } else {
    collectorMetrics.rejected += 1;
    bumpBounded(collectorMetrics.rejectedByReason, label);
  }
}

export function getMarketingCollectorMetrics(): MarketingCollectorMetrics {
  return {
    accepted: collectorMetrics.accepted,
    rejected: collectorMetrics.rejected,
    acceptedByEvent: { ...collectorMetrics.acceptedByEvent },
    rejectedByReason: { ...collectorMetrics.rejectedByReason },
  };
}

/**
 * BE-02: outcomes of the adult escalation hand-off for safety-routed service
 * chat turns (services/safety/service-safety-route.ts). Constant labels only;
 * `not_recorded` / `unresolved_learner` mean no durable store holds the case
 * and are paired with a `safety_escalation_handoff_failed` (alert: "page")
 * log line. Per process, reset on restart; surfaced on /api/health.
 */
export type SafetyEscalationHandoffOutcome = "recorded" | "duplicate" | "handed_to_spine" | "not_recorded" | "unresolved_learner";
const safetyEscalationHandoff: Record<SafetyEscalationHandoffOutcome, number> = {
  recorded: 0, duplicate: 0, handed_to_spine: 0, not_recorded: 0, unresolved_learner: 0,
};

export function recordSafetyEscalationHandoff(outcome: SafetyEscalationHandoffOutcome): void {
  safetyEscalationHandoff[outcome] += 1;
}

export function getSafetyEscalationHandoffMetrics(): Record<SafetyEscalationHandoffOutcome, number> & { undurable: number } {
  return { ...safetyEscalationHandoff, undurable: safetyEscalationHandoff.not_recorded + safetyEscalationHandoff.unresolved_learner };
}

export function _resetSafetyEscalationHandoffMetrics(): void {
  for (const k of Object.keys(safetyEscalationHandoff) as SafetyEscalationHandoffOutcome[]) safetyEscalationHandoff[k] = 0;
}

export function _resetMarketingCollectorMetrics(): void {
  collectorMetrics.accepted = 0; collectorMetrics.rejected = 0; collectorMetrics.acceptedByEvent = {}; collectorMetrics.rejectedByReason = {};
}
