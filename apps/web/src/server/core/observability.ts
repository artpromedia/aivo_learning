/**
 * Observability primitives (Phase 3, PROMPT 6) — correlation IDs, a structured logger, and an
 * in-process metrics registry (request counts by status + latency). Zero-dependency; in production
 * these would feed OpenTelemetry/Prometheus, but the instrumentation points are real and the
 * registry is queryable via /api/health.
 */
export function newCorrelationId(): string {
  return `cid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export interface LogFields { level: "info" | "warn" | "error"; msg: string; correlationId?: string; [k: string]: unknown; }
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
