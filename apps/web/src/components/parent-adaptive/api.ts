/**
 * Parent adaptive-family data layer (PARENT-OVERVIEW-01 / TIMELINE-04 /
 * DIGEST-05). Same wire discipline as lib/api/adaptive-plan.ts: the routes
 * under /api/family/adaptive answer the house `Result` transport whose `data`
 * is an adaptive `SourceEnvelope`; transport failures map to typed
 * `unavailable`/`degraded` here — never mock success, never invented data.
 *
 * Lives beside the parent-adaptive components (not lib/api) so this vertical
 * stays self-contained; it reuses the shared wire base for origin + auth.
 */
import type { SourceEnvelope } from "@aivo/adaptive-states";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import type {
  FamilyOverviewVM,
  PlanChangesVM,
  WeeklyDigestVM,
} from "@/server/services/adaptive-family/types";

const BASE = "/api/family/adaptive/learners/";

/** Error codes that mean "not wired up / no access", not an outage. */
const UNAVAILABLE_CODES = new Set([
  "NOT_FOUND",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "SERVICE_UNCONFIGURED",
]);

interface WireResult<T> {
  status: "success" | "error";
  data?: T;
  error?: { code: string; message: string; ref?: string };
}

async function getEnvelope<T>(path: string): Promise<SourceEnvelope<T>> {
  try {
    const res = await fetch(apiUrl(path), {
      headers: { accept: "application/json", ...authHeaders() },
    });
    if (res.status === 404 || res.status === 501) {
      return { state: "unavailable", data: null, reason: "endpoint-missing" };
    }
    if (res.status === 401 || res.status === 403) {
      return { state: "unavailable", data: null, reason: "not-authorized" };
    }
    const wire = (await res.json()) as WireResult<SourceEnvelope<T>>;
    if (wire.status === "error" || !wire.data) {
      const code = wire.error?.code ?? "http-" + res.status;
      return UNAVAILABLE_CODES.has(code)
        ? { state: "unavailable", data: null, reason: code }
        : { state: "degraded", data: null, reason: code };
    }
    const body = wire.data;
    return {
      state: body.state ?? "live",
      data: body.data ?? null,
      asOf: body.asOf,
      reason: body.reason,
    };
  } catch {
    return { state: "unavailable", data: null, reason: "network" };
  }
}

export const fetchFamilyOverview = (learnerId: string) =>
  getEnvelope<FamilyOverviewVM>(BASE + encodeURIComponent(learnerId) + "/overview");

export const fetchPlanChanges = (learnerId: string) =>
  getEnvelope<PlanChangesVM>(BASE + encodeURIComponent(learnerId) + "/plan-changes");

export const fetchWeeklyDigest = (learnerId: string) =>
  getEnvelope<WeeklyDigestVM>(BASE + encodeURIComponent(learnerId) + "/digest");
