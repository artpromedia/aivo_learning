/**
 * Care-team adaptive data layer (CARE-OVERVIEW-01 / CARE-EVIDENCE-02).
 *
 * Mirrors lib/api/adaptive-plan.ts: routes answer the house `Result`
 * transport whose `data` is an adaptive SourceEnvelope; transport failures
 * and missing endpoints map to typed `unavailable`/`degraded` here — never
 * mock success. The evidence mutation is typed `MutationResult` and, until a
 * durable care-evidence store exists, always resolves to the honest
 * `unavailable` state the server answers (503 SERVICE_UNCONFIGURED).
 */
import type { MutationResult, SourceEnvelope } from "@aivo/adaptive-states";
import type { CareAdaptiveOverviewVM, CareEvidenceContribution } from "./contract";

const BASE = "/api/care/adaptive/learners/";

/** Error codes that mean "not wired up yet / no access", not an outage. */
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

export async function fetchCareOverview(
  learnerId: string,
): Promise<SourceEnvelope<CareAdaptiveOverviewVM>> {
  try {
    const res = await fetch(BASE + encodeURIComponent(learnerId) + "/overview", {
      headers: { accept: "application/json" },
    });
    if (res.status === 404 || res.status === 501) {
      return { state: "unavailable", data: null, reason: "endpoint-missing" };
    }
    if (res.status === 401 || res.status === 403) {
      return { state: "unavailable", data: null, reason: "not-authorized" };
    }
    const wire = (await res.json()) as WireResult<SourceEnvelope<CareAdaptiveOverviewVM>>;
    if (wire.status === "error" || !wire.data) {
      const code = wire.error?.code ?? "http-" + res.status;
      return UNAVAILABLE_CODES.has(code)
        ? { state: "unavailable", data: null, reason: code }
        : { state: "degraded", data: null, reason: code };
    }
    return {
      state: wire.data.state ?? "live",
      data: wire.data.data ?? null,
      asOf: wire.data.asOf,
      reason: wire.data.reason,
    };
  } catch {
    return { state: "unavailable", data: null, reason: "network" };
  }
}

/**
 * Submit a structured care contribution. Typed honest mutation: the server
 * currently answers 503 SERVICE_UNCONFIGURED (no care-evidence store), which
 * lands here as `{ ok:false, state:"unavailable" }` — the designed
 * "recording care observations isn't available yet" state. No fake success.
 */
export async function submitCareEvidence(
  learnerId: string,
  contribution: CareEvidenceContribution,
): Promise<MutationResult> {
  try {
    const res = await fetch(BASE + encodeURIComponent(learnerId) + "/evidence", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(contribution),
    });
    if (res.status === 404 || res.status === 501) {
      return { ok: false, state: "unavailable", reason: "endpoint-missing" };
    }
    if (res.status === 409) return { ok: false, state: "conflict", reason: "stale-or-replayed" };
    const wire = (await res.json().catch(() => null)) as WireResult<{
      receipt?: { id: string; kind: string; actor: string; at: string };
    }> | null;
    if (wire?.status === "success" && wire.data?.receipt) {
      return { ok: true, receipt: wire.data.receipt };
    }
    const code = wire?.error?.code ?? "http-" + res.status;
    return UNAVAILABLE_CODES.has(code) || res.status === 503
      ? { ok: false, state: "unavailable", reason: code }
      : { ok: false, state: "degraded", reason: code };
  } catch {
    return { ok: false, state: "unavailable", reason: "network" };
  }
}
