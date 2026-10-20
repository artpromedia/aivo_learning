/**
 * "Request human support" from a co-learning session → the existing F5
 * support-case owner (recommendation-svc `POST /api/support-cases/signals`,
 * which accepts learning-svc as a signal source). Never claims a case exists
 * unless the owner answered 2xx; any other outcome is reported as
 * unavailable with usable next actions.
 */
import { callInternalService } from "@aivo/security";

export interface HumanSupportRequest {
  tenantId: string;
  learnerId: string;
  schoolId: string | null;
  subjectKey: string | null;
  skillId: string | null;
  coLearningSessionId: string;
}

export type HumanSupportOutcome =
  | { status: "opened" | "merged"; caseId: string | null }
  | { status: "unavailable"; reason: string };

export type HumanSupportOpener = (req: HumanSupportRequest) => Promise<HumanSupportOutcome>;

export function humanSupportConfigured(): boolean {
  return Boolean(process.env.RECOMMENDATION_SVC_URL);
}

export const defaultHumanSupportOpener: HumanSupportOpener = async (req) => {
  const base = process.env.RECOMMENDATION_SVC_URL;
  if (!base) return { status: "unavailable", reason: "support_service_not_configured" };
  const result = await callInternalService<{ case?: { id?: string }; created?: boolean }>({
    serviceName: "learning-svc",
    audience: "recommendation-svc",
    tenantId: req.tenantId,
    idempotencyKey: `co-learning-support:${req.coLearningSessionId}`,
    url: `${base.replace(/\/$/, "")}/api/support-cases/signals`,
    method: "POST",
    retries: 1,
    timeoutMs: 4000,
    body: {
      tenantId: req.tenantId,
      learnerId: req.learnerId,
      schoolId: req.schoolId,
      category: "nonclinical_support_need",
      subjectKey: req.subjectKey,
      skillId: req.skillId,
      evidence: { findingIds: [], observationIds: [], recommendationIds: [] },
      urgency: "routine",
    },
    parse: (json) => {
      const body = json as { data?: { case?: { id?: string }; created?: boolean }; case?: { id?: string }; created?: boolean };
      return (body?.data ?? body) as { case?: { id?: string }; created?: boolean };
    },
  });
  if (!result.ok) return { status: "unavailable", reason: result.status ? `support_service_${result.status}` : "support_service_unreachable" };
  return { status: result.data?.created ? "opened" : "merged", caseId: result.data?.case?.id ?? null };
};
