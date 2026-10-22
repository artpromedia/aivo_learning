/**
 * Profile Visibility & Recap clients (Prompt 2 frontend over the frozen
 * learning-svc contracts in @aivo/lesson-shell `support-wire.ts`,
 * `oversight-wire.ts` and @aivo/lesson-media `ExpandedExplainerDescriptor`).
 *
 * Every call goes to learning-svc through the BFF only. These routes have no
 * in-process mirror: an unconfigured or unreachable service is an honest
 * error the surface renders as "unavailable", never a fixture and never an
 * empty success.
 */
import type {
  ClassOversightExceptions,
  LearnerOversight,
  OversightAction,
  OversightReviewRequestResponse,
  SubjectOversight,
  SupportDeliveryReport,
  SupportDeliveryReportResponse,
  SupportReconcileResponse,
} from "@aivo/lesson-shell";
import type { ExpandedExplainerDescriptor } from "@aivo/lesson-media";
import type { Result } from "@/lib/contracts/types";
import { apiUrl } from "./wire/base";
import { jsonCall } from "./lesson-shell";

const BFF = "/api/bff/learning";

export type ExplanationPurpose = "preview" | "recap" | "reteach";

const enc = encodeURIComponent;

/** POST …/support-delivery — a validated CLAIM about interaction, never authority. */
export function reportSupportDelivery(
  sessionId: string,
  report: SupportDeliveryReport,
): Promise<Result<SupportDeliveryReportResponse>> {
  return jsonCall<SupportDeliveryReportResponse>(
    `${BFF}/api/learning/lesson-shell/${enc(sessionId)}/support-delivery`,
    report,
    "POST",
    "SUPPORT",
  );
}

/** POST …/reconcile — safe-boundary profile reconciliation; work is preserved server-side. */
export function reconcileLessonSupports(
  sessionId: string,
  body: { clientCapabilities?: Record<string, boolean> } = {},
): Promise<Result<SupportReconcileResponse>> {
  return jsonCall<SupportReconcileResponse>(
    `${BFF}/api/learning/lesson-shell/${enc(sessionId)}/reconcile`,
    body,
    "POST",
    "SUPPORT",
  );
}

/** POST …/explainer/expanded — compose-or-reuse an optional explanation. Never a gate. */
export function requestExpandedExplanation(
  sessionId: string,
  input: { purpose: ExplanationPurpose; focusStepId?: string },
): Promise<Result<ExpandedExplainerDescriptor>> {
  return jsonCall<ExpandedExplainerDescriptor>(
    `${BFF}/api/learning/lesson-shell/${enc(sessionId)}/explainer/expanded`,
    input,
    "POST",
    "EXPLAINER",
  );
}

/** GET …/explainer/expanded — resume / cross-device / poll a pending render. */
export function getExpandedExplanation(
  sessionId: string,
  input: { purpose: ExplanationPurpose; focusStepId?: string },
): Promise<Result<ExpandedExplainerDescriptor>> {
  const q = new URLSearchParams({ purpose: input.purpose });
  if (input.focusStepId) q.set("focusStepId", input.focusStepId);
  return jsonCall<ExpandedExplainerDescriptor>(
    `${BFF}/api/learning/lesson-shell/${enc(sessionId)}/explainer/expanded?${q.toString()}`,
    undefined,
    "GET",
    "EXPLAINER",
  );
}

/**
 * The authorized media route for a READY rendition. Only built from a
 * server-issued renditionId; there is no other way to address media.
 */
export function explainerMediaUrl(sessionId: string, renditionId: string): string {
  return apiUrl(`${BFF}/api/learning/lesson-shell/${enc(sessionId)}/explainer/media/${enc(renditionId)}`);
}

export function getLearnerOversight(learnerId: string): Promise<Result<LearnerOversight>> {
  return jsonCall<LearnerOversight>(`${BFF}/api/learning/learners/${enc(learnerId)}/oversight`, undefined, "GET", "OVERSIGHT");
}

export function getSubjectOversight(learnerId: string, tutorSlug: string): Promise<Result<SubjectOversight>> {
  return jsonCall<SubjectOversight>(
    `${BFF}/api/learning/learners/${enc(learnerId)}/oversight/${enc(tutorSlug)}`,
    undefined,
    "GET",
    "OVERSIGHT",
  );
}

export function getClassOversightExceptions(classroomId: string): Promise<Result<ClassOversightExceptions>> {
  return jsonCall<ClassOversightExceptions>(
    `${BFF}/api/learning/classes/${enc(classroomId)}/oversight/exceptions`,
    undefined,
    "GET",
    "OVERSIGHT",
  );
}

/**
 * Run a server-issued oversight action. Only `permitted` POST actions whose
 * route is a learning-svc oversight/review path are callable; the route and
 * body come verbatim from the server, nothing is composed client-side.
 */
export function runOversightAction(action: OversightAction): Promise<Result<OversightReviewRequestResponse>> {
  const bffPrefix = action.route.startsWith("/api/learning/") ? BFF : null;
  if (!bffPrefix || !action.permitted || action.method !== "POST" || !/^\/api\/[A-Za-z0-9/_:.-]+$/.test(action.route)) {
    return Promise.resolve({
      status: "error",
      error: { code: "ACTION_NOT_PERMITTED", message: "This action is not available to you", ref: "AIVO-OVERSIGHT-ACTION" },
    });
  }
  return jsonCall<OversightReviewRequestResponse>(`${bffPrefix}${action.route}`, action.body ?? {}, "POST", "OVERSIGHT");
}
