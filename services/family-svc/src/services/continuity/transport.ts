/**
 * F2 — external effect transport. Everything a continuity commit must do in
 * ANOTHER service goes through this interface so the executor stays
 * testable (tests stub it) and so production wiring is explicit:
 *
 *   payerTransition      billing-svc  POST /api/billing/learners/:learnerId/provider-transition
 *                        (the existing `applyProviderTransition` route; URL from BILLING_SVC_URL).
 *                        billing-svc accepts family-svc as a verified service caller
 *                        (audience billing-svc, x-tenant-id = learner tenant); a 409
 *                        TRANSITION_NOOP on retry is reported as already applied.
 *   updateAffiliation    identity-svc  POST /api/curriculum/internal/learners/:learnerId/affiliation
 *                        (the service-internal sibling of routes/affiliation.ts; URL from
 *                        IDENTITY_SVC_URL). identity-svc accepts family-svc as a verified
 *                        service caller (audience identity-svc, x-tenant-id = learner
 *                        tenant) and enforces the tenant-school rule + transitionId
 *                        idempotency server-side.
 *   routeReassessment    recommendation-svc  POST /api/recommendations/internal/rebaseline-requests
 *                        (URL from RECOMMENDATION_SVC_URL). Verified like
 *                        internal-evidence-corrections (caller family-svc); creates a
 *                        PENDING rebaseline_request for the guardian — idempotent per
 *                        transitionId, never auto-applied.
 *
 * Every method returns a discriminated result; none throws.
 */
import { callInternalService } from "@aivo/security";

export type TransportResult =
  | { ok: true; detail: Record<string, unknown> }
  | { ok: false; status: "failed"; error: string; retryable: boolean; detail?: Record<string, unknown> }
  | { ok: false; status: "unavailable"; reason: string };

export interface ContinuityTransport {
  payerTransition(input: {
    transitionId: string;
    learnerId: string;
    tenantId: string;
    toProviderOwnership: string;
  }): Promise<TransportResult>;
  updateAffiliation(input: {
    transitionId: string;
    learnerId: string;
    tenantId: string;
    schoolId?: string | null;
    externalSchool: Record<string, unknown> | null;
  }): Promise<TransportResult>;
  routeReassessment(input: {
    transitionId: string;
    learnerId: string;
    tenantId: string;
    fromFramework: string | null;
    toFramework: string | null;
  }): Promise<TransportResult>;
}

export const AFFILIATION_UNAVAILABLE_REASON =
  "IDENTITY_SVC_URL is not configured — the internal affiliation route is unreachable";
export const REASSESSMENT_UNAVAILABLE_REASON =
  "RECOMMENDATION_SVC_URL is not configured — the internal rebaseline route is unreachable";

export interface ContinuityTransportDeps {
  /** Injection point for tests; production uses global fetch. */
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export function createDefaultContinuityTransport(
  env: NodeJS.ProcessEnv = process.env,
  deps: ContinuityTransportDeps = {},
): ContinuityTransport {
  return {
    async payerTransition(input) {
      const base = (env.BILLING_SVC_URL || "").trim().replace(/\/$/, "");
      if (!base) {
        return { ok: false, status: "failed", error: "billing_svc_url_unset", retryable: true };
      }
      const result = await callInternalService<{ learnerSubscriptionId?: string }>({
        serviceName: "family-svc",
        audience: "billing-svc",
        method: "POST",
        url: `${base}/api/billing/learners/${input.learnerId}/provider-transition`,
        tenantId: input.tenantId,
        idempotencyKey: `${input.transitionId}:plan_assignment_transitioned`,
        body: { to: input.toProviderOwnership },
        fetchImpl: deps.fetchImpl,
        sleep: deps.sleep,
      });
      if (!result.ok) {
        // billing-svc answers 409 TRANSITION_NOOP when the subscription already
        // carries the requested ownership: on a retried commit (the first
        // attempt wrote billing but family-svc failed before recording the
        // receipt) that is the effect having landed, not a failure.
        if (result.status === 409 && (result.bodyExcerpt ?? "").includes('"TRANSITION_NOOP"')) {
          return { ok: true, detail: { httpStatus: 409, alreadyApplied: true, learnerSubscriptionId: null } };
        }
        return {
          ok: false,
          status: "failed",
          error: result.error,
          retryable: result.retryable,
          detail: { httpStatus: result.status, bodyExcerpt: result.bodyExcerpt ?? null },
        };
      }
      return {
        ok: true,
        detail: {
          httpStatus: result.status,
          learnerSubscriptionId:
            result.data && typeof result.data === "object" ? (result.data.learnerSubscriptionId ?? null) : null,
        },
      };
    },
    async updateAffiliation(input) {
      const base = (env.IDENTITY_SVC_URL || "").trim().replace(/\/$/, "");
      if (!base) {
        return { ok: false, status: "unavailable", reason: AFFILIATION_UNAVAILABLE_REASON };
      }
      const result = await callInternalService<{ learnerId?: string; replayed?: boolean }>({
        serviceName: "family-svc",
        audience: "identity-svc",
        method: "POST",
        url: `${base}/api/curriculum/internal/learners/${input.learnerId}/affiliation`,
        tenantId: input.tenantId,
        idempotencyKey: `${input.transitionId}:affiliation_updated`,
        body: { transitionId: input.transitionId, schoolId: input.schoolId, externalSchool: input.externalSchool },
        fetchImpl: deps.fetchImpl,
        sleep: deps.sleep,
      });
      if (!result.ok) {
        return {
          ok: false,
          status: "failed",
          error: result.error,
          retryable: result.retryable,
          detail: { httpStatus: result.status, bodyExcerpt: result.bodyExcerpt ?? null },
        };
      }
      return {
        ok: true,
        detail: { httpStatus: result.status, replayed: result.data?.replayed === true },
      };
    },
    async routeReassessment(input) {
      const base = (env.RECOMMENDATION_SVC_URL || "").trim().replace(/\/$/, "");
      if (!base) {
        return { ok: false, status: "unavailable", reason: REASSESSMENT_UNAVAILABLE_REASON };
      }
      const result = await callInternalService<{ recommendationId?: string; replayed?: boolean }>({
        serviceName: "family-svc",
        audience: "recommendation-svc",
        method: "POST",
        url: `${base}/api/recommendations/internal/rebaseline-requests`,
        tenantId: input.tenantId,
        idempotencyKey: `${input.transitionId}:reassessment_routed`,
        body: {
          transitionId: input.transitionId,
          learnerId: input.learnerId,
          fromFramework: input.fromFramework,
          toFramework: input.toFramework,
        },
        fetchImpl: deps.fetchImpl,
        sleep: deps.sleep,
      });
      if (!result.ok) {
        return {
          ok: false,
          status: "failed",
          error: result.error,
          retryable: result.retryable,
          detail: { httpStatus: result.status, bodyExcerpt: result.bodyExcerpt ?? null },
        };
      }
      return {
        ok: true,
        detail: { httpStatus: result.status, recommendationId: result.data?.recommendationId ?? null, replayed: result.data?.replayed === true },
      };
    },
  };
}
