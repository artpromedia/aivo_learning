/**
 * F2 — external effect transport. Everything a continuity commit must do in
 * ANOTHER service goes through this interface so the executor stays
 * testable (tests stub it) and so production wiring is explicit:
 *
 *   payerTransition      billing-svc  POST /api/billing/learners/:learnerId/provider-transition
 *                        (the existing `applyProviderTransition` route; URL from BILLING_SVC_URL)
 *   updateAffiliation    identity-svc — NO internal affiliation path exists for service
 *                        callers today (routes/affiliation.ts authenticates a human
 *                        PARENT / admin JWT only), so the default transport answers
 *                        `unavailable` and family-svc never writes learners.school_id.
 *   routeReassessment    recommendation-svc — the existing `rebaseline_request`
 *                        candidate is derived from baseline age / level shifts
 *                        inside recommendation-svc; there is no input a service
 *                        caller can post to route one, so the default answers
 *                        `unavailable` (never a faked candidate).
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
    schoolId: string | null;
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
  "identity-svc exposes no internal affiliation path for service callers (routes/affiliation.ts authenticates human PARENT/admin JWTs only); family-svc never writes learners.school_id directly";
export const REASSESSMENT_UNAVAILABLE_REASON =
  "recommendation-svc derives rebaseline_request from baseline age / level-shift signals only; no service-caller input routes a reassessment, so none is faked";

export function createDefaultContinuityTransport(env: NodeJS.ProcessEnv = process.env): ContinuityTransport {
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
        detail: {
          httpStatus: result.status,
          learnerSubscriptionId:
            result.data && typeof result.data === "object" ? (result.data.learnerSubscriptionId ?? null) : null,
        },
      };
    },
    async updateAffiliation() {
      return { ok: false, status: "unavailable", reason: AFFILIATION_UNAVAILABLE_REASON };
    },
    async routeReassessment() {
      return { ok: false, status: "unavailable", reason: REASSESSMENT_UNAVAILABLE_REASON };
    },
  };
}
