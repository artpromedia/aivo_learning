/**
 * Care-team adaptive data layer (CARE-OVERVIEW-01 / CARE-EVIDENCE-02).
 *
 * Mirrors lib/api/adaptive-plan.ts: routes answer the house `Result`
 * transport whose `data` is an adaptive SourceEnvelope; transport failures
 * and missing endpoints map to typed `unavailable`/`degraded` here — never
 * mock success. Care evidence persists through the family-owned support
 * context store and succeeds only with its durable receipt.
 */
import type { MutationResult, SourceEnvelope } from "@aivo/adaptive-states";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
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
    const res = await fetch(apiUrl(BASE + encodeURIComponent(learnerId) + "/overview"), {
      headers: { accept: "application/json", ...authHeaders() },
    });
    if (res.status === 404 || res.status === 501) {
      return { state: "unavailable", data: null, reason: "endpoint-missing" };
    }
    if (res.status === 401 || res.status === 403) {
      return { state: "unavailable", data: null, reason: "not-authorized" };
    }
    const wire = (await res.json()) as WireResult<SourceEnvelope<CareAdaptiveOverviewVM>>;
    if (!res.ok || wire.status === "error" || !wire.data) {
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
 * Keep options.clientRequestId for retries of an uncertain submit, changing
 * it only for a new logical contribution. Legacy callers still work with a
 * once-per-call fallback key, but a later legacy call is NOT an idempotent
 * retry. This adapter never automatically retries a write.
 */
export async function submitCareEvidence(
  learnerId: string,
  contribution: CareEvidenceContribution,
  options: { clientRequestId?: string } = {},
): Promise<MutationResult> {
  const clientRequestId = options.clientRequestId ?? (
    globalThis.crypto?.randomUUID?.() ??
    `care-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
  );
  try {
    const res = await fetch(apiUrl(BASE + encodeURIComponent(learnerId) + "/evidence"), {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ ...contribution, clientRequestId }),
    });
    if (res.status === 404 || res.status === 501) {
      return { ok: false, state: "unavailable", reason: "endpoint-missing" };
    }
    if (res.status === 409) return { ok: false, state: "conflict", reason: "stale-or-replayed" };
    const wire = (await res.json().catch(() => null)) as WireResult<{
      receipt?: { id: string; kind: string; actor: string; at: string };
    }> | null;
    const receipt = wire?.data?.receipt;
    const validReceipt = receipt && typeof receipt.id === "string" && receipt.id.trim().length > 0 &&
      receipt.kind === "care_evidence_recorded" && typeof receipt.actor === "string" && receipt.actor.trim().length > 0 &&
      typeof receipt.at === "string" && Number.isFinite(Date.parse(receipt.at));
    if (res.ok && wire?.status === "success" && validReceipt) {
      return { ok: true, receipt };
    }
    const code = res.ok && wire?.status === "success" ? "INVALID_RECEIPT" : wire?.error?.code ?? "http-" + res.status;
    return UNAVAILABLE_CODES.has(code) || res.status === 503
      ? { ok: false, state: "unavailable", reason: code }
      : { ok: false, state: "degraded", reason: code };
  } catch {
    return { ok: false, state: "unavailable", reason: "network" };
  }
}

