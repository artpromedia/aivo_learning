/**
 * Prometheus scrape credential for services whose global auth hook keeps
 * GET /metrics behind authentication (learning-svc, tutor-svc).
 *
 * Most services leave /metrics open (enterprise-core DEFAULT_PUBLIC_PATHS,
 * the FastAPI services). learning-svc and tutor-svc answer 401 to a scraper
 * with no credential, and the only credentials they accepted were a user JWT
 * or the fleet-wide INTERNAL_SERVICE_TOKEN. Neither belongs in Prometheus:
 * the operator copies ServiceMonitor credentials into Prometheus's generated
 * configuration in the monitoring namespace, and INTERNAL_SERVICE_TOKEN
 * opens every service-to-service route on every service.
 *
 * METRICS_SCRAPE_TOKEN is a separate secret that opens exactly one thing:
 * GET /metrics, presented as `Authorization: Bearer <token>` (what a
 * ServiceMonitor `authorization: { type: Bearer }` endpoint sends). It sets
 * no principal on the request. The chart reads it from the same Secret key
 * the ServiceMonitor references (serviceMonitor.authorization in
 * infra/helm/aivo-service/values.yaml), so the pod and the scraper cannot
 * hold different values. Unset or empty never matches.
 */
import { timingSafeEqualString } from "./timing-safe.js";

export const METRICS_SCRAPE_TOKEN_ENV = "METRICS_SCRAPE_TOKEN";
export const METRICS_SCRAPE_PATH = "/metrics";

/** The configured scrape token, or "" when unset. */
export function metricsScrapeToken(): string {
  return process.env[METRICS_SCRAPE_TOKEN_ENV] ?? "";
}

/**
 * True only for `GET /metrics` (query ignored) carrying
 * `Authorization: Bearer <expected>`, compared in constant time.
 * Any other method, path or header shape, or an empty `expected`, is false.
 */
export function isAuthorizedMetricsScrape(
  method: string | undefined,
  url: string | undefined,
  authorization: unknown,
  expected: string,
): boolean {
  if (method !== "GET") return false;
  if ((url ?? "").split("?", 1)[0] !== METRICS_SCRAPE_PATH) return false;
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) return false;
  return timingSafeEqualString(authorization.slice("Bearer ".length), expected);
}
