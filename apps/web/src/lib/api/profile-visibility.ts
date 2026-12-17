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
} from "@aivo/lesson-shell/client";
import type { ExpandedExplainerDescriptor } from "@aivo/lesson-media";
import type { Result } from "@/lib/contracts/types";
import { apiUrl } from "./wire/base";
import { capabilitiesWithoutRejected, jsonCall } from "./lesson-shell";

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
export async function reconcileLessonSupports(
  sessionId: string,
  body: { clientCapabilities?: Record<string, unknown> } = {},
): Promise<Result<SupportReconcileResponse>> {
  // The renderer flag selects lesson content at prepare. Reconciliation only
  // reads support capabilities, and older servers reject renderer keys here.
  const clientCapabilities = { ...body.clientCapabilities };
  delete clientCapabilities.evidence_form;
  const path = `${BFF}/api/learning/lesson-shell/${enc(sessionId)}/reconcile`;
  const first = await jsonCall<SupportReconcileResponse>(path, body.clientCapabilities ? { ...body, clientCapabilities } : body, "POST", "SUPPORT");
  // B6.7: a service built before the regulation-support widgets rejects their
  // keys by name. It has no such supports, so drop only those, once.
  const older = first.status === "error" && body.clientCapabilities
    ? capabilitiesWithoutRejected(first.error, clientCapabilities, RECONCILE_DROPPABLE_CAPABILITIES)
    : null;
  if (!older) return first;
  return jsonCall<SupportReconcileResponse>(path, { ...body, clientCapabilities: older }, "POST", "SUPPORT");
}

const RECONCILE_DROPPABLE_CAPABILITIES: ReadonlySet<string> = new Set([
  "first_then",
  "visual_timer",
  // D7-B2: dropped together with their partner key by capabilitiesWithoutRejected.
  "learner_experience_v2",
  "supported_activity_contract",
]);

type ExpandedExplanationWire =
  | ExpandedExplainerDescriptor
  | { expanded: ExpandedExplainerDescriptor | null; reason?: string | null };

function unwrapExpandedExplanation(
  res: Result<ExpandedExplanationWire>,
  purpose: ExplanationPurpose,
): Result<ExpandedExplainerDescriptor> {
  if (res.status !== "success") return { ...res, data: undefined };
  const payload = res.data;
  if (payload && typeof payload === "object" && "expanded" in payload) {
    if (payload.expanded) {
      return { status: "success", data: payload.expanded };
    }
    const reasonCode =
      typeof payload.reason === "string" && payload.reason.trim().length > 0
        ? payload.reason.trim()
        : "not_requested";
    return {
      status: "success",
      data: {
        schemaVersion: "lesson-explainer-expanded/1",
        format: purpose === "reteach" ? "targeted" : "expanded",
        purpose,
        status: "unavailable",
        reasonCode,
        lessonTemplateId: "",
        lessonVersion: 0,
        contentHash: "",
        canSkip: true,
      },
    };
  }
  return { status: "success", data: payload as ExpandedExplainerDescriptor };
}

/** POST …/explainer/expanded — compose-or-reuse an optional explanation. Never a gate. */
export async function requestExpandedExplanation(
  sessionId: string,
  input: { purpose: ExplanationPurpose; focusStepId?: string },
): Promise<Result<ExpandedExplainerDescriptor>> {
  const res = await jsonCall<ExpandedExplanationWire>(
    `${BFF}/api/learning/lesson-shell/${enc(sessionId)}/explainer/expanded`,
    input,
    "POST",
    "EXPLAINER",
  );
  return unwrapExpandedExplanation(res, input.purpose);
}

/** GET …/explainer/expanded — resume / cross-device / poll a pending render. */
export async function getExpandedExplanation(
  sessionId: string,
  input: { purpose: ExplanationPurpose; focusStepId?: string },
): Promise<Result<ExpandedExplainerDescriptor>> {
  const q = new URLSearchParams({ purpose: input.purpose });
  if (input.focusStepId) q.set("focusStepId", input.focusStepId);
  const res = await jsonCall<ExpandedExplanationWire>(
    `${BFF}/api/learning/lesson-shell/${enc(sessionId)}/explainer/expanded?${q.toString()}`,
    undefined,
    "GET",
    "EXPLAINER",
  );
  return unwrapExpandedExplanation(res, input.purpose);
}

/**
 * The authorized media route for a READY rendition. Only built from a
 * server-issued renditionId; there is no other way to address media.
 */
export function explainerMediaUrl(sessionId: string, renditionId: string): string {
  return apiUrl(`${BFF}/api/learning/lesson-shell/${enc(sessionId)}/explainer/media/${enc(renditionId)}`);
}

/**
 * A rendition `endpoint` from the server, proxied through the BFF verbatim.
 * Anything that is not the authorized lesson-shell media route is refused.
 */
export function explainerMediaHref(endpoint: string | undefined): string | null {
  if (!endpoint || !/^\/api\/learning\/lesson-shell\/[A-Za-z0-9-]+\/explainer\/media\/[A-Za-z0-9-]+$/.test(endpoint)) return null;
  return apiUrl(`${BFF}${endpoint}`);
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

const ACTION_PREFIXES: ReadonlyArray<[string, string]> = [
  ["/api/learning/", "/api/bff/learning"],
  ["/api/assessments/", "/api/bff/assessment"],
];

/** Where a server-issued action route is proxied, or null when the web app cannot call it. */
export function oversightActionHref(route: string): string | null {
  if (!/^\/api\/[A-Za-z0-9/_:.-]+$/.test(route)) return null;
  const hit = ACTION_PREFIXES.find(([prefix]) => route.startsWith(prefix));
  return hit ? `${hit[1]}${route}` : null;
}

/**
 * Run a server-issued oversight action. Only `permitted` POST actions on a
 * known service route are callable; the route and body come verbatim from
 * the server, nothing is composed client-side.
 */
export function runOversightAction(action: OversightAction): Promise<Result<Partial<OversightReviewRequestResponse>>> {
  const href = oversightActionHref(action.route);
  if (!href || !action.permitted || action.method !== "POST") {
    return Promise.resolve({
      status: "error",
      error: { code: "ACTION_NOT_PERMITTED", message: "This action is not available to you", ref: "AIVO-OVERSIGHT-ACTION" },
    });
  }
  return jsonCall<Partial<OversightReviewRequestResponse>>(href, action.body ?? {}, "POST", "OVERSIGHT");
}
