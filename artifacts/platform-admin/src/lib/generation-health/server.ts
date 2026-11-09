import "server-only";
import { readFile } from "node:fs/promises";
import { serviceBaseUrl } from "@/lib/platform-api/service-registry";
import {
  parsePrometheusText,
  pickExplainerSummary,
  pickGenerationFamilies,
  type ExplainerOpsSummary,
  type MetricFamily,
  type ScorecardState,
} from "./parse";
import { validateScorecard } from "./scorecard";

/**
 * Baseline & Generation health server reads (board 1i). ONLY real data
 * sources are wired:
 *
 *   • assessment-svc / learning-svc `/metrics` (Prometheus text) — the
 *     generation/submission counter families the services actually export.
 *     A family that the running build does not export simply is not there;
 *     the console omits its tile rather than inventing a zero.
 *   • `/internal/outbox-backlog` (both services) — durable submission/sync
 *     health: pending rows, dead letters, oldest undelivered age.
 *   • The sealed certification scorecards named by LESSON_SCORECARD_PATH /
 *     ASSESSMENT_SCORECARD_PATH — presence + sha256-seal validity.
 *
 * Every read degrades to an explicit "unavailable" marker (never fixture
 * numbers — this module deliberately does NOT use the fixture fallback).
 */

export interface ServiceMetricsRead {
  service: "assessment" | "learning";
  configured: boolean;
  reachable: boolean;
  families: MetricFamily[];
}

export interface OutboxBacklogRead {
  service: "assessment" | "learning";
  configured: boolean;
  reachable: boolean;
  pending: number | null;
  deadLetter: number | null;
  oldestPendingSeconds: number | null;
}

export interface GenerationHealthView {
  metrics: ServiceMetricsRead[];
  outbox: OutboxBacklogRead[];
  scorecards: { lesson: ScorecardState; assessment: ScorecardState };
  /** Lesson Explainers (ADR 0017) — derived from learning-svc /metrics.
   *  Null when learning-svc itself is unreadable (unknown ≠ zero). */
  explainers: ExplainerOpsSummary | null;
}

async function fetchText(url: string, headers?: Record<string, string>): Promise<string | null> {
  try {
    const res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

async function readServiceMetrics(
  service: "assessment" | "learning",
): Promise<ServiceMetricsRead & { explainers: ExplainerOpsSummary | null }> {
  const base = serviceBaseUrl(service);
  if (!base) return { service, configured: false, reachable: false, families: [], explainers: null };
  const text = await fetchText(`${base}/metrics`, { accept: "text/plain" });
  if (text == null) return { service, configured: true, reachable: false, families: [], explainers: null };
  const families = parsePrometheusText(text);
  return {
    service,
    configured: true,
    reachable: true,
    families: pickGenerationFamilies(families),
    explainers: service === "learning" ? pickExplainerSummary(families) : null,
  };
}

async function readOutboxBacklog(service: "assessment" | "learning"): Promise<OutboxBacklogRead> {
  const base = serviceBaseUrl(service);
  const empty: OutboxBacklogRead = {
    service,
    configured: Boolean(base),
    reachable: false,
    pending: null,
    deadLetter: null,
    oldestPendingSeconds: null,
  };
  if (!base) return empty;
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  const raw = await fetchText(`${base}/internal/outbox-backlog`, {
    accept: "application/json",
    ...(token ? { "x-service-token": token } : {}),
  });
  if (raw == null) return empty;
  try {
    const json = JSON.parse(raw) as { pending?: unknown; deadLetter?: unknown; oldestPendingSeconds?: unknown };
    const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
    return {
      service,
      configured: true,
      reachable: true,
      pending: num(json.pending),
      deadLetter: num(json.deadLetter),
      oldestPendingSeconds: json.oldestPendingSeconds == null ? null : num(json.oldestPendingSeconds),
    };
  } catch {
    return empty;
  }
}

async function readScorecard(envKey: "LESSON_SCORECARD_PATH" | "ASSESSMENT_SCORECARD_PATH"): Promise<ScorecardState> {
  const path = process.env[envKey];
  if (!path) return { state: "not_configured" };
  let raw: string | null = null;
  try {
    raw = await readFile(path, "utf8");
  } catch {
    raw = null;
  }
  return validateScorecard(path, raw);
}

export async function getGenerationHealth(): Promise<GenerationHealthView> {
  const [assessmentMetrics, learningMetrics, assessmentOutbox, learningOutbox, lessonCard, assessmentCard] =
    await Promise.all([
      readServiceMetrics("assessment"),
      readServiceMetrics("learning"),
      readOutboxBacklog("assessment"),
      readOutboxBacklog("learning"),
      readScorecard("LESSON_SCORECARD_PATH"),
      readScorecard("ASSESSMENT_SCORECARD_PATH"),
    ]);
  return {
    metrics: [assessmentMetrics, learningMetrics],
    outbox: [assessmentOutbox, learningOutbox],
    scorecards: { lesson: lessonCard, assessment: assessmentCard },
    explainers: learningMetrics.explainers,
  };
}
