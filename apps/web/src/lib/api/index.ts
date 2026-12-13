/**
 * AIVO Frontend — Mock API layer (Phase 1)
 * ------------------------------------------------------------------
 * One typed function per data need, NAMED AFTER the real repo call in
 * BACKEND-WIRING.md. Components import ONLY from here. In Phase 3, swap
 * each body for a real fetch — signatures (the contract) stay identical.
 *
 * Each function returns Result<T> so screens render loading/error/empty
 * uniformly. Toggle SCENARIO to exercise empty/error fixtures in dev.
 */
import type {
  Result, Learner, LearnerEngagement, LearnerRewards, MasteryMap, IEP, IEPGoal, BrainProfile,
  Conversation, Message, Report, Recommendation, TeamMember, Invite,
  TeamEntitlements, RoleSeatEntitlement, CollaborationSeatRole,
  Session, CalendarEvent, BillingState, BillingPlan, Invoice,
  LearnerPlanInfo, LearnerUsageInfo, LearnerSubjectsInfo, LearnerEntitlementSnapshot, UpgradeRequestResult,
  Tutor, TutorId, ISODate, LessonRun, Notification, ActivityEvent, ParentAssessment, EngagementState,
  HomeworkAssignment, HomeworkSessionStart, HomeworkSolutionRevealReply, HomeworkSolutionRevealResponse, QuestWorld, QuestProgress, ShopItem, BreakActivity, XpAwardResult, Challenge, LeaderboardEntry,
  HomeworkConfirmationRequest, HomeworkConfirmationResponse,
  HomeworkWorkSaveRequest, HomeworkWorkSaveResponse, HomeworkWorkView,
  Kpi, AdminUser, DistrictRow, RosterStudent, TeacherRosterEntry, PendingInvite, TeacherCalendarEvent, TeacherReportData, TeacherGradebook,
  GradeCategory, GradeAssignment, GradeScoreRow, PointsGradebook, GradePolicy,
  TeacherQuiz, QuizQuestion, QuizForTaking, QuizSubmissionResult, QuizResultRow, LearnerQuizListItem, QuizImpact, ID,
  AdminPilot, AdminLearnerRow, AdminBillingRow, AdminBillingKpis, AdminService, AdminTeamMember, AdminRoleCard, AdminFlag,
  AdminPlatformHealth, AdminSettings,
  LivingIEP, GoalBankItem, IepIngestion, MasterBrain, BrainClone, BrainPipeline, BrainImprovement,
  Personalization, LoraTrainResult,
  SpecialNeedsData, SlpDetail, LearnerSurfacesData, SurfaceCaptureResult, WorkSurfaceKind,
  MathSurfaceTaskPublic, MathSurfaceInstructionalLevel, MathSurfaceAnswerResult, MathSurfaceArtifactWire,
  ScratchPadCreateResult, ScratchPadSessionDetail, ScratchPadAutosaveResult, ScratchPadSubmitResult,
  ScratchPadRecognizeResult, ScratchPadHistory,
  LessonStageSession, BeatAdvanceInput, BeatAdvanceResult, StageSessionUsage, StageBeatUsage, CompletionObservationReceipt,
  DeviceFleet, DeviceRowView, DevicePolicyView, DevicePolicyConfig, LockSessionView,
  DeviceEnrollmentView, DeviceEnrollmentMint, CheckoutOption, CheckoutResult,
  BktSeries, AnalyticsEmitResult, GenerateItemsResult,
  AuditEntry, LearnerProgress, IntegrationsData, TrustSafetyData, ContentStudioData,
  PadWaitlistSubmission, PadDepositReceipt, PadDeposit, PadRefundReceipt, LearnerRecordExport,
} from "../contracts/types";
import { mintOperationKey } from "./operation-key";
import { checkedContinuity, completePreview, matchesTransition } from "./continuity-response";
import { parseAccountDeletion } from "./account-deletion";
export { correctHomeworkAssignment } from "./homework-correction";
export type { WebHandoffReceipt } from "./web-handoffs";
export type {
  HomeworkCorrection,
  HomeworkCorrectionErrorCode,
  HomeworkCorrectionInput,
} from "./homework-correction";
export type { HomeworkConfirmationRequest } from "../contracts/types";
import type {
  ContentRevalidationAnswer,
  CorrectionExplanation,
  CorrectionIncident,
  CorrectionIncidentDetail,
  CorrectionIncidentList,
} from "../contracts/corrections";
import type {
  ContinuityDecisionInput,
  ContinuityEnvelope,
  ContinuityLinksResponse,
  ContinuityPreview,
  ContinuityReceipt,
  ContinuityTransitionsResponse,
  ContinuityDestinationsQuery,
  ContinuityDestinationsResponse,
  CreateContinuityTransitionInput,
  LearnerRecordLink,
} from "../contracts/continuity";
import type {
  BrainProfileChangeRecord,
  DistrictBrainStatusCounts,
  DistrictLearnerBrainStatus,
  ReadinessReport,
  TeamBrainSummary,
  TeamRole,
} from "../brain-clone";
import type {
  ReviewerAvailability,
  SupportCaseAction,
  SupportCaseDetail,
  SupportCaseFilters,
  SupportCaseRecord,
  SupportCaseWriteBody,
} from "../contracts/support-cases";
import { viaService, viaServiceWrite, fixtureFallbackEnabled } from "./wire/transport";
import { accessMutationHeaders, type AccessMutationOptions } from "./stepup";
import { parseAccessMutation, parseInviteRevocation, strictAccessResult } from "./mutation-receipt";
import { parseConsentStatus, parseThirdPartyAiDecisionStatus } from "./consent-status";
import { parseWebHandoffResult, type WebHandoffReceipt } from "./web-handoffs";
import { fetchWithDeadline, READ_TIMEOUT_MS, timeoutError, WRITE_TIMEOUT_MS } from "./wire/timeout";
import { normalizeFreeActivation } from "./wire/free-activation";
import { typedSessionNoteRefusal } from "./wire/session-notes";
import type { LearnerSupportCaseList, LearnerSupportCaseListWire } from "./support-cases";
export type {
  LearnerSupportCase,
  LearnerSupportCaseList,
  LearnerSupportCaseListWire,
  SupportCaseEvidenceCounts,
  SupportCaseEvidenceRefs,
} from "./support-cases";
// Classroom Sync (ADR 0044) — split module, re-exported so both `api.*`
// callers and direct module imports (the admin-scim pattern) work.
export * from "./classroom-sync";
// Sensitive health & SEL district policy + parent topic consent (whole-learner-district-policy.md).
export * from "./whole-learner-policy";
// Discovery school proctoring policy + staff entry state (BD-2 §1.1 & §2.4).
export * from "./school-proctoring";
// E2E-02: what the Homework Helper can do now (capabilities, parent list, typed chat failures).
export { getHomeworkCapabilities, listParentHomework, homeworkChatFailureOf } from "./homework-help";
export type {
  HomeworkCapabilities,
  HomeworkChatFailure,
  HomeworkHelperChatState,
  HomeworkHelperNextStep,
  ParentHomeworkChild,
  ParentHomeworkHelper,
} from "./homework-help";
export { getTeacherQuizSubmission, reviewTeacherQuizSubmission } from "./quiz-review";
export type {
  MeasurementDenominators,
  MeasurementExport,
  MeasurementObservationCount,
  MeasurementParticipation,
  MeasurementParticipationList,
  MeasurementProtocolDetail,
  MeasurementProtocolList,
  MeasurementProtocolListItem,
  MeasurementProtocolPurpose,
  MeasurementProtocolStatus,
} from "./measurement";
import type {
  MeasurementExport,
  MeasurementParticipationList,
  MeasurementProtocolDetail,
  MeasurementProtocolList,
  MeasurementProtocolPurpose,
  MeasurementProtocolStatus,
} from "./measurement";
export type {
  MainBrainFinding, FindingsReport, FindingType, MasteryEvidenceRow, BrainTask, TaskCenter,
  DistrictAdaptiveDaily, DistrictAdaptiveRow,
  MasteryEvidencePage, SkillCatalogueFields, SkillListQuery, SkillListFilters, SkillFrameworkRef,
} from "./main-brain";
import type {
  MainBrainFinding, FindingsReport, MasteryEvidenceRow, TaskCenter, DistrictAdaptiveDaily,
  MasteryEvidencePage, SkillListQuery,
} from "./main-brain";
import { skillListParams } from "./skill-list-params";
import { apiUrl, authHeaders } from "./wire/base";
import { adaptPlans, adaptSubscription, type PlanCatalogWire, type SubscriptionWire, type FocusEntitlementWire } from "./wire/billing";
import type {
  FocusDeviceWire,
  FocusPolicyWire,
  FocusPairingWire,
  FocusPairingMintWire,
  FocusReleaseWire,
  FocusRecoveryWire,
  BrowserFocusSessionViewWire,
  FocusSessionsWire,
  LearnerFocusSessionWire,
} from "./wire/focus";
import { adaptConversations, adaptMessages, adaptNotifications, adaptThread, type ThreadsWire, type MessagesWire, type NotificationsWire, type ThreadRead } from "./wire/comms";
export type { ThreadRead } from "./wire/comms";
import {
  unreadableFeed as unreadableRoleTaskFeed,
  type RoleTaskFeed as RoleTaskFeedWire,
  type RoleTaskRole as RoleTaskRoleWire,
} from "@aivo/role-tasks";
import { readHomeworkCompletionEvidence } from "@aivo/lesson-shell/client";
import type { HomeworkCompletionEvidence, HomeworkItemEvent, HomeworkItemProgress } from "@aivo/lesson-shell/client";
import type { HomeworkRung } from "@/lib/contracts/types";
import type { LessonCompletionObservation } from "@aivo/aivo-intelligence-contracts";
import { buildCompletionRequestBody, type CompletionStats } from "@/lib/tutor-stage/completionObservation";
import { adaptLearners, adaptLearnerDetail, buildIep, adaptTeamMembers, adaptContributions, type ParentDashboardWire, type LearnerDetailWire, type IepProgressWire, type IepProfileWire, type MembersWire, type ContributionsWire, type ContributionMemberWire } from "./wire/family";
import { isAuthoritativePolicyDenial } from "./policy-denial";
import { reminderWentOut, type InviteEmailDeliveryStatus } from "../invites/send-outcome";
import { learnerReadBackPath } from "@/lib/family/learner-read-back";

/** Dev scenario switch — drives which fixture variant the mocks return. */
export type Scenario = "populated" | "empty" | "error";
export const SCENARIO: Scenario =
  (typeof process !== "undefined" && (process.env.NEXT_PUBLIC_MOCK_SCENARIO as Scenario)) || "populated";

const LATENCY = 350; // ms — exercises loading states

function ok<T>(data: T): Promise<Result<T>> {
  return new Promise((res) => setTimeout(() => res({ status: "success", data }), LATENCY));
}
function fail<T>(): Promise<Result<T>> {
  return new Promise((res) =>
    setTimeout(() => res({ status: "error", error: { code: "MOCK_5XX", message: "Mock error", ref: "AIVO-5XX-mock" } }), LATENCY));
}
/** Resolve per active scenario: error→fail, empty→emptyVal, else→data. */
function resolve<T>(data: T, emptyVal: T): Promise<Result<T>> {
  if (SCENARIO === "error") return fail<T>();
  if (SCENARIO === "empty") return ok(emptyVal);
  return ok(data);
}

function unavailable<T>(code: string, message: string, ref: string): Promise<Result<T>> {
  return Promise.resolve({ status: "error", error: { code, message, ref } });
}

export const getMeasurementProtocols = (filters: {
  status?: MeasurementProtocolStatus;
  purpose?: MeasurementProtocolPurpose;
} = {}) => {
  const query = new URLSearchParams();
  if (filters.status) query.set("status", filters.status);
  if (filters.purpose) query.set("purpose", filters.purpose);
  const suffix = query.size ? `?${query.toString()}` : "";
  return viaService<MeasurementProtocolList, MeasurementProtocolList>(
    "research",
    `/api/research/measurement/protocols${suffix}`,
    (wire) => wire,
    () => unavailable(
      "RESEARCH_SERVICE_UNAVAILABLE",
      "Measurement protocols are unavailable.",
      "AIVO-RESEARCH-503",
    ),
  );
};

export const getMeasurementProtocol = (protocolId: string) =>
  viaService<MeasurementProtocolDetail, MeasurementProtocolDetail>(
    "research",
    `/api/research/measurement/protocols/${encodeURIComponent(protocolId)}`,
    (wire) => wire,
    () => unavailable(
      "RESEARCH_SERVICE_UNAVAILABLE",
      "The measurement protocol is unavailable.",
      "AIVO-RESEARCH-503",
    ),
  );

export const getMeasurementProtocolExport = (protocolId: string, exportId: string) =>
  viaService<{ export: MeasurementExport }, MeasurementExport>(
    "research",
    `/api/research/measurement/protocols/${encodeURIComponent(protocolId)}/exports/${encodeURIComponent(exportId)}`,
    (wire) => wire.export,
    () => unavailable(
      "RESEARCH_SERVICE_UNAVAILABLE",
      "The aggregate export is unavailable.",
      "AIVO-RESEARCH-503",
    ),
  );

export const getLearnerMeasurementParticipation = (learnerId: string) =>
  viaService<MeasurementParticipationList, MeasurementParticipationList>(
    "research",
    `/api/research/measurement/learners/${encodeURIComponent(learnerId)}/participation`,
    (wire) => wire,
    () => unavailable(
      "RESEARCH_SERVICE_UNAVAILABLE",
      "Participation information is unavailable.",
      "AIVO-RESEARCH-503",
    ),
  );

export const withdrawLearnerMeasurementParticipation = (
  learnerId: string,
  participantId: string,
) =>
  viaServiceWrite<
    { participant: Record<string, unknown> },
    { participant: Record<string, unknown> }
  >(
    "research",
    `/api/research/measurement/learners/${encodeURIComponent(learnerId)}/participation/${encodeURIComponent(participantId)}/withdraw`,
    { method: "POST", body: {} },
    (wire) => wire,
    () => unavailable(
      "RESEARCH_SERVICE_UNAVAILABLE",
      "Withdrawal could not be recorded.",
      "AIVO-RESEARCH-503",
    ),
  );

export const getLearnerSupportCases = (learnerId: string) =>
  viaService<LearnerSupportCaseListWire, LearnerSupportCaseList>(
    "recommendations",
    `/api/support-cases/learners/${encodeURIComponent(learnerId)}`,
    (wire) => ({
      cases: wire.cases.map((item) => ({
        id: item.id,
        category: item.category,
        status: item.status,
        signalCount: item.signalCount,
        evidenceRefs: {
          findingCount: item.evidenceRefs.findingCount ?? item.evidenceRefs.findingIds?.length,
          observationCount: item.evidenceRefs.observationCount ?? item.evidenceRefs.observationIds?.length,
          recommendationCount: item.evidenceRefs.recommendationCount ?? item.evidenceRefs.recommendationIds?.length,
        },
        lastSignalAt: item.lastSignalAt,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        assignedAt: item.assignedAt,
        acknowledgedAt: item.acknowledgedAt,
        nextActionDueAt: item.nextActionDueAt,
        reviewDeadlineAt: item.reviewDeadlineAt,
        resolvedAt: item.resolvedAt,
        closedAt: item.closedAt,
      })),
    }),
    () => unavailable(
      "RECOMMENDATION_SERVICE_UNAVAILABLE",
      "Support case information is unavailable.",
      "AIVO-REC-503",
    ),
  );

function adminBackendUnavailable<T>(): Promise<Result<T>> {
  return unavailable<T>("ADMIN_BACKEND_UNAVAILABLE", "Admin backend is unavailable.", "AIVO-ADMIN-503");
}

function reportsBackendUnavailable<T>(): Promise<Result<T>> {
  return unavailable<T>("REPORTS_BACKEND_UNAVAILABLE", "Reports backend is unavailable.", "AIVO-REPORTS-503");
}

function statusBackendUnavailable<T>(): Promise<Result<T>> {
  return unavailable<T>("STATUS_BACKEND_UNAVAILABLE", "Status backend is unavailable.", "AIVO-STATUS-503");
}

function identityBackendUnavailable<T>(): Promise<Result<T>> {
  return unavailable<T>("IDENTITY_BACKEND_UNAVAILABLE", "Identity backend is unavailable.", "AIVO-IDENTITY-503");
}

/**
 * Phase-3 real-backend call. The enterprise surfaces (IEP, progress, integrations, trust,
 * content) are wired to the Next route handlers under /api/**; the server returns the same
 * { status, data } | { status, error } envelope this layer already exposes. Other Phase-1
 * surfaces remain mock-backed above. Relative URLs — these are invoked from client components.
 */
async function call<T>(path: string, init?: RequestInit, opts?: { timeoutMs?: number; requireHttpSuccess?: boolean }): Promise<Result<T>> {
  try {
    const auth = authHeaders();
    const request: RequestInit = init?.body
      ? { method: "POST", ...init, headers: { "content-type": "application/json", ...auth, ...init?.headers } }
      : { ...init, headers: { ...auth, ...init?.headers } };
    const isRead = (request.method ?? "GET").toUpperCase() === "GET";
    const outcome = await fetchWithDeadline(apiUrl(path), request, {
      timeoutMs: opts?.timeoutMs ?? (isRead ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS),
      retry: isRead,
    });
    if (outcome.kind === "timeout") return { status: "error", error: timeoutError() };
    if (outcome.kind !== "response") {
      return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET", details: { retryable: true } } };
    }
    const res = outcome.res;
    const json = (await res.json()) as Result<T>;
    if (opts?.requireHttpSuccess && !res.ok && json?.status !== "error") {
      return { status: "error", error: { code: `HTTP_${res.status}`, message: "Unexpected response", ref: "AIVO-ENV" } };
    }
    if (json && (json.status === "success" || json.status === "error")) return json;
    return { status: "error", error: { code: "BAD_ENVELOPE", message: "Unexpected response", ref: "AIVO-ENV" } };
  } catch {
    return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET" } };
  }
}

/** Parse the download filename from a Content-Disposition header (RFC 5987 first). */
function filenameFromDisposition(cd: string | null): string | undefined {
  if (!cd) return undefined;
  const star = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) { try { return decodeURIComponent(star[1]); } catch { /* fall through */ } }
  const plain = cd.match(/filename="?([^";]+)"?/i);
  return plain ? plain[1].trim() : undefined;
}

/**
 * Download a REAL server-streamed artifact (RS-P1-01). Fetches the export
 * route, and ONLY on a 2xx with non-empty bytes does it trigger the browser
 * download and resolve success — so a caller can gate its success toast on a
 * confirmed artifact, never fire-and-forget. A non-2xx or empty body resolves
 * to a typed error carrying the server's message.
 */
export async function downloadArtifact(
  path: string,
  init?: RequestInit,
): Promise<Result<{ filename: string; bytes: number; contentType: string }>> {
  try {
    const auth = authHeaders();
    const res = await fetch(
      apiUrl(path),
      init?.body
        ? { method: "POST", ...init, headers: { "content-type": "application/json", ...auth, ...init?.headers } }
        : { ...init, headers: { ...auth, ...init?.headers } },
    );
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
      return { status: "error", error: { code: body?.error?.code ?? `HTTP_${res.status}`, message: body?.error?.message ?? `Export failed (${res.status})`, ref: "AIVO-EXPORT" } };
    }
    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      return { status: "error", error: { code: "EMPTY_EXPORT", message: "The export returned no data.", ref: "AIVO-EXPORT-EMPTY" } };
    }
    const contentType = res.headers.get("content-type") ?? blob.type ?? "application/octet-stream";
    const filename = filenameFromDisposition(res.headers.get("content-disposition")) ?? "export";
    // Trigger the browser save (client-only; no-op under SSR / native).
    if (typeof document !== "undefined" && typeof URL !== "undefined" && URL.createObjectURL) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    }
    return { status: "success", data: { filename, bytes: blob.size, contentType } };
  } catch {
    return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET" } };
  }
}

// ---------- parent / learner reads ----------
export const getCorrectionExplanation = (
  incidentId: string,
  learnerId: string,
): Promise<Result<CorrectionExplanation>> =>
  viaService<CorrectionExplanation, CorrectionExplanation>(
    "learning",
    `/api/learning/corrections/incidents/${encodeURIComponent(incidentId)}/explanation?learnerId=${encodeURIComponent(learnerId)}`,
    (wire) => wire,
    () =>
      unavailable<CorrectionExplanation>(
        "SERVICE_UNAVAILABLE",
        "Correction explanations are unavailable.",
        "AIVO-CORRECTIONS-503",
      ),
  );

export const listCorrectionIncidents = (): Promise<Result<CorrectionIncidentList>> =>
  viaService<CorrectionIncidentList, CorrectionIncidentList>(
    "learning",
    "/api/learning/corrections/incidents",
    (wire) => wire,
    () =>
      unavailable<CorrectionIncidentList>(
        "SERVICE_UNAVAILABLE",
        "Correction incidents are unavailable.",
        "AIVO-CORRECTIONS-503",
      ),
  );

export const getCorrectionIncident = (incidentId: string): Promise<Result<CorrectionIncidentDetail>> =>
  viaService<CorrectionIncidentDetail, CorrectionIncidentDetail>(
    "learning",
    `/api/learning/corrections/incidents/${encodeURIComponent(incidentId)}`,
    (wire) => wire,
    () =>
      unavailable<CorrectionIncidentDetail>(
        "SERVICE_UNAVAILABLE",
        "Correction incident details are unavailable.",
        "AIVO-CORRECTIONS-503",
      ),
  );

export const revalidateContent = async (
  contentVersions: string[],
): Promise<Result<{ asOf: string; results: ContentRevalidationAnswer[] }>> => {
  const uniqueVersions = [...new Set(contentVersions.filter((version) => version.length > 0))];
  if (uniqueVersions.length === 0) {
    return { status: "success", data: { asOf: new Date().toISOString(), results: [] } };
  }

  const results: ContentRevalidationAnswer[] = [];
  let asOf = "";
  for (let start = 0; start < uniqueVersions.length; start += 200) {
    const chunk = uniqueVersions.slice(start, start + 200);
    const response = await viaServiceWrite<
      { asOf: string; results: ContentRevalidationAnswer[] },
      { asOf: string; results: ContentRevalidationAnswer[] }
    >(
      "learning",
      "/api/learning/content/revalidate",
      { method: "POST", body: { contentVersions: chunk } },
      (wire) => wire,
      () =>
        unavailable(
          "SERVICE_UNAVAILABLE",
          "Content status is unavailable.",
          "AIVO-CONTENT-REVALIDATE-503",
        ),
    );
    if (response.status !== "success" || !response.data) {
      return response as Result<{ asOf: string; results: ContentRevalidationAnswer[] }>;
    }
    asOf = response.data.asOf;
    results.push(...response.data.results);
  }
  return { status: "success", data: { asOf, results } };
};

// Parent-scoped: only returns learners the parent guards (no cross-parent leakage).
// Flipped → family-svc: the parent's own learners (real names + grade bands). Falls back to
// fixtures when FAMILY_SVC_URL is unset (BFF 503) or on SSR.
export const listLearnersForParent = async (parentId: ID, options?: { authoritative?: boolean }) => {
  // Support inboxes must not mistake the legacy local roster fallback for a verified empty roster.
  if (options?.authoritative) return viaService<ParentDashboardWire, Learner[]>(
    "family", `/api/family/activity-feed/${encodeURIComponent(parentId)}`,
    (wire) => {
      if (!Array.isArray(wire?.learners) || wire.learners.some((learner) =>
        !learner || typeof learner.id !== "string" || typeof learner.name !== "string")) {
        throw new Error("Invalid learner roster");
      }
      return adaptLearners(wire, parentId);
    },
    async () => ({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Learner roster unavailable" } }),
  );
  const local = await call<Learner[]>("/api/parent/learners");
  // The BFF already consulted family-svc for ROSTER_UNAVAILABLE, and an empty parent id
  // can only read an empty roster there — either way the failure is the answer.
  if (local.status === "success" || !parentId || local.error?.code === "ROSTER_UNAVAILABLE") return local;
  return viaService<ParentDashboardWire, Learner[]>(
    "family", `/api/family/activity-feed/${encodeURIComponent(parentId)}`,
    (w) => adaptLearners(w, parentId),
    () => resolve<Learner[]>([], []));
};
// Flipped → family-svc learner detail (real learner record). Falls back to the
// local web-BFF detail route (guardian-scoped) when family-svc can't serve this
// learner — a web-provisioned learner is otherwise invisible to the profile
// layout and every tab under it.
// C01: the detail wire is the MINIMUM payload the reader's grant covers —
// `adaptLearnerDetail` marks withheld clinical/IEP fields instead of
// inventing them.
export const getLearner = async (id: ID): Promise<Result<Learner | undefined>> => {
  const res = await viaService<LearnerDetailWire, Learner | undefined>(
    "family", `/api/family/learners/${encodeURIComponent(id)}/detail`, adaptLearnerDetail, () => ok<Learner | undefined>(undefined));
  if (isAuthoritativePolicyDenial(res)) return res;
  if (res.status === "error" && res.error && SETUP_DEGRADE_CODES.includes(res.error.code)) {
    // C01 fix round 1 (F5): an AUTHORITATIVE policy denial (the reader's grant
    // expired / was revoked / suspended, or lacks the category) is the
    // answer — the guardian-scoped local route would only replace its reason
    // with a NOT_FOUND. Only setup states fall back.
    if (isAuthoritativePolicyDenial(res)) return res;
    return call<Learner | undefined>(`/api/parent/learners/${encodeURIComponent(id)}`);
  }
  return res;
};
/** Onboarding "Add learner" → creates a real, guardian-scoped learner record (web BFF/PGlite). */
export const createLearner = (input: {
  firstName: string;
  lastName?: string;
  grade?: string;
  iep?: string;
  /** FX10/AG5: US five-digit ZIP, or (outside the US) the ISO country and optional region/province. */
  zipCode?: string;
  country?: string;
  region?: string;
  /**
   * `YYYY-MM-DD`. With no grade, the server chooses the grade from it
   * (docs/onboarding/dob-grade-wire-contract.md); grade or date is required.
   */
  dateOfBirth?: string;
  /** in_school | homeschool | hybrid | not_in_school | unknown */
  schoolingMode?: string;
  /** Operation reference for THIS save (see mintOperationKey); minted per call when absent. */
  allowDuplicate?: boolean;
  idempotencyKey?: string;
}) => {
  const { idempotencyKey, ...body } = input;
  return call<Learner>("/api/parent/learners", {
    method: "POST",
    headers: { "idempotency-key": idempotencyKey ?? mintOperationKey("learner-create") },
    body: JSON.stringify(body),
  });
};

/** The grade a date of birth selects (POST /api/parent/learners/grade-suggestion); no side effects. */
export interface LearnerGradeSuggestion {
  suggestedGrade: string;
  alternatives: string[];
  confidence: "cutoff_rule" | "near_cutoff" | "default_rule";
  reason?: "too_young" | "past_grade_12";
  ageYears: number;
  ageBand: "prek2" | "g35" | "g68" | "g912";
  schoolYear: string;
  ruleVersion: string;
  cutoff: { jurisdiction: string; date: string; source: string | null; reviewBy: string | null; districtMayVary: boolean };
}
export const suggestLearnerGrade = (input: { dateOfBirth: string; zipCode?: string; country?: string }) =>
  call<LearnerGradeSuggestion>("/api/parent/learners/grade-suggestion", { method: "POST", body: JSON.stringify(input) });

/** What the parent already gave during onboarding (GET /api/parent/onboarding-context); never a date of birth. */
export interface ParentOnboardingContext {
  zip: string | null;
  country: string | null;
  jurisdiction: string | null;
  schoolingMode: string | null;
  district: { districtId: string | null; districtName: string | null; schoolId: string | null; externalSchool: Record<string, unknown> | null } | null;
  learners: Array<{
    id: ID;
    firstName: string;
    grade: string | null;
    gradeLevel: string;
    gradeSource: string | null;
    needsGradeConfirmation: boolean;
    needsDateOfBirth: boolean;
    schoolingMode: string | null;
    zip: string | null;
    country: string | null;
    jurisdiction: string | null;
    district: ParentOnboardingContext["district"];
    affiliation: "ok" | "unavailable" | "unconfigured";
    communicationMode: string | null;
    responseMethod: string | null;
    deviceInteraction: string | null;
  }>;
  /**
   * The recorded grade source of each of this guardian's own learners as
   * identity-svc answered it on this request, by learner id (also for a
   * learner with no entry in `learners`: no local row, known only to
   * family-svc); `null` means none is recorded. Absent, or without an entry
   * for a learner, the source is NOT KNOWN, whatever a row's `gradeSource`
   * says: child settings then keeps the grade on file instead of following
   * a new date of birth.
   */
  canonicalGradeSources?: Record<ID, string | null>;
}
export const getParentOnboardingContext = () => call<ParentOnboardingContext>("/api/parent/onboarding-context");

/** The welcome screen's confirmations: each kind is its own versioned record. */
export interface OnboardingConfirmation {
  kind: "terms" | "guardian_attestation";
  documentVersion: string;
  acceptedAt: string | null;
}
export const recordOnboardingConfirmations = (confirmations: Array<Pick<OnboardingConfirmation, "kind" | "documentVersion">>) =>
  call<{ confirmations: OnboardingConfirmation[] }>("/api/parent/onboarding/confirmations", {
    method: "POST",
    body: JSON.stringify({ confirmations }),
  });
export const getOnboardingConfirmations = () =>
  call<{ confirmations: OnboardingConfirmation[] }>("/api/parent/onboarding/confirmations");

export interface LearnerProfileUpdate {
  name?: string;
  gradeLevel?: string;
  dateOfBirth?: string;
  location?: { zip: string } | { country: string };
}

/**
 * Edit a learner's profile. Parent-owned; identity-svc enforces ownership and
 * validates `dateOfBirth` / `gradeLevel` with the same shared rules as the
 * create (docs/onboarding/dob-grade-wire-contract.md, "Editing later").
 * Adding a date clears `needsDateOfBirth`; a grade change records its source
 * against the date on file. The save writes identity-svc only: the web's
 * local learner copy catches up on the next roster read
 * (GET /api/parent/learners copies the canonical grade, its provenance, the
 * name and the date of birth back), so callers re-read the roster.
 */
export const updateLearner = (id: ID, input: LearnerProfileUpdate) =>
  viaServiceWrite<{ success?: boolean }, { success: boolean }>(
    "identity",
    `/api/users/learners/${encodeURIComponent(id)}`,
    { method: "PUT", body: input },
    (w) => ({ success: w?.success ?? true }),
    () => unavailable<{ success: boolean }>("IDENTITY_SERVICE_UNCONFIGURED", "Profile updates are unavailable right now.", "AIVO-IDENTITY-503"),
  );
/**
 * O30: right after a child-settings save that landed, ask the guardian-scoped
 * local detail route to read the learner back from identity-svc ONCE and
 * bring the local row up to date, so the profile header rendered next shows
 * the saved grade, age and name. Only child settings calls this, and only
 * after a save; every other read of the learner makes no identity-svc call.
 * Fail-soft for the caller: the save has already landed either way.
 */
export const readBackLearnerAfterSave = (id: ID) => call<Learner | undefined>(learnerReadBackPath(id));
/**
 * Org provisioning (§24/§12): a district/school/NGO admin provisions a learner
 * on a guardian's behalf. Proxies to identity-svc create-learner with the
 * admin's token; identity creates the canonical learner (seat-enforced,
 * curriculum-resolved, school-stamped), issues the guardian onboarding invite,
 * and links the teacher. Returns the resolved curriculum + invite outcomes so
 * the wizard can show exactly what happened (no fabricated UI).
 */
export interface ProvisionLearnerInput {
  name: string;
  gradeLevel?: string;
  guardianEmail: string;
  guardianName?: string;
  teacherEmail?: string;
  schoolId?: string;
  zipCode?: string;
  country?: string;
  region?: string;
  /** FX05 optional support-needs hints; the parent assessment overrides them. */
  hasIep?: "yes" | "no" | "unsure";
  functioningLevelHint?: "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
  sensoryFlags?: Array<"auditory" | "visual" | "tactile" | "vestibular">;
}
export interface ProvisionLearnerResult {
  learner: {
    id: string;
    name: string;
    gradeLevel?: string | null;
    curriculumFramework?: string | null;
    districtName?: string | null;
    schoolId?: string | null;
  };
  provisioning?: {
    guardian?: { status: string; email?: string; emailSent?: boolean; inviteUrl?: string };
    teacher?: { status: string; email?: string; emailSent?: boolean; inviteUrl?: string };
  };
}
/**
 * Live curriculum preview for the provisioning wizard. Calls identity-svc's
 * read-only `GET /api/curriculum/lookup` — the SAME resolver create-learner runs
 * — so the preview is exactly what will be persisted, not an approximation.
 */
export interface CurriculumPreview {
  curriculumFramework: string | null;
  districtName: string | null;
  country: string | null;
  region: string | null;
}
export const previewCurriculum = (opts: { zipCode?: string; country?: string; region?: string }) => {
  const qs = new URLSearchParams();
  if (opts.zipCode) qs.set("zipCode", opts.zipCode);
  if (opts.country) qs.set("country", opts.country);
  // Preview/create parity: creation resolves with region included, so the
  // preview must send the SAME normalized inputs (GEN-ED alignment).
  if (opts.region) qs.set("region", opts.region);
  return viaService<
    { curriculumFramework?: string; districtName?: string; country?: string; region?: string | null },
    CurriculumPreview
  >(
    "identity",
    `/api/curriculum/lookup?${qs.toString()}`,
    (w) => ({
      curriculumFramework: w?.curriculumFramework ?? null,
      districtName: w?.districtName ?? null,
      country: w?.country ?? null,
      region: w?.region ?? null,
    }),
    () => ok<CurriculumPreview>({ curriculumFramework: null, districtName: null, country: null, region: null }),
  );
};

export const provisionLearner = (input: ProvisionLearnerInput) =>
  viaServiceWrite<ProvisionLearnerResult, ProvisionLearnerResult>(
    "identity",
    "/api/users/learners",
    { method: "POST", body: input },
    (w) => w as ProvisionLearnerResult,
    // A "dev-stub" learner would let the wizard show invite outcomes for a learner
    // that was never created (no seat consumed, no guardian invited).
    () => unavailable<ProvisionLearnerResult>("IDENTITY_SERVICE_UNCONFIGURED", "Learner provisioning is unavailable right now.", "AIVO-IDENTITY-503"),
  );

/** Persist the learner's kid-safe stage PIN (hashed server-side). Parent/guardian only. */
export const setLearnerPin = (learnerId: ID, pin: string) =>
  call<{ saved: true }>(`/api/parent/learners/${encodeURIComponent(learnerId)}/pin`, { method: "POST", body: JSON.stringify({ pin }) });

/**
 * Per-device learner-profile registry (F-07). The device remembers which PIN-enabled learners were
 * set up here so the pre-auth PIN sign-in chooser can list them (like a "who's watching?" picker).
 */
export interface LearnerProfileSummaryDto { id: ID; name: string; initials?: string; avatarColor?: string }
/** List the device's known learner profiles (PIN-enabled learners registered on this device). */
export const listDeviceLearnerProfiles = () =>
  call<LearnerProfileSummaryDto[]>(`/api/auth/learner-profiles`);
/** Register a learner profile on this device (called after the stage PIN is set). */
export const addDeviceLearnerProfile = (learnerId: ID) =>
  call<LearnerProfileSummaryDto[]>(`/api/auth/learner-profiles`, { method: "POST", body: JSON.stringify({ learnerId }) });
/** Persist the learner's baseline ("discovery") quiz result so it isn't discarded. */
export const submitBaseline = (learnerId: ID, result: { score: number; total: number; responses: unknown[] }) =>
  call<{ saved: true }>(`/api/learners/${encodeURIComponent(learnerId)}/baseline`, { method: "POST", body: JSON.stringify(result) });
/** Access-control predicate enforced before any learner-scoped read. Calls family-svc
 * effective-permission resolver and fail-closed on any non-success result. */
export const parentCanAccessLearner = async (parentId: ID, learnerId: ID): Promise<Result<boolean>> => {
  const res = await viaService<{ grants: Array<{ relationship: string; status: string }> }, boolean>(
    "family",
    `/api/access/learner/${encodeURIComponent(learnerId)}/effective`,
    (w) => Array.isArray(w?.grants) && w.grants.some(
      (g) => g.relationship === "guardian" && g.status === "ACCEPTED",
    ),
    () => ok<boolean>(false),
  );
  if (res.status !== "success") return ok<boolean>(false);
  return res;
};
// Flipped → family-svc composite engagement endpoint (exact shape match).
const emptyEngagement = (id: ID): LearnerEngagement => ({ learnerId: id, currentStreakDays: 0, stars: 0, minutesToday: 0, lessonsToday: 0, week: [] });
const emptyMastery = (id: ID): MasteryMap => ({ learnerId: id, overallPct: 0, deltaPct: 0, skills: [], bySubject: [] });
/**
 * Learner-scoped family-svc reads must never hard-fail a persona surface for
 * SETUP states: the learner may not exist in family-svc yet (web-BFF
 * provisioned), the guardian/teacher grant may not be synced (401/403/404),
 * or the service may be unconfigured/unreachable in this topology. Those
 * degrade to a truthful empty value — genuine failures (5xx) still surface.
 * Server-side access checks stay authoritative; this never reveals data.
 */
const SETUP_DEGRADE_CODES = ["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_401", "SVC_403", "SVC_404"];
async function degradeSetupToEmpty<T>(read: Promise<Result<T>>, empty: () => T): Promise<Result<T>> {
  const res = await read;
  if (res.status === "error" && res.error && SETUP_DEGRADE_CODES.includes(res.error.code)) {
    if (isAuthoritativePolicyDenial(res)) return res;
    return { status: "success", data: empty() };
  }
  return res;
}
export const getLearnerEngagement = (id: ID) =>
  degradeSetupToEmpty(viaService<LearnerEngagement, LearnerEngagement>(
    "family", `/api/family/learners/${encodeURIComponent(id)}/engagement`,
    (w) => w, () => resolve<LearnerEngagement>(emptyEngagement(id), emptyEngagement(id))), () => emptyEngagement(id));
// Learner rewards page read — the REAL earned badges/milestones/streak rows
// (family-svc; written by learning-svc session completion). Empty is truthful
// for a brand-new learner, never a fabricated badge grid.
const emptyRewards = (id: ID): LearnerRewards => ({
  learnerId: id, stars: 0, currentStreakDays: 0, longestStreakDays: 0, lessonsCompleted: 0, badges: [], milestones: [],
});
export const getLearnerRewards = (id: ID) =>
  degradeSetupToEmpty(viaService<LearnerRewards, LearnerRewards>(
    "family", `/api/family/learners/${encodeURIComponent(id)}/rewards`,
    (w) => w, () => resolve<LearnerRewards>(emptyRewards(id), emptyRewards(id))), () => emptyRewards(id));
// Flipped → family-svc composite mastery endpoint (brain_states.mastery_levels → MasteryMap).
export const getMasteryMap = (id: ID) =>
  degradeSetupToEmpty(viaService<MasteryMap, MasteryMap>(
    "family", `/api/family/learners/${encodeURIComponent(id)}/mastery`,
    (w) => w, () => resolve<MasteryMap>(emptyMastery(id), emptyMastery(id))), () => emptyMastery(id));
// Flipped → family-svc: real IEP goals (progress endpoint) + accommodations (profile endpoint).
/** Family-svc IEP read outcomes that mean "no IEP available yet", not a broken read. */
const IEP_SETUP_CODES = ["SVC_401", "SVC_403", "SVC_404"];
/** Family-svc IEP read outcomes that are a SERVICE problem: empty IEP, flagged `degraded`. */
const IEP_SERVICE_PROBLEM_CODES = ["SVC_502", "SVC_503", "SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE"];
export const getIEPForLearner = async (id: ID): Promise<Result<IEP>> => {
  // Both reads go through the service transport so a family-svc policy denial
  // keeps its stable reason on `error.details.policy` (C01 fix round 1, F3).
  const [pr, pf] = await Promise.all([
    viaService<IepProgressWire, IepProgressWire>(
      "family", `/api/family/iep/${encodeURIComponent(id)}/progress`, (w) => w, () => ok<IepProgressWire>({ goals: [] })),
    viaService<IepProfileWire, IepProfileWire | null>(
      "family", `/api/family/iep/${encodeURIComponent(id)}/profile`, (w) => w, () => ok<IepProfileWire | null>(null)),
  ]);
  for (const result of [pr, pf]) {
    if (result.status === "error" && result.error && isAuthoritativePolicyDenial(result)) {
      return { status: "error", error: result.error };
    }
  }
  if (pr.status === "error" && pr.error) {
    // An AUTHORITATIVE denial — the reader's grant expired / was revoked /
    // suspended, or lacks the IEP category — is the answer for this reader.
    // It is surfaced as the error it is (with `details.policy`), never
    // flattened into a clean "no goals yet" success.
    if (isAuthoritativePolicyDenial(pr)) return { status: "error", error: pr.error };
    const code = pr.error.code;
    if (IEP_SETUP_CODES.includes(code) || IEP_SERVICE_PROBLEM_CODES.includes(code)) {
      // A brand-new learner can exist in the web BFF/PGlite before family-svc has
      // created IEP/progress/grant rows (policy.denied_no_grant 403 / 404), the
      // service can be unconfigured/unreachable (502/503), or the forwarded token
      // may not be accepted yet (401). None of these mean the parent's data is
      // broken — an IEP simply isn't available yet. Keep the parent dashboard
      // usable with the same empty learner-specific shape instead of surfacing
      // AIVO-5XX-home. Service-side problems additionally carry `degraded` so
      // state-honest surfaces can say "unavailable" instead of presenting the
      // empty IEP as a genuine no-goals-yet state (doc 13); setup states stay clean.
      const serviceProblem = IEP_SERVICE_PROBLEM_CODES.includes(code);
      return {
        status: "success",
        data: {
          learnerId: id, updatedAt: "", goals: [], accommodations: [], acceptedAccommodations: [],
          ...(serviceProblem ? { degraded: true as const } : {}),
        },
      };
    }
    return { status: "error", error: { code, message: "family IEP request failed", ref: pr.error.ref } };
  }
  if (pr.status !== "success") return { status: "error", error: { code: "SVC_PARSE", message: "family IEP request failed", ref: "AIVO-SVC-PARSE" } };
  const profile = pf.status === "success" ? (pf.data ?? null) : null;
  return { status: "success", data: buildIep(id, pr.data ?? { goals: [] }, profile) };
};
// Web BFF/PGlite: BrainProfile derived from the learner's brain_states (when an
// AI brain exists) + their saved parent assessment — so Brain Review renders a
// real, learner-specific profile even for a brand-new web-DB learner.
// Canonical → family-svc brain profile (brain_states + parent_assessments).
// Falls back to the web BFF derive (aivo_web) when family-svc is unconfigured/
// unreachable, so a brand-new learner still renders Brain Review.
export const getBrainProfile = async (id: ID): Promise<Result<BrainProfile>> => {
  const res = await viaService<BrainProfile, BrainProfile>(
    "family", `/api/family/learners/${encodeURIComponent(id)}/brain`,
    (w) => w,
    () => call<BrainProfile>(`/api/brain/${encodeURIComponent(id)}/profile`));
  if (isAuthoritativePolicyDenial(res)) return res;
  // The web BFF derives a REAL profile from local brain_states + the saved
  // parent assessment. Use it whenever family-svc can't serve this learner
  // (unconfigured/unreachable, or the learner/grant isn't synced there yet) —
  // the local route enforces its own tenant+guardian scope, so this stays
  // fail-closed for genuinely unauthorized callers.
  if (res.status === "error" && res.error && SETUP_DEGRADE_CODES.includes(res.error.code)) {
    // C01: an authoritative policy denial (clinical sensitivity / ended
    // grant) is surfaced as-is, never replaced by the local derive's answer.
    if (isAuthoritativePolicyDenial(res)) return res;
    return call<BrainProfile>(`/api/brain/${encodeURIComponent(id)}/profile`);
  }
  return res;
};

// ---------- Brain-Clone review gate (brain handoff PROMPT 3) → app server /api/brain/** ----------
// The teach gate: only an approved|amended clone may teach. Regenerate RETURNS the clone to review
// (never silently applies); approve makes it teach-ready. Real, audited, event-emitting writes.
export interface BrainCloneState { learnerId: ID; approvalStatus: string; version: number; inReview: boolean; }
export const getBrainCloneState = (id: ID) =>
  call<BrainCloneState | null>(`/api/brain/${encodeURIComponent(id)}/clone`);
export const regenerateBrainClone = (id: ID, note?: string) =>
  call<BrainCloneState>(`/api/brain/${encodeURIComponent(id)}/regenerate`, { method: "POST", body: JSON.stringify(note ? { note } : {}) });
export const approveBrainClone = (id: ID) =>
  call<BrainCloneState>(`/api/brain/${encodeURIComponent(id)}/approve`, { method: "POST", body: "{}" });
export type DistrictBrainReview = Pick<BrainCloneState, "learnerId" | "approvalStatus" | "version">;
export const getDistrictBrainReview = (id: ID) =>
  call<DistrictBrainReview>(`/api/brain/${encodeURIComponent(id)}/district-review`, undefined, { requireHttpSuccess: true });
export const approveDistrictBrainReview = (id: ID, version: number) =>
  call<DistrictBrainReview>(`/api/brain/${encodeURIComponent(id)}/district-review`, {
    method: "POST",
    body: JSON.stringify({ version, schoolAuthorizationConfirmed: true, raiAcknowledged: true }),
  }, { requireHttpSuccess: true });
// Parent-initiated build (AIVO-P1-12): re-runs the SAME gated build the event
// triggers use — it can only re-run the trigger, never bypass a gate. Blocked
// outcomes carry plain-language blockers the UI renders truthfully.
export interface InitiateBuildResult { outcome: "built" | "already_built" | "blocked"; blockers?: string[]; }
export const buildBrainClone = (id: ID) =>
  call<InitiateBuildResult>(`/api/brain/${encodeURIComponent(id)}/build`, { method: "POST", body: "{}" });
// Authoritative Brain Clone readiness (status on the durable state machine + evidence sources) →
// drives the parent watch experience (truthful live vs. explanatory replay). See lib/brain-clone.
export const getBrainCloneReadiness = (id: ID) =>
  call<ReadinessReport | null>(`/api/brain/${encodeURIComponent(id)}/readiness`);
// S3 profile-change feed + acknowledgement (design handoff wire BC-04). Until brain-svc serves
// these routes the calls return an error Result — callers MUST render the honest "change history
// isn't available yet" state and never fabricate change rows (doc 07 no-invented-data rule).
export const listBrainProfileChanges = (id: ID) =>
  call<BrainProfileChangeRecord[]>(`/api/brain/${encodeURIComponent(id)}/changes`);
export const ackBrainProfileChange = (id: ID, changeId: string) =>
  call<BrainProfileChangeRecord>(
    `/api/brain/${encodeURIComponent(id)}/changes/${encodeURIComponent(changeId)}/ack`,
    { method: "POST", body: "{}" },
  );
// Role-scoped Learning Brain projection for team surfaces (wire BC-08 — SERVER-side filtering per
// the doc 04 access table) and district status reads (wire BC-07 — counts + audited status lines,
// zero insight contents). Until served these error — callers render honest unavailable states and
// NEVER client-filter parent data as a substitute.
export const getTeamBrainSummary = (id: ID, role: TeamRole) =>
  call<TeamBrainSummary | null>(
    `/api/team/learners/${encodeURIComponent(id)}/brain-summary?role=${encodeURIComponent(role)}`,
  );
export const getDistrictBrainStatusCounts = () =>
  call<DistrictBrainStatusCounts>(`/api/admin/brain-status`);
export const getDistrictLearnerBrainStatus = (id: ID) =>
  call<DistrictLearnerBrainStatus | null>(`/api/admin/learners/${encodeURIComponent(id)}/brain-status`);

// Flipped → family-svc lesson history (lesson_sessions → LessonRun[]).
// Self-contained topology: family-svc absent → the REAL web-local lesson-shell
// session history (F-10 local-fallback pattern; Aivo redesign W1 — the home
// mission must resume the real paused run, never a fixture).
export const listLessonRuns = async (id: ID): Promise<Result<LessonRun[]>> => {
  const res = await degradeSetupToEmpty(viaService<LessonRun[], LessonRun[]>(
    "family", `/api/family/learners/${encodeURIComponent(id)}/lesson-runs`,
    (w) => w,
    () => call<LessonRun[]>(`/api/learner/lesson-runs/${encodeURIComponent(id)}`)), () => []);
  if (res.status === "success" && (res.data ?? []).length === 0) {
    const local = await call<LessonRun[]>(`/api/learner/lesson-runs/${encodeURIComponent(id)}`);
    if (local.status === "success" && (local.data ?? []).length > 0) return local;
  }
  return res;
};
// Composite dashboard read: engagement + mastery + lesson history in ONE call
// (family-svc /dashboard), so the parent home makes a single round-trip instead
// of three. Fallback composes the same fixtures the individual reads use.
export interface LearnerDashboard {
  engagement: LearnerEngagement;
  mastery: MasteryMap;
  lessonRuns: LessonRun[];
  /**
   * Set when the read degraded to the empty shape (service unconfigured/
   * unreachable or the learner unknown to family-svc). Lets state-honest
   * surfaces render "unavailable" instead of presenting the zeros as real
   * activity (doc 13); legacy consumers ignore it.
   */
  degraded?: true;
  /**
   * learning-svc's placement-deferral marker, read through family-svc
   * (docs/onboarding/part-b-frontend-requests.md item 3): set when the
   * assessment bank could not measure the enrolled grade, so the parent
   * home can say lessons begin at the start of that grade while the level
   * check becomes available. Absent/null when no (valid) marker is on file;
   * `resolved` markers are returned so the surface decides what to show.
   */
  placementDeferral?: { status: "deferred" | "baseline_due" | "resolved"; enrolledGrade: string } | null;
}
export const getLearnerDashboard = async (id: ID) => {
  const empty: LearnerDashboard = {
    engagement: emptyEngagement(id), mastery: emptyMastery(id), lessonRuns: [], degraded: true,
  };
  const res = await viaService<LearnerDashboard, LearnerDashboard>(
    "family", `/api/family/learners/${encodeURIComponent(id)}/dashboard`,
    (w) => w,
    () => ok<LearnerDashboard>(empty),
  );
  // New learner records are created by the web BFF first. If family-svc is not
  // configured/reachable for dashboard aggregates yet, render an empty dashboard
  // rather than blocking the entire parent home with AIVO-5XX-home. The same
  // applies when family-svc doesn't know the learner (or the guardian grant)
  // yet: its ownership check answers 401/403/404 for a perfectly valid,
  // web-provisioned learner. That is a setup state — not an outage — so it must
  // never crash the dashboard. Real family-svc failures (5xx) still surface.
  if (res.status === "error" && res.error && SETUP_DEGRADE_CODES.includes(res.error.code)) return ok<LearnerDashboard>(empty);
  return res;
};

// ---------- tutors ----------
type LearnerEntitlementWire = {
  learnerId: ID;
  tenantId: ID;
  effectiveTutors?: string[];
  lockedTutors?: string[];
};

const TUTOR_ORDER: TutorId[] = [
  "nova", "sage", "spark", "chrono", "pixel", "echo", "harmony",
  "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse",
];

const TUTOR_UI_META: Record<TutorId, Omit<Tutor, "id" | "unlocked">> = {
  nova: { name: "Nova", subject: "math", emoji: "🔢", color: "var(--tutor-nova)", tier: "core", surface: "number_line" },
  sage: { name: "Sage", subject: "ela", emoji: "📚", color: "var(--tutor-sage)", tier: "core", surface: "text" },
  spark: { name: "Spark", subject: "science", emoji: "🔬", color: "var(--tutor-spark)", tier: "core", surface: "diagram" },
  chrono: { name: "Chrono", subject: "history", emoji: "🏛️", color: "var(--tutor-chrono)", tier: "core", surface: "text" },
  pixel: { name: "Pixel", subject: "coding", emoji: "💻", color: "var(--tutor-pixel)", tier: "core", surface: "choice" },
  echo: { name: "Echo", subject: "speech", emoji: "🗣️", color: "var(--tutor-echo)", tier: "core", surface: "word_match" },
  harmony: { name: "Harmony", subject: "sel", emoji: "💚", color: "var(--tutor-harmony)", tier: "core", surface: "emotion" },
  atlas: { name: "Atlas", subject: "geography", emoji: "🌎", color: "var(--tutor-atlas)", tier: "expansion", surface: "diagram" },
  cadence: { name: "Cadence", subject: "music", emoji: "🎵", color: "var(--tutor-cadence)", tier: "expansion", surface: "choice" },
  vigor: { name: "Vigor", subject: "pe", emoji: "🏃", color: "var(--tutor-vigor)", tier: "expansion", surface: "choice" },
  lingua: { name: "Lingua", subject: "languages", emoji: "🌐", color: "var(--tutor-lingua)", tier: "expansion", surface: "word_match" },
  forge: { name: "Forge", subject: "stem", emoji: "🛠️", color: "var(--tutor-forge)", tier: "expansion", surface: "diagram" },
  compass: { name: "Compass", subject: "life_skills", emoji: "🧭", color: "var(--tutor-compass)", tier: "expansion", surface: "choice" },
  muse: { name: "Muse", subject: "creative", emoji: "✍️", color: "var(--tutor-muse)", tier: "expansion", surface: "text" },
};

function isTutorId(value: string): value is TutorId {
  return Object.prototype.hasOwnProperty.call(TUTOR_UI_META, value);
}

function adaptTutorEntitlements(w: LearnerEntitlementWire): Tutor[] {
  const effective = new Set((w.effectiveTutors ?? []).filter(isTutorId));
  const locked = new Set((w.lockedTutors ?? []).filter(isTutorId));
  return TUTOR_ORDER.map((id) => ({ id, ...TUTOR_UI_META[id], unlocked: effective.has(id) && !locked.has(id) }));
}

/**
 * Canonical billing subject id → tutor id. Mirrors `SUBJECT_CATALOG` in
 * @aivo/billing-entitlements (kept local so this client-safe module needs no
 * Node-only package import). A billing subject id is what
 * `LearnerPlanInfo.selectedSubjects` carries.
 */
const SUBJECT_ID_TO_TUTOR: Record<string, TutorId> = {
  reading: "sage",
  writing: "sage",
  math: "nova",
  science: "spark",
  social: "harmony", // Social-Emotional (premium-only)
  speech: "echo", // Speech (premium-only)
  "executive-function": "compass",
  life: "compass",
  art: "muse",
  "social-studies": "chrono",
  "world-languages": "lingua",
  coding: "pixel",
  geography: "atlas",
  music: "cadence",
  "physical-education": "vigor",
  engineering: "forge",
};

/** Core subjects (ELA + Math) unlocked on every plan, including Free. */
const CORE_TUTORS: readonly TutorId[] = ["nova", "sage"];

/**
 * Derive the unlocked tutor set from a locally-resolved plan, applying the same
 * policy shape as `resolveLearnerTutorAccess`:
 *   - premium / enterprise → all 14 tutors
 *   - pro     → core + the parent's selected additional subjects
 *   - free    → core only (ELA + Math)
 * Subscription-inactive paid plans collapse to free-core so a lapsed payer still
 * sees (and can resume) their core tutors rather than an empty stage.
 */
function deriveUnlockedTutors(plan: LearnerPlanInfo): Set<TutorId> {
  const unlocked = new Set<TutorId>();
  const active = plan.status === "active" || plan.status === "trialing" || plan.status === "grace";
  if ((plan.planId === "premium" || plan.planId === "enterprise") && active) {
    for (const id of TUTOR_ORDER) unlocked.add(id);
    return unlocked;
  }
  // Core is always available.
  for (const id of CORE_TUTORS) unlocked.add(id);
  if (plan.planId === "pro" && active) {
    for (const sid of plan.selectedSubjects) {
      const tutor = SUBJECT_ID_TO_TUTOR[sid];
      if (tutor) unlocked.add(tutor);
    }
  }
  return unlocked;
}

/**
 * F-10 real local fallback: when tutor-svc is unconfigured/unreachable, resolve
 * tutor entitlements from the local billing plan instead of erroring, so the
 * learner stage renders real (correctly locked/unlocked) tutors in the
 * self-contained topology. Only errors if the plan itself is unresolvable.
 */
async function tutorsFromLocalPlan(learnerId: ID): Promise<Result<Tutor[]>> {
  const planRes = await getLearnerPlan(learnerId);
  if (planRes.status !== "success" || !planRes.data) {
    return unavailable<Tutor[]>(
      "TUTOR_ENTITLEMENTS_UNRESOLVABLE",
      "Tutor entitlements are unavailable and the learner's plan could not be resolved.",
      "AIVO-TUTOR-503",
    );
  }
  const unlocked = deriveUnlockedTutors(planRes.data);
  return {
    status: "success",
    data: TUTOR_ORDER.map((id) => ({ id, ...TUTOR_UI_META[id], unlocked: unlocked.has(id) })),
  };
}

export const listTutorsForLearner = async (id: ID): Promise<Result<Tutor[]>> => {
  const viaTutorSvc = await viaService<LearnerEntitlementWire, Tutor[]>(
    "tutor", `/api/tutors/entitlements/${encodeURIComponent(id)}`,
    adaptTutorEntitlements,
    // Local fixture fallback path also resolves from the real local plan.
    () => tutorsFromLocalPlan(id));
  if (viaTutorSvc.status === "success") return viaTutorSvc;
  const code = viaTutorSvc.error?.code;
  // tutor-svc absent → resolve real tutors from the local billing plan.
  if (code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE") {
    return tutorsFromLocalPlan(id);
  }
  return viaTutorSvc;
};

// ---------- engagement / gamification (engagement-svc) ----------
export const getEngagementState = (id: ID) =>
  viaService<EngagementState, EngagementState>(
    "engagement", `/api/engagement/learners/${encodeURIComponent(id)}/state`,
    (w) => w, () => ok<EngagementState>({ streakDays: 0, xp: 0, level: 1, badges: [], currency: { coins: 0, gems: 0 } }));

// ---------- learner experience (homework=tutor-svc; quests/shop/breaks/xp=engagement-svc) ----------
// Reads may degrade to empty fixtures in demo mode; WRITES never fabricate success — a
// learner must not see "purchased/awarded/uploaded" for a write that never happened, even
// locally (guarded by scripts/check-api-no-fabricated-success.mjs).
export const listHomework = (learnerId: ID) =>
  viaService<{ assignments: HomeworkAssignment[] }, HomeworkAssignment[]>(
    "tutor", `/api/tutors/homework/learner/${encodeURIComponent(learnerId)}`,
    (w) => w.assignments, () => unavailable<HomeworkAssignment[]>("TUTOR_SERVICE_UNCONFIGURED", "Homework could not be loaded.", "AIVO-TUTOR-503"));
/** Create a homework assignment from a photo (base64) or typed text → tutor-svc OCR/adapt. */
export const uploadHomework = (
  learnerId: ID,
  input: { imageBase64?: string; textInput?: string; mimeType?: string; confirmationContract?: "homework-confirmation/1" },
  opts: { idempotencyKey?: string } = {},
) =>
  viaServiceWrite<{ assignment: HomeworkAssignment }, HomeworkAssignment>(
    "tutor",
    "/api/tutors/homework/upload",
    {
      method: "POST",
      body: { learnerId, ...input },
      ...(opts.idempotencyKey ? { headers: { "Idempotency-Key": opts.idempotencyKey } } : {}),
    },
    (w) => w.assignment,
    // No fixture fallback: a fabricated READY assignment dead-ends at session start.
    () => unavailable<HomeworkAssignment>("TUTOR_SERVICE_UNCONFIGURED", "Homework help is unavailable.", "AIVO-TUTOR-503"));
/** Unmetered OCR / recognition preview before metered session start (HWI-03 / BH04). */
export const getHomeworkRecognition = (assignmentId: ID) =>
  viaService<import("../contracts/types").HomeworkRecognitionResponse, import("../contracts/types").HomeworkRecognitionResponse>(
    "tutor",
    `/api/tutors/homework/${encodeURIComponent(assignmentId)}/recognition`,
    (w) => w,
    () => unavailable("TUTOR_SERVICE_UNCONFIGURED", "Homework recognition preview is unavailable.", "AIVO-TUTOR-503"),
  );
/** Learner confirmation of the exact recognized questions currently shown. */
export const confirmHomeworkQuestions = (
  assignmentId: ID,
  input: HomeworkConfirmationRequest,
) =>
  viaServiceWrite<HomeworkConfirmationResponse, HomeworkConfirmationResponse>(
    "tutor",
    `/api/tutors/homework/${encodeURIComponent(assignmentId)}/confirmation`,
    { method: "POST", body: input },
    (wire) => wire,
    () => unavailable("TUTOR_SERVICE_UNCONFIGURED", "Homework confirmation is unavailable.", "AIVO-TUTOR-503"),
  );
/** Authorized preview of the learner's original uploaded homework artifact. */
export const getHomeworkArtifact = (assignmentId: ID) =>
  viaService<import("../contracts/types").HomeworkArtifactPreview, import("../contracts/types").HomeworkArtifactPreview>(
    "tutor",
    `/api/tutors/homework/${encodeURIComponent(assignmentId)}/artifact`,
    (w) => w,
    () => unavailable("TUTOR_SERVICE_UNCONFIGURED", "Uploaded homework image is unavailable.", "AIVO-TUTOR-503"),
  );
/** Recoverable cancel of an uploaded homework assignment before or between sessions. */
export const cancelHomeworkAssignment = (assignmentId: ID) =>
  viaServiceWrite<{ assignmentId: string; status: string; currentVersion: number }, { assignmentId: string; status: string; currentVersion: number }>(
    "tutor",
    `/api/tutors/homework/${encodeURIComponent(assignmentId)}/cancel`,
    { method: "POST", body: {} },
    (w) => w,
    () => unavailable("TUTOR_SERVICE_UNCONFIGURED", "Homework help is unavailable.", "AIVO-TUTOR-503"),
  );
/**
 * Open or resume a guided tutoring session on an uploaded homework assignment → tutor-svc
 * POST /api/tutors/homework/session/start. Returns the session id, adapted/extracted problems,
 * prior messages, and saved runtimeState so the working surface hydrates REAL homework.
 */
export const startHomeworkSession = (
  learnerId: ID,
  assignmentId: ID,
  opts: { expectedVersion?: number; questionIndex?: number; forceNew?: boolean; idempotencyKey?: string } = {},
) =>
  viaServiceWrite<HomeworkSessionStart, HomeworkSessionStart>(
    "tutor",
    "/api/tutors/homework/session/start",
    {
      method: "POST",
      body: {
        assignmentId,
        learnerId,
        ...(opts.expectedVersion !== undefined ? { expectedVersion: opts.expectedVersion } : {}),
        ...(opts.questionIndex !== undefined ? { questionIndex: opts.questionIndex } : {}),
        ...(opts.forceNew !== undefined ? { forceNew: opts.forceNew } : {}),
      },
      ...(opts.idempotencyKey ? { headers: { "Idempotency-Key": opts.idempotencyKey } } : {}),
    },
    (w) => w,
    () => unavailable<HomeworkSessionStart>("TUTOR_SERVICE_UNCONFIGURED", "Homework help is unavailable.", "AIVO-TUTOR-503"));
export interface HomeworkSessionStateSnapshot extends HomeworkSessionStart {
  learnerId: ID;
  startedAt?: string;
  endedAt?: string | null;
}
/** Read persisted session messages + runtimeState for cross-reload/cross-device resume. */
export const getHomeworkSessionState = (sessionId: ID) =>
  viaService<HomeworkSessionStateSnapshot, HomeworkSessionStateSnapshot>(
    "tutor",
    `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/state`,
    (w) => w,
    () => unavailable<HomeworkSessionStateSnapshot>("TUTOR_SERVICE_UNCONFIGURED", "Homework session state is unavailable.", "AIVO-TUTOR-503"),
  );
export const getHomeworkWork = (sessionId: ID, itemNumber?: string | number) =>
  viaService<{ work: HomeworkWorkView }, HomeworkWorkView>(
    "tutor",
    `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/work${itemNumber == null ? "" : "?itemNumber=" + encodeURIComponent(String(itemNumber))}`,
    (w) => w.work,
    () => unavailable<HomeworkWorkView>("TUTOR_SERVICE_UNCONFIGURED", "Homework work is unavailable.", "AIVO-TUTOR-503"),
  );
export const saveHomeworkWork = (sessionId: ID, input: HomeworkWorkSaveRequest) =>
  viaServiceWrite<HomeworkWorkSaveResponse, HomeworkWorkSaveResponse>(
    "tutor",
    `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/work`,
    { method: "PUT", body: input },
    (w) => w,
    () => unavailable<HomeworkWorkSaveResponse>("TUTOR_SERVICE_UNCONFIGURED", "Homework work could not be saved.", "AIVO-TUTOR-503"),
  );
export const rebindHomeworkWork = (
  sessionId: ID,
  input: { itemNumber: string | number; questionRevision: number; questionId?: string; baseRevision: number },
) =>
  viaServiceWrite<HomeworkWorkSaveResponse, HomeworkWorkSaveResponse>(
    "tutor",
    `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/work/rebind`,
    { method: "POST", body: input },
    (w) => w,
    () => unavailable<HomeworkWorkSaveResponse>("TUTOR_SERVICE_UNCONFIGURED", "Homework work could not be rebound.", "AIVO-TUTOR-503"),
  );
export const revealHomeworkSolution = (
  sessionId: ID,
  request: { itemNumber: string; questionRevision: number; questionId?: string; locale: string },
) =>
  viaServiceWrite<HomeworkSolutionRevealResponse, HomeworkSolutionRevealResponse>(
    "tutor",
    `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/solution-reveal`,
    { method: "POST", body: request },
    (wire) => wire,
    () => unavailable<HomeworkSolutionRevealResponse>("TUTOR_SERVICE_UNCONFIGURED", "The solution is unavailable right now.", "AIVO-TUTOR-503"),
  );
export interface HomeworkSessionStatePatch {
  currentProblemNumber?: number | string;
  studioPhase?: import("../contracts/types").HomeworkStudioPhase;
  clientRevision?: number;
  clientEventId?: string;
  drafts?: Record<string, import("../contracts/types").HomeworkQuestionDraft>;
  studioPhases?: Record<string, import("../contracts/types").HomeworkStudioPhase>;
}
export interface HomeworkSessionStateAck {
  sessionId: ID;
  acknowledged: boolean;
  revision: number;
  staleIgnored?: boolean;
  runtimeState: import("../contracts/types").HomeworkSessionRuntimeState;
}
/** Persist learner work drafts, active question, and studio phase with monotonic revision acknowledgement (HWF-03 / BH02). */
export const patchHomeworkSessionState = (sessionId: ID, patch: HomeworkSessionStatePatch) =>
  viaServiceWrite<HomeworkSessionStateAck, HomeworkSessionStateAck>(
    "tutor",
    `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/state`,
    { method: "PATCH", body: patch },
    (w) => w,
    () => unavailable<HomeworkSessionStateAck>("TUTOR_SERVICE_UNCONFIGURED", "Homework save is unavailable.", "AIVO-TUTOR-503"),
  );
/**
 * One guided homework chat turn → tutor-svc relays to ai-svc with the assignment's adapted problems as context.
 * `currentProblemNumber` names the item the learner is on (tutor-svc resolves its text server-side, HW-03);
 * `policyOutcome` carries only a recognized required-policy outcome;
 * `integrityGated` is true when a policy denial replaced the model reply.
 */
const HOMEWORK_RUNGS: ReadonlySet<string> = new Set<HomeworkRung>(["reread", "prompt", "scaffold", "review_chat"]);
type HomeworkPolicyOutcome = "pass" | "deny" | "unavailable" | "not_applicable";
export interface HomeworkReply {
  response: string;
  integrityGated: boolean;
  policyOutcome?: HomeworkPolicyOutcome;
  /** BX07 `answerWithholding.outcome` was rewrite | block: the learner asked for the answer. */
  answerWithheld?: true;
  /** BX07 server-derived help-ladder rung (unknown values are dropped). */
  rung?: HomeworkRung;
  deduplicated?: boolean;
  solutionReveal?: HomeworkSolutionRevealReply;
}
export const sendHomeworkMessage = (
  sessionId: ID,
  message: string,
  locale?: string,
  opts: {
    currentProblemNumber?: number | string;
    studioPhase?: import("../contracts/types").HomeworkStudioPhase;
    clientEventId?: string;
    questionId?: string;
    questionRevision?: number;
    workId?: string;
    workRevision?: number;
    selectedStepId?: string;
  } = {},
) =>
  viaServiceWrite<
    {
      response: string;
      model?: string;
      messageCount?: number;
      integrityGated?: boolean;
      policyOutcome?: HomeworkPolicyOutcome;
      answerWithholding?: { outcome?: string; version?: string } | null;
      rung?: string | null;
      deduplicated?: boolean;
      solutionReveal?: HomeworkSolutionRevealReply;
    },
    HomeworkReply
  >(
    "tutor", `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/message`,
    {
      method: "POST",
      body: {
        message,
        locale,
        ...(opts.currentProblemNumber != null ? { currentProblemNumber: opts.currentProblemNumber } : {}),
        ...(opts.studioPhase ? { studioPhase: opts.studioPhase } : {}),
        ...(opts.clientEventId ? { clientEventId: opts.clientEventId } : {}),
        ...(opts.questionId ? { questionId: opts.questionId } : {}),
        ...(opts.questionRevision != null ? { questionRevision: opts.questionRevision } : {}),
        ...(opts.workId ? { workId: opts.workId } : {}),
        ...(opts.workRevision != null ? { workRevision: opts.workRevision } : {}),
        ...(opts.selectedStepId ? { selectedStepId: opts.selectedStepId } : {}),
      },
    },
    (w) => adaptHomeworkReply(w),
    () => unavailable<HomeworkReply>("TUTOR_SERVICE_UNCONFIGURED", "Homework help is unavailable.", "AIVO-TUTOR-503"));
export function adaptHomeworkReply(w: {
  response: string;
  integrityGated?: boolean;
  policyOutcome?: string;
  answerWithholding?: { outcome?: string } | null;
  rung?: string | null;
  deduplicated?: boolean;
  solutionReveal?: HomeworkSolutionRevealReply;
}): HomeworkReply {
  const outcome = w.answerWithholding?.outcome;
  return {
    response: w.response,
    integrityGated: w.integrityGated === true,
    ...(w.policyOutcome === "pass" ||
    w.policyOutcome === "deny" ||
    w.policyOutcome === "unavailable" ||
    w.policyOutcome === "not_applicable"
      ? { policyOutcome: w.policyOutcome }
      : {}),
    ...(outcome === "rewrite" || outcome === "block" ? { answerWithheld: true as const } : {}),
    ...(typeof w.rung === "string" && HOMEWORK_RUNGS.has(w.rung) ? { rung: w.rung as HomeworkRung } : {}),
    ...(w.deduplicated === true ? { deduplicated: true } : {}),
    ...(w.solutionReveal ? { solutionReveal: w.solutionReveal } : {}),
  };
}
/** Finish a homework session → tutor-svc records the completion and flips the assignment to COMPLETED.
 * C1: `stats` are the device's own counts — a SELF-REPORT the service stores and uses for nothing else.
 * `xpEarned` and `evidence` (verified attempts, revisions, supported / independent demonstrations) are
 * counted by the service from the work and review events it recorded. `evidence` is null when the
 * service sent none (one that predates C1). */
export interface HomeworkSessionCompletion {
  status: string;
  xpEarned?: number;
  evidence?: HomeworkCompletionEvidence | null;
}
export const completeHomeworkSession = (sessionId: ID, stats: { problemsAttempted?: number; problemsCompleted?: number } = {}) =>
  viaServiceWrite<{ status: string; sessionId: string; xpEarned?: number; evidence?: unknown }, HomeworkSessionCompletion>(
    "tutor", `/api/tutors/homework/session/${encodeURIComponent(sessionId)}/complete`, { method: "POST", body: stats },
    (w) => ({ status: w.status, xpEarned: w.xpEarned, evidence: readHomeworkCompletionEvidence(w.evidence) }),
    () => unavailable<HomeworkSessionCompletion>("TUTOR_SERVICE_UNCONFIGURED", "Homework help is unavailable.", "AIVO-TUTOR-503"));
/**
 * Per-item homework journey progress (Aivo redesign W3 §5.9/§5.10) — the
 * web-local half of the planned tutor-svc item-state ledger, served by the
 * first-party /api/homework routes over a REAL local store (F-10; shapes from
 * @aivo/lesson-shell). Absent items are simply absent — the caller derives
 * "not_seen"; nothing is fabricated.
 */
export const listHomeworkItemProgress = async (learnerId: ID, assignmentId: ID): Promise<Result<HomeworkItemProgress[]>> => {
  const res = await call<{ items?: HomeworkItemProgress[] }>(
    `/api/homework/assignments/${encodeURIComponent(assignmentId)}/items?learnerId=${encodeURIComponent(learnerId)}`);
  if (res.status !== "success") return { status: "error", error: res.error };
  return { status: "success", data: res.data?.items ?? [] };
};
/** Record one REAL per-item event — the SERVER applies the shared nextItemState reducer over the
 * stored row (the client can never write a state); hintStep, when given, only ever raises the
 * stored ladder height. Returns the updated row. Learner-self only. */
/** B07: pass a stable `clientEventId` per event (reuse it on retry) so a retried or flushed event is
 * acknowledged from the server ledger instead of applied twice; the returned row carries `revision`. */
export const sendHomeworkItemEvent = async (
  learnerId: ID, assignmentId: ID, itemIndex: number, event: HomeworkItemEvent, hintStep?: number, clientEventId?: string,
): Promise<Result<HomeworkItemProgress>> => {
  const res = await call<{ item: HomeworkItemProgress }>(
    `/api/homework/assignments/${encodeURIComponent(assignmentId)}/items/${encodeURIComponent(String(itemIndex))}/events`,
    { method: "POST", body: JSON.stringify({ learnerId, event, ...(hintStep !== undefined ? { hintStep } : {}), ...(clientEventId ? { clientEventId } : {}) }) });
  if (res.status !== "success") return { status: "error", error: res.error };
  const item = res.data?.item;
  if (!item) return { status: "error", error: { code: "BAD_ENVELOPE", message: "Unexpected response", ref: "AIVO-ENV" } };
  return { status: "success", data: item };
};

export const listQuestWorlds = () =>
  viaService<QuestWorld[], QuestWorld[]>("engagement", "/api/engagement/quests/worlds", (w) => (Array.isArray(w) ? w : []), () => ok<QuestWorld[]>([]));
export const listQuestProgress = (learnerId: ID) =>
  viaService<QuestProgress[], QuestProgress[]>("engagement", `/api/engagement/quests/progress/${encodeURIComponent(learnerId)}`, (w) => (Array.isArray(w) ? w : []), () => ok<QuestProgress[]>([]));

export const listShopItems = () =>
  viaService<ShopItem[], ShopItem[]>("engagement", "/api/engagement/shop/items", (w) => (Array.isArray(w) ? w : []), () => ok<ShopItem[]>([]));
export const purchaseShopItem = (learnerId: ID, itemId: ID, currencyType: "coins" | "gems" = "coins") =>
  viaServiceWrite<{ purchased?: boolean }, { purchased: true }>(
    "engagement", "/api/engagement/shop/purchase", { method: "POST", body: { learnerId, itemId, currencyType } },
    () => ({ purchased: true }),
    () => unavailable<{ purchased: true }>("ENGAGEMENT_SERVICE_UNCONFIGURED", "The rewards shop is unavailable right now.", "AIVO-ENGAGE-503"));

export const listBreakCatalog = () =>
  viaService<BreakActivity[], BreakActivity[]>("engagement", "/api/engagement/breaks/catalog", (w) => (Array.isArray(w) ? w : []), () => ok<BreakActivity[]>([]));
export const logBreak = (learnerId: ID, activityType: string, durationSeconds?: number) =>
  viaServiceWrite<{ id?: ID }, { logged: true }>(
    "engagement", "/api/engagement/break/log", { method: "POST", body: { learnerId, activityType, durationSeconds } },
    () => ({ logged: true }),
    () => unavailable<{ logged: true }>("ENGAGEMENT_SERVICE_UNCONFIGURED", "Break logging is unavailable right now.", "AIVO-ENGAGE-503"));

/** BX04: one learner level per tutor, derived server-side from progress toward grade. */
export interface TutorLevel {
  tutorSlug: string;
  subjectKey: string;
  deliveryBand: string | null;
  gradeBand: string | null;
  skillsMastered: number;
  skillsToGrade: number | null;
  caughtUp: boolean;
}
export const getLearnerLevels = (learnerId: ID) =>
  viaService<{ levels?: TutorLevel[] }, TutorLevel[]>(
    "engagement",
    `/api/engagement/learners/${encodeURIComponent(learnerId)}/levels`,
    (w) => (Array.isArray(w?.levels) ? w.levels : []),
    () => unavailable<TutorLevel[]>("ENGAGEMENT_SERVICE_UNCONFIGURED", "Levels are unavailable right now.", "AIVO-ENGAGE-503"));
export const listChallenges = (learnerId: ID) =>
  viaService<Challenge[], Challenge[]>("engagement", `/api/engagement/challenges/learner/${encodeURIComponent(learnerId)}`, (w) => (Array.isArray(w) ? w : []), () => ok<Challenge[]>([]));
/** Family (siblings) leaderboard — XP per sibling, ranked. */
export const getLeaderboard = (learnerId: ID) =>
  viaService<LeaderboardEntry[] | { leaderboard?: LeaderboardEntry[] }, LeaderboardEntry[]>(
    "engagement", `/api/engagement/siblings/${encodeURIComponent(learnerId)}/leaderboard`,
    (w) => (Array.isArray(w) ? w : (w?.leaderboard ?? [])), () => ok<LeaderboardEntry[]>([]));

/** One agentic tutor turn → POST /api/brain/{learnerId}/turn. Real call (not a
 * fixture): the returned utterance is generated in the learner's chosen language.
 * Resolves to a Result so callers can fall back to a static prompt on error. */
type TutorTurnSignal = "correct" | "incorrect" | "unsure" | "explain" | "retry" | "stuck";
const TURN_SIGNALS = new Set<TutorTurnSignal>(["correct", "incorrect", "unsure", "explain", "retry", "stuck"]);

function normalizeTurnSignal(signal: string, correct?: boolean): TutorTurnSignal {
  if (TURN_SIGNALS.has(signal as TutorTurnSignal)) return signal as TutorTurnSignal;
  if (correct === true) return "correct";
  if (correct === false) return "incorrect";
  if (/stuck|break|frustrat/i.test(signal)) return "stuck";
  if (/explain|why|help/i.test(signal)) return "explain";
  if (/unsure|not sure|guess/i.test(signal)) return "unsure";
  return "retry";
}

export async function tutorTurn(
  learnerId: ID,
  body: {
    tutorId?: string;
    subject?: string;
    signal: string;
    locale?: string;
    correct?: boolean;
    context?: Record<string, unknown>;
  },
): Promise<Result<{ utterance: string; action: string }>> {
  try {
    const res = await fetch(apiUrl(`/api/brain/${encodeURIComponent(learnerId)}/turn`), {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({
        ...body,
        signal: normalizeTurnSignal(body.signal, body.correct),
      }),
    });
    const json = (await res.json()) as Result<{ utterance: string; action: string }>;
    if (json?.status === "success") return json;
    return { status: "error", error: { code: "TURN", message: "Turn unavailable", ref: "AIVO-5XX-turn" } };
  } catch {
    return { status: "error", error: { code: "TURN", message: "Network error", ref: "AIVO-5XX-turn" } };
  }
}

const TUTOR_TO_SKU: Record<string, string> = {
  nova: "ADDON_TUTOR_MATH",
  sage: "ADDON_TUTOR_ELA",
  spark: "ADDON_TUTOR_SCIENCE",
  chrono: "ADDON_TUTOR_HISTORY",
  pixel: "ADDON_TUTOR_CODING",
  echo: "ADDON_TUTOR_SPEECH",
  harmony: "ADDON_TUTOR_SEL",
  atlas: "ADDON_TUTOR_SOCIAL_STUDIES",
  cadence: "ADDON_TUTOR_ARTS",
  vigor: "ADDON_TUTOR_PE_HEALTH",
  lingua: "ADDON_TUTOR_LANGUAGES",
  forge: "ADDON_TUTOR_STEM_DESIGN",
  compass: "ADDON_TUTOR_LIFE_SKILLS",
  muse: "ADDON_TUTOR_CREATIVE_WRITING",
};

function tutorSkuFor(idOrSku: string): string {
  return TUTOR_TO_SKU[idOrSku] ?? idOrSku;
}

export async function getLessonStageSession(sessionId: ID): Promise<Result<LessonStageSession>> {
  return viaService<LessonStageSession, LessonStageSession>(
    "learning",
    `/api/learning/sessions/${encodeURIComponent(sessionId)}`,
    (w) => w,
    () => unavailable<LessonStageSession>("LEARNING_SERVICE_UNCONFIGURED", "Learning sessions are unavailable.", "AIVO-LEARNING-503"),
  );
}

export async function startLessonSession(
  learnerId: ID,
  lessonId: ID,
  opts: { topic?: string; contentType?: string } = {},
): Promise<Result<LessonStageSession>> {
  const tutorSku = tutorSkuFor(lessonId);
  type SessionCreateWire = { sessionId: string; status: string; usage?: StageSessionUsage };
  const created = await viaServiceWrite<SessionCreateWire, SessionCreateWire>(
    "learning",
    "/api/learning/sessions",
    { method: "POST", body: { learnerId, tutorSku, topic: opts.topic, contentType: opts.contentType } },
    (w) => w,
    () => unavailable<SessionCreateWire>("LEARNING_SERVICE_UNCONFIGURED", "Learning sessions are unavailable.", "AIVO-LEARNING-503"),
  );
  if (created.status !== "success" || !created.data) return created as Result<LessonStageSession>;

  const fetched = await getLessonStageSession(created.data.sessionId);
  if (fetched.status === "success" && fetched.data?.stagePlan?.beats?.length) {
    // Carry the quota reservation from session-create (the session read has no
    // usage snapshot) so the stage can show remaining weekly minutes honestly.
    return { status: "success", data: { ...fetched.data, usage: created.data.usage ?? fetched.data.usage ?? null } };
  }
  if (fetched.status === "error") return fetched;
  return unavailable<LessonStageSession>("EMPTY_STAGE_PLAN", "Learning session returned no stage beats.", "AIVO-LEARNING-EMPTY");
}

export async function advanceBeat(
  sessionId: ID,
  input: BeatAdvanceInput,
): Promise<Result<BeatAdvanceResult>> {
  return viaServiceWrite<{ accepted?: boolean; usage?: StageBeatUsage | null } | null, BeatAdvanceResult>(
    "learning",
    "/api/learning/surface-telemetry",
    {
      method: "POST",
      body: {
        sessionId,
        learnerId: input.learnerId,
        eventType: "beat_capture",
        payload: input,
      },
    },
    // Preserve the server's quota heartbeat (remaining seconds / warning level /
    // exhausted) so the stage can warn at 15/5 minutes and end gently.
    (w) => ({ accepted: true, usage: w?.usage ?? null }),
    () => unavailable<BeatAdvanceResult>("LEARNING_SERVICE_UNCONFIGURED", "Learning telemetry is unavailable.", "AIVO-LEARNING-503"),
  );
}

/**
 * CC-08: session completion submits OBSERVATIONS, never mastery. The body is
 * the beat counts (XP/quality signals) plus, when the runtime captured
 * per-beat observations, the versioned `LessonCompletionObservation`
 * (contractVersion "2": item responses, timings, attempt id, the server-
 * issued content version, and a SHA-256 evidence hash). There is no field
 * on this call by which the client can name a mastery value; the server
 * refuses any that appears (400 CLIENT_MASTERY_REJECTED). When an
 * observation is present the client-claimed `correctAnswers/attemptedAnswers`
 * are stripped (buildCompletionRequestBody): the server re-grades every
 * item itself, and client counts never influence mastery.
 */
export async function completeLessonStageSession(
  sessionId: ID,
  stats: CompletionStats,
  observation?: LessonCompletionObservation,
): Promise<Result<{ sessionId: string; status: string; observation?: CompletionObservationReceipt }>> {
  type Wire = { sessionId: string; status: string; observation?: CompletionObservationReceipt };
  return viaServiceWrite<Wire, Wire>(
    "learning",
    `/api/learning/sessions/${encodeURIComponent(sessionId)}/complete`,
    { method: "POST", body: buildCompletionRequestBody(stats, observation) },
    (w) => ({ sessionId: w.sessionId, status: w.status, ...(w.observation ? { observation: w.observation } : {}) }),
    () => unavailable<Wire>("LEARNING_SERVICE_UNCONFIGURED", "Learning session completion is unavailable.", "AIVO-LEARNING-503"),
  );
}

// ---------- assessment ----------
// The single shared learner instrument, served to whichever role is signed in:
// the parent (onboarding) and an invited teacher / caregiver / therapist all read
// and write the SAME assessment for the same child. The web route keys each row by
// the caller's id + role (server-side), so AIVO builds the brain from consistent,
// comparable multi-rater input. (Replaces the parent-only family-svc blob.)
export const getOrCreateParentAssessment = (id: ID) =>
  call<ParentAssessment>(`/api/assessments/${encodeURIComponent(id)}`);
export const patchAssessmentSection = (id: ID, section: string, data: unknown) =>
  call<{ saved: true }>(`/api/assessments/${encodeURIComponent(id)}/${encodeURIComponent(section)}`, { method: "PATCH", body: JSON.stringify(data) });
// Explicit final submission (ADR 0009 §3): atomic submitted=true + durable
// role-aware canonical sync via the transactional outbox. Returns the visible
// status: draft | submitted | sync_pending | synced | sync_failed.
export const submitAssessment = (id: ID, body?: { relationship?: string; locale?: string }) =>
  call<ParentAssessment & { syncStatus: string; syncError: string | null }>(
    `/api/assessments/${encodeURIComponent(id)}/submit`,
    { method: "POST", body: JSON.stringify(body ?? {}) },
  );

// ---------- baseline readiness + contributor composition (ADR 0014) ----------

/** One requirement entry of the canonical baseline-readiness projection. */
export interface BaselineReadinessEntry {
  requirementId: string;
  evidenceType: string;
  scope: string;
  relationshipId: string | null;
  member: { id: string; displayName: string; role: string; discipline?: string | null } | null;
  relationshipStatus: string | null;
  assessmentStatus: string;
  syncStatus: "canonical_complete" | "canonical_pending" | "none";
  completionStatus: "completed" | "pending" | "waived" | "invalid";
  dueAt: string | null;
  waiverAllowed: boolean;
  source: string;
  blockingReason: string | null;
}
/** Canonical baseline readiness (assessment-svc owns; served via the BFF proxy). */
export interface BaselineReadiness {
  learnerId: string;
  requirementSetId: string;
  requirementSetVersion: number;
  policyHash: string;
  canStart: boolean;
  canFinalize: boolean;
  status: "ready" | "ready_optional_pending" | "waiting_for_required_inputs" | "needs_parent_decision";
  required: BaselineReadinessEntry[];
  optional: BaselineReadinessEntry[];
  blockers: Array<{ code: string; requirementId?: string; evidenceType?: string; role?: string }>;
  nextActions: Array<{ action: string; requirementId?: string }>;
  evaluatedAt: string;
  readinessVersion: string;
  /** Where the learner's own discovery stands (absent on older assessment-svc). */
  learnerDiscovery?: { state: "not_started" | "in_progress" | "complete" };
}
export const getBaselineReadiness = (learnerId: ID) =>
  viaService<BaselineReadiness, BaselineReadiness>(
    "assessment",
    `/api/assessments/baseline/${encodeURIComponent(learnerId)}/readiness`,
    (w) => w,
    () => unavailable<BaselineReadiness>("BASELINE_READINESS_UNAVAILABLE", "Baseline readiness is unavailable right now.", "AIVO-BR-503"),
  );

/** One leg of the invite+require composition — honest per-service outcome. */
export interface BaselineContributorLeg {
  ok: boolean;
  status?: number;
  error?: string;
  retryable?: boolean;
  invitationId?: string | null;
  requirementId?: string | null;
  requirementSetVersion?: number | null;
  emailDelivery?: { status: string; reason?: string } | null;
  [key: string]: unknown;
}
/** Composite saga result: partial=true means one leg failed (failedLeg names it)
 * and a retry — idempotent on both legs — completes it without duplicating. */
export interface BaselineContributorComposite {
  invitation: BaselineContributorLeg | null;
  requirement: BaselineContributorLeg | null;
  partial: boolean;
  failedLeg?: "invitation" | "requirement";
  retryable?: boolean;
}
/** Invite (or reuse) a care-team contributor AND anchor the baseline requirement. */
export const inviteBaselineContributor = (
  learnerId: ID,
  input: {
    role: "parent" | "teacher" | "caregiver" | "therapist";
    email: string;
    required?: boolean;
    dueAt?: string | null;
    discipline?: string | null;
    relationship?: string;
    specialty?: string;
  },
) =>
  call<BaselineContributorComposite>(
    `/api/parent/learners/${encodeURIComponent(learnerId)}/baseline-contributors`,
    { method: "POST", body: JSON.stringify(input) },
  );
/** Toggle a parent-managed requirement required/optional and/or move its due date. */
export const updateBaselineContributorRequirement = (
  learnerId: ID,
  requirementId: ID,
  patch: { required?: boolean; dueAt?: string | null },
) =>
  call<BaselineContributorComposite>(
    `/api/parent/learners/${encodeURIComponent(learnerId)}/baseline-contributors/${encodeURIComponent(requirementId)}`,
    { method: "PATCH", body: JSON.stringify(patch) },
  );
/** Resend the pending invitation behind a baseline requirement. */
export const remindBaselineContributor = (learnerId: ID, requirementId: ID) =>
  call<BaselineContributorComposite>(
    `/api/parent/learners/${encodeURIComponent(learnerId)}/baseline-contributors/${encodeURIComponent(requirementId)}/remind`,
    { method: "POST", body: "{}" },
  );
/** Replace the contributor behind a requirement (revoke → re-invite → re-anchor). */
export const replaceBaselineContributor = (learnerId: ID, requirementId: ID, email: string) =>
  call<BaselineContributorComposite>(
    `/api/parent/learners/${encodeURIComponent(learnerId)}/baseline-contributors/${encodeURIComponent(requirementId)}/replace`,
    { method: "POST", body: JSON.stringify({ email }) },
  );

/** One persisted readiness snapshot (gate decisions + event recomputes). */
export interface BaselineReadinessSnapshot {
  id: string;
  trigger: string;
  baselineSessionId: string | null;
  requirementSetId: string;
  requirementSetVersion: number;
  policyHash: string;
  snapshotHash: string;
  canStart: boolean;
  canFinalize: boolean;
  blockers: Array<{ code: string; requirementId?: string; evidenceType?: string; role?: string }> | null;
  evidence: unknown;
  createdAt: string;
}
/**
 * Requirement/evidence history for the readiness center (parent-scoped thin
 * BFF proxy over assessment-svc GET .../readiness/history).
 */
export const getBaselineReadinessHistory = (learnerId: ID, limit = 20) =>
  call<{ learnerId: string; snapshots: BaselineReadinessSnapshot[] }>(
    `/api/parent/learners/${encodeURIComponent(learnerId)}/baseline-readiness/history?limit=${encodeURIComponent(String(limit))}`,
  );

/** Waive a family-controlled baseline requirement (reversible; server enforces source rules). */
export const waiveBaselineRequirement = (learnerId: ID, requirementId: ID, reason?: string) =>
  viaServiceWrite<{ requirement: unknown; readiness: BaselineReadiness }, { readiness: BaselineReadiness }>(
    "assessment",
    `/api/assessments/baseline/${encodeURIComponent(learnerId)}/requirements/${encodeURIComponent(requirementId)}/waive`,
    { method: "POST", body: reason ? { reason } : {} },
    (w) => ({ readiness: w.readiness }),
    () => unavailable<{ readiness: BaselineReadiness }>("BASELINE_READINESS_UNAVAILABLE", "Baseline requirements are unavailable right now.", "AIVO-BR-503"),
  );

/** Reinstate a previously waived baseline requirement. */
export const reinstateBaselineRequirement = (learnerId: ID, requirementId: ID, reason?: string) =>
  viaServiceWrite<{ requirement: unknown; readiness: BaselineReadiness }, { readiness: BaselineReadiness }>(
    "assessment",
    `/api/assessments/baseline/${encodeURIComponent(learnerId)}/requirements/${encodeURIComponent(requirementId)}/reinstate`,
    { method: "POST", body: reason ? { reason } : {} },
    (w) => ({ readiness: w.readiness }),
    () => unavailable<{ readiness: BaselineReadiness }>("BASELINE_READINESS_UNAVAILABLE", "Baseline requirements are unavailable right now.", "AIVO-BR-503"),
  );

// ---------- messaging ---------- (flipped → comms-svc)
/**
 * The caller's threads. Pass `learnerId` to get only the threads about ONE
 * learner — the filter is applied SERVER-side (GL-F07), so the answer cannot
 * depend on client ordering the way `threads[0]` did.
 */
export const listConversations = (learnerId?: ID) =>
  viaService<ThreadsWire, Conversation[]>(
    "comms",
    learnerId
      ? `/api/comms/threads?learnerId=${encodeURIComponent(learnerId)}`
      : "/api/comms/threads",
    adaptConversations,
    () => resolve<Conversation[]>([], []),
  );
export const listMessages = (cid: ID) =>
  viaService<MessagesWire, Message[]>("comms", `/api/comms/threads/${encodeURIComponent(cid)}/messages`, adaptMessages, () => resolve<Message[]>([], []));
/**
 * The same thread read, keeping the reader's `access` the service puts on it
 * (C02; D01 §2). The messaging surfaces use this one so a seat that ended
 * after the list read still closes the composer on open; `listMessages` stays
 * for callers that want the rows alone. Same route, same bounded payload.
 */
export const listThread = (cid: ID) =>
  viaService<MessagesWire, ThreadRead>(
    "comms",
    `/api/comms/threads/${encodeURIComponent(cid)}/messages`,
    adaptThread,
    () => resolve<ThreadRead>({ messages: [], access: null }, { messages: [], access: null }),
  );
/**
 * Send a message into a thread (comms-svc POST — real message persisted and
 * returned).
 *
 * `forLearnerId` is the INTENT: when a message was composed about a
 * particular learner, pass it and the service verifies the thread is about
 * that learner, refusing with 409 `learner_mismatch` otherwise (GL-F07).
 * Membership authorization alone never established "this is the thread you
 * meant" — a caregiver is a legitimate member of all their learners' threads.
 *
 * A 403 carries the reason comms-svc proved from the caller's own rows, on
 * `error.details.error`: `access_revoked` (the relationship with the thread's
 * learner was ended by the school or family), `access_expired`, or
 * `not_participant` (D03 §1). `threadScope.classifySendFailure` decodes it.
 */
export const sendMessage = (cid: ID, body: string, forLearnerId?: ID) =>
  viaServiceWrite<{ message: { id: string; senderUserId: string; body: string; createdAt: string } }, Message>(
    "comms",
    `/api/comms/threads/${encodeURIComponent(cid)}/messages`,
    { method: "POST", body: forLearnerId ? { body, forLearnerId } : { body } },
    (w) => ({ id: w.message.id, conversationId: cid, authorId: w.message.senderUserId, mine: true, body: w.message.body, sentAt: w.message.createdAt, readReceipt: false }),
    // A locally-invented bubble looks delivered to the parent/teacher but no one ever receives it.
    () => unavailable<Message>("COMMS_SERVICE_UNCONFIGURED", "Messaging is unavailable right now.", "AIVO-COMMS-503"));

// ---------- reports ----------
// Flipped → family-svc (reports derived from the learner's real data domains).
export const listReports = (id: ID) =>
  degradeSetupToEmpty(viaService<Report[], Report[]>("family", `/api/family/learners/${encodeURIComponent(id)}/reports`, (w) => w, () => resolve<Report[]>([], [])), () => []);
export const requestReport = (id: ID, type: string) =>
  viaServiceWrite<{ requested: boolean; ticketId?: string }, { requested: true }>(
    // family-svc owns the parent reports surface. reports-svc is the ADMIN
    // analytics catalog (school/district/platform scopes) — a parent posting
    // there gets 403 "No reporting scope". The family route opens a real
    // support ticket for the team that tailors the report.
    "family", `/api/family/learners/${encodeURIComponent(id)}/reports/request`, { method: "POST", body: { type } },
    // "Requested" must mean a durable request actually exists — never fabricate it.
    () => ({ requested: true }), () => reportsBackendUnavailable<{ requested: true }>());

// ---------- guardian resource library (server-provided content + real saved state) ----------
export interface ResourceLibraryItem { key: string; title: string; desc: string; cat: string }
export interface SavedResourceRef { resourceKey: string; title: string; category: string }
export interface ResourceLibrary {
  locale: string;
  recommended: ResourceLibraryItem[];
  library: ResourceLibraryItem[];
  categories: Record<string, string>;
  cards: { emoji: string; title: string; body: string; cta: string }[];
  saved: SavedResourceRef[];
}
/** Editorial resource content (locale-materialized server-side from the i18n
 *  catalogs) + the signed-in guardian's durable saved list. */
export const getResourceLibrary = (locale?: string) =>
  call<ResourceLibrary>(`/api/parent/resources?locale=${encodeURIComponent(locale ?? "en")}`);
/** Toggle a saved resource for the signed-in guardian — durable + audited. */
export const setResourceSaved = (resourceKey: string, saved: boolean, meta?: { title?: string; category?: string }) =>
  call<{ saved: SavedResourceRef[] }>(`/api/parent/resources/saved`, {
    method: "POST",
    body: JSON.stringify({ resourceKey, saved, title: meta?.title, category: meta?.category }),
  });

// ---------- recommendations ----------
// family-svc GET /api/family/recommendations/:learnerId — the durable brain_recommendations rows
// (the same rows the respond route below decides on). The former /learners/:id/recommendations
// path minted `rec-<subject>-<learnerId>` ids with hard-coded pacing advice that the respond
// route could never find; it no longer exists.
/** One brain_recommendations row as family-svc serializes it (jsonb columns untyped). */
export interface BrainRecommendationWire {
  id: ID; learnerId: ID; type: string; status: string | null;
  title: string; description: string | null;
  payload: unknown; amendedPayload: unknown; appliedPayload: unknown; evidence: unknown; sourceSignals: unknown;
  createdAt: string;
}
// recommendation_type → category. Only the accommodation/support-level types map to
// "accommodation"; every other type is a learning-plan item. No stored type is a schedule or
// pacing change, so those categories never come from this source (the retired route's "pacing"
// was hard-coded, not derived). Unknown → "plan".
const REC_CATEGORY: Record<string, Recommendation["category"]> = {
  accommodation_add: "accommodation", accommodation_remove: "accommodation", functioning_level_change: "accommodation",
  path_adjustment: "plan", curriculum_shift: "plan", goal_suggestion: "plan", tutor_suggestion: "plan",
  brain_profile_review: "plan", brain_upgrade: "plan", rebaseline: "plan", regression_alert: "plan",
  iep_goal_met: "plan", iep_refresh: "plan",
};
// The payload key the respond route's effect handler reads BEFORE the generic proposedValue
// (services/family-svc/src/routes/recommendation-effects.ts), so `to` shows the value that would
// actually be applied — and an amend must write the edited value under it too (see
// respondToRecommendation), or the handler keeps applying the original.
const REC_DOMAIN_VALUE_KEY: Record<string, string> = {
  accommodation_add: "accommodation", tutor_suggestion: "tutor", functioning_level_change: "level", curriculum_shift: "curriculumId",
};
const asRecord = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** A renderable scalar from a jsonb value; objects/arrays/empty strings are not a "value". */
const recScalar = (v: unknown): string | null =>
  typeof v === "string" ? (v.trim() || null) : typeof v === "number" || typeof v === "boolean" ? String(v) : null;
/** The value the effect handler reads from a payload for this type: its domain key first, then proposedValue. */
const recAppliedValue = (type: string, payload: Record<string, unknown>): string | null => {
  const domainKey = REC_DOMAIN_VALUE_KEY[type];
  return (domainKey ? recScalar(payload[domainKey]) : null) ?? recScalar(payload.proposedValue);
};
/**
 * brain_recommendations row → Recommendation. Returns null for a row whose `status` is outside
 * the closed recommendation_status enum: such a row cannot be shown as actionable (respond 409s)
 * nor as decided, so it is not shown at all rather than faked.
 */
export function adaptRecommendation(w: BrainRecommendationWire): Recommendation | null {
  const payload = asRecord(w.payload);
  const amended = asRecord(w.amendedPayload);
  // status: PENDING→pending, APPROVED→applied (the route stamps applied_at in the same update),
  // DECLINED→declined, ADJUSTED→amended when an amended_payload was stored, else context_added —
  // the web client sends ADJUSTED for both an edited value and a context-only note, and the
  // stored amended_payload is the only field that tells them apart. Either way the respond
  // route APPLIED the row's effect (a context-only ADJUSTED applies the ORIGINAL payload and
  // stamps applied_at like an approval), so context_added is a decided, applied row too.
  // amendedValue: what the row records as applied after the amend — applied_payload read the
  // way the effect handler reads it (domain key before proposedValue); a row amended before the
  // client wrote the domain key therefore shows the ORIGINAL value it really applied. Only when
  // no applied_payload was stored does the parent's own edit (amended_payload) stand in.
  const amendedValue = recAppliedValue(w.type, asRecord(w.appliedPayload)) ?? recScalar(amended.amendedTo) ?? recScalar(amended.proposedValue);
  const status: Recommendation["status"] | null =
    w.status === "PENDING" ? "pending"
      : w.status === "APPROVED" ? "applied"
        : w.status === "DECLINED" ? "declined"
          : w.status === "ADJUSTED" ? (Object.keys(amended).length > 0 ? "amended" : "context_added")
            : null;
  if (status === null) return null;
  const to = recAppliedValue(w.type, payload);
  // A removal names the thing being removed in `accommodation` (or currentValue).
  const from = (w.type === "accommodation_remove" ? recScalar(payload.accommodation) : null) ?? recScalar(payload.currentValue);
  // Evidence prose: the contributor's summary / rationale, written for the parent. Ids in the
  // same jsonb (contributorUserId, suggestedByUserId) are other people's ids and never surface.
  const signals = Array.isArray(w.sourceSignals) ? w.sourceSignals : [];
  const signalSummary = signals.map((s) => recScalar(asRecord(s).summary)).find((s) => s !== null) ?? null;
  const ev = asRecord(w.evidence);
  return {
    id: w.id,
    learnerId: w.learnerId,
    category: REC_CATEGORY[w.type] ?? "plan",
    type: w.type,
    title: w.title,
    summary: w.description ?? "",
    proposedChange: to === null && from === null ? null : { from, to },
    evidence: signalSummary ?? recScalar(ev.rationale) ?? recScalar(ev.summary),
    status,
    amendedValue,
    createdAt: w.createdAt,
  };
}
export const listRecommendations = (id: ID) =>
  degradeSetupToEmpty(
    viaService<unknown, Recommendation[]>(
      "family",
      `/api/family/recommendations/${encodeURIComponent(id)}`,
      (w) => {
        // Anything but the row array is a bad response (viaService reports SVC_PARSE), never [].
        if (!Array.isArray(w)) throw new Error("recommendations: expected an array");
        return (w as BrainRecommendationWire[]).map(adaptRecommendation).filter((r): r is Recommendation => r !== null);
      },
      () => resolve<Recommendation[]>([], []),
    ),
    () => [],
  );
// family-svc respond (parent-gated): APPROVED and ADJUSTED apply the effect to brain_states/
// learners and mark the row + applied_at; DECLINED records the decision only. The fail-closed
// teach gate (learning-svc canTeach) then reflects the new state.
// applied→APPROVED (apply the original); amended→ADJUSTED carrying the parent's EDITED value as
// amendedPayload, merged over the row's payload before the effect runs — under `proposedValue`
// AND the type's domain key (REC_DOMAIN_VALUE_KEY: the handler reads `accommodation` / `tutor`
// / `level` / `curriculumId` first, so without it a row seeded with that key would apply the
// original value), plus `amendedTo` for the stored amended_payload; context_added→ADJUSTED with
// notes only, which the route treats as an approval of the ORIGINAL payload with the note
// attached (there is no note-without-decision action); declined→DECLINED. `detail` is the edited
// value (amend) or the free-text note (context/deny); `recType` is the row's recommendation_type.
/** family-svc's respond reply: `effect` is the legacy handler's result or the v2 delegation marker. */
interface RespondWire { status?: string; effect?: { applied?: boolean; appliedVia?: string } | null }
/**
 * Which path the reply says applied the payload: family-svc's own effect handler (`applied` —
 * it ran on the merged payload this client sent, so the value sent is the value applied),
 * recommendation-svc's saga (`v2` — it received the amendedPayload object, and this client cannot
 * vouch for the value it applied), or none (`none`: DECLINED, or a reply without an effect).
 */
export type RespondEffect = "applied" | "v2" | "none";
export const respondToRecommendation = (
  learnerId: ID,
  rid: ID,
  action: "applied" | "amended" | "context_added" | "declined",
  detail?: string,
  recType?: string,
) => {
  let body: { action: string; amendedPayload?: Record<string, string | undefined>; notes?: string };
  switch (action) {
    case "applied": body = { action: "APPROVED" }; break;
    case "amended": {
      const domainKey = recType ? REC_DOMAIN_VALUE_KEY[recType] : undefined;
      body = { action: "ADJUSTED", amendedPayload: { amendedTo: detail, proposedValue: detail, ...(domainKey ? { [domainKey]: detail } : {}) }, notes: detail };
      break;
    }
    case "context_added": body = { action: "ADJUSTED", notes: detail }; break;
    default: body = { action: "DECLINED", notes: detail }; break;
  }
  return viaServiceWrite<RespondWire | null, { id: ID; status: string; effect: RespondEffect }>(
    "family",
    `/api/family/recommendations/${encodeURIComponent(learnerId)}/${encodeURIComponent(rid)}/respond`,
    { method: "POST", body },
    (w) => ({
      id: rid,
      status: w?.status ?? action,
      effect: w?.effect?.applied === true ? "applied" : w?.effect?.appliedVia === "v2" ? "v2" : "none",
    }),
    // The parent's decision must actually be recorded (and applied, for APPROVED/ADJUSTED) —
    // an echoed status here would silently drop it.
    () => unavailable<{ id: ID; status: string; effect: RespondEffect }>("FAMILY_SERVICE_UNAVAILABLE", "Recommendation responses are unavailable right now.", "AIVO-FAMILY-503"),
  );
};

// ---------- team & invites ----------
function emptySeat(role: CollaborationSeatRole, limit: number | null): RoleSeatEntitlement {
  return {
    role, limit, activeCount: 0, pendingReservedCount: 0, suspendedCount: 0,
    availableCount: limit, allowed: limit === null || limit > 0,
    denialReason: "none", recommendedPlanId: null, availableActions: ["invite"],
  };
}
// Canonical per-learner seat entitlements (parents/caregivers/therapists/
// teachers). Drives the "X of Y" usage UI + upgrade/replace prompts. The
// server is authoritative; on SSR / unconfigured service we fall back to an
// empty Free snapshot so the page still renders.
export const getTeamEntitlements = (id: ID) =>
  viaService<TeamEntitlements, TeamEntitlements>(
    "family",
    `/api/learners/${encodeURIComponent(id)}/team/entitlements`,
    (w) => w,
    () =>
      ok<TeamEntitlements>({
        learnerId: id,
        planId: "free",
        sponsorshipType: "free",
        offerVersion: "2026-11-22.1",
        offerVersionBasis: "acquisition",
        roles: {
          parent: emptySeat("parent", 2),
          caregiver: emptySeat("caregiver", 0),
          therapist: emptySeat("therapist", 0),
          teacher: emptySeat("teacher", 0),
        },
      }),
  );
// Flipped → family-svc collaboration (real care team + invite).
export const listTeamMembers = (id: ID) =>
  degradeSetupToEmpty(viaService<MembersWire, TeamMember[]>("family", `/api/family/collaboration/${encodeURIComponent(id)}/members`, adaptTeamMembers, () => resolve<TeamMember[]>([], [])), () => []);
// Flipped → family-svc contribution hub (Sprint C-08 enriched feed): carries
// the retained-version metadata + informant conflicts the members route can't
// (WS3). Keyed by member id; an empty map is the honest "unavailable" answer.
export const listContributions = (id: ID) =>
  degradeSetupToEmpty(viaService<ContributionsWire, Map<string, ContributionMemberWire>>("family", `/api/family/collaboration/${encodeURIComponent(id)}/contributions`, adaptContributions, () => resolve(new Map(), new Map())), () => new Map());
// Flipped → canonical per-learner team route (transactional seat enforcement +
// plan-based limits). Same limits the seat-usage UI shows; web + mobile share
// this client so both enforce identically. Role → plural path segment.
export interface SendInviteResult {
  sent: true;
  /** Real delivery outcome from family-svc — `failed` means the invite row was
   * created but the email did NOT go out (comms-svc down/misconfigured), so the
   * UI must warn instead of claiming success. */
  emailDelivery: { status: "sent" | "pending" | "failed"; reason?: string };
}
export const sendInvite = (i: Partial<Invite>) => {
  const role = i.role ?? "caregiver";
  const plural = role === "teacher" ? "teachers" : role === "therapist" ? "therapists" : role === "parent" ? "parents" : "caregivers";
  return viaServiceWrite<{ emailDelivery?: SendInviteResult["emailDelivery"] }, SendInviteResult>(
    "family",
    `/api/learners/${encodeURIComponent(i.learnerId ?? "")}/team/${plural}/invite`,
    { method: "POST", body: { email: i.inviteeEmail }, contractErrors: true },
    // Preserve the real delivery outcome; a missing one is unconfirmed, never "sent".
    (w) => ({ sent: true, emailDelivery: w?.emailDelivery ?? { status: "pending" } }),
    () => unavailable<SendInviteResult>("FAMILY_SERVICE_UNAVAILABLE", "Care-team invites are unavailable right now.", "AIVO-FAMILY-503"),
  );
};
// Flipped → family-svc collaboration (widened signature carries learnerId +
// kind). Remind stays on the collaboration resend route: the page offers it on
// an expired row, which that route reopens and the per-learner resend refuses.
export interface RemindResult {
  /** False when family-svc reissued the link but the reminder email did NOT
   * go out (comms-svc down/misconfigured): the UI must not claim "Reminded". */
  reminded: boolean;
  emailDelivery: { status: InviteEmailDeliveryStatus; reason?: string };
}
export const remindTeamMember = (_learnerId: ID, kind: TeamMember["teamRole"], memberId: ID) =>
  viaServiceWrite<{ emailDelivery?: RemindResult["emailDelivery"] } | null, RemindResult>("family", `/api/family/collaboration/invites/${kind}/${encodeURIComponent(memberId)}/resend`, { method: "POST", body: {} },
    // Preserve the real delivery outcome, as sendInvite does.
    (w) => {
      const emailDelivery = w?.emailDelivery ?? { status: "pending" as const };
      return { reminded: reminderWentOut(emailDelivery.status), emailDelivery };
    },
    () => unavailable<RemindResult>("FAMILY_SERVICE_UNAVAILABLE", "Care-team reminders are unavailable right now.", "AIVO-FAMILY-503"));
// Flipped → the current per-learner removal route. It finds the member by id
// in any of the four role tables, so a co-parent row is removed like the
// others. The older collaboration route this used to call took the row's role
// as `memberType` and refused "parent" (400), so Remove on a co-parent row
// always failed; installed apps still call that route, which now accepts it.
export const revokeTeamMember = (learnerId: ID, memberId: ID) =>
  viaServiceWrite<unknown, { revoked: true }>("family", `/api/learners/${encodeURIComponent(learnerId)}/team/members/${encodeURIComponent(memberId)}`, { method: "DELETE" }, () => ({ revoked: true }),
    () => unavailable<{ revoked: true }>("FAMILY_SERVICE_UNAVAILABLE", "Care-team changes are unavailable right now.", "AIVO-FAMILY-503"));
// Flipped → family-svc invite-by-token.
export const getInvite = (token: ID) =>
  viaService<Invite, Invite>("family", `/api/family/collaboration/invite/${encodeURIComponent(token)}`, (w) => w, () => ok<Invite>({
    id: token, learnerId: "", learnerName: "",
    inviterName: "", inviterRole: "parent",
    inviteeEmail: "", role: "caregiver",
    permissions: [], status: "pending",
    sentAt: "", expiresAt: "",
  }));
// Flipped → family-svc respond-by-token.
export const respondToInvite = (token: ID, accept: boolean) =>
  viaServiceWrite<{ accepted: boolean }, { accepted: boolean }>("family", `/api/family/collaboration/invite/${encodeURIComponent(token)}/respond`, { method: "POST", body: { accept } }, (w) => w ?? { accepted: accept },
    () => unavailable<{ accepted: boolean }>("FAMILY_SERVICE_UNAVAILABLE", "Invitation responses are unavailable right now.", "AIVO-FAMILY-503"));

// F2 guardian continuity. These remain direct exports so parity and release
// audits can verify the service routes consumed by web and native screens.
export const listContinuityTransitions = (learnerId: string) =>
  checkedContinuity(viaService<ContinuityTransitionsResponse, ContinuityTransitionsResponse>(
    "family",
    `/api/family/continuity/transitions?learnerId=${encodeURIComponent(learnerId)}`,
    (wire) => wire,
    () => unavailable<ContinuityTransitionsResponse>("CONTINUITY_UNAVAILABLE", "Continuity information is unavailable.", "AIVO-FAMILY-503"),
  ), wire => Array.isArray(wire.transitions) && wire.transitions.every(row => matchesTransition(row, { learnerId })));

export const listContinuityLinks = (learnerId: string) =>
  checkedContinuity(viaService<ContinuityLinksResponse, LearnerRecordLink[]>(
    "family",
    `/api/family/continuity/links?learnerId=${encodeURIComponent(learnerId)}`,
    (wire) => wire.links,
    () => unavailable<LearnerRecordLink[]>("CONTINUITY_UNAVAILABLE", "Continuity links are unavailable.", "AIVO-FAMILY-503"),
  ), rows => Array.isArray(rows) && rows.every(row => row?.learnerId === learnerId && typeof row.id === "string" && Array.isArray(row.scope)));

// B16: destination-school lookup for family_to_school_link / school_change
// drafts (guardian / co-parent / platform only; display fields only).
export const searchContinuityDestinations = (input: ContinuityDestinationsQuery) => {
  const params = new URLSearchParams({ learnerId: input.learnerId, q: input.q, kind: input.kind });
  if (input.cursor) params.set("cursor", input.cursor);
  if (input.limit) params.set("limit", String(input.limit));
  return checkedContinuity(viaService<ContinuityDestinationsResponse, ContinuityDestinationsResponse>(
    "family",
    `/api/family/continuity/destinations?${params.toString()}`,
    (wire) => wire,
    () => unavailable<ContinuityDestinationsResponse>("CONTINUITY_UNAVAILABLE", "The school directory is unavailable.", "AIVO-FAMILY-503"),
  ), wire => (wire.learnerId === undefined || wire.learnerId === input.learnerId) && wire.kind === input.kind &&
    Array.isArray(wire.destinations) && wire.destinations.every(dest => dest && typeof dest.tenantId === "string" &&
      typeof dest.name === "string" && Array.isArray(dest.schools) && dest.schools.every(s => s && typeof s.id === "string" && typeof s.name === "string")));
};

export const getContinuityTransition = (transitionId: string) =>
  checkedContinuity(viaService<ContinuityEnvelope, ContinuityEnvelope>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}`,
    (wire) => wire,
    () => unavailable<ContinuityEnvelope>("CONTINUITY_UNAVAILABLE", "Transition details are unavailable.", "AIVO-FAMILY-503"),
  ), wire => matchesTransition(wire, { transitionId }));

export const createContinuityTransition = (input: CreateContinuityTransitionInput) =>
  checkedContinuity(viaServiceWrite<ContinuityEnvelope, ContinuityEnvelope>(
    "family",
    "/api/family/continuity/transitions",
    { method: "POST", body: input },
    (wire) => wire,
    () => unavailable<ContinuityEnvelope>("CONTINUITY_UNAVAILABLE", "A continuity request could not be created.", "AIVO-FAMILY-503"),
  ), wire => matchesTransition(wire, { draft: input }));

export const previewContinuityTransition = (transitionId: string, expectedVersion: number) =>
  checkedContinuity(viaServiceWrite<ContinuityEnvelope & { preview: ContinuityPreview; previewVersion: number }, ContinuityEnvelope & { preview: ContinuityPreview; previewVersion: number }>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}/preview`,
    { method: "POST", body: { expectedVersion } },
    (wire) => wire,
    () => unavailable<ContinuityEnvelope & { preview: ContinuityPreview; previewVersion: number }>("CONTINUITY_UNAVAILABLE", "A transition preview is unavailable.", "AIVO-FAMILY-503"),
  ), wire => matchesTransition(wire, { transitionId }) && wire.previewVersion === wire.transition.previewVersion && completePreview(wire.preview));

export const decideContinuityTransition = (transitionId: string, input: ContinuityDecisionInput) =>
  checkedContinuity(viaServiceWrite<ContinuityEnvelope, ContinuityEnvelope>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}/decisions`,
    { method: "POST", body: input },
    (wire) => wire,
    () => unavailable<ContinuityEnvelope>("CONTINUITY_UNAVAILABLE", "The decision could not be recorded.", "AIVO-FAMILY-503"),
  ), wire => matchesTransition(wire, { transitionId }) && !!wire.decisions?.some(row => row.party === input.party && row.decision === input.decision && row.previewVersion === input.previewVersion));

export const commitContinuityTransition = (transitionId: string, expectedVersion: number) =>
  checkedContinuity(viaServiceWrite<ContinuityEnvelope, ContinuityEnvelope>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}/commit`,
    { method: "POST", body: { expectedVersion } },
    (wire) => wire,
    () => unavailable<ContinuityEnvelope>("CONTINUITY_UNAVAILABLE", "The transition could not be committed.", "AIVO-FAMILY-503"),
  ), wire => matchesTransition(wire, { transitionId }) && ["committing", "committed", "failed"].includes(wire.transition.status));

export const cancelContinuityTransition = (transitionId: string, expectedVersion: number, reason: string) =>
  checkedContinuity(viaServiceWrite<ContinuityEnvelope, ContinuityEnvelope>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}/cancel`,
    { method: "POST", body: { expectedVersion, reason } },
    (wire) => wire,
    () => unavailable<ContinuityEnvelope>("CONTINUITY_UNAVAILABLE", "The transition could not be cancelled.", "AIVO-FAMILY-503"),
  ), wire => matchesTransition(wire, { transitionId }) && wire.transition.status === "cancelled");

export const compensateContinuityTransition = (transitionId: string, expectedVersion: number, reason: string) =>
  checkedContinuity(viaServiceWrite<ContinuityEnvelope, ContinuityEnvelope>(
    "family",
    `/api/family/continuity/transitions/${encodeURIComponent(transitionId)}/compensate`,
    { method: "POST", body: { expectedVersion, reason } },
    (wire) => wire,
    () => unavailable<ContinuityEnvelope>("CONTINUITY_UNAVAILABLE", "The transition could not be corrected.", "AIVO-FAMILY-503"),
  ), wire => matchesTransition(wire, { transitionId }) && wire.transition.status === "compensated");

// ---------- sessions / calendar ----------
// Flipped → family-svc (learner sessions from lesson_sessions).
/**
 * Optional cursor page of GET /api/family/learners/:id/sessions. No page →
 * the 20 most recent (the pre-paging answer). `limit` is 1..51; `before` +
 * `beforeId` are the startsAt and id of the oldest row already held and go
 * together. Rows come back newest first; ask for pageSize + 1 to learn
 * whether older rows exist. An older family-svc ignores all three and
 * answers its 20 most recent.
 */
export interface SessionsPage {
  limit?: number;
  before?: string;
  beforeId?: string;
}
const sessionsPageQuery = (page?: SessionsPage): string => {
  if (!page) return "";
  const qs = new URLSearchParams();
  if (page.limit !== undefined) qs.set("limit", String(page.limit));
  if (page.before !== undefined && page.beforeId !== undefined) {
    qs.set("before", page.before);
    qs.set("beforeId", page.beforeId);
  }
  const out = qs.toString();
  return out ? `?${out}` : "";
};
/**
 * A failed read is returned as the error it is, instead of degrading
 * setup-state codes (unreachable, 401/403/404) to an empty list, when the
 * request carries a cursor (an OLDER page) or the caller passes `opts.strict`.
 * The caller reads an empty older page as "end of the list", so an unreachable
 * service or an expired session must surface as an error with a retry, never
 * as a false "no older sessions". The first page without `strict` keeps the
 * setup-tolerant degrade every other caller relies on.
 */
export const listSessions = (id: ID, page?: SessionsPage, opts?: { strict?: boolean }) => {
  const read = viaService<Session[], Session[]>("family", `/api/family/learners/${encodeURIComponent(id)}/sessions${sessionsPageQuery(page)}`, (w) => w, () => resolve<Session[]>([], []));
  if (opts?.strict || (page?.before !== undefined && page.beforeId !== undefined)) return read;
  return degradeSetupToEmpty(read, () => []);
};
// Flipped → family-svc (learner sessions as calendar events).
//
// D2: a `month` of the form YYYY-MM (UTC) is sent to family-svc, which then
// answers that month's sessions (bounded at 500) as `{ month, events,
// truncated }`. Any other value (the legacy "current" placeholder) sends no
// month and keeps the old bare-array read of the newest 20.
const CALENDAR_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
type CalendarWire = CalendarEvent[] | { month?: string; events?: CalendarEvent[]; truncated?: boolean };
export const listCalendarEvents = (id: ID, month: string) => {
  const query = CALENDAR_MONTH.test(month) ? `?month=${encodeURIComponent(month)}` : "";
  return degradeSetupToEmpty(
    viaService<CalendarWire, CalendarEvent[]>(
      "family",
      `/api/family/learners/${encodeURIComponent(id)}/calendar${query}`,
      (w) => (Array.isArray(w) ? w : Array.isArray(w?.events) ? w.events : []),
      () => resolve<CalendarEvent[]>([], []),
    ),
    () => [],
  );
};

// ---------- billing ----------
// Flipped to billing-svc via the BFF (M4 template). Falls back to fixtures when BILLING_SVC_URL is
// unset (BFF 503) or on SSR, so default behavior is unchanged until the service is configured.
export const getBilling = (tid: ID) =>
  viaService<SubscriptionWire, BillingState>(
    "billing", `/api/billing/subscription/${encodeURIComponent(tid)}`,
    adaptSubscription,
    // Honest fixture default: absence of a subscription IS the Free tier —
    // never a fabricated premium/active subscription.
    () => ok<BillingState>({
      tenantId: tid, plan: "free", status: "active", renewsAt: "",
      paymentStatus: null, stripeManaged: false, trialEndsAt: null, trialStartedAt: null, paymentMethod: null,
    }));
/** Plan catalog; pass the subscription's plan to mark the current one. */
export const listPlans = (currentPlan?: string) =>
  viaService<PlanCatalogWire, BillingPlan[]>(
    "billing", "/api/billing/plans", (w) => adaptPlans(w, currentPlan), () => ok<BillingPlan[]>([]));
export const listInvoices = (tid: ID) =>
  viaService<{ invoices: { id: string; status: string; amount: number; date: string | null; pdf?: string; url?: string }[] }, Invoice[]>(
    "billing", `/api/billing/invoices/${encodeURIComponent(tid)}`,
    (w) => (w.invoices ?? []).map((iv) => ({
      id: iv.id,
      date: (iv.date ?? "").slice(0, 10),
      amount: `$${(iv.amount ?? 0).toFixed(2)}`,
      status: iv.status === "paid" ? "paid" : iv.status === "void" || iv.status === "uncollectible" ? "failed" : "open",
      pdfUrl: iv.pdf ?? iv.url ?? undefined,
    })),
    () => resolve<Invoice[]>([], []));
// NOTE: the old `updatePaymentMethod` (billing-svc POST /subscription/:tid/payment-method)
// client call was removed: the service route is demo-only and deliberately 404s in
// production (services/billing-svc/src/routes/plans.ts), so the CTA claimed an action
// the backend refuses. Payment methods are managed through the real Stripe Billing
// Portal (`openBillingPortal`); plan changes go through the real per-learner checkout
// (`startLearnerCheckout` / /parent/billing/upgrade).
export interface PlanChangeResult {
  changed: true;
  plan?: string;
  previousPlan?: string;
  stripeStatus?: string;
  trialEndsAt?: string | null;
}
/**
 * PRODUCTION self-serve Pro ⇄ Premium switch on an EXISTING subscription
 * (billing-svc POST /subscription/:tid/plan-change). The trial clock is
 * preserved; the server requires the same explicit price consent
 * (termsAccepted) as the original checkout did. Tenants WITHOUT an active
 * subscription go through `startLearnerCheckout` instead. Failures surface as
 * errors — no fixture ever fabricates a "changed" success.
 */
export const changePlan = (tid: ID, plan: "pro" | "premium", termsAccepted: boolean) =>
  viaServiceWrite<{ status?: string; plan?: string; previousPlan?: string; stripeStatus?: string; trialEndsAt?: string | null }, PlanChangeResult>(
    "billing", `/api/billing/subscription/${encodeURIComponent(tid)}/plan-change`,
    { method: "POST", body: { planId: plan, termsAccepted } },
    (w) => ({ changed: true, plan: w?.plan ?? plan, previousPlan: w?.previousPlan, stripeStatus: w?.stripeStatus, trialEndsAt: w?.trialEndsAt ?? null }),
    () => unavailable<PlanChangeResult>("BILLING_SERVICE_UNCONFIGURED", "Plan changes are unavailable right now.", "AIVO-BILLING-503"));
/**
 * Cancel at period end (during a trial this means NO charge ever happens).
 * billing-svc is canonical; in the self-contained topology the web-local
 * Stripe route (POST /api/billing/subscription/cancel) performs the REAL
 * cancel_at_period_end update. Never a fabricated {cancelled:true}.
 */
export const cancelSubscription = async (tid: ID, reason: string): Promise<Result<{ cancelled: true }>> => {
  const local = () =>
    call<{ cancelled: true }>("/api/billing/subscription/cancel", { method: "POST", body: JSON.stringify({ tenantId: tid, reason }) });
  const res = await viaServiceWrite<unknown, { cancelled: true }>(
    "billing", `/api/billing/subscription/${encodeURIComponent(tid)}/cancel`, { method: "POST", body: { reason } },
    () => ({ cancelled: true }), local);
  if (res.status === "error" && (res.error?.code === "SERVICE_UNCONFIGURED" || res.error?.code === "SERVICE_UNREACHABLE")) {
    return local();
  }
  return res;
};
export const reactivateSubscription = async (tid: ID): Promise<Result<{ reactivated: true }>> => {
  const local = () =>
    call<{ reactivated: true }>("/api/billing/subscription/resume", { method: "POST", body: JSON.stringify({ tenantId: tid }) });
  const res = await viaServiceWrite<unknown, { reactivated: true }>(
    "billing", `/api/billing/subscription/${encodeURIComponent(tid)}/resume`, { method: "POST", body: {} },
    () => ({ reactivated: true }), local);
  if (res.status === "error" && (res.error?.code === "SERVICE_UNCONFIGURED" || res.error?.code === "SERVICE_UNREACHABLE")) {
    return local();
  }
  return res;
};
// ---------- Apple StoreKit in-app purchases (iOS) — REAL backend ----------
// The mobile client obtains a StoreKit signed transaction (JWS) and posts it
// here; billing-svc verifies it server-side against Apple's cert chain, writes
// the immutable ledger row and the canonical subscription/entitlement, and
// returns ONLY on that verified durable success. `verified:true` never means a
// local-only optimistic state.
export interface AppleVerifyResult {
  verified: true;
  duplicate: boolean;
  tenantId: string;
  plan: "pro" | "premium";
  status: string;
  learnerId?: string | null;
  transactionId: string;
  originalTransactionId: string;
  expiresAt: string | null;
}
export interface AppleRestoreResult {
  tenantId: string;
  restored: number;
  skipped: number;
  failed: number;
  plan: "pro" | "premium" | null;
  /** StoreKit transaction ids that passed verification and are safe to finish. */
  verifiedTransactionIds: string[];
}
/** Verify a StoreKit purchase and apply the entitlement (server-authoritative). */
export const verifyApplePurchase = (
  tid: ID,
  planId: "pro" | "premium",
  signedTransaction: string,
  learnerId?: ID,
) =>
  viaServiceWrite<AppleVerifyResult, AppleVerifyResult>(
    "billing", "/api/billing/apple/verify",
    { method: "POST", body: { tenantId: tid, planId, signedTransaction, ...(learnerId ? { learnerId } : {}) } },
    (w) => w,
    () => unavailable<AppleVerifyResult>("BILLING_SERVICE_UNCONFIGURED", "App Store verification is unavailable right now.", "AIVO-BILLING-503"));
/**
 * Verify a StoreKit purchase of the FOCUS ADD-ON for a specific learner.
 * Add-ons are never plans — the server maps aivo.focus.monthly to the
 * focus_addon_subscriptions domain and the base plan is untouched.
 */
export const verifyAppleAddonPurchase = (
  tid: ID,
  addOnId: "focus",
  learnerId: ID,
  signedTransaction: string,
) =>
  viaServiceWrite<AppleVerifyResult, AppleVerifyResult>(
    "billing", "/api/billing/apple/verify",
    { method: "POST", body: { tenantId: tid, addOnId, learnerId, signedTransaction } },
    (w) => w,
    () => unavailable<AppleVerifyResult>("BILLING_SERVICE_UNCONFIGURED", "App Store verification is unavailable right now.", "AIVO-BILLING-503"));

/** Restore previously purchased StoreKit transactions (each verified + re-applied). */
export const restoreApplePurchases = (tid: ID, signedTransactions: string[]) =>
  viaServiceWrite<AppleRestoreResult, AppleRestoreResult>(
    "billing", "/api/billing/apple/restore",
    { method: "POST", body: { tenantId: tid, signedTransactions } },
    (w) => w,
    () => unavailable<AppleRestoreResult>("BILLING_SERVICE_UNCONFIGURED", "Restoring purchases is unavailable right now.", "AIVO-BILLING-503"));

// ---------- Google Play Billing (Android) — REAL backend ----------
// The Android client obtains a Play purchaseToken and posts it here;
// billing-svc verifies it against the Play Developer API, writes the ledger
// row + canonical subscription/entitlement, and ACKNOWLEDGES THE PURCHASE
// ITSELF (the client never acknowledges — a server-side ack needs no client
// finish). `verified:true` never means a local-only optimistic state.
export interface GoogleVerifyResult {
  verified: true;
  duplicate: boolean;
  /** True when Play reports the payment as still pending (RTDN completes it). */
  pending?: boolean;
  /** False when verification succeeded but no entitlement was applied (e.g. pending). */
  applied?: boolean;
  tenantId: string;
  plan: "pro" | "premium";
  status: string;
  lifecycleStatus?: string;
  learnerId?: string | null;
  /** MASKED (last 8) — the client keeps its own store-native purchase handle. */
  purchaseToken?: string;
  expiresAt: string | null;
  acknowledged: boolean;
}
export interface GoogleRestoreResult {
  tenantId: string;
  restored: number;
  skipped: number;
  failed: number;
  plan: "pro" | "premium" | null;
  /** MASKED tokens — informational only; Play needs no client finish after the server acks. */
  verifiedTokens: string[];
}
/** Verify a Play purchase and apply the entitlement (server-authoritative). */
export const verifyGooglePurchase = (
  tid: ID,
  planId: "pro" | "premium",
  purchaseToken: string,
  productId: string,
  learnerId?: ID,
  termsAccepted?: boolean,
) =>
  viaServiceWrite<GoogleVerifyResult, GoogleVerifyResult>(
    "billing", "/api/billing/google/verify",
    {
      method: "POST",
      body: {
        tenantId: tid, planId, purchaseToken, productId,
        ...(learnerId ? { learnerId } : {}),
        ...(termsAccepted !== undefined ? { termsAccepted } : {}),
      },
    },
    (w) => w,
    () => unavailable<GoogleVerifyResult>("BILLING_SERVICE_UNCONFIGURED", "Google Play verification is unavailable right now.", "AIVO-BILLING-503"));
/**
 * Verify a Play purchase of the FOCUS ADD-ON for a specific learner. The
 * server verifies against the Play Developer API, writes the add-on
 * subscription row, and acknowledges the purchase itself — never a plan.
 */
export const verifyGoogleAddonPurchase = (
  tid: ID,
  addOnId: "focus",
  learnerId: ID,
  purchaseToken: string,
  productId: string,
  termsAccepted?: boolean,
) =>
  viaServiceWrite<GoogleVerifyResult, GoogleVerifyResult>(
    "billing", "/api/billing/google/verify",
    {
      method: "POST",
      body: {
        tenantId: tid, addOnId, learnerId, purchaseToken, productId,
        ...(termsAccepted !== undefined ? { termsAccepted } : {}),
      },
    },
    (w) => w,
    () => unavailable<GoogleVerifyResult>("BILLING_SERVICE_UNCONFIGURED", "Google Play verification is unavailable right now.", "AIVO-BILLING-503"));

/** Restore current Play purchases (max 25 tokens; each verified + re-applied server-side). */
export const restoreGooglePurchases = (tid: ID, purchaseTokens: string[]) =>
  viaServiceWrite<GoogleRestoreResult, GoogleRestoreResult>(
    "billing", "/api/billing/google/restore",
    { method: "POST", body: { tenantId: tid, purchaseTokens } },
    (w) => w,
    () => unavailable<GoogleRestoreResult>("BILLING_SERVICE_UNCONFIGURED", "Restoring purchases is unavailable right now.", "AIVO-BILLING-503"));

export interface FreeActivationResult {
  activated: true;
  plan: "free";
  /** The learner the choice was recorded for (when one was named). */
  learnerId?: string | null;
  /** Server-stated price: Free is 0. */
  amountCents?: number | null;
  /** Server-stated: Free never asks for a card. */
  requiresPaymentMethod?: boolean | null;
  includedTutors?: string[];
  weeklyInstructionMinutes?: number | null;
  learnerLimit?: number | null;
}
/**
 * Explicit Free-plan selection (billing-svc POST /api/billing/free/activate).
 * Free needs no subscription row — this records the choice, triggers the
 * "what Free includes" email, and returns the Free entitlement snapshot.
 *
 * `learnerId` names the child the choice is for; billing-svc then decides
 * "already covered?" from THAT learner's plan (subscriptions are per
 * learner). A child who is covered comes back as the typed
 * `SUBSCRIPTION_ACTIVE` error (see wire/free-activation.ts) whose details say
 * which plan and whose coverage was decided — never a bare SVC_409.
 */
export const activateFreePlan = async (tid: ID, learnerId?: ID): Promise<Result<FreeActivationResult>> =>
  normalizeFreeActivation(
    await viaServiceWrite<{
      status?: string; learnerId?: string; amountCents?: number; requiresPaymentMethod?: boolean;
      includedTutors?: string[]; weeklyInstructionMinutes?: number | null; learnerLimit?: number | null;
    }, FreeActivationResult>(
      "billing", "/api/billing/free/activate",
      { method: "POST", body: learnerId ? { tenantId: tid, learnerId } : { tenantId: tid } },
      (w) => ({
        activated: true, plan: "free",
        learnerId: w?.learnerId ?? learnerId ?? null,
        amountCents: typeof w?.amountCents === "number" ? w.amountCents : null,
        requiresPaymentMethod: typeof w?.requiresPaymentMethod === "boolean" ? w.requiresPaymentMethod : null,
        includedTutors: w?.includedTutors, weeklyInstructionMinutes: w?.weeklyInstructionMinutes ?? null, learnerLimit: w?.learnerLimit ?? null,
      }),
      () => unavailable<FreeActivationResult>("BILLING_SERVICE_UNCONFIGURED", "Free plan activation is unavailable right now.", "AIVO-BILLING-503")),
  );

/**
 * Open the Stripe Billing Portal for the tenant — the REAL "update payment method /
 * manage subscription" path. billing-svc's portal route is canonical; in the
 * self-contained topology we fall back to the BFF's own portal route (which
 * resolves the Stripe customer from the persisted checkout). Both fail LOUD with
 * an actionable error when no billing account/provider exists — never fake success.
 */
export const openBillingPortal = async (tid: ID): Promise<Result<{ portalUrl: string }>> => {
  const returnUrl = typeof window !== "undefined" ? window.location.href : undefined;
  const body = { tenantId: tid, returnUrl };
  const via = await viaServiceWrite<{ portalUrl?: string }, { portalUrl: string }>(
    "billing", "/api/billing/portal/session", { method: "POST", body },
    (w) => ({ portalUrl: w?.portalUrl ?? "" }),
    // The fixture fallback can never open a real portal; defer to the loud BFF route.
    () => call<{ portalUrl: string }>("/api/billing/portal/session", { method: "POST", body: JSON.stringify(body) }));
  if (via.status === "success" && via.data?.portalUrl) return via;
  const code = via.status === "error" ? via.error?.code : undefined;
  if (code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE") {
    return call<{ portalUrl: string }>("/api/billing/portal/session", { method: "POST", body: JSON.stringify(body) });
  }
  if (via.status === "success") {
    return { status: "error", error: { code: "PORTAL_FAILED", message: "The billing portal did not return a URL.", ref: "AIVO-PORTAL" } };
  }
  return via;
};

// ---------- per-learner billing (canonical 4-plan model) ----------
// Shared by web + mobile. The backend (billing-svc) returns these shapes
// directly, so the adapters are identity. In the self-contained topology,
// plan reads use the web-local entitlement route when billing-svc is unconfigured.
// A configured service that cannot be reached leaves sponsorship unverified.
export const getLearnerPlan = async (
  learnerId: ID,
  options?: { requireBillingService?: boolean; signal?: AbortSignal },
): Promise<Result<LearnerPlanInfo>> => {
  const path = `/api/billing/learners/${encodeURIComponent(learnerId)}/plan`;
  const local = () => call<LearnerPlanInfo>(path);
  const res = await viaService<LearnerPlanInfo, LearnerPlanInfo>(
    "billing", path,
    (w) => w,
    options?.requireBillingService
      ? () => unavailable<LearnerPlanInfo>("BILLING_SERVICE_UNCONFIGURED", "Learner plans are unavailable.", "AIVO-BILLING-503")
      : local,
    { contractErrors: true, signal: options?.signal },
  );
  if (!options?.requireBillingService && res.status === "error" && res.error?.code === "SERVICE_UNCONFIGURED") {
    return local();
  }
  return res;
};

export const getLearnerEntitlements = (learnerId: ID) =>
  viaService<LearnerEntitlementSnapshot, LearnerEntitlementSnapshot>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/entitlements`,
    (w) => w,
    () => unavailable<LearnerEntitlementSnapshot>("BILLING_SERVICE_UNCONFIGURED", "Entitlements are unavailable.", "AIVO-BILLING-503"));

// Weekly usage lives in billing-svc's ledger. In the self-contained topology
// we defer to the web-local usage route, which proxies when BILLING_SVC_URL is
// configured and otherwise answers an honest 503 usage_unavailable — the UI
// then shows its "usage unavailable" state instead of a fabricated fresh quota.
export const getLearnerUsage = async (learnerId: ID): Promise<Result<LearnerUsageInfo>> => {
  const local = () => call<LearnerUsageInfo>(`/api/billing/learners/${encodeURIComponent(learnerId)}/usage`);
  const res = await viaService<LearnerUsageInfo, LearnerUsageInfo>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/usage`,
    (w) => w,
    local);
  if (res.status === "error" && (res.error?.code === "SERVICE_UNCONFIGURED" || res.error?.code === "SERVICE_UNREACHABLE")) {
    return local();
  }
  return res;
};

export const getLearnerSubjects = async (learnerId: ID): Promise<Result<LearnerSubjectsInfo>> => {
  const res = await viaService<LearnerSubjectsInfo, LearnerSubjectsInfo>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`,
    (w) => w,
    () => call<LearnerSubjectsInfo>(`/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`));
  if (res.status === "error" && (res.error?.code === "SERVICE_UNCONFIGURED" || res.error?.code === "SERVICE_UNREACHABLE")) {
    return call<LearnerSubjectsInfo>(`/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`);
  }
  return res;
};

export const setLearnerSubjects = async (
  learnerId: ID,
  subjects: string[],
): Promise<Result<{ learnerId: string; selectedSubjects: string[] }>> => {
  const localWrite = () =>
    call<{ learnerId: string; selectedSubjects: string[] }>(
      `/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`,
      { method: "PUT", body: JSON.stringify({ subjects }) },
    );
  const res = await viaServiceWrite<{ learnerId: string; selectedSubjects: string[] }, { learnerId: string; selectedSubjects: string[] }>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/subjects`, { method: "PUT", body: { subjects } },
    // Never claim "saved" from a fixture — the local route persists (or rejects) for real.
    (w) => w, localWrite);
  if (res.status === "error" && (res.error?.code === "SERVICE_UNCONFIGURED" || res.error?.code === "SERVICE_UNREACHABLE")) {
    return localWrite();
  }
  return res;
};

export const requestParentUpgrade = (learnerId: ID, req: { subjectId?: string; tutorKey?: string }) =>
  viaServiceWrite<UpgradeRequestResult, UpgradeRequestResult>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/upgrade-requests`, { method: "POST", body: req },
    (w) => w,
    // Learner-facing: "we told your grown-up" must never render for a request that was not created.
    () => unavailable<UpgradeRequestResult>("BILLING_SERVICE_UNCONFIGURED", "Upgrade requests are unavailable right now.", "AIVO-BILLING-503"));


// Per-learner Stripe checkout (Pro/Premium). Returns the Stripe Checkout URL
// the caller redirects to. The subscription item maps to the learner.
//
// F-34: billing-svc is the primary target, but in the self-contained topology
// BILLING_SVC_URL is unset, so the BFF proxy 503s. Rather than a silent no-op,
// we fall back to the BFF's own Stripe Checkout route (POST
// /api/billing/checkout/session) which creates a real Checkout Session from
// STRIPE_SECRET_KEY. That route fails LOUD when no payment provider is
// configured, so the parent never sees a fake success or a blank redirect.
export const startLearnerCheckout = async (
  tenantId: ID,
  args: {
    planId: "pro" | "premium";
    learnerId: ID;
    selectedSubjects?: string[];
    /**
     * REAL, caller-collected consent (trial terms + post-trial price). The
     * server rejects checkout without it — callers must render a consent
     * checkbox and pass the parent's actual choice, never a hardcoded true.
     */
    termsAccepted: boolean;
  },
): Promise<Result<{ checkoutUrl?: string }>> => {
  const body = {
    tenantId,
    planId: args.planId,
    learnerId: args.learnerId,
    selectedSubjects: args.selectedSubjects ?? [],
    termsAccepted: args.termsAccepted,
  };
  const viaBillingSvc = await viaServiceWrite<{ checkoutUrl?: string; sessionId?: string }, { checkoutUrl?: string }>(
    "billing", `/api/billing/checkout/session`,
    { method: "POST", body },
    (w) => ({ checkoutUrl: w.checkoutUrl }),
    // Local fixture fallback is never a real checkout; defer to the loud BFF route.
    () => localBffCheckout(body));

  // A configured billing-svc that returned a usable URL wins outright.
  if (viaBillingSvc.status === "success" && viaBillingSvc.data?.checkoutUrl) return viaBillingSvc;

  // billing-svc is unconfigured/unreachable → use the self-contained BFF route.
  const code = viaBillingSvc.status === "error" ? viaBillingSvc.error?.code : undefined;
  if (code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE") {
    return localBffCheckout(body);
  }
  return viaBillingSvc;
};

/** POST the BFF's own Stripe Checkout route and adapt it into Result<T>. */
async function localBffCheckout(body: {
  tenantId: ID;
  planId: "pro" | "premium";
  learnerId: ID;
  selectedSubjects: string[];
  termsAccepted: boolean;
}): Promise<Result<{ checkoutUrl?: string }>> {
  let res: Response;
  try {
    res = await fetch(apiUrl(`/api/billing/checkout/session`), {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify(body),
    });
  } catch {
    return unavailable<{ checkoutUrl?: string }>(
      "CHECKOUT_UNREACHABLE",
      "Could not reach the checkout service.",
      "AIVO-CHECKOUT-502",
    );
  }
  const payload = (await res.json().catch(() => null)) as
    | { status?: string; data?: { checkoutUrl?: string; sessionId?: string }; error?: { code?: string; message?: string; ref?: string } }
    | null;
  if (res.ok && payload?.status === "success" && payload.data?.checkoutUrl) {
    return { status: "success", data: { checkoutUrl: payload.data.checkoutUrl } };
  }
  // Fail LOUD: surface the BFF route's actionable error (no fake success).
  return {
    status: "error",
    error: {
      code: payload?.error?.code ?? "CHECKOUT_FAILED",
      message: payload?.error?.message ?? "Checkout could not be started.",
      ref: payload?.error?.ref ?? `AIVO-CHECKOUT-${res.status}`,
    },
  };
}

// ---------- Household multi-learner billing (graduated discount) ----------
// Server-authoritative surfaces for the per-learner household model: one
// individually attributable subscription per paid learner, positions ranked
// by original paid activation, and the graduated additional-learner
// discount. The client NEVER computes real positions or prices — it renders
// the served summary/preview and consents to signed previews. There is no
// local BFF fallback for these: without billing-svc the surfaces render an
// honest unavailable state, never fabricated economics.

export interface HouseholdDiscountTierWire {
  paidLearnerPositionFrom: number;
  paidLearnerPositionTo: number | null;
  percentageOff: number;
}

export interface HouseholdBillingCatalog {
  plans: {
    id: string;
    name: string;
    amountCents: number | null;
    annualAmountCents: number | null;
    selfServeCheckout: boolean;
    /**
     * P12: billing-svc has this plan's annual Stripe Price configured. False
     * when the field is absent (an older billing-svc), so the annual option
     * is never offered on a guess.
     */
    annualCheckoutAvailable: boolean;
  }[];
  policy: { version: string; tiers: HouseholdDiscountTierWire[] } | null;
}

/**
 * Plan list prices + the household discount ladder, served as configuration
 * (`householdDiscountPolicy`) so no client embeds the percentages. Estimator
 * use is PREVIEW ONLY.
 */
export const getHouseholdBillingCatalog = (): Promise<Result<HouseholdBillingCatalog>> =>
  viaService<
    {
      plans?: {
        id: string;
        name: string;
        amountCents?: number | null;
        annualAmountCents?: number | null;
        selfServeCheckout?: boolean;
        annualCheckoutAvailable?: boolean;
      }[];
      householdDiscountPolicy?: { version: string; tiers: HouseholdDiscountTierWire[] };
    },
    HouseholdBillingCatalog
  >(
    "billing", "/api/billing/plans",
    (w) => ({
      plans: (w.plans ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        amountCents: p.amountCents ?? null,
        annualAmountCents: p.annualAmountCents ?? null,
        selfServeCheckout: Boolean(p.selfServeCheckout),
        annualCheckoutAvailable: p.annualCheckoutAvailable === true,
      })),
      policy: w.householdDiscountPolicy
        ? { version: w.householdDiscountPolicy.version, tiers: w.householdDiscountPolicy.tiers ?? [] }
        : null,
    }),
    () => ok<HouseholdBillingCatalog>({ plans: [], policy: null }));

export interface HouseholdSummaryRow {
  learnerId: ID;
  learnerSubscriptionId: string;
  planId: string;
  planVersion: string;
  provider: string;
  /** "aivo:household" | "apple" | "google" | "sponsor:<source>". */
  providerOwnership: string;
  billingInterval: string;
  listAmountCents: number;
  paidLearnerPosition: number | null;
  discountPercent: number;
  discountAmountCents: number;
  netAmountCents: number;
  status: string;
  fundingSource: string;
  renewalDate: string | null;
  cancelAtPeriodEnd: boolean;
}

export interface HouseholdSummary {
  householdId: string;
  currency: string;
  status: string;
  discountPolicyVersion: string;
  /** fresh | provider_reconciling | held_pending_verification (E3/E5). */
  priceState: "fresh" | "provider_reconciling" | "held_pending_verification";
  /** Monthly recurring bucket (…/mo); annual charges are reported apart. */
  householdTotalCents: number;
  annualHouseholdTotalCents: number;
  /** E3: monthly savings held until the household is verified (else null). */
  heldMonthlySavingsCents: number | null;
  calculatedAt: string;
  subscriptions: HouseholdSummaryRow[];
}

/**
 * The caller's own household summary (server resolves — and lazily creates —
 * the parent's household billing account). One row per learner subscription
 * with the CURRENT server-calculated position/discount/net; `householdTotalCents`
 * is a server field, the client never sums rows for display truth.
 */
export const getHouseholdSummary = (): Promise<Result<HouseholdSummary>> =>
  viaService<HouseholdSummary, HouseholdSummary>(
    "billing", "/api/billing/households/mine/summary",
    (w) => w,
    () =>
      ok<HouseholdSummary>({
        householdId: "",
        currency: "USD",
        status: "active",
        discountPolicyVersion: "",
        priceState: "fresh",
        householdTotalCents: 0,
        annualHouseholdTotalCents: 0,
        heldMonthlySavingsCents: null,
        calculatedAt: "",
        subscriptions: [],
      }));

export interface LearnerPricePreview {
  previewId: string;
  checkoutAttemptId: string;
  learnerId: ID;
  planId: "pro" | "premium";
  billingInterval: "monthly" | "annual";
  currency: string;
  listAmountCents: number;
  paidLearnerPosition: number;
  discountPercent: number;
  discountAmountCents: number;
  netAmountCents: number;
  /** Household totals are per interval: unqualified = monthly (…/mo). */
  currentHouseholdTotalCents: number;
  currentHouseholdAnnualTotalCents: number;
  projectedHouseholdTotalCents: number;
  projectedHouseholdAnnualTotalCents: number;
  policyVersion: string;
  expiresAt: string;
  /** E3: "applied", or "held_pending_verification" (charged at list). */
  discountState: "applied" | "held_pending_verification";
  heldDiscountPercent: number | null;
  heldDiscountAmountCents: number | null;
  /**
   * RT-02: how a submitted campaign code was evaluated inside this signed
   * quote (null/absent when no code was sent). One offer per quote: the
   * recurring household discount wins when it exists; otherwise an eligible
   * campaign is a FIRST-CHARGE offer and renewals bill at `netAmountCents`.
   */
  campaignEvaluation?: CampaignEvaluation | null;
}

export interface CampaignEvaluation {
  code: string;
  eligible: boolean;
  /** Stable reason when the campaign is not selected (`campaign.<reason>` on checkout errors). */
  reason:
    | null
    | "not_found"
    | "not_a_price_campaign"
    | "inactive"
    | "not_active_yet"
    | "expired"
    | "exhausted"
    | "customer_restricted"
    | "household_discount_selected"
    | "household_pending_verification";
  selectedOffer: "household" | "campaign" | "none";
  discountPercent: number | null;
  firstChargeDiscountCents: number | null;
  firstChargeNetAmountCents: number | null;
  renewalNetAmountCents: number;
  explanation: string;
}

/**
 * Signed, expiring (24h) server price preview for adding ONE learner. The
 * returned `previewId` is the ONLY thing checkout accepts alongside explicit
 * consent — amounts, discounts, and positions are never client-supplied.
 */
export const getLearnerPricePreview = (
  learnerId: ID,
  args: {
    planId: "pro" | "premium";
    billingInterval: "monthly" | "annual";
    /** Display-only: same server numbers, nothing persisted or signed. */
    estimateOnly?: boolean;
    /** Campaign code the parent typed; the server decides eligibility and combination. */
    campaignCode?: string;
  },
): Promise<Result<LearnerPricePreview>> =>
  viaServiceWrite<LearnerPricePreview, LearnerPricePreview>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/price-preview`,
    { method: "POST", body: args },
    (w) => w,
    () => unavailable<LearnerPricePreview>("BILLING_SERVICE_UNCONFIGURED", "Household billing is unavailable right now. Please try again shortly.", "AIVO-HOUSEHOLD-503"));

/**
 * Consume a signed preview and start the provider checkout for exactly ONE
 * learner. `termsAccepted` must be the parent's REAL consent click on the
 * previewed price. Branch on `householdBillingErrorCode(result)`:
 * QUOTE_STALE / PREVIEW_CONSUMED (re-quote, fresh consent — E6),
 * DUPLICATE_SUBSCRIPTION (E1), PROVIDER_CANNOT_REPRESENT_DISCOUNT
 * (fail-closed managed path).
 */
export const startHouseholdLearnerCheckout = (
  learnerId: ID,
  args: { previewId: string; termsAccepted: boolean; successUrl?: string; cancelUrl?: string },
): Promise<Result<{ checkoutUrl?: string; sessionId?: string }>> =>
  viaServiceWrite<{ checkoutUrl?: string; sessionId?: string }, { checkoutUrl?: string; sessionId?: string }>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/checkout`,
    { method: "POST", body: args },
    (w) => ({ checkoutUrl: w.checkoutUrl, sessionId: w.sessionId }),
    () => unavailable<{ checkoutUrl?: string; sessionId?: string }>("BILLING_SERVICE_UNCONFIGURED", "Checkout is unavailable right now. Please try again shortly.", "AIVO-HOUSEHOLD-503"));

export interface LearnerCancellationPreview {
  learnerId: ID;
  learnerSubscriptionId: string;
  currentLearnerAmountCents: number;
  currentHouseholdTotalCents: number;
  currentHouseholdAnnualTotalCents: number;
  projectedHouseholdTotalCents: number;
  projectedHouseholdAnnualTotalCents: number;
  effectiveAt: string | null;
  policyVersion: string;
  projectedRemainingLearners: {
    learnerId: ID;
    fromPosition: number;
    toPosition: number;
    fromNetAmountCents: number;
    toNetAmountCents: number;
    deltaCents: number;
  }[];
}

/** Server cancellation impact preview — fetched BEFORE any cancel confirm. */
export const getLearnerCancellationPreview = (learnerId: ID): Promise<Result<LearnerCancellationPreview>> =>
  viaServiceWrite<LearnerCancellationPreview, LearnerCancellationPreview>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/cancellation-preview`,
    { method: "POST", body: {} },
    (w) => w,
    () => unavailable<LearnerCancellationPreview>("BILLING_SERVICE_UNCONFIGURED", "Household billing is unavailable right now. Please try again shortly.", "AIVO-HOUSEHOLD-503"));

/** Schedule the learner's subscription to end at period end (provider-confirmed). */
export const reviewLearnerDowngrade = (learnerId: ID) =>
  viaServiceWrite<{ portalUrl: string }, { portalUrl: string }>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/downgrade`,
    { method: "POST", body: {} }, (wire) => wire,
    () => unavailable("BILLING_SERVICE_UNCONFIGURED", "Billing is unavailable.", "AIVO-HOUSEHOLD-503"));

export const cancelHouseholdLearnerSubscription = (
  learnerId: ID,
): Promise<Result<{ status: string; cancelAtPeriodEnd: boolean; effectiveAt?: string | null }>> =>
  viaServiceWrite<
    { status: string; cancelAtPeriodEnd: boolean; effectiveAt?: string | null },
    { status: string; cancelAtPeriodEnd: boolean; effectiveAt?: string | null }
  >(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/cancel`,
    { method: "POST", body: {} },
    (w) => w,
    () => unavailable<{ status: string; cancelAtPeriodEnd: boolean; effectiveAt?: string | null }>("BILLING_SERVICE_UNCONFIGURED", "Household billing is unavailable right now. Please try again shortly.", "AIVO-HOUSEHOLD-503"));

/** Undo a scheduled cancel while the period is still live. */
export const restoreHouseholdLearnerSubscription = (
  learnerId: ID,
): Promise<Result<{ status: string; cancelAtPeriodEnd: boolean }>> =>
  viaServiceWrite<{ status: string; cancelAtPeriodEnd: boolean }, { status: string; cancelAtPeriodEnd: boolean }>(
    "billing", `/api/billing/learners/${encodeURIComponent(learnerId)}/restore`,
    { method: "POST", body: {} },
    (w) => w,
    () => unavailable<{ status: string; cancelAtPeriodEnd: boolean }>("BILLING_SERVICE_UNCONFIGURED", "Household billing is unavailable right now. Please try again shortly.", "AIVO-HOUSEHOLD-503"));


// ---------- AIVO Focus add-on (per-learner; server truth only) ----------

/**
 * The learner's Focus entitlement resolution + origin-routed manage info.
 * Guardian-scoped server read — this is what success screens re-read after
 * checkout (the redirect itself never claims activation).
 */
export const getFocusEntitlement = (learnerId: ID): Promise<Result<FocusEntitlementWire>> =>
  call<FocusEntitlementWire>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/entitlement`);

/**
 * Start a Stripe Checkout for the AIVO Focus add-on ($ from the canonical
 * catalog; no trial). `termsAccepted` must be the parent's REAL click — the
 * server rejects checkout without it. A live entitlement on another rail
 * fails with ADDON_ALREADY_ACTIVE ("managed on <origin>"); activation only
 * ever happens via the Stripe webhook → focus.addon.activated chain.
 */
export const startFocusAddonCheckout = async (
  tenantId: ID,
  args: { learnerId: ID; termsAccepted: boolean },
): Promise<Result<{ checkoutUrl?: string }>> => {
  const body = {
    tenantId,
    purchaseKind: "addon" as const,
    addOnId: "focus" as const,
    learnerId: args.learnerId,
    termsAccepted: args.termsAccepted,
  };
  const viaBillingSvc = await viaServiceWrite<{ checkoutUrl?: string; sessionId?: string }, { checkoutUrl?: string }>(
    "billing", `/api/billing/checkout/session`,
    { method: "POST", body },
    (w) => ({ checkoutUrl: w.checkoutUrl }),
    () => call<{ checkoutUrl?: string }>(`/api/billing/checkout/session`, { method: "POST", body: JSON.stringify(body) }));
  if (viaBillingSvc.status === "success" && viaBillingSvc.data?.checkoutUrl) return viaBillingSvc;
  const code = viaBillingSvc.status === "error" ? viaBillingSvc.error?.code : undefined;
  if (code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE") {
    return call<{ checkoutUrl?: string }>(`/api/billing/checkout/session`, { method: "POST", body: JSON.stringify(body) });
  }
  return viaBillingSvc;
};

// Parent Focus routes live under /api/parent/learners/:learnerId/focus/*;
// paths are spelled inline so the backend-parity auditor can resolve them.

/** The learner's LINKED Focus devices (guardian-scoped; counts only, no secrets). */
export const listFocusDevices = (learnerId: ID): Promise<Result<FocusDeviceWire[]>> =>
  call<FocusDeviceWire[]>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/devices`);

/**
 * Remove a learner-device link. The SERVER ends any active Focus session
 * safely first (doc 06) — the UI explains that, it never has to do it.
 */
export const removeFocusDevice = (learnerId: ID, deviceId: ID): Promise<Result<{ removed: boolean }>> =>
  call<{ removed: boolean }>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/devices/${encodeURIComponent(deviceId)}`, { method: "DELETE" });

/** The learner's parent Focus policy (safe defaults until first save). */
export const getFocusPolicy = (learnerId: ID): Promise<Result<FocusPolicyWire>> =>
  call<FocusPolicyWire>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/policy`);

/** Upsert the parent Focus policy — applies to the NEXT session, never a running one. */
export const updateFocusPolicy = (learnerId: ID, config: unknown): Promise<Result<FocusPolicyWire>> =>
  call<FocusPolicyWire>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/policy`, { method: "PUT", body: JSON.stringify({ config }) });

/** Pending + recent pairing codes/states for the learner (lazy expiry applied). */
export const listFocusPairings = (learnerId: ID): Promise<Result<FocusPairingWire[]>> =>
  call<FocusPairingWire[]>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/pairing`);

/** Mint a single-use 10-minute pairing code (the QR carries the same value). */
export const mintFocusPairingCode = (learnerId: ID): Promise<Result<FocusPairingMintWire>> =>
  call<FocusPairingMintWire>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/pairing`, { method: "POST", body: JSON.stringify({}) });

/**
 * Parent confirmation gate (board 1d: NOTHING links without it), plus
 * decline/revoke. A reassignment answers REASSIGN_CONFIRMATION_REQUIRED until
 * the parent explicitly re-confirms with confirmReassign: true.
 */
export const resolveFocusPairing = (
  learnerId: ID,
  pairingId: ID,
  action: "confirm" | "decline" | "revoke",
  confirmReassign?: boolean,
): Promise<Result<{ pairing?: FocusPairingWire; entitlementGranted?: boolean } | FocusPairingWire>> =>
  call<{ pairing?: FocusPairingWire; entitlementGranted?: boolean } | FocusPairingWire>(
    `/api/parent/learners/${encodeURIComponent(learnerId)}/focus/pairing/${encodeURIComponent(pairingId)}`,
    {
      method: "POST",
      body: JSON.stringify({ action, ...(confirmReassign !== undefined ? { confirmReassign } : {}) }),
    },
  );

/**
 * Request a remote release for the device's active session. The response is
 * only "requested" — "Released ✓" is TRUE only when a later read shows
 * platform_release_verified/completed (device-acknowledged, natively verified).
 */
export const requestFocusRelease = (learnerId: ID, deviceId: ID): Promise<Result<FocusReleaseWire>> =>
  call<FocusReleaseWire>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/devices/${encodeURIComponent(deviceId)}/release`, {
    method: "POST",
    body: JSON.stringify({}),
  });

/** The device's release commands, newest first (lazy timeout applied server-side). */
export const listFocusReleases = (learnerId: ID, deviceId: ID): Promise<Result<FocusReleaseWire[]>> =>
  call<FocusReleaseWire[]>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/devices/${encodeURIComponent(deviceId)}/release`);

/** Mint the signed offline-recovery token (single-use, 10-min TTL; shown once). */
export const issueFocusRecovery = (learnerId: ID, deviceId: ID): Promise<Result<FocusRecoveryWire>> =>
  call<FocusRecoveryWire>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/devices/${encodeURIComponent(deviceId)}/recovery`, {
    method: "POST",
    body: JSON.stringify({}),
  });

/** Active Focus sessions (per linked device) + recent history for the learner. */
export const listFocusSessions = (learnerId: ID): Promise<Result<FocusSessionsWire>> =>
  call<FocusSessionsWire>(`/api/parent/learners/${encodeURIComponent(learnerId)}/focus/sessions`);

/**
 * Learner-scoped lightweight read: the learner's active Focus session, if
 * any. The web lesson shell renders its Focus chip / navigation guard from
 * THIS server truth — never from local assumptions.
 */
export const getLearnerActiveFocusSession = (learnerId: ID): Promise<Result<LearnerFocusSessionWire>> =>
  call<LearnerFocusSessionWire>(`/api/learn/focus/session?learnerId=${encodeURIComponent(learnerId)}`);

/**
 * THIS browser's own Focus session lifecycle (audit F10). Learner-cookie
 * authenticated; a browser session's scope is always "tab" and never a
 * device claim. Start is idempotent by the browser-minted operationId.
 */
export const startBrowserFocusSession = (input: {
  learnerId: ID;
  operationId: string;
  browserContextId: string;
  sessionType: string;
  sessionRef: string;
}): Promise<Result<{ session: BrowserFocusSessionViewWire; replayed: boolean }>> =>
  call<{ session: BrowserFocusSessionViewWire; replayed: boolean }>(`/api/learn/focus/browser-session`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const reconcileBrowserFocusSession = (
  id: string,
  learnerId: ID,
): Promise<Result<{ session: BrowserFocusSessionViewWire }>> =>
  call<{ session: BrowserFocusSessionViewWire }>(
    `/api/learn/focus/browser-session/${encodeURIComponent(id)}/reconcile`,
    { method: "POST", body: JSON.stringify({ learnerId }) },
  );

export const settleBrowserFocusSession = (
  id: string,
  learnerId: ID,
  outcome: "released",
): Promise<Result<{ session: BrowserFocusSessionViewWire }>> =>
  call<{ session: BrowserFocusSessionViewWire }>(
    `/api/learn/focus/browser-session/${encodeURIComponent(id)}/terminal`,
    { method: "POST", body: JSON.stringify({ learnerId, outcome }) },
  );

export const requestBrowserFocusRelease = (
  id: string,
  learnerId: ID,
): Promise<Result<{ session: BrowserFocusSessionViewWire; notified: boolean; throttled: boolean }>> =>
  call<{ session: BrowserFocusSessionViewWire; notified: boolean; throttled: boolean }>(
    `/api/learn/focus/browser-session/${encodeURIComponent(id)}/release-request`,
    { method: "POST", body: JSON.stringify({ learnerId }) },
  );

export const listBrowserFocusSessions = (
  learnerId: ID,
): Promise<Result<{ active: BrowserFocusSessionViewWire[]; history: BrowserFocusSessionViewWire[] }>> =>
  call<{ active: BrowserFocusSessionViewWire[]; history: BrowserFocusSessionViewWire[] }>(
    `/api/parent/learners/${encodeURIComponent(learnerId)}/focus/browser-sessions`,
  );

export const releaseBrowserFocusSession = (
  learnerId: ID,
  id: string,
): Promise<Result<{ session: BrowserFocusSessionViewWire; replayed: boolean }>> =>
  call<{ session: BrowserFocusSessionViewWire; replayed: boolean }>(
    `/api/parent/learners/${encodeURIComponent(learnerId)}/focus/browser-sessions/${encodeURIComponent(id)}/release`,
    { method: "POST" },
  );

// ---------- coupons (pilot access + promotions) ----------
// billing-svc owns the coupon engine. Validation is a public endpoint (the BFF
// still routes it) and returns HTTP 200 with { valid:false, reason } for bad
// codes — only transport problems become Result errors. Redemption is
// authenticated + tenant-scoped; failures (exhausted / expired / email-bound /
// per-user cap) surface as structured 4xx bodies preserved on error.details so
// the card can show the precise reason, never a generic failure.

export interface CouponValidationInfo {
  valid: boolean;
  reason?: string;
  couponType?: "DISCOUNT" | "SUBSCRIPTION" | "PROVISIONING";
  discountPct?: number;
  grantsTier?: string | null;
  grantsPlan?: string | null;
  grantsSeatLimit?: number | null;
  grantsDurationDays?: number | null;
  description?: string | null;
  emailBound?: boolean;
  campaign?: string | null;
  expiresAt?: string | null;
}

export const validateCoupon = (code: string): Promise<Result<CouponValidationInfo>> =>
  viaServiceWrite<CouponValidationInfo, CouponValidationInfo>(
    "billing", "/api/billing/coupons/validate", { method: "POST", body: { code } },
    (w) => w,
    () => unavailable<CouponValidationInfo>(
      "BILLING_SERVICE_UNCONFIGURED", "Coupon validation is unavailable right now.", "AIVO-COUPON-503"));

export interface CouponRedemptionInfo {
  ok: boolean;
  alreadyRedeemed?: boolean;
  /** DISCOUNT codes are only RESERVED here; the price changes at checkout and counts once payment completes. */
  status?: "reserved";
  reservationId?: string;
  reservationExpiresAt?: string | null;
  alreadyReserved?: boolean;
  couponType?: string;
  discountPct?: number;
  grantsDurationDays?: number;
  grantsTier?: string;
  grantsPlan?: string;
  grantsSeatLimit?: number | null;
  expiresAt?: string | null;
  message?: string;
}

export const redeemCoupon = (tenantId: ID, code: string): Promise<Result<CouponRedemptionInfo>> =>
  viaServiceWrite<CouponRedemptionInfo, CouponRedemptionInfo>(
    "billing", "/api/billing/coupons/redeem", { method: "POST", body: { tenantId, code } },
    (w) => w,
    () => unavailable<CouponRedemptionInfo>(
      "BILLING_SERVICE_UNCONFIGURED", "Coupon redemption is unavailable right now.", "AIVO-COUPON-503"));

// ---------- notifications / live ----------
export const listNotifications = () =>
  viaService<NotificationsWire, Notification[]>("comms", "/api/comms/in-app-notifications", adaptNotifications, () => resolve<Notification[]>([], []));

// Flipped → comms-svc POST /api/comms/in-app-notifications/mark-read. Marks the
// caller's own unread notifications read (the service scopes every write to the
// authenticated parent — no cross-user mutation). Pass `ids` to clear specific
// rows or `{ all: true }` to clear the whole inbox; the unread dot persists as
// `read: true` on the next `listNotifications()` reload. Returns how many rows
// flipped so callers can decide whether to refresh.
export const markNotificationRead = (ids: ID[] | { all: true }) => {
  const body = Array.isArray(ids) ? { ids } : { all: true as const };
  return viaServiceWrite<{ status?: string; updated?: number } | null, { updated: number }>(
    "comms",
    "/api/comms/in-app-notifications/mark-read",
    { method: "POST", body },
    (w) => ({ updated: w?.updated ?? 0 }),
    // Callers roll back their local "read" state on error; an echoed count here
    // would leave the dot cleared while the server still has the row unread.
    () => unavailable<{ updated: number }>("COMMS_SERVICE_UNCONFIGURED", "Notifications are unavailable right now.", "AIVO-COMMS-503"),
  );
};

export interface NotificationChannelPreferences {
  enabled?: boolean;
  digest?: string;
  marketing?: boolean;
  sessionReminders?: boolean;
  progressUpdates?: boolean;
  maxPerDay?: number;
  minIntervalMinutes?: number;
}

export interface NotificationPreferences {
  email?: NotificationChannelPreferences;
  push?: NotificationChannelPreferences;
  sms?: NotificationChannelPreferences & { available?: boolean };
  quietHours?: { enabled: boolean; start?: string; end?: string; timezone?: string };
  [category: string]: unknown;
}

export const getNotificationPreferences = (userId: ID) =>
  viaService<NotificationPreferences, NotificationPreferences>(
    "comms", `/api/comms/preferences/${encodeURIComponent(userId)}`,
    (w) => w,
    () => unavailable<NotificationPreferences>("COMMS_SERVICE_UNCONFIGURED", "Notification preferences are unavailable.", "AIVO-COMMS-503"));

export const updateNotificationPreferences = (userId: ID, preferences: NotificationPreferences) =>
  viaServiceWrite<{ status: string; preferences?: NotificationPreferences }, { updated: true }>(
    "comms", `/api/comms/preferences/${encodeURIComponent(userId)}`,
    { method: "PUT", body: preferences },
    () => ({ updated: true }),
    () => unavailable<{ updated: true }>("COMMS_SERVICE_UNCONFIGURED", "Notification preferences are unavailable.", "AIVO-COMMS-503"));
// Flipped → family-svc (learner activity from milestones).
export const getActivityFeed = (id: ID, _cursor?: string) =>
  degradeSetupToEmpty(viaService<ActivityEvent[], ActivityEvent[]>("family", `/api/family/learners/${encodeURIComponent(id)}/activity`, (w) => w, () => resolve<ActivityEvent[]>([], [])), () => []);
// PHASE-3: replace getActivityFeed polling with SSE/WebSocket subscription.

// ---------- teacher (Step 9) ----------
// The signed-in teacher is resolved server-side from the session (httpOnly cookie on web,
// Bearer token on native) at the BFF / route layer — family-svc scopes the roster, KPIs and
// reports to that teacher's ACCEPTED learner_teachers links. The frontend therefore passes NO
// teacher id (an earlier `_tid` arg was vestigial and is removed; do not reintroduce it).
// Flipped → family-svc teacher composite (learnerTeachers + mastery + IEP).
export const getTeacherKpis = () =>
  viaService<Kpi[], Kpi[]>("family", "/api/family/teacher/kpis", (w) => w, () => ok<Kpi[]>([]));
export const listStudentsForTeacher = () =>
  viaService<RosterStudent[], RosterStudent[]>("family", "/api/family/teacher/students", (w) => w, () => resolve<RosterStudent[]>([], []));
// Flipped → family-svc teacher report composites (from the roster).
/**
 * Learners on the teacher's roster that need attention — the count behind the
 * nav badge. The service applies the same `flag` rule the roster returns
 * ("never started" / "below 40% mastery"), so the number is its assertion, not
 * a client's reading of the list.
 *
 * Unavailable rather than 0 when the service is down: a badge that renders 0
 * from a failed read states "nothing needs you", which is not what a failure
 * means.
 */
export const getTeacherAttentionCount = () =>
  viaService<{ count: number }, { count: number }>(
    "family", "/api/family/teacher/attention-count", (w) => ({ count: Number(w?.count ?? 0) }),
    () => unavailable<{ count: number }>("FAMILY_SERVICE_UNAVAILABLE", "The attention count is unavailable right now.", "AIVO-FAMILY-503"));

/**
 * Completed therapy sessions still missing their note. "Due" is a stored fact
 * — the session date has passed and the notes column is empty — not an
 * inferred deadline. Unavailable rather than 0 on failure, for the same reason
 * as above.
 */
export const getTherapistNotesDueCount = () =>
  viaService<{ count: number }, { count: number }>(
    "family", "/api/family/therapist/notes-due-count", (w) => ({ count: Number(w?.count ?? 0) }),
    () => unavailable<{ count: number }>("FAMILY_SERVICE_UNAVAILABLE", "The notes-due count is unavailable right now.", "AIVO-FAMILY-503"));

export const getTeacherReportKpis = () =>
  viaService<Kpi[], Kpi[]>("family", "/api/family/teacher/report-kpis", (w) => w, () => ok<Kpi[]>([]));
export const listTeacherReports = () =>
  viaService<Report[], Report[]>("family", "/api/family/teacher/reports", (w) => w, () => resolve<Report[]>([], []));
// Flipped → family-svc syllabus upload (real S3/Hetzner when configured, local dir in dev).
// family-svc persists a syllabus_uploads row and runs a deterministic subject-alignment
// pass at upload time (keyword scan against the tutor registry — see
// services/family-svc/src/lib/syllabus-alignment.ts, which mirrors lib/tutors.ts), so the
// response reports the REAL outcome: "aligned" (tutor subjects matched) or "stored".
export interface SyllabusAlignmentEntry {
  subject: string;
  /** Tutor slug from lib/tutors.ts (e.g. "nova"). */
  tutorId: string;
  tutorName: string;
  confidence: number;
  matchedTerms: string[];
}
export interface SyllabusUpload {
  id: string;
  filename: string;
  contentType: string;
  bytes: number;
  uploadedAt: string;
  status: "aligned" | "stored";
  alignment: SyllabusAlignmentEntry[];
}
export interface SyllabusUploadList {
  uploads: SyllabusUpload[];
  /** Deduped union of matched subjects across the teacher's uploads (recency order). */
  alignedSubjects: string[];
}
export const listSyllabusUploads = () =>
  viaService<SyllabusUploadList, SyllabusUploadList>(
    "family",
    "/api/family/teacher/syllabus",
    (w) => ({ uploads: w?.uploads ?? [], alignedSubjects: w?.alignedSubjects ?? [] }),
    () => ok<SyllabusUploadList>({ uploads: [], alignedSubjects: [] }),
  );
// Track 1 (district): a teacher invites the parent/guardian of one of their enrolled learners.
// Wires the real, rate-limited, audited POST /api/family/collaboration/invite-parent — the teacher
// is resolved from the session; family-svc verifies the teacher is linked to `learnerId` and emails
// the parent an accept link via comms-svc. (Replaces the old GUARDIAN_INVITE_NOT_WIRED stub.)
export const inviteParent = (input: { learnerId: string; parentEmail: string; notes?: string }) =>
  viaServiceWrite<{
    invite?: { id?: string; learnerId?: string; parentEmail?: string };
    emailDelivery?: { status?: string };
  }, { sent: boolean; emailDelivery?: string }>(
    "family",
    "/api/family/collaboration/invite-parent",
    { method: "POST", body: { learnerId: input.learnerId, parentEmail: input.parentEmail, notes: input.notes } },
    (w) => ({
      sent: Boolean(w?.invite?.id) && w?.invite?.learnerId === input.learnerId &&
        w?.invite?.parentEmail === input.parentEmail.trim().toLowerCase(),
      emailDelivery: w?.emailDelivery?.status,
    }),
    () => unavailable<{ sent: boolean; emailDelivery?: string }>("FAMILY_SERVICE_UNAVAILABLE", "Parent invites are unavailable right now.", "AIVO-FAMILY-503"),
  );

// Unified roster — district classroom enrollments + parent-invited learners, merged and
// deduplicated by family-svc (source: classroom | parent_invite | both). This is the view
// where the two onboarding tracks converge.
export const listTeacherRoster = () =>
  viaService<TeacherRosterEntry[], TeacherRosterEntry[]>(
    "family",
    "/api/teacher/roster",
    (w) => w ?? [],
    () => ok<TeacherRosterEntry[]>([]),
  );
// Track 1 (district): a teacher adds a NEW student to their class and invites the parent in
// one action → family-svc creates the learner (with a pending parent from parentEmail),
// enrolls it in the teacher's classroom, and emails the parent. The learner then appears on
// listTeacherRoster() with source "classroom".
export const enrollLearner = (input: { learnerName: string; gradeLevel?: string; parentEmail: string }) =>
  viaServiceWrite<
    { learner: { id: string; name: string }; invite: { id: string; parentEmail: string } },
    { learner: { id: string; name: string }; invite: { id: string; parentEmail: string } }
  >(
    "family",
    "/api/teacher/enroll",
    { method: "POST", body: input },
    (w) => w,
    () => unavailable<{ learner: { id: string; name: string }; invite: { id: string; parentEmail: string } }>(
      "FAMILY_SERVICE_UNAVAILABLE", "Roster enrollment is unavailable right now.", "AIVO-FAMILY-503"),
  );
// ---------- teacher quizzes + auto-grading ----------
export const createQuiz = (input: { title: string; subject?: string; description?: string }) =>
  viaServiceWrite<{ quiz: TeacherQuiz }, TeacherQuiz>("family", "/api/family/teacher/quizzes", { method: "POST", body: input }, (w) => w.quiz,
    () => unavailable<TeacherQuiz>("FAMILY_SERVICE_UNAVAILABLE", "Quiz authoring is unavailable right now.", "AIVO-FAMILY-503"));
export const listQuizzes = () =>
  viaService<{ quizzes: TeacherQuiz[] }, TeacherQuiz[]>("family", "/api/family/teacher/quizzes", (w) => w?.quizzes ?? [], () => ok<TeacherQuiz[]>([]));
export const getQuiz = (id: ID) =>
  viaService<{ quiz: TeacherQuiz; questions: QuizQuestion[] }, { quiz: TeacherQuiz; questions: QuizQuestion[] }>("family", `/api/family/teacher/quizzes/${encodeURIComponent(id)}`, (w) => w, () => ok({ quiz: { id, title: "", status: "draft" as const }, questions: [] as QuizQuestion[] }));
// Optimistic concurrency: `opts.ifMatch` (a row's updatedAt ISO — the version
// token from the record/impact read) rides the If-Match request header via
// viaServiceWrite's additive headers. A stale token surfaces as code
// VERSION_CONFLICT with details.serverRecord/serverUpdatedAt (412 mapping in
// wire/transport.ts); absent = legacy unconditional write.
const ifMatchHeaders = (opts?: { ifMatch?: string }): Record<string, string> | undefined =>
  opts?.ifMatch ? { "if-match": opts.ifMatch } : undefined;
export const updateQuiz = (id: ID, patch: { title?: string; subject?: string; description?: string; status?: string }, opts?: { ifMatch?: string }) =>
  viaServiceWrite<{ quiz: TeacherQuiz }, TeacherQuiz>("family", `/api/family/teacher/quizzes/${encodeURIComponent(id)}`, { method: "PATCH", body: patch, headers: ifMatchHeaders(opts) }, (w) => w.quiz,
    () => unavailable<TeacherQuiz>("FAMILY_SERVICE_UNAVAILABLE", "Quiz authoring is unavailable right now.", "AIVO-FAMILY-503"));
export const deleteQuiz = (id: ID, opts?: { ifMatch?: string }) =>
  viaServiceWrite<unknown, { deleted: true }>("family", `/api/family/teacher/quizzes/${encodeURIComponent(id)}`, { method: "DELETE", headers: ifMatchHeaders(opts) }, () => ({ deleted: true }),
    () => unavailable<{ deleted: true }>("FAMILY_SERVICE_UNAVAILABLE", "Quiz authoring is unavailable right now.", "AIVO-FAMILY-503"));
// Pre-delete impact read (F1). The delete gate renders ONLY this payload —
// with the service down there is no truthful gate, so the fixture fallback is
// a typed error, never invented counts.
export const getQuizImpact = (id: ID) =>
  viaService<QuizImpact, QuizImpact>("family", `/api/family/teacher/quizzes/${encodeURIComponent(id)}/impact`, (w) => w,
    () => unavailable<QuizImpact>("FAMILY_SERVICE_UNAVAILABLE", "Deletion impact can’t be checked right now.", "AIVO-FAMILY-503"));
export const addQuizQuestion = (quizId: ID, q: { type: string; prompt: string; options?: string[]; correctAnswer: string; points?: number }) =>
  viaServiceWrite<{ question: QuizQuestion }, QuizQuestion>("family", `/api/family/teacher/quizzes/${encodeURIComponent(quizId)}/questions`, { method: "POST", body: q }, (w) => w.question,
    () => unavailable<QuizQuestion>("FAMILY_SERVICE_UNAVAILABLE", "Quiz authoring is unavailable right now.", "AIVO-FAMILY-503"));
export const deleteQuizQuestion = (quizId: ID, id: ID) =>
  viaServiceWrite<unknown, { deleted: true }>("family", `/api/family/teacher/quizzes/${encodeURIComponent(quizId)}/questions/${encodeURIComponent(id)}`, { method: "DELETE" }, () => ({ deleted: true }),
    () => unavailable<{ deleted: true }>("FAMILY_SERVICE_UNAVAILABLE", "Quiz authoring is unavailable right now.", "AIVO-FAMILY-503"));
export const getQuizResults = (id: ID) =>
  viaService<{ submissions: QuizResultRow[] }, QuizResultRow[]>("family", `/api/family/teacher/quizzes/${encodeURIComponent(id)}/results`, (w) => w?.submissions ?? [], () => ok<QuizResultRow[]>([]));
// learner-facing
// Session-scoped list (mirrors teacher listQuizzes): family-svc derives the
// learner from the LEARNER token, so no learnerId param and no setup-degrade
// wrapper — an unlinked/brand-new learner truthfully gets an empty list from
// the service itself.
export const listQuizzesForLearner = () =>
  viaService<{ quizzes: LearnerQuizListItem[] }, LearnerQuizListItem[]>("family", "/api/family/learner/quizzes", (w) => w?.quizzes ?? [], () => resolve<LearnerQuizListItem[]>([], []));
export const getQuizForTaking = (id: ID) =>
  viaService<QuizForTaking, QuizForTaking>("family", `/api/family/quizzes/${encodeURIComponent(id)}`, (w) => w, () => ok<QuizForTaking>({ quiz: { id, title: "" }, questions: [] }));
export const submitQuiz = (id: ID, input: { learnerId?: ID; answers: { questionId: ID; response: string | null }[] }, opts: { idempotencyKey?: string } = {}) =>
  viaServiceWrite<QuizSubmissionResult, QuizSubmissionResult>("family", `/api/family/quizzes/${encodeURIComponent(id)}/submit`, {
    method: "POST", body: input,
    ...(opts.idempotencyKey ? { headers: { "Idempotency-Key": opts.idempotencyKey } } : {}),
  }, (w) => w,
    // Learner-facing: never render a fabricated 0-score for a submission that never landed.
    () => unavailable<QuizSubmissionResult>("FAMILY_SERVICE_UNAVAILABLE", "Quiz submission is unavailable right now.", "AIVO-FAMILY-503"));

// ---------- points/letter-grade gradebook (assignments) ----------
export const listGradeCategories = () =>
  viaService<{ categories: GradeCategory[] }, GradeCategory[]>("family", "/api/family/teacher/grade-categories", (w) => w?.categories ?? [], () => ok<GradeCategory[]>([]));
export const createGradeCategory = (input: { name: string; weight: number }) =>
  viaServiceWrite<{ category: GradeCategory }, GradeCategory>("family", "/api/family/teacher/grade-categories", { method: "POST", body: input }, (w) => w.category,
    () => unavailable<GradeCategory>("FAMILY_SERVICE_UNAVAILABLE", "The gradebook is unavailable right now.", "AIVO-FAMILY-503"));
export const updateGradeCategory = (id: ID, patch: { name?: string; weight?: number; sortOrder?: number }, opts?: { ifMatch?: string }) =>
  viaServiceWrite<{ category: GradeCategory }, GradeCategory>("family", `/api/family/teacher/grade-categories/${encodeURIComponent(id)}`, { method: "PATCH", body: patch, headers: ifMatchHeaders(opts) }, (w) => w.category,
    () => unavailable<GradeCategory>("FAMILY_SERVICE_UNAVAILABLE", "The gradebook is unavailable right now.", "AIVO-FAMILY-503"));
// Weight policy read (F2): drives the WeightTotalBar branch (relative vs
// percent_100). Honest fallback — with the service down the panel shows its
// error state instead of assuming a policy.
export const getGradePolicy = () =>
  viaService<GradePolicy, GradePolicy>("family", "/api/family/teacher/grade-policy", (w) => w,
    () => unavailable<GradePolicy>("FAMILY_SERVICE_UNAVAILABLE", "The gradebook is unavailable right now.", "AIVO-FAMILY-503"));
export const deleteGradeCategory = (id: ID) =>
  viaServiceWrite<unknown, { deleted: true }>("family", `/api/family/teacher/grade-categories/${encodeURIComponent(id)}`, { method: "DELETE" }, () => ({ deleted: true }),
    () => unavailable<{ deleted: true }>("FAMILY_SERVICE_UNAVAILABLE", "The gradebook is unavailable right now.", "AIVO-FAMILY-503"));
export const listGradeAssignments = () =>
  viaService<{ assignments: GradeAssignment[] }, GradeAssignment[]>("family", "/api/family/teacher/grade-assignments", (w) => w?.assignments ?? [], () => ok<GradeAssignment[]>([]));
export const createGradeAssignment = (input: { title: string; categoryId?: ID | null; maxPoints?: number; dueDate?: string | null }) =>
  viaServiceWrite<{ assignment: GradeAssignment }, GradeAssignment>("family", "/api/family/teacher/grade-assignments", { method: "POST", body: input }, (w) => w.assignment,
    () => unavailable<GradeAssignment>("FAMILY_SERVICE_UNAVAILABLE", "The gradebook is unavailable right now.", "AIVO-FAMILY-503"));
export const updateGradeAssignment = (id: ID, patch: { title?: string; categoryId?: ID | null; maxPoints?: number; dueDate?: string | null; status?: "published" | "closed" }, opts?: { ifMatch?: string }) =>
  viaServiceWrite<{ assignment: GradeAssignment }, GradeAssignment>("family", `/api/family/teacher/grade-assignments/${encodeURIComponent(id)}`, { method: "PATCH", body: patch, headers: ifMatchHeaders(opts) }, (w) => w.assignment,
    () => unavailable<GradeAssignment>("FAMILY_SERVICE_UNAVAILABLE", "The gradebook is unavailable right now.", "AIVO-FAMILY-503"));
export const deleteGradeAssignment = (id: ID) =>
  viaServiceWrite<unknown, { deleted: true }>("family", `/api/family/teacher/grade-assignments/${encodeURIComponent(id)}`, { method: "DELETE" }, () => ({ deleted: true }),
    () => unavailable<{ deleted: true }>("FAMILY_SERVICE_UNAVAILABLE", "The gradebook is unavailable right now.", "AIVO-FAMILY-503"));
export const getAssignmentScores = (id: ID) =>
  viaService<{ assignment: { id: ID; title: string; maxPoints: number; scoreVersion?: string }; scores: GradeScoreRow[] }, { assignment: { id: ID; title: string; maxPoints: number; scoreVersion?: string }; scores: GradeScoreRow[] }>(
    "family", `/api/family/teacher/grade-assignments/${encodeURIComponent(id)}/scores`, (w) => w, () => ok({ assignment: { id, title: "", maxPoints: 100 }, scores: [] as GradeScoreRow[] }));
export const saveAssignmentScores = (id: ID, scores: { learnerId: ID; pointsEarned: number | null; notes?: string | null }[], opts?: { ifMatch?: string }) =>
  viaServiceWrite<{ saved: number }, { saved: number }>("family", `/api/family/teacher/grade-assignments/${encodeURIComponent(id)}/scores`, { method: "PUT", body: { scores }, headers: ifMatchHeaders(opts) }, (w) => w,
    // A teacher must never see "saved" for scores that never landed in the gradebook.
    () => unavailable<{ saved: number }>("FAMILY_SERVICE_UNAVAILABLE", "The gradebook is unavailable right now.", "AIVO-FAMILY-503"));
export const getPointsGradebook = () =>
  viaService<PointsGradebook, PointsGradebook>("family", "/api/family/teacher/grades", (w) => w, () => ok<PointsGradebook>({ categories: [], learners: [] }));

// ---------- learner-scoped gradebook (guardian view — ADR 0021 / P-16) ----------
// ONE read model shared by web and mobile: the learner's REAL teacher-graded
// assignment rows (grade_categories/grade_assignments/grade_scores), never the
// lesson-run history that used to stand in for grades.
export interface ParentGradebookRow {
  assignmentId: ID;
  title: string;
  categoryId: ID | null;
  categoryName: string;
  maxPoints: number;
  dueDate: string | null;
  pointsEarned: number | null;
  pct: number | null;
  letterGrade: string | null;
  gradedAt: string | null;
  teacherNotes: string | null;
  /** Server-derived from persisted truth only — no excused/late claims exist in the schema. */
  status: "graded" | "not_graded" | "missing" | "assigned";
}
export interface ParentGradebookCategorySummary {
  categoryId: ID | null;
  name: string;
  weight: number;
  avgPct: number;
  gradedCount: number;
  assignmentCount: number;
}
export interface ParentGradebook {
  learnerId: ID;
  categories: { id: ID; name: string; weight: number }[];
  rows: ParentGradebookRow[];
  summary: { weightedPct: number | null; letterGrade: string | null; byCategory: ParentGradebookCategorySummary[] };
}
export const getParentGradebook = (learnerId: ID) =>
  viaService<ParentGradebook, ParentGradebook>(
    "family", `/api/family/learners/${encodeURIComponent(learnerId)}/gradebook`, (w) => w,
    () => ok<ParentGradebook>({ learnerId, categories: [], rows: [], summary: { weightedPct: null, letterGrade: null, byCategory: [] } }));

// Mastery gradebook across the roster (per-learner skill mastery pivoted by subject).
export const getTeacherGradebook = () =>
  viaService<TeacherGradebook, TeacherGradebook>(
    "family",
    "/api/family/teacher/gradebook",
    (w) => w,
    () => ok<TeacherGradebook>({ subjects: [], learners: [] }),
  );
// Real report content for one learner (overall mastery + per-goal IEP progress) — the teacher
// reports page renders this into a downloadable PDF instead of synthesising title/date strings.
export const getTeacherReportData = (learnerId: ID) =>
  viaService<TeacherReportData, TeacherReportData>(
    "family",
    `/api/family/teacher/reports/${encodeURIComponent(learnerId)}/data`,
    (w) => w,
    // Never synthesise a plausible-but-false report ("Student", 0% mastery, no
    // IEP, a fresh timestamp): an unavailable family-svc surfaces a typed
    // unavailable state so the teacher sees an honest error, not fake data
    // (RS-P1-03). The report page already fails closed on a non-success result.
    () => unavailable<TeacherReportData>("REPORT_DATA_UNAVAILABLE", "This learner's report data is temporarily unavailable.", "AIVO-FAMILY-503"),
  );
// Derived teacher calendar (IEP reviews + invite expiries + recent lessons across the roster).
export const listTeacherCalendar = () =>
  viaService<{ events: TeacherCalendarEvent[] }, TeacherCalendarEvent[]>(
    "family",
    "/api/family/teacher/calendar",
    (w) => w?.events ?? [],
    () => ok<TeacherCalendarEvent[]>([]),
  );
// Track 2 entry point: invites addressed to the signed-in user's email (by family-svc).
export const listPendingInvites = () =>
  viaService<{ invites: PendingInvite[] }, PendingInvite[]>(
    "family",
    "/api/family/collaboration/pending-invites",
    (w) => w?.invites ?? [],
    () => ok<PendingInvite[]>([]),
  );
// Accept a pending invite for the signed-in user's verified email. With a
// `token` (from the emailed deep link) family-svc accepts ONLY that invite;
// a `scope` (from an in-app pending-invites list) accepts only the invite
// for that (role, learner). Callers should always pass one of the two — an
// unscoped call claims every still-valid pending invite for the address.
/**
 * An invitation the signed-in account could not accept because it does not
 * hold the role the invitation is for. The invitation stays pending; the
 * right account can still accept it with the same link.
 */
export interface InviteNotAccepted {
  role: string;
  learnerId: string;
  reason: "account_role_mismatch";
  requiredAccountRole: string;
}
export interface AcceptInviteResult {
  accepted: { role: string; learnerId: string }[];
  notAccepted?: InviteNotAccepted[];
}
export const acceptInvite = (token?: string, scope?: { role?: string; learnerId?: string }) =>
  viaServiceWrite<AcceptInviteResult, AcceptInviteResult>(
    "family",
    "/api/family/collaboration/accept-invite",
    { method: "POST", body: { ...(token ? { token } : {}), ...(scope ?? {}) } },
    (w) => w ?? { accepted: [] },
    // An empty accepted[] here would read as "no pending invites" — a lie when
    // the service is simply unreachable. Fail honestly instead.
    () => unavailable<AcceptInviteResult>("FAMILY_SERVICE_UNAVAILABLE", "Invitation responses are unavailable right now.", "AIVO-FAMILY-503"),
  );
// Decline pending invite(s) — token- or (role, learner)-scoped when provided.
export const declineInvite = (token?: string, scope?: { role?: string; learnerId?: string }) =>
  viaServiceWrite<{ declined: { role: string; learnerId: string }[] }, { declined: { role: string; learnerId: string }[] }>(
    "family",
    "/api/family/collaboration/decline-invite",
    { method: "POST", body: { ...(token ? { token } : {}), ...(scope ?? {}) } },
    (w) => w ?? { declined: [] },
    () => unavailable<{ declined: { role: string; learnerId: string }[] }>("FAMILY_SERVICE_UNAVAILABLE", "Invitation responses are unavailable right now.", "AIVO-FAMILY-503"),
  );

// ---------- therapist (Step 9) ----------
// Flipped → family-svc therapist composite (learnerTherapists + mastery + IEP).
export const getTherapistKpis = (_tid?: ID) =>
  viaService<Kpi[], Kpi[]>("family", "/api/family/therapist/kpis", (w) => w, () => ok<Kpi[]>([]));
export const listTodaySessions = (_tid?: ID) =>
  viaService<RosterStudent[], RosterStudent[]>("family", "/api/family/therapist/today", (w) => w, () => resolve<RosterStudent[]>([], []));
export const listCaseload = (_tid?: ID) =>
  viaService<RosterStudent[], RosterStudent[]>("family", "/api/family/therapist/caseload", (w) => w, () => resolve<RosterStudent[]>([], []));
// Flipped → family-svc therapist composites (therapy_goals / therapy_sessions / caseload reports).
export const listTherapyGoals = (clientId: ID) =>
  viaService<IEPGoal[], IEPGoal[]>("family", `/api/family/therapist/goals/${encodeURIComponent(clientId)}`, (w) => w, () => resolve<IEPGoal[]>([], []));
export const listTherapySessions = (_tid?: ID) =>
  viaService<Session[], Session[]>("family", "/api/family/therapist/sessions", (w) => w, () => resolve<Session[]>([], []));
export const listTherapistReports = (_tid?: ID) =>
  viaService<Report[], Report[]>("family", "/api/family/therapist/reports", (w) => w, () => resolve<Report[]>([], []));
// ── Role task feed (GL-F08) ─────────────────────────────────────────────────
// The teacher, therapist and caregiver home resolvers used to receive FIXED
// false/zero inputs because nothing produced the tasks behind them, so those
// rungs were unreachable AND a home that could not read its tasks looked
// identical to one with no tasks. This feed carries the real tasks plus a
// per-kind `coverage` verdict, so "no work" and "could not tell" are
// distinguishable. See @aivo/role-tasks for the contract.
export type {
  RoleTask,
  RoleTaskAction,
  RoleTaskCoverage,
  RoleTaskFeed,
  RoleTaskKind,
  RoleTaskRole,
} from "@aivo/role-tasks";

export interface RoleTaskQuery {
  learnerId?: string;
  kind?: import("@aivo/role-tasks").RoleTaskKind;
  limit?: number;
  cursor?: string;
}

/** Native and web share the same current-authorization, per-kind continuation. */
export const getRoleTasks = (role: RoleTaskRoleWire, query: RoleTaskQuery = {}) => {
  const params = new URLSearchParams({ role });
  if (query.learnerId) params.set("learnerId", query.learnerId);
  if (query.kind) params.set("kind", query.kind);
  if (query.limit !== undefined) params.set("limit", String(query.limit));
  if (query.cursor) params.set("cursor", query.cursor);
  return viaService<RoleTaskFeedWire, RoleTaskFeedWire>(
    "family",
    `/api/family/tasks?${params.toString()}`,
    (w) => w,
    // A degraded read resolves to a feed whose every kind is UNAVAILABLE —
    // never an empty `available` feed, which would render "all caught up"
    // over a failure.
    () => {
      const degraded = unreadableRoleTaskFeed(role, "the task feed could not be read");
      return resolve<RoleTaskFeedWire>(degraded, degraded);
    },
  );
};

/**
 * Complete a durable task request (R19: role_task_requests) as its
 * recipient — the write that clears an `observation_requested` /
 * `iep_input_requested` card from the feed authoritatively. B12: completion
 * REFERENCES the real contribution it delivered (`evidence`): the server
 * verifies an observation authored by this recipient for the right child
 * since the request (or an IEP contribution for the child) — a bare status
 * flip cannot succeed. Idempotent server-side: completing an
 * already-completed request resolves `deduped: true` instead of erroring,
 * so a double-tap or retried submit cannot fail the flow it finishes, and
 * a retry after a saved response re-attempts ONLY the completion step.
 */
/**
 * The viewer's durable task requests. `received` (default) carries only the
 * requests whose receiving relationship the viewer CURRENTLY holds — a
 * revoked recipient's list simply no longer includes the request (B12), so
 * a feed deep-link renders the safe not-available state instead of the
 * private note.
 */
export interface TaskRequestRecord {
  supportsObservationReplay?: boolean;
  completionEvidenceKind?: string | null;
  completionEvidenceId?: ID | null;
  id: ID;
  kind: "observation_requested" | "iep_input_requested";
  learnerId: ID;
  requesterUserId: ID;
  note: string | null;
  dueAt: string | null;
  status: "REQUESTED" | "COMPLETED" | "WITHDRAWN" | "EXPIRED";
  createdAt: string;
}
export const listTaskRequests = (box: "received" | "sent" = "received") =>
  viaService<{ requests?: TaskRequestRecord[] }, TaskRequestRecord[]>(
    "family",
    `/api/family/task-requests${box === "sent" ? "?box=sent" : ""}`,
    (w) => (Array.isArray(w?.requests) ? w!.requests : []),
    () => unavailable<TaskRequestRecord[]>("FAMILY_SERVICE_UNAVAILABLE", "Task requests are unavailable right now.", "AIVO-FAMILY-503"),
  );

export const completeTaskRequest = (
  requestId: ID,
  evidence: { kind: "observation" | "iep_goal"; id: ID },
) =>
  strictAccessResult(viaServiceWrite<{ request?: TaskRequestRecord; deduped?: boolean }, { completed: true; deduped: boolean }>(
    "family",
    `/api/family/task-requests/${encodeURIComponent(requestId)}/complete`,
    { method: "POST", body: { evidence } },
    (w) => {
      const row = w?.request;
      if (row?.id !== requestId || row.status !== "COMPLETED" || row.completionEvidenceKind !== evidence.kind ||
          row.completionEvidenceId !== evidence.id ||
          (evidence.kind === "observation" && row.kind !== "observation_requested")) {
        throw new Error("Unconfirmed task completion");
      }
      return { completed: true as const, deduped: w.deduped === true };
    },
    () => unavailable<{ completed: true; deduped: boolean }>("FAMILY_SERVICE_UNAVAILABLE", "Task updates are unavailable right now.", "AIVO-FAMILY-503"),
  ));

// ── Canonical therapy session notes (GL-F06) ────────────────────────────────
// ONE write path, replacing four: the web Notes page posted a COLLABORATION
// INSIGHT, mobile posted a CAREGIVER OBSERVATION, and a fourth route wrote to
// a table in the web BFF's own separate database — none carried a sessionId,
// so none could clear the notes-due badge, and a note written on one client
// never appeared on the other.
export type SessionNoteState = "draft" | "final" | "amended";
export type SessionNoteVisibility = "care_team" | "parent_visible";

export interface SessionNote {
  id: string;
  sessionId: string;
  learnerId: string;
  authorUserId: string;
  authorLinkId: string | null;
  state: SessionNoteState;
  visibility: SessionNoteVisibility;
  body: string;
  structured: Record<string, unknown>;
  version: number;
  supersedesId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveSessionNoteResponse {
  note: SessionNote;
  /** True when the notes-due badge for this session has now cleared. */
  clearedNotesDue: boolean;
  /** True when an idempotent retry resolved to the existing note. */
  deduped: boolean;
}

export const listSessionNotes = (params: { sessionId?: ID; learnerId?: ID; limit?: number }) => {
  const q = new URLSearchParams();
  if (params.sessionId) q.set("sessionId", String(params.sessionId));
  if (params.learnerId) q.set("learnerId", String(params.learnerId));
  if (params.limit) q.set("limit", String(params.limit));
  return viaService<SessionNote[], SessionNote[]>(
    "family",
    `/api/family/therapist/session-notes?${q.toString()}`,
    (w) => (Array.isArray(w) ? w : []),
    () => resolve<SessionNote[]>([], []),
  );
};

export const listSessionNoteHistory = (sessionId: ID) =>
  viaService<SessionNote[], SessionNote[]>(
    "family",
    `/api/family/therapist/session-notes/${encodeURIComponent(sessionId)}/history`,
    (w) => (Array.isArray(w) ? w : []),
    () => resolve<SessionNote[]>([], []),
  );

/**
 * Save a draft or file the note of record.
 *
 * `learnerId` is sent as the learner the CLIENT believes the note is for; the
 * service verifies it against the session's own learner and REFUSES a
 * mismatch with 409 `learner_mismatch`. That is the guard against a draft
 * that followed the user to a different learner.
 *
 * `clientRequestId` makes a retried submit idempotent — a double-tap or a
 * network retry cannot create a duplicate clinical record.
 */
export const saveSessionNote = async (input: {
  sessionId: ID;
  learnerId: ID;
  body: string;
  state: "draft" | "final";
  visibility?: SessionNoteVisibility;
  structured?: Record<string, unknown>;
  clientRequestId?: string;
  baseVersion?: number;
}): Promise<Result<SaveSessionNoteResponse>> =>
  // The refusal reason (learner_mismatch / version_conflict /
  // idempotency_key_conflict) becomes the error code — see
  // wire/session-notes.ts; every composer branches on it.
  typedSessionNoteRefusal(
    await viaServiceWrite<SaveSessionNoteResponse, SaveSessionNoteResponse>(
      "family",
      "/api/family/therapist/session-notes",
      { method: "POST", body: input },
      (w) => w as SaveSessionNoteResponse,
      () =>
        unavailable<SaveSessionNoteResponse>(
          "FAMILY_SERVICE_UNAVAILABLE",
          "Session notes are unavailable right now.",
          "AIVO-FAMILY-503",
        ),
    ),
  );

/** Session/support notes for a learner (family-svc caregiver_observations, tagged
 *  with the contributor's role). Access is verified server-side by
 *  verifyLearnerAccess — a therapist only sees/writes notes for assigned learners. */
export interface LearnerObservation {
  id: string;
  learnerId: string;
  category?: string | null;
  notes: string;
  mood?: string | null;
  date?: string | null;
  contributorRole?: string | null;
}
export const listObservations = (learnerId: ID) =>
  viaService<{ observations?: LearnerObservation[] }, LearnerObservation[]>(
    "family",
    `/api/family/observations?learnerId=${encodeURIComponent(learnerId)}`,
    (w) => (Array.isArray(w?.observations) ? w!.observations : []),
    () => resolve<LearnerObservation[]>([], []),
  );
export const createObservation = (input: { learnerId: ID; notes: string; category?: string; mood?: string; taskRequestId?: ID }) =>
  viaServiceWrite<LearnerObservation, LearnerObservation>(
    "family",
    "/api/family/observations",
    { method: "POST", body: input },
    (w) => w as LearnerObservation,
    () => unavailable<LearnerObservation>("FAMILY_SERVICE_UNAVAILABLE", "Observation notes are unavailable right now.", "AIVO-FAMILY-503"),
  );
// Flipped → family-svc write (adds a real IEP goal contribution).
export const contributeToIep = (clientId: ID) =>
  viaServiceWrite<{ goalId?: string }, { contributed: true; goalId?: string }>(
    "family", `/api/family/iep/${encodeURIComponent(clientId)}/contribute`, { method: "POST", body: {} },
    (wire) => ({ contributed: true, ...(typeof wire?.goalId === "string" ? { goalId: wire.goalId } : {}) }),
    () => unavailable<{ contributed: true; goalId?: string }>("FAMILY_SERVICE_UNAVAILABLE", "IEP contributions are unavailable right now.", "AIVO-FAMILY-503"));

/**
 * The DTO the RETIRED web-BFF note route returns for rows written before the
 * GL-F06 cutover (see app/api/therapist/session-notes/route.ts — GET is kept
 * so those clinical records stay readable; POST is closed). New notes use
 * `SessionNote` above.
 */
export interface TherapySessionNote {
  id: string;
  learnerId: string;
  sessionId: string;
  therapistId: string;
  kind: "note" | "prep";
  body: string;
  createdAt: string;
}

// ── Therapy session notes (GL-F06) ──────────────────────────────────────────
// `createTherapySessionNote` / `listTherapySessionNotes` used to live here,
// POSTing to the web BFF's OWN `/api/therapist/session-notes` route, which
// wrote to a table of the same name in the BFF's SEPARATE database. That
// store could never clear family-svc's notes-due obligation and never
// appeared in the Notes page's or the mobile client's history — it was the
// fourth of four disconnected note paths.
//
// They are GONE rather than re-pointed: two thin adapters over
// `saveSessionNote` / `listSessionNotes` would have been a second name for
// one operation, and the surfaces that used them now call the canonical
// functions directly. See those definitions above.


// ---------- admin ----------
function adaptAdminSystemHealth(w: AdminPlatformHealth): AdminService[] {
  const issues = new Map((w.issues ?? []).map((i) => [i.source, i.error]));
  const toneFor = (source: string): AdminService["tone"] => (issues.has(source) ? "warn" : "ok");
  const statusFor = (source: string) => (issues.has(source) ? "Degraded" : "Operational");
  return [
    { name: "Tenants", detail: `${w.tenantsTotal} total`, status: statusFor("tenants"), tone: toneFor("tenants") },
    { name: "Identity", detail: `${w.usersTotal} users`, status: statusFor("users"), tone: toneFor("users") },
    { name: "Learners", detail: `${w.learnersTotal} records`, status: statusFor("learners"), tone: toneFor("learners") },
    { name: "Learning sessions", detail: `${w.lessonRunsCompleted}/${w.lessonRunsTotal} completed`, status: statusFor("lesson_runs"), tone: toneFor("lesson_runs") },
    { name: "AI usage", detail: `${w.aiRequests24h} requests in 24h`, status: statusFor("ai_usage"), tone: toneFor("ai_usage") },
  ];
}

function adaptAdminKpis(rows: Kpi[]): Kpi[] {
  const labels: Record<string, string> = {
    tenants: "tenants",
    users: "users",
    learners: "learners",
    "active today": "active",
  };
  return rows.map((kpi) => ({ ...kpi, label: labels[kpi.label.toLowerCase()] ?? kpi.label }));
}

// Admin-svc write actions (create real tenants/users, admin-gated). No optimistic local success.
// Real impersonation is driven by the step-up dialog (components/admin/StepUpImpersonateModal),
// not a single api call: it runs identity-svc step-up initiate → verify → impersonation start
// (enforcing step-up MFA + the RBAC matrix + consent) via lib/api/stepup.ts. There is deliberately
// no `impersonateUser()` shortcut here — a one-shot stub would bypass that security gate.
//
// Read-only audit of all impersonation sessions (platform_admin sees every
// session; the backend scopes others to their own). Powers the audit console.
export interface ImpersonationSessionRecord {
  id: string;
  actorId: string;
  subjectId: string;
  tenantId: string;
  startedAt: string;
  endsAt: string;
  endedAt: string | null;
  reason: string;
  allowWrites: boolean;
  consentBasis: string | null;
  ip: string | null;
  ua: string | null;
  justificationTicketId: string | null;
}
// NOTE: the platform-wide tenant directory (`/api/admin/overview/tenants`) is a
// PLATFORM control-plane endpoint. It is intentionally NOT exposed from this
// customer API client — a district/school admin is scoped to their own tenant
// and the platform namespace 403s non-platform roles. Customer surfaces resolve
// their workspace name from their own tenant-scoped overview payload instead.

// Role-scoped overview read models (admin-svc district-overview/school-overview).
// These are REAL, tenant-scoped aggregates — the backend pins a non-platform
// admin to their own tenant, so the caller passes their OWN tenant/school id
// (the BFF forwards the caller's identity token; a mismatched id is refused).
/**
 * Per-source read-state envelope (redesign P0-2 / SPEC §18-2) — each logical
 * source on an overview payload reports its own outcome. Mirrors the shared
 * @aivo/admin-contracts AdminReadState vocabulary (backend subset).
 */
export interface OverviewSourceEnvelope {
  state:
    | "ok"
    | "empty"
    | "partial"
    | "stale"
    | "not_configured"
    | "permission_limited"
    | "unavailable";
  /** When the service read the source — ISO 8601 UTC. */
  readAt: string;
  /** Backend data timestamp when one genuinely exists (e.g. last snapshot day). */
  sourceAsOf?: string;
  /** Named sub-sources that failed, for `partial`. */
  missingSources?: string[];
  reasonCode?: string;
  retryable?: boolean;
  /** For state=stale: when the served last-known-good was verified. */
  snapshotAt?: string;
  /** Shared-incident grouping key (one incident, one banner). */
  failureDomain?: string;
}

/** What trend window the overview ACTUALLY applied for `?period=` — term and
 *  year resolve against real school-calendar terms; `resolved: false` means
 *  the fallback fixed window was used and `reasonCode` says why. */
export interface OverviewPeriodResolution {
  requested: string;
  resolved: boolean;
  windowDays: number;
  source: "fixed" | "school_calendar_terms";
  termStart?: string;
  termEnd?: string;
  academicYear?: string | null;
  reasonCode?: "no_term_calendar" | "no_current_term" | "calendar_unreadable";
}

export interface DistrictOverview {
  districtId: string;
  /** Null when the tenant read failed — the client renders a localized fallback. */
  districtName: string | null;
  /** Sponsor terminology adapts through orgKind; null when the tenant read failed. */
  orgKind: "district" | "nonprofit" | "foundation" | null;
  /** Contracted seat entitlement; null when unconfigured or the read failed. */
  seatLimit: number | null;
  generatedAt: string;
  windowDays: number;
  periodResolution?: OverviewPeriodResolution;
  /** Per-source read states (P0-2): a failed source degrades one card, never the page. */
  sources: Record<
    | "organizationSummary"
    | "schools"
    | "learners"
    | "seats"
    | "participationTrend"
    | "integrationHealth"
    | "staffInvites"
    | "branding"
    | "districtSped"
    | "auditActivity"
    | "compliance"
    | "learnersBySchool"
    | "setupSignals"
    | "rosterHealth",
    OverviewSourceEnvelope
  >;
  /** Null when the schools source failed (never a fabricated zero). */
  schools: { total: number; delta30d: number } | null;
  learners: { total: number; delta30d: number } | null;
  pilots: {
    activeTotal: number;
    delta30d: number;
    list: Array<{
      id: string;
      name: string;
      status: string;
      learners: number;
      leadSchool: string | null;
      extraSchools: number;
    }>;
  } | null;
  /**
   * District compliance: the tenant-scoped evidence model (16 district
   * controls, evidence lifecycle, computed score). `not_configured` with a
   * NULL score until the tenant declares controls — setup, not an outage.
   * NEVER derived from AIVO's platform SOC-2 control register.
   */
  compliance: {
    state: string;
    score: number | null;
    calculationVersion: string;
    controlModel: string[];
    includedControls: string[];
    excludedControls: Array<{ id: string; reason: string }>;
    weights: Record<string, number>;
    missingEvidence: string[];
    reasonCode: string;
    remediationPath: string;
  };
  setupSignals: {
    schoolsCount: number;
    adminsCount: number;
    rosteringCount: number;
    brandingDone: boolean;
  } | null;
  /** Legacy zero-filled series — EMPTY when hasTrend is false (never an all-zero line). */
  trend: Array<{ day: string; mastery: number; onTrack: number; atRisk: number; needsSupport: number }>;
  /** Honest per-day series: unobserved days carry NULL metrics (gaps, not zeros). */
  trendDays: Array<{
    day: string;
    observed: boolean;
    mastery: number | null;
    onTrack: number | null;
    atRisk: number | null;
    needsSupport: number | null;
  }> | null;
  hasTrend: boolean;
  observedTrendDays: number;
  learnersBySchool: {
    total: number;
    slices: Array<{
      schoolId: string;
      /** Null for the collapsed remainder slice (client localizes) or when the school name is unknown. */
      name: string | null;
      kind: "school" | "other";
      schoolsInGroup?: number;
      learners: number;
    }>;
  } | null;
  recentActivity: Array<{
    id: string;
    /** Raw action code — the client localizes (server English `title` is a compat fallback). */
    action: string;
    title: string;
    icon: string;
    subtitle: string | null;
    actorName: string | null;
    createdAt: string;
  }> | null;
  schoolsNotRostered: number | null;
  /**
   * District-wide SPED roll-up. Null when the SPED source read failed —
   * rendered as `unavailable`, never zeros. schoolName is null (not
   * "Unknown") when the schools relationship read failed.
   */
  spedSummary: {
    activeIepGoals: number;
    activeCaseloadAssignments: number;
    upcomingIepReviews: number;
    activeInterventions: number;
    reviewWindowDays: number;
    bySchool: Array<{
      schoolId: string;
      schoolName: string | null;
      activeIepGoals: number;
      activeCaseloadAssignments: number;
      upcomingIepReviews: number;
      activeInterventions: number;
    }>;
  } | null;
}

export interface SchoolOverview {
  schoolId: string;
  /** Real school display name (the school is a tenant). Null when unresolved. */
  schoolName: string | null;
  generatedAt: string;
  windowDays: number;
  periodResolution?: OverviewPeriodResolution;
  /** Per-source read states (P0-2). */
  sources: Record<
    | "schoolSummary"
    | "learners"
    | "staff"
    | "classes"
    | "lessonActivity"
    | "classHealth"
    | "rosterHealth"
    | "imports"
    | "schoolIep"
    | "caseload"
    | "interventions"
    | "consent"
    | "auditActivity",
    OverviewSourceEnvelope
  >;
  counts: { learners: number | null; teachers: number | null; classes: number | null };
  /**
   * NULL when there is no lesson activity in the window or the read failed —
   * "no observations" must never render as 0% (P0-3). A true observed zero
   * (sessions exist, none completed) IS 0.
   */
  completionRate: number | null;
  hasLessonActivity: boolean | null;
  sessionsInWindow: number | null;
  activeIepGoals: number | null;
  /** Real unbounded window COUNTs for review-deadline KPIs (never from the capped list). */
  iepWindows: {
    activeIeps: number;
    reviewsOverdue: number;
    reviewsDue7: number;
    reviewsDue30: number;
    reviewsDue120: number;
    windowDays: number;
  } | null;
  newLearners30d: number | null;
  newClasses30d: number | null;
  supportBreakdown: Array<{ label: string; count: number }> | null;
  /** Honest per-day series: days with no sessions carry NULL (gaps, not zeros). */
  termTrend: Array<{ day: string; completionRate: number | null; sessions: number }> | null;
  classes: Array<{
    id: string;
    name: string;
    grade: string | null;
    teacherName: string | null;
    learners: number;
    /** Null for SPED_LEAD sessions (P1-2 narrowing) and when no gradebook data exists. */
    avgMastery: number | null;
    assignmentsDue: number;
    iepLearners: number;
    completionRate: number | null;
    status: "on_track" | "at_risk" | "needs_support" | "no_data";
  }> | null;
  /** Null for SPED_LEAD sessions (principal console) and on read failure. */
  rostering: { total: number; complete: number; unassigned: number } | null;
  /** Null for SPED_LEAD sessions (principal console) and on read failure. */
  recentImports: Array<{ jobId: string; status: string; total: number; errors: number; createdAt: string }> | null;
  upcomingIepReviews: Array<{
    learnerId: string;
    learnerName: string;
    reviewDate: string;
    daysUntilReview: number;
    overdue: boolean;
  }> | null;
  caseloadByTherapist: Array<{
    therapistUserId: string;
    therapistName: string | null;
    therapistEmail: string | null;
    activeLearnerCount: number;
    sampleLearners: Array<{ id: string; name: string }>;
  }> | null;
  /** Truthful truncation metadata: the rollup covers `caseloadScanned` of `caseloadTotalActive` rows. */
  caseloadTotalActive: number | null;
  caseloadScanned: number | null;
  caseloadTruncated: boolean | null;
  interventionsSummary: {
    activeTotal: number;
    inHistogram: number;
    truncated: boolean;
    byTier: Array<{ tier: number; count: number }>;
    recent: Array<{
      id: string;
      learnerId: string;
      learnerName: string;
      type: string;
      tier: number;
      startDate: string | null;
    }>;
  } | null;
  parentAcknowledgmentsSummary: {
    activeTotal: number;
    revokedTotal: number;
    /** Finalised-IEP learners with NO active consent on file (unbounded COUNT). */
    consentGapCount: number;
    /** Bounded, explicitly-truncated preview of the gap set — the
     *  resend-consent action targets these REAL learner rows. */
    consentGapPreview?: Array<{ learnerId: string; learnerName: string }>;
    consentGapPreviewTruncated?: boolean;
    byType: Array<{ consentType: string; count: number }>;
    recent: Array<{
      id: string;
      consentType: string;
      version: string;
      learnerId: string;
      learnerName: string;
      parentId: string;
      parentName: string | null;
      /** Always null for SPED_LEAD sessions (P1-2 narrowing). */
      parentEmail: string | null;
      grantedAt: string;
      revokedAt: string | null;
    }>;
  } | null;
  /**
   * School-scoped audited activity from the hash-chained admin_audit_log
   * (redesign follow-up). SPED_LEAD sessions receive their OWN actions only
   * (narrowed at the query). Null when the read failed.
   */
  recentAuditActivity: Array<{
    id: string;
    action: string;
    actorEmail: string | null;
    actorRole: string | null;
    onBehalfOf: boolean;
    resourceType: string | null;
    createdAt: string;
  }> | null;
}

export const getDistrictOverview = (districtId: string) =>
  viaService<DistrictOverview, DistrictOverview>(
    "admin",
    `/admin/districts/${encodeURIComponent(districtId)}/overview`,
    (w) => w,
    adminBackendUnavailable,
  );
/**
 * Per-therapist caseload drilldown (SCHOOL-SPED-002 / Inc 34c). Full
 * active learner roster for one therapist in one school's tenant. The
 * caller's role is re-verified server-side; a SPED lead in tenant A
 * cannot reach a therapist roster in tenant B even with a guessed uuid.
 */
export interface SchoolTherapistCaseload {
  schoolId: string;
  therapist: {
    id: string;
    name: string;
    email: string | null;
  };
  learners: Array<{
    assignmentId: string;
    learnerId: string;
    learnerName: string;
    gradeLevel: string | null;
    assignedAt: string;
  }>;
  /**
   * Pagination metadata (Inc 39c / Phase 5 hardening). `total` is the
   * count of active assignments under the hard 500-row ceiling — a
   * higher-count caseload would be a data-entry anomaly we won't surface
   * unbounded. `page` is 1-indexed; `pageSize` is the slice the backend
   * actually returned (it may differ from the requested value when the
   * caller exceeds CASELOAD_PAGE_SIZE_MAX).
   */
  page: number;
  pageSize: number;
  total: number;
}

export const getSchoolTherapistCaseload = (
  schoolId: string,
  therapistId: string,
  params: { page?: number; pageSize?: number } = {},
) => {
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  const suffix = qs.toString();
  return viaService<SchoolTherapistCaseload, SchoolTherapistCaseload>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/caseload/${encodeURIComponent(therapistId)}${suffix ? `?${suffix}` : ""}`,
    (w) => w,
    adminBackendUnavailable,
  );
};

export const getSchoolOverview = (schoolId: string) =>
  viaService<SchoolOverview, SchoolOverview>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/overview`,
    (w) => w,
    adminBackendUnavailable,
  );

// ---------- district console (identity-svc /api/district/*, tenant-scoped) ----------
export interface DistrictSchoolRow {
  id: string;
  name: string;
  city: string | null;
  state: string | null;
  status: string | null;
  learnerCount: number;
  staffCount: number;
}
export interface DistrictLearnerRow {
  id: string;
  name: string;
  gradeLevel: string | null;
  functioningLevel: string | null;
  schoolId: string | null;
  createdAt: string;
  parent: { id: string; name: string; email: string } | null;
  school: { id: string; name: string } | null;
}
export interface DistrictStaffRow {
  id: string;
  name: string;
  email: string;
  role: string;
  schoolId: string | null;
  lastLoginAt: string | null;
  schoolAssignments: Array<{ schoolId: string; roleAtSchool: string; schoolName: string }>;
}
export interface DistrictActivityRow {
  id: string;
  action: string;
  actorName: string | null;
  resourceType: string | null;
  resourceId: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
}
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

function districtQs(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export const listDistrictSchools = (search?: string) =>
  viaService<{ schools: DistrictSchoolRow[] }, DistrictSchoolRow[]>(
    "identity",
    `/api/district/schools${districtQs({ search })}`,
    (w) => w.schools ?? [],
    identityBackendUnavailable,
  );

/** POST /api/district/schools — create a school in the caller's district. */
export interface CreateDistrictSchoolInput {
  name: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
  principalName?: string;
  principalEmail?: string;
}
export const createDistrictSchool = (input: CreateDistrictSchoolInput) =>
  viaServiceWrite<{ school?: { id: string; name: string } }, { id: string; name: string }>(
    "identity",
    `/api/district/schools`,
    { method: "POST", body: input },
    (w) => ({ id: w?.school?.id ?? "", name: w?.school?.name ?? input.name }),
    identityBackendUnavailable,
  );

export const listDistrictLearners = (
  params: { page?: number; pageSize?: number; search?: string; school?: string; grade?: string; fl?: string } = {},
) =>
  viaService<
    { learners: DistrictLearnerRow[]; total: number; page: number; pageSize: number },
    Paged<DistrictLearnerRow>
  >(
    "identity",
    `/api/district/learners${districtQs(params)}`,
    (w) => ({ items: w.learners ?? [], total: w.total ?? 0, page: w.page ?? 1, pageSize: w.pageSize ?? 15 }),
    identityBackendUnavailable,
  );

export const listDistrictStaff = (
  params: { page?: number; pageSize?: number; search?: string; role?: string; school?: string } = {},
) =>
  viaService<
    { staff: DistrictStaffRow[]; total: number; page: number; pageSize: number },
    Paged<DistrictStaffRow>
  >(
    "identity",
    `/api/district/staff${districtQs(params)}`,
    (w) => ({ items: w.staff ?? [], total: w.total ?? 0, page: w.page ?? 1, pageSize: w.pageSize ?? 15 }),
    identityBackendUnavailable,
  );

export const listDistrictActivity = (params: { page?: number; pageSize?: number; q?: string } = {}) =>
  viaService<
    { activities: DistrictActivityRow[]; total: number; page: number; pageSize: number },
    Paged<DistrictActivityRow>
  >(
    "identity",
    `/api/district/activity${districtQs(params)}`,
    (w) => ({ items: w.activities ?? [], total: w.total ?? 0, page: w.page ?? 1, pageSize: w.pageSize ?? 30 }),
    identityBackendUnavailable,
  );

// ----------------------------------------------------------------------
// District operational pages — Phase 2 of the admin-review plan (Inc 37).
// Families / Classrooms / Usage / Settings.
// ----------------------------------------------------------------------

/** One row in /api/district/families: a parent with their learner roster. */
export interface DistrictFamilyRow {
  id: string;
  name: string;
  email: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  learners: Array<{ id: string; name: string }>;
  learnerCount: number;
}

export const listDistrictFamilies = (search?: string) =>
  viaService<{ families: DistrictFamilyRow[] }, DistrictFamilyRow[]>(
    "identity",
    `/api/district/families${districtQs({ search })}`,
    (w) => w.families ?? [],
    identityBackendUnavailable,
  );

/** One row in /api/district/classrooms: a classroom with its school context. */
export interface DistrictClassroomRow {
  id: string;
  name: string;
  gradeLevel: string | null;
  subject: string | null;
  teacherId: string | null;
  capacity: number | null;
  schoolId: string;
  /** Joined from schools.name when no school filter is applied. */
  schoolName?: string;
  createdAt: string;
}

export const listDistrictClassrooms = (schoolId?: string) =>
  viaService<{ classrooms: DistrictClassroomRow[] }, DistrictClassroomRow[]>(
    "identity",
    `/api/district/classrooms${districtQs({ schoolId })}`,
    (w) => w.classrooms ?? [],
    identityBackendUnavailable,
  );

/**
 * District quota usage. Each metric carries `used` + `limit`; `aiCalls`
 * and `tutorSessions` are monthly-windowed (period: "monthly"); storage
 * is in megabytes. `plan` is the subscription label from
 * `tenants.settings.subscription.plan` (defaults to "Enterprise" when
 * unset on the tenant row).
 */
export interface DistrictUsage {
  users: { used: number; limit: number };
  learners: { used: number; limit: number };
  teachers: { used: number; limit: number };
  schools: { used: number; limit: number };
  aiCalls: { used: number; limit: number; period: string };
  tutorSessions: { used: number; limit: number; period: string };
  storage: { usedMb: number; limitMb: number };
  plan: string;
}

export const getDistrictUsage = () =>
  viaService<DistrictUsage, DistrictUsage>(
    "identity",
    `/api/district/usage`,
    (w) => w,
    identityBackendUnavailable,
  );

// ---------- Unified invitations console (identity-svc /api/district/invitations) ----------
/**
 * One row in the unified invitation pipeline. Every invite type — district
 * admin, school admin, teacher/therapist/caregiver (staff) and parent/guardian
 * — is aggregated from the single `district_admin_invites` table. `status` is
 * derived server-side (never stored). `roleFamily` groups the raw role for
 * labelling + the resend email template.
 */
export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";
export type InvitationRoleFamily = "admin" | "staff" | "parent";
export interface DistrictInvitationRow {
  id: string;
  email: string;
  name: string;
  role: string;
  roleFamily: InvitationRoleFamily;
  schoolId: string | null;
  schoolName: string | null;
  invitedByName: string | null;
  status: InvitationStatus;
  createdAt: string;
  expiresAt: string | null;
  acceptedAt: string | null;
  revokedAt: string | null;
}
export interface DistrictInvitationsPage {
  invitations: DistrictInvitationRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: { pending: number; accepted: number; revoked: number; expired: number; total: number };
}

export const listDistrictInvitations = (
  params: { status?: InvitationStatus; role?: string; search?: string; page?: number; pageSize?: number } = {},
) =>
  viaService<DistrictInvitationsPage, DistrictInvitationsPage>(
    "identity",
    `/api/district/invitations${districtQs(params)}`,
    (w) => ({
      invitations: Array.isArray(w?.invitations) ? w.invitations : [],
      total: Number(w?.total ?? 0),
      page: Number(w?.page ?? 1),
      pageSize: Number(w?.pageSize ?? 25),
      counts: w?.counts ?? { pending: 0, accepted: 0, revoked: 0, expired: 0, total: 0 },
    }),
    // Honest fallback: an unreachable backend is an ERROR, never a fabricated
    // empty page a district admin could mistake for "no invitations exist".
    identityBackendUnavailable,
  );

export const resendDistrictInvitation = (id: string) =>
  viaServiceWrite<{ success?: boolean; emailed?: boolean; expiresAt?: string }, { success: boolean; emailed: boolean }>(
    "identity",
    `/api/district/invitations/${encodeURIComponent(id)}/resend`,
    { method: "POST", body: {} },
    (w) => ({ success: Boolean(w?.success), emailed: Boolean(w?.emailed) }),
    identityBackendUnavailable,
  );

export const revokeDistrictInvitation = (id: string) =>
  viaServiceWrite<{ success?: boolean; alreadyRevoked?: boolean }, { success: boolean; alreadyRevoked: boolean }>(
    "identity",
    `/api/district/invitations/${encodeURIComponent(id)}/revoke`,
    { method: "POST", body: {} },
    (w) => ({ success: Boolean(w?.success), alreadyRevoked: Boolean(w?.alreadyRevoked) }),
    identityBackendUnavailable,
  );

// ---------- District curriculum console (identity-svc /api/district/curriculum) ----------
export interface CurriculumPolicy {
  mode: string;
  defaultCurriculum: string | null;
  allowSchoolOverrides: boolean;
  allowManualOverrides: boolean;
  unmappedLearnerBehavior: string;
  source: "configured" | "platform_default";
}
export interface DistrictCurriculum {
  policy: CurriculumPolicy;
  summary: {
    totalLearners: number;
    mapped: number;
    unmapped: number;
    manualOverrides: number;
    mappedPct: number;
  };
  distribution: Array<{ framework: string; learners: number }>;
  sources: Array<{ source: string; learners: number }>;
  bySchool: Array<{ schoolId: string | null; schoolName: string | null; mapped: number; unmapped: number }>;
}
export interface CurriculumUnmappedLearner {
  id: string;
  name: string;
  gradeLevel: string | null;
  schoolName: string | null;
  jurisdiction: string | null;
}
export interface CurriculumLocationPreview {
  curriculumFramework: string;
  standards: string;
  state: string | null;
  region: string | null;
  districtName: string | null;
  source: string;
}

export const getDistrictCurriculum = () =>
  viaService<DistrictCurriculum, DistrictCurriculum>(
    "identity",
    `/api/district/curriculum`,
    (w) => w,
    identityBackendUnavailable,
  );

export const listDistrictCurriculumUnmapped = (
  params: { page?: number; pageSize?: number; search?: string } = {},
) =>
  viaService<Paged<CurriculumUnmappedLearner>, Paged<CurriculumUnmappedLearner>>(
    "identity",
    `/api/district/curriculum/unmapped${districtQs(params)}`,
    (w: any) => ({
      items: Array.isArray(w?.learners) ? w.learners : [],
      total: Number(w?.total ?? 0),
      page: Number(w?.page ?? 1),
      pageSize: Number(w?.pageSize ?? 25),
    }),
    // Honest fallback: never fabricate an empty "all learners mapped" page.
    identityBackendUnavailable,
  );

export const previewCurriculumLocation = (zipCode?: string, country?: string) =>
  viaService<CurriculumLocationPreview, CurriculumLocationPreview>(
    "identity",
    `/api/district/curriculum/location-preview${districtQs({ zipCode, country })}`,
    (w) => w,
    identityBackendUnavailable,
  );

export const updateDistrictCurriculumPolicy = (patch: {
  mode?: string;
  defaultCurriculum?: string | null;
  allowSchoolOverrides?: boolean;
  allowManualOverrides?: boolean;
  unmappedLearnerBehavior?: string;
}) =>
  viaServiceWrite<{ success?: boolean; policy?: CurriculumPolicy }, { success: boolean; policy: CurriculumPolicy | null }>(
    "identity",
    `/api/district/curriculum/policy`,
    { method: "PUT", body: patch },
    (w) => ({ success: Boolean(w?.success), policy: w?.policy ?? null }),
    identityBackendUnavailable,
  );

// ---------- District provisioning console (identity-svc /api/district/provisioning) ----------
export interface ProvisioningSeats {
  source: "seat_pool" | "subscription";
  total: number;
  allocated: number;
  used: number;
  remaining: number | null;
  hardCap: number | null;
  hardBlock: boolean;
  utilizationPct: number;
}
export interface ProvisioningSummary {
  seats: ProvisioningSeats;
  pendingSeatRequests: number;
  totalBatches: number;
  lastBatchAt: string | null;
}
export type ProvisioningBatchType = "schools_import" | "teachers_import" | "learners_provision";
export interface ProvisioningBatchSummary {
  id: string;
  type: ProvisioningBatchType;
  status: "completed" | "partial" | "failed";
  totalRows: number;
  successRows: number;
  errorRows: number;
  seatBlocked: number;
  createdByName: string | null;
  createdAt: string;
}
export interface ProvisioningBatchIssue {
  rowNumber: number;
  field: string | null;
  level: "error" | "warning";
  code: string;
  message: string;
}
export interface ProvisioningBatchDetail {
  batch: ProvisioningBatchSummary;
  rows: ProvisioningBatchIssue[];
}

export const getProvisioningSummary = () =>
  viaService<ProvisioningSummary, ProvisioningSummary>(
    "identity",
    `/api/district/provisioning/summary`,
    (w) => w,
    identityBackendUnavailable,
  );

export const listProvisioningBatches = (
  params: { type?: string; status?: string; page?: number; pageSize?: number } = {},
) =>
  viaService<
    { batches: ProvisioningBatchSummary[]; total: number; page: number; pageSize: number },
    Paged<ProvisioningBatchSummary>
  >(
    "identity",
    `/api/district/provisioning/batches${districtQs(params)}`,
    (w: any) => ({
      items: Array.isArray(w?.batches) ? w.batches : [],
      total: Number(w?.total ?? 0),
      page: Number(w?.page ?? 1),
      pageSize: Number(w?.pageSize ?? 25),
    }),
    // Honest fallback: never fabricate an empty "no batches ever ran" history.
    identityBackendUnavailable,
  );

export const getProvisioningBatch = (id: string) =>
  viaService<ProvisioningBatchDetail, ProvisioningBatchDetail>(
    "identity",
    `/api/district/provisioning/batches/${encodeURIComponent(id)}`,
    (w) => w,
    identityBackendUnavailable,
  );

/**
 * Record a provisioning run outcome so it appears in the hub history. Called
 * best-effort by the CSV import + learner-provision flows after a successful
 * run; a failure here never implies the underlying run failed.
 */
export const recordProvisioningBatch = (input: {
  type: ProvisioningBatchType;
  totalRows: number;
  successRows: number;
  errorRows: number;
  seatBlocked?: number;
  /** Ids of entities the run persisted — the backend reconciles the batch by
   * verifying these against the DB (client counts are ignored). Without them a
   * successful import records as 0 successes / falsely "failed". */
  createdIds?: string[];
  rows?: ProvisioningBatchIssue[];
}) =>
  viaServiceWrite<{ success?: boolean; batchId?: string; status?: string }, { success: boolean; batchId: string | null }>(
    "identity",
    `/api/district/provisioning/batches`,
    { method: "POST", body: input },
    (w) => ({ success: Boolean(w?.success), batchId: w?.batchId ?? null }),
    identityBackendUnavailable,
  );

/**
 * District settings — the structured, section-per-concern view the settings
 * console renders. The backend (`GET /api/district/settings`) aggregates the
 * tenant, the `district_settings` jsonb row, the seat pool, and the subscription
 * into these sections; `source` fields distinguish a district override from the
 * effective platform default. The raw jsonb (`notificationPrefs`, `ssoConfig`,
 * `branding`, `featureOverrides`) is retained for back-compat.
 */
export interface DistrictSettings {
  notificationPrefs: Record<string, unknown>;
  ssoConfig: Record<string, unknown>;
  branding: Record<string, unknown>;
  featureOverrides: Record<string, unknown>;
  profile: {
    name: string;
    organizationType: string;
    organizationTypeLabel: string;
    status: string;
    location: string | null;
    createdAt: string | null;
  };
  orgSystem: { kind: "school_system" | "program_system"; label: string; displayName: string; status: string };
  curriculumPolicy: {
    mode: string;
    defaultCurriculum: string | null;
    allowSchoolOverrides: boolean;
    allowManualOverrides: boolean;
    unmappedLearnerBehavior: string;
    source: "configured" | "platform_default";
  };
  notifications: Array<{ key: string; label: string; enabled: boolean; source: "configured" | "default" }>;
  sso: { enabled: boolean; provider: string | null; status: string };
  brandingSummary: { displayName: string | null; primaryColor: string | null; hasLogo: boolean; source: "custom" | "default" };
  features: Array<{ key: string; enabled: boolean; source: "district" }>;
  provisioningPolicy: {
    districtLearnerProvisioning: boolean;
    schoolLearnerProvisioning: boolean;
    teacherLearnerProvisioning: boolean;
    bulkImport: boolean;
    parentConnectionRequired: boolean;
    source: "configured" | "platform_default";
  };
  license: {
    plan: string | null;
    licensingTier: string | null;
    status: string;
    seatsTotal: number | null;
    seatsAllocated: number | null;
    seatsUsed: number | null;
    seatsRemaining: number | null;
    utilizationPct: number | null;
    periodEnd: string | null;
    source: "seat_pool" | "subscription" | "tenant";
  };
}

/** Fill a partial wire payload with safe defaults so the page never reads
 *  `undefined` (e.g. against an older backend that returns only the raw jsonb). */
export function normalizeDistrictSettings(w: Partial<DistrictSettings> | null | undefined): DistrictSettings {
  const o = (w ?? {}) as Partial<DistrictSettings>;
  return {
    notificationPrefs: o.notificationPrefs ?? {},
    ssoConfig: o.ssoConfig ?? {},
    branding: o.branding ?? {},
    featureOverrides: o.featureOverrides ?? {},
    profile: o.profile ?? {
      name: "—",
      organizationType: "district",
      organizationTypeLabel: "School district",
      status: "active",
      location: null,
      createdAt: null,
    },
    orgSystem: o.orgSystem ?? { kind: "school_system", label: "School system", displayName: "—", status: "active" },
    curriculumPolicy: o.curriculumPolicy ?? {
      mode: "location_based",
      defaultCurriculum: null,
      allowSchoolOverrides: true,
      allowManualOverrides: true,
      unmappedLearnerBehavior: "manual_review",
      source: "platform_default",
    },
    notifications: o.notifications ?? [],
    sso: o.sso ?? { enabled: false, provider: null, status: "not_configured" },
    brandingSummary: o.brandingSummary ?? { displayName: null, primaryColor: null, hasLogo: false, source: "default" },
    features: o.features ?? [],
    provisioningPolicy: o.provisioningPolicy ?? {
      districtLearnerProvisioning: false,
      schoolLearnerProvisioning: false,
      teacherLearnerProvisioning: false,
      bulkImport: false,
      parentConnectionRequired: false,
      source: "platform_default",
    },
    license: o.license ?? {
      plan: null,
      licensingTier: null,
      status: "active",
      seatsTotal: null,
      seatsAllocated: null,
      seatsUsed: null,
      seatsRemaining: null,
      utilizationPct: null,
      periodEnd: null,
      source: "tenant",
    },
  };
}

export const getDistrictSettings = () =>
  viaService<Partial<DistrictSettings>, DistrictSettings>(
    "identity",
    `/api/district/settings`,
    (w) => normalizeDistrictSettings(w),
    identityBackendUnavailable,
  );

/**
 * The editable subset of district settings the console can write through the
 * generic `PUT /api/district/settings` endpoint. Only the sections that endpoint
 * actually persists on the `district_settings` row are included:
 *   - notificationPrefs → drives the notifications read model
 *   - featureOverrides   → drives the feature-overrides read model
 *   - branding (display name / primary colour) → drives brandingSummary
 * SSO is intentionally excluded — its cert/key material MUST go through the
 * dedicated encrypted `/api/district/sso` endpoint (the generic write rejects an
 * `ssoConfig` payload). Branding logo has its own validated upload route.
 * Provisioning policy lives on `tenant.settings` (not this row) and stays
 * read-only here.
 */
export interface DistrictSettingsUpdate {
  notificationPrefs?: Record<string, boolean>;
  featureOverrides?: Record<string, boolean>;
  branding?: { displayName?: string | null; primaryColor?: string | null };
}

/**
 * Persist an editable slice of district settings (identity-svc
 * `PUT /api/district/settings`, tenant-scoped via the BFF session token). The
 * service upserts the district_settings jsonb row and writes a `settings.updated`
 * activity entry, then returns the stored row — so a reload reflects the saved
 * values. Only defined sections are sent, so a partial edit (e.g. one
 * notification toggle) never clobbers unrelated sections.
 */
export const updateDistrictSettings = (input: DistrictSettingsUpdate) => {
  const body: Record<string, unknown> = {};
  if (input.notificationPrefs !== undefined) body.notificationPrefs = input.notificationPrefs;
  if (input.featureOverrides !== undefined) body.featureOverrides = input.featureOverrides;
  if (input.branding !== undefined) {
    const b: Record<string, unknown> = {};
    if (input.branding.displayName !== undefined) b.displayName = input.branding.displayName;
    if (input.branding.primaryColor !== undefined) b.primaryColor = input.branding.primaryColor;
    body.branding = b;
  }
  return viaServiceWrite<Record<string, unknown>, { success: boolean }>(
    "identity",
    `/api/district/settings`,
    { method: "PUT", body },
    (w) => ({ success: w != null && typeof w === "object" }),
    identityBackendUnavailable,
  );
};

// ---------- Seat / license self-service (identity-svc /api/district/seats) ----------
/** A persisted seat-increase request row (identity-svc `seat_requests`). */
export interface SeatRequest {
  id: string;
  tenantId: string;
  requestedBy: string;
  currentSeats: number;
  requestedSeats: number;
  justification: string | null;
  status: "pending" | "approved" | "denied" | string;
  createdAt: string;
  resolvedAt: string | null;
}

function adaptSeatRequest(r: Partial<SeatRequest> | null | undefined): SeatRequest {
  const o = (r ?? {}) as Partial<SeatRequest>;
  return {
    id: String(o.id ?? ""),
    tenantId: String(o.tenantId ?? ""),
    requestedBy: String(o.requestedBy ?? ""),
    currentSeats: Number(o.currentSeats ?? 0),
    requestedSeats: Number(o.requestedSeats ?? 0),
    justification: o.justification ?? null,
    status: (o.status as SeatRequest["status"]) ?? "pending",
    createdAt: o.createdAt ?? new Date().toISOString(),
    resolvedAt: o.resolvedAt ?? null,
  };
}

/**
 * Submit a seat/license increase request (identity-svc
 * `POST /api/district/seats/request`, tenant-scoped). The service inserts the
 * `seat_requests` row (the source of truth), logs a `seats.requested` activity
 * entry, and best-effort notifies billing — then returns the persisted row so
 * the UI can show it as pending immediately. `requestedSeats` MUST exceed the
 * current contracted allocation or the service rejects it (surfaced as an error).
 */
export const requestSeats = (input: { requestedSeats: number; justification?: string }) =>
  viaServiceWrite<{ ok?: boolean; request?: Partial<SeatRequest> }, SeatRequest>(
    "identity",
    `/api/district/seats/request`,
    { method: "POST", body: { requestedSeats: input.requestedSeats, justification: input.justification } },
    (w) => adaptSeatRequest(w?.request),
    identityBackendUnavailable,
  );

/** The tenant's recent seat-increase requests (identity-svc `GET /api/district/seats/requests`). */
export const listSeatRequests = () =>
  viaService<{ requests?: Partial<SeatRequest>[] }, SeatRequest[]>(
    "identity",
    `/api/district/seats/requests`,
    (w) => (Array.isArray(w?.requests) ? w.requests.map(adaptSeatRequest) : []),
    identityBackendUnavailable,
  );

// ---------- Workspace membership (multi-tenant admin switching) ----------
// An admin's home tenant plus any EXTRA tenants they hold an active membership
// in. Scoped to the authenticated user by identity-svc; this is NOT the
// platform-wide tenant directory (that is a platform-only endpoint).
export interface Workspace {
  tenantId: string;
  tenantName: string;
  type: string;
  /** The role the user holds in this workspace (may differ per workspace). */
  role: string;
  /** True for the workspace the current session is scoped to. */
  current: boolean;
}

/**
 * The caller's workspaces (home tenant + active extra memberships). Drives the
 * account-menu switcher; a single-tenant admin gets exactly one entry, so the
 * switcher stays hidden.
 */
export const getMyWorkspaces = () =>
  viaService<{ workspaces?: Workspace[] }, Workspace[]>(
    "identity",
    `/api/auth/memberships`,
    (w) => (Array.isArray(w?.workspaces) ? w.workspaces : []),
    identityBackendUnavailable,
  );

/**
 * Re-scope the session to another workspace. Calls the Next route (not the BFF)
 * because the privileged work — verifying the membership server-side, minting a
 * token scoped to the target tenant, and swapping the httpOnly session cookie —
 * must happen on the server. Returns the new tenant on success.
 */
export const switchWorkspace = async (
  tenantId: string,
): Promise<Result<{ id: string; name: string; role: string }>> => {
  let res: Response;
  try {
    res = await fetch("/api/auth/switch-workspace", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tenantId }),
    });
  } catch {
    return { status: "error", error: { code: "NETWORK", message: "Could not switch workspace.", ref: "AIVO-WS-NET" } };
  }
  const body = (await res.json().catch(() => null)) as
    | { status?: string; data?: { id: string; name: string; role: string }; error?: { code?: string; message?: string; ref?: string } }
    | null;
  if (!res.ok || body?.status !== "success" || !body.data) {
    return {
      status: "error",
      error: {
        code: body?.error?.code ?? "SWITCH_FAILED",
        message: body?.error?.message ?? "Could not switch workspace.",
        ref: body?.error?.ref ?? "AIVO-WS-ERR",
      },
    };
  }
  return { status: "success", data: body.data };
};

// ----------------------------------------------------------------------
// School-admin / SPED-lead assignment management (ADMIN-SCOPE-001 / Inc 28).
// District-scoped CRUD over the durable `school_admin_assignments` table.
// See services/identity-svc/src/routes/district-school-assignments.ts for
// the backend contract.
// ----------------------------------------------------------------------

/**
 * One active assignment row, joined to the user's name + email and the
 * school's name so the UI can render names without a separate lookup.
 */
export interface SchoolAssignmentRow {
  id: string;
  userId: string;
  userName: string | null;
  userEmail: string | null;
  /** The user's primary `users.role` — for display ("which seat is this?"). */
  userRole: string;
  schoolId: string;
  schoolName: string;
  /** The role the assignment scopes — SCHOOL_ADMIN or SPED_LEAD. */
  role: string;
  assignedAt: string;
  assignedBy: string | null;
}

export const listSchoolAssignments = (params: { schoolId?: string } = {}) =>
  viaService<{ assignments: SchoolAssignmentRow[] }, SchoolAssignmentRow[]>(
    "identity",
    `/api/district/school-assignments${districtQs(params)}`,
    (w) => w.assignments ?? [],
    identityBackendUnavailable,
  );

/**
 * Mint a new active assignment. Returns the created (or pre-existing —
 * the endpoint is idempotent against the partial-unique index) row.
 * Identity-svc requires a step-up token; the BFF forwards whatever the
 * client sends, so a step-up flow must complete in the caller before
 * this is invoked.
 */
export const createSchoolAssignment = (input: {
  userId: string;
  schoolId: string;
  role: "SCHOOL_ADMIN" | "SPED_LEAD";
}) =>
  viaServiceWrite<
    { assignment: SchoolAssignmentRow },
    SchoolAssignmentRow
  >(
    "identity",
    `/api/district/school-assignments`,
    { method: "POST", body: input },
    (w) => w.assignment,
    identityBackendUnavailable,
  );

/**
 * Soft-revoke an assignment. Identity-svc requires a step-up token.
 * Idempotent — replaying on an already-revoked row returns 200 with the
 * existing state.
 */
export const revokeSchoolAssignment = (id: string) =>
  viaServiceWrite<
    { assignment: SchoolAssignmentRow },
    SchoolAssignmentRow
  >(
    "identity",
    `/api/district/school-assignments/${encodeURIComponent(id)}/revoke`,
    { method: "POST" },
    (w) => w.assignment,
    identityBackendUnavailable,
  );

export interface DistrictSchoolDetail {
  school: {
    id: string;
    name: string;
    address: string | null;
    city: string | null;
    state: string | null;
    zip: string | null;
    phone: string | null;
    principalName: string | null;
    principalEmail: string | null;
    enrollmentCapacity: number | null;
    status: string | null;
  };
  learners: Array<{ id: string; name: string; gradeLevel: string | null; functioningLevel: string | null }>;
  staff: Array<{ id: string; name: string; email: string; role: string; roleAtSchool: string | null }>;
  classrooms: Array<{ id: string; name: string; gradeLevel: string | null; subject: string | null }>;
  learnerCount: number;
}
export const getDistrictSchool = (id: string) =>
  viaService<DistrictSchoolDetail, DistrictSchoolDetail>(
    "identity",
    `/api/district/schools/${encodeURIComponent(id)}`,
    (w) => w,
    identityBackendUnavailable,
  );

export interface DistrictLearnerDetail {
  learner: {
    id: string;
    name: string;
    gradeLevel: string | null;
    functioningLevel: string | null;
    // Curriculum context (returned by the district learner read model; optional
    // so older payloads still type-check).
    districtName?: string | null;
    curriculumFramework?: string | null;
    curriculumSource?: string | null;
    country?: string | null;
  };
  parent: { id: string; name: string; email: string } | null;
  school: { id: string; name: string } | null;
  sensoryProfile: { id: string; name?: string | null; presetId?: string | null } | null;
  ieps: Array<{
    id: string;
    status: string | null;
    disabilityCategory: string | null;
    placement: string | null;
    reviewDate: string | null;
  }>;
  interventions: Array<{
    id: string;
    type: string | null;
    tier: number | null;
    status: string | null;
    startDate: string | null;
    endDate: string | null;
  }>;
}
export const getDistrictLearner = (id: string) =>
  viaService<DistrictLearnerDetail, DistrictLearnerDetail>(
    "identity",
    `/api/district/learners/${encodeURIComponent(id)}`,
    (w) => w,
    identityBackendUnavailable,
  );

export interface CurriculumOverrideResult {
  success: boolean;
  learnerId?: string;
  curriculum?: {
    districtId: string | null;
    districtName: string | null;
    curriculumFramework: string;
    curriculumSource: string;
  };
}
/**
 * Admin: manually override a learner's curriculum after enrollment (audited).
 * Proxies to identity-svc PATCH /api/users/learners/:id/curriculum, which
 * re-resolves the framework, stamps curriculum_source=manual_override, and
 * writes a LEARNER_CURRICULUM_OVERRIDDEN audit event. Authorized roles
 * (DISTRICT_ADMIN / PLATFORM_ADMIN) are enforced server-side.
 */
export const overrideLearnerCurriculum = (
  learnerId: ID,
  input: { reason: string; country?: string; zipCode?: string; districtId?: string; region?: string },
) =>
  viaServiceWrite<CurriculumOverrideResult, CurriculumOverrideResult>(
    "identity",
    `/api/users/learners/${encodeURIComponent(learnerId)}/curriculum`,
    { method: "PATCH", body: input },
    (w) => w ?? { success: true },
    identityBackendUnavailable,
  );

export interface DistrictStaffDetail {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    lastLoginAt: string | null;
    deactivatedAt: string | null;
  };
  schoolAssignments: Array<{
    schoolId: string;
    roleAtSchool: string | null;
    schoolName: string;
    assignedAt: string | null;
  }>;
}
export const getDistrictStaffMember = (id: string) =>
  viaService<DistrictStaffDetail, DistrictStaffDetail>(
    "identity",
    `/api/district/staff/${encodeURIComponent(id)}`,
    (w) => w,
    identityBackendUnavailable,
  );

export interface DistrictCohort {
  level: string | null;
  count: number;
  pct: number;
}
export const getDistrictCohorts = () =>
  viaService<{ cohorts: DistrictCohort[]; total: number }, { cohorts: DistrictCohort[]; total: number }>(
    "identity",
    "/api/district/analytics/cohorts",
    (w) => w,
    identityBackendUnavailable,
  );

export interface DistrictEngagement {
  totalLearners: number;
  activeLearners: number;
  avgSessionDuration: number;
  completionRate: number;
  windowDays: number;
}
export const getDistrictEngagement = () =>
  viaService<DistrictEngagement, DistrictEngagement>(
    "identity",
    "/api/district/analytics/engagement",
    (w) => w,
    identityBackendUnavailable,
  );

export interface DistrictMastery {
  bySubject: Array<{ subject: string; mastery: number; sessions: number }>;
  byGrade: Array<{ grade: string; mastery: number; sessions: number }>;
  bySchool: Array<{ schoolId: string; schoolName: string; mastery: number; sessions: number }>;
  windowDays: number;
  totalSessions: number;
}
export const getDistrictMastery = () =>
  viaService<DistrictMastery, DistrictMastery>(
    "identity",
    "/api/district/analytics/mastery",
    (w) => w,
    identityBackendUnavailable,
  );

// ---------- district IEP / compliance (F-14: LOCAL iep_* BFF, tenant-scoped) ----------
// These read the SAME local Drizzle tables the IEP authoring wizard + ingestion pipeline write to
// (via /api/iep/district/*), so authored/ingested IEPs are counted — previously they read the
// external identity-svc, a different store that never saw locally authored/ingested IEPs.
export interface DistrictIepSummary {
  active: number;
  /** Active IEPs whose annual review falls within the next 30 days. */
  reviewsDueIn30Days: number;
  dueForReview: number;
  overdue: number;
  evaluationsInProgress: number;
  drafts: number;
  awaitingSignatures: number;
  finalisedThisMonth: number;
  unreadParentUpdates: number;
}
export const getDistrictIepSummary = () =>
  call<DistrictIepSummary>(`/api/iep/district/summary`);

export interface DistrictIepLearner {
  iepId: string;
  status: string;
  startDate: string | null;
  reviewDate: string | null;
  disabilityCategory: string | null;
  placement: string | null;
  learnerId: string;
  learnerName: string;
  gradeLevel: string | null;
  functioningLevel: string | null;
}
export const getDistrictIepLearners = () =>
  call<{ iepLearners: DistrictIepLearner[] }>(`/api/iep/district/learners`);

export interface DistrictIepEvaluation {
  id: string;
  status: string;
  createdAt: string | null;
  submittedAt: string | null;
  learnerId: string;
  learnerName: string;
  gradeLevel: string | null;
}
export const getDistrictIepEvaluations = () =>
  call<{ evaluations: DistrictIepEvaluation[] }>(`/api/iep/district/evaluations`);

export interface DistrictIntervention {
  id: string;
  type: string;
  /** MTSS / RTI tier (1 universal, 2 targeted, 3 intensive). */
  tier: number;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  status: string;
  learnerId: string;
  learnerName: string;
}
export const getDistrictInterventions = () =>
  viaService<{ interventions: DistrictIntervention[] }, { interventions: DistrictIntervention[] }>(
    "identity",
    "/api/district/interventions",
    (w) => w,
    identityBackendUnavailable,
  );

// ---------- school console (admin-svc /admin/schools/:id/*, school-scoped) ----------
export interface SchoolClassroomRow {
  id: string;
  schoolId: string;
  name: string;
  grade: string | null;
  teacherIds: string[];
  coTeacherIds: string[];
  learnerIds: string[];
}
export const listSchoolClassrooms = (schoolId: string, params: { grade?: string } = {}) =>
  viaService<{ classrooms: SchoolClassroomRow[]; total: number }, SchoolClassroomRow[]>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/classrooms${districtQs(params)}`,
    (w) => w.classrooms ?? [],
    adminBackendUnavailable,
  );

export interface ClassroomStaffMember {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
}
export interface ClassroomLearnerMember {
  id: string;
  name: string | null;
  gradeLevel: string | null;
}
export interface SchoolClassroomRoster {
  id: string;
  name: string;
  grade: string | null;
  teachers: ClassroomStaffMember[];
  coTeachers: ClassroomStaffMember[];
  learners: ClassroomLearnerMember[];
  counts: { learners: number; teachers: number };
}
export const getSchoolClassroomRoster = (schoolId: string, id: string) =>
  viaService<SchoolClassroomRoster, SchoolClassroomRoster>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/classrooms/${encodeURIComponent(id)}/roster`,
    (w) => w,
    adminBackendUnavailable,
  );

// School reports catalog + parameterized run (admin-svc). NOTE: the backend
// tags every report `estimated: true` until source-of-record tables land — the
// UI must surface that flag, never present these rows as authoritative.
export interface SchoolReportParam {
  name: string;
  type: "string" | "date" | "integer" | "boolean";
  required: boolean;
  description: string;
}
export interface SchoolReportDef {
  id: string;
  name: string;
  description: string;
  estimated: boolean;
  params: SchoolReportParam[];
}
export const getSchoolReports = (schoolId: string) =>
  viaService<{ reports: SchoolReportDef[] }, { reports: SchoolReportDef[] }>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/reports`,
    (w) => w,
    adminBackendUnavailable,
  );

export interface SchoolReportResult {
  reportId: string;
  schoolId: string;
  generatedAt: string;
  /** "estimated" until a report reads from a source-of-record table. */
  dataSource: string;
  estimated: boolean;
  params: Record<string, unknown>;
  columns: string[];
  rows: Record<string, unknown>[];
  total: number;
}
export const runSchoolReport = (
  schoolId: string,
  reportId: string,
  params: Record<string, unknown>,
) =>
  viaServiceWrite<SchoolReportResult, SchoolReportResult>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/reports/${encodeURIComponent(reportId)}/run`,
    { method: "POST", body: params },
    (w) => w,
    adminBackendUnavailable,
  );

// School notification-preference matrix (admin-svc) — per-school event×role →
// email on/off, persisted in Postgres and audited on every change.
export type NotificationMatrix = Record<string, Record<string, boolean>>;
export interface SchoolNotifications {
  schoolId: string;
  matrix: NotificationMatrix;
  eventTypes: string[];
  staffRoles: string[];
}
export const getSchoolNotifications = (schoolId: string) =>
  viaService<SchoolNotifications, SchoolNotifications>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/notifications`,
    (w) => w,
    adminBackendUnavailable,
  );
export const saveSchoolNotifications = (schoolId: string, matrix: NotificationMatrix) =>
  viaServiceWrite<{ ok: boolean; schoolId: string; matrix: NotificationMatrix }, { ok: boolean }>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/notifications`,
    { method: "PUT", body: { matrix } },
    (w) => ({ ok: Boolean(w.ok) }),
    adminBackendUnavailable,
  );

// School learner bulk-import (admin-svc) — validate a CSV, then run a resumable
// chunked import that creates/updates learners and emits a WORM audit event.
export interface LearnerImportIssue {
  rowNumber: number;
  lineNumber: number;
  field: string;
  level: "error" | "warning";
  code: string;
  message: string;
}
export interface LearnerImportSummary {
  totalRows: number;
  validRows: number;
  errorRows: number;
  warningRows: number;
}
export interface LearnerImportValidation {
  summary: LearnerImportSummary;
  mapping: Record<string, number>;
  missingColumns: string[];
  issues: LearnerImportIssue[];
  errorReportCsv: string;
}
export const validateLearnerImport = (schoolId: string, csvText: string) =>
  viaServiceWrite<LearnerImportValidation, LearnerImportValidation>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/learners/import/validate`,
    { method: "POST", body: { csvText } },
    (w) => w,
    adminBackendUnavailable,
  );

export interface LearnerImportProgress {
  cursor: number;
  total: number;
  created: number;
  updated: number;
  skipped: number;
  done: number;
}
export interface LearnerImportJob {
  jobId: string;
  status: string;
  progress: LearnerImportProgress;
  summary?: { total: number; created: number; updated: number; skipped: number; done: number };
  errors?: string[] | null;
}
export const runLearnerImport = (schoolId: string, csvText: string) =>
  viaServiceWrite<LearnerImportJob, LearnerImportJob>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/learners/import/run`,
    { method: "POST", body: { csvText } },
    (w) => w,
    adminBackendUnavailable,
  );
export const getLearnerImportJob = (schoolId: string, jobId: string) =>
  viaService<LearnerImportJob, LearnerImportJob>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/learners/import/${encodeURIComponent(jobId)}`,
    (w) => w,
    adminBackendUnavailable,
  );

// ── School & teacher bulk CSV import (§15) — admin-svc, tenant-scoped to the
// caller's JWT. Synchronous upsert (idempotent): schools key on name, teachers
// on email. The same validate → run contract as learner import.
export interface EntityImportIssue {
  rowNumber: number;
  lineNumber?: number;
  field: string;
  level: "error" | "warning";
  code: string;
  message: string;
}
export interface EntityImportValidation {
  summary: { totalRows: number; validRows: number; errorRows: number; warningRows: number };
  mapping: Record<string, number>;
  missingColumns: string[];
  issues: EntityImportIssue[];
  valid: Array<Record<string, string>>;
  errorReportCsv: string | null;
}
export interface SchoolImportResult {
  ok: boolean;
  created: number;
  updated: number;
  totalValid: number;
  /** Ids of the schools that persisted — used to reconcile the provisioning batch. */
  createdIds?: string[];
}
export interface TeacherImportResult {
  ok: boolean;
  /** New teachers — invite email enqueued; account created on accept. */
  invited: number;
  /** A pending invite already existed (idempotent re-run). */
  alreadyInvited: number;
  /** Existing accounts updated in place. */
  updated: number;
  /** Existing teachers (re)assigned to a school. */
  assigned: number;
  /** Invite emails successfully handed to comms. */
  emailsSent: number;
  totalValid: number;
  unresolvedSchools: string[];
}

export const validateSchoolImport = (csvText: string) =>
  viaServiceWrite<EntityImportValidation, EntityImportValidation>(
    "admin",
    "/api/admin-svc/schools/import/validate",
    { method: "POST", body: { csvText } },
    (w) => w,
    adminBackendUnavailable,
  );
export const runSchoolImport = (csvText: string) =>
  viaServiceWrite<SchoolImportResult, SchoolImportResult>(
    "admin",
    "/api/admin-svc/schools/import/run",
    { method: "POST", body: { csvText } },
    (w) => w,
    adminBackendUnavailable,
  );
export const validateTeacherImport = (csvText: string) =>
  viaServiceWrite<EntityImportValidation, EntityImportValidation>(
    "admin",
    "/api/admin-svc/teachers/import/validate",
    { method: "POST", body: { csvText } },
    (w) => w,
    adminBackendUnavailable,
  );
export const runTeacherImport = (csvText: string) =>
  viaServiceWrite<TeacherImportResult, TeacherImportResult>(
    "admin",
    "/api/admin-svc/teachers/import/run",
    { method: "POST", body: { csvText } },
    (w) => w,
    adminBackendUnavailable,
  );

// School staff (teachers) — real identity-svc /api/school/teachers. The
// SCHOOL_ADMIN's school id is pinned from their JWT (no schoolId in URL); the
// optional schoolId query param is for platform admins inspecting a specific
// school. Returns active teachers and pending invitations together — the
// invitation lifecycle (invite / revoke) uses the same token-hashed,
// single-use, recipient-sets-password flow as district staff invitations.
export interface SchoolTeacherRow {
  id: string;
  email: string | null;
  name: string | null;
  deactivatedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}
/** The SEPARATED invitation states (admin-estate finding 7): a stored row
 *  proves persistence only — these say what is actually true about the
 *  email. Mirrors @aivo/admin-contracts INVITATION_STATES. */
export type SchoolInviteState =
  | "persisted"
  | "email_queued"
  | "email_delivered"
  | "email_failed"
  | "accepted"
  | "expired"
  | "revoked";
export interface SchoolInviteDelivery {
  queued: number;
  accepted: number;
  failed: number;
  retryable: boolean;
}
export interface SchoolPendingInvite {
  id: string;
  email: string;
  name: string | null;
  expiresAt: string;
  createdAt: string;
  /** Delivery truth per invite; null when no email was ever enqueued. */
  delivery: SchoolInviteDelivery | null;
  state: SchoolInviteState;
}
export interface SchoolStaffResponse {
  school: { id: string; name: string };
  teachers: SchoolTeacherRow[];
  pendingInvites: SchoolPendingInvite[];
}
/** Wire shape of the AdminOperationSummary every lifecycle mutation returns
 *  alongside its payload (@aivo/admin-contracts/operation). */
export interface AdminOperationSummaryWire {
  operationId: string;
  persistenceStatus: "committed" | "rolled_back";
  auditStatus: "pending" | "confirmed" | "delayed" | "failed";
  deliveryStatus: "none" | "queued" | "delivering" | "delivered" | "partial" | "failed";
  result: string;
  receiptPath: string;
  replayed?: boolean;
}
function schoolStaffQs(schoolId?: string | null): string {
  return schoolId ? `?schoolId=${encodeURIComponent(schoolId)}` : "";
}
export const listSchoolTeachers = (schoolId?: string | null) =>
  viaService<SchoolStaffResponse, SchoolStaffResponse>(
    "identity",
    `/api/school/teachers${schoolStaffQs(schoolId)}`,
    (w) => w,
    identityBackendUnavailable,
  );
/** One PAGE of the staff directory (server-searched, cursor-paginated —
 *  mirrors the learner directory contract). At 5,000-staff scale the
 *  browser never downloads the full staff list: the palette asks for its
 *  8 hits and the directory for one page. Pending invites ride the first
 *  page only. */
export interface SchoolStaffPageWire {
  school: { id: string; name: string };
  rows: SchoolTeacherRow[];
  total: number;
  /** 0-based index of the first row (for "51–100 of N" ranges). */
  offset: number;
  asOf: string;
  nextCursor: string | null;
  prevCursor: string | null;
  serverSearched: true;
  pendingInvites?: SchoolPendingInvite[];
}
export const fetchSchoolStaffPage = (
  schoolId: string | null | undefined,
  opts: { q?: string; cursor?: string | null; limit?: number; sort?: string; dir?: "asc" | "desc" } = {},
) => {
  const params = new URLSearchParams();
  if (schoolId) params.set("schoolId", schoolId);
  params.set("limit", String(opts.limit ?? 50));
  if (opts.q) params.set("q", opts.q);
  if (opts.cursor) params.set("cursor", opts.cursor);
  if (opts.sort) params.set("sort", opts.sort);
  if (opts.dir) params.set("dir", opts.dir);
  return viaService<SchoolStaffPageWire, SchoolStaffPageWire>(
    "identity",
    `/api/school/teachers?${params.toString()}`,
    (w) => w,
    identityBackendUnavailable,
  );
};

/** Durable saved directory views (Prompt 5, item 8). A view's `query` is
 *  the surface's URL-PARAM representation (string → string): applying one
 *  replays those params through the surface's own validator, so a stale
 *  stored view degrades to defaults instead of crashing the directory.
 *  Rows live server-side (admin_saved_views) — they survive logout/login
 *  and follow the administrator across devices by construction. */
export type SchoolSavedViewSurface = "school-learners" | "school-staff";
export interface SchoolSavedViewWire {
  id: string;
  surface: string;
  label: string;
  query: Record<string, string>;
  shared: boolean;
  /** True when the caller owns this view (owners may delete personal views). */
  own: boolean;
  /** Set only on shared views owned by a colleague. */
  ownerName: string | null;
  updatedAt: string;
}
export const fetchSchoolSavedViews = (
  schoolId: string | null | undefined,
  surface: SchoolSavedViewSurface,
) => {
  const params = new URLSearchParams({ surface });
  if (schoolId) params.set("schoolId", schoolId);
  return viaService<{ views: SchoolSavedViewWire[] }, SchoolSavedViewWire[]>(
    "identity",
    `/api/school/views?${params.toString()}`,
    (w) => w.views ?? [],
    identityBackendUnavailable,
  );
};
export const saveSchoolSavedView = (
  schoolId: string | null | undefined,
  view: { surface: SchoolSavedViewSurface; label: string; query: Record<string, string>; shared?: boolean },
) =>
  viaServiceWrite<{ view: SchoolSavedViewWire }, SchoolSavedViewWire>(
    "identity",
    `/api/school/views${schoolStaffQs(schoolId)}`,
    { method: "POST", body: view },
    (w) => w.view,
    identityBackendUnavailable,
  );
export const deleteSchoolSavedView = (viewId: string, schoolId?: string | null) =>
  viaServiceWrite<{ ok: boolean }, { ok: boolean }>(
    "identity",
    `/api/school/views/${encodeURIComponent(viewId)}${schoolStaffQs(schoolId)}`,
    { method: "DELETE" },
    (w) => ({ ok: Boolean(w.ok) }),
    identityBackendUnavailable,
  );
export interface SchoolTeacherInvite {
  invite: {
    id: string;
    email: string;
    name: string;
    role: "TEACHER";
    schoolId: string;
    expiresAt: string;
  };
  /** One-time copy-link URL — present on FRESH creates only (an idempotent
   *  replay deliberately omits it; use the link endpoint, which rotates). */
  inviteUrl?: string;
  /** Truthful lifecycle summary: persisted + audit-confirmed + email QUEUED
   *  (not "sent"). The UI must render success from this, not assume it. */
  operation?: AdminOperationSummaryWire;
}
export const inviteSchoolTeacher = (
  input: { email: string; name: string; schoolId?: string | null; idempotencyKey?: string },
) =>
  viaServiceWrite<SchoolTeacherInvite, SchoolTeacherInvite>(
    "identity",
    `/api/school/teachers${schoolStaffQs(input.schoolId)}`,
    {
      method: "POST",
      body: { email: input.email, name: input.name },
      headers: input.idempotencyKey ? { "idempotency-key": input.idempotencyKey } : undefined,
    },
    (w) => w,
    identityBackendUnavailable,
  );
/** Resend a pending invite: rotates the token (earlier links stop working)
 *  and queues a fresh email through the durable outbox. 429 = cooldown. */
export const resendSchoolTeacherInvite = (inviteId: string, schoolId?: string | null) =>
  viaServiceWrite<
    { ok: boolean; invite: { id: string; expiresAt: string }; operation?: AdminOperationSummaryWire },
    { ok: boolean; invite: { id: string; expiresAt: string }; operation?: AdminOperationSummaryWire }
  >(
    "identity",
    `/api/school/teachers/invites/${encodeURIComponent(inviteId)}/resend${schoolStaffQs(schoolId)}`,
    { method: "POST" },
    (w) => w,
    identityBackendUnavailable,
  );
/** Fresh copy-link for a pending invite. ROTATES the token — the emailed
 *  link and any earlier copies stop working; audited server-side. */
export const createSchoolTeacherInviteLink = (inviteId: string, schoolId?: string | null) =>
  viaServiceWrite<
    { ok: boolean; inviteUrl: string; expiresAt: string; operation?: AdminOperationSummaryWire },
    { ok: boolean; inviteUrl: string; expiresAt: string; operation?: AdminOperationSummaryWire }
  >(
    "identity",
    `/api/school/teachers/invites/${encodeURIComponent(inviteId)}/link${schoolStaffQs(schoolId)}`,
    { method: "POST" },
    (w) => w,
    identityBackendUnavailable,
  );
/**
 * District admin provisions a staff member (§24): teachers, therapists,
 * caregivers, **and** school-leadership roles (school admin, SPED lead). Issues
 * a single-use token-hashed invite (identity-svc `POST /api/district/staff`) +
 * email; the recipient sets a password at /accept-invite to create the account.
 */
export type DistrictStaffRole = "TEACHER" | "SCHOOL_ADMIN" | "SPED_LEAD" | "THERAPIST" | "CAREGIVER";
export interface DistrictStaffInvite {
  invite: { id: string; email: string; name: string; role: DistrictStaffRole; schoolId: string | null; expiresAt: string };
}
export const inviteDistrictStaff = (input: {
  name: string;
  email: string;
  role: DistrictStaffRole;
  schoolId?: string | null;
}) =>
  viaServiceWrite<DistrictStaffInvite, DistrictStaffInvite>(
    "identity",
    "/api/district/staff",
    { method: "POST", body: { name: input.name, email: input.email, role: input.role, schoolId: input.schoolId ?? undefined } },
    (w) => w,
    identityBackendUnavailable,
  );
export const deactivateDistrictStaff = (id: string, options: AccessMutationOptions) =>
  strictAccessResult(viaServiceWrite<unknown, ReturnType<typeof parseAccessMutation>>(
    "identity",
    `/api/district/staff/${encodeURIComponent(id)}/deactivate`,
    { method: "POST", body: { reason: options.reason }, headers: accessMutationHeaders(options), accessMutation: true },
    parseAccessMutation,
    identityBackendUnavailable,
  ));
export const deactivateSchoolTeacher = (id: string, schoolId?: string | null, options: AccessMutationOptions = { idempotencyKey: crypto.randomUUID() }) =>
  strictAccessResult(viaServiceWrite<unknown, ReturnType<typeof parseAccessMutation>>(
    "identity",
    `/api/school/teachers/${encodeURIComponent(id)}/deactivate${schoolStaffQs(schoolId)}`,
    { method: "POST", body: { reason: options.reason }, headers: accessMutationHeaders(options), accessMutation: true },
    parseAccessMutation,
    identityBackendUnavailable,
  ));
export const revokeSchoolTeacherInvite = (inviteId: string, schoolId?: string | null, options: AccessMutationOptions = { idempotencyKey: crypto.randomUUID() }) =>
  strictAccessResult(viaServiceWrite<unknown, ReturnType<typeof parseInviteRevocation>>(
    "identity",
    `/api/school/teachers/invites/${encodeURIComponent(inviteId)}${schoolStaffQs(schoolId)}`,
    { method: "DELETE", headers: accessMutationHeaders(options), accessMutation: true },
    parseInviteRevocation,
    identityBackendUnavailable,
  ));

// ---------- Round 2: school directory + action endpoints (real backings) ----------

/** Tenant therapist DIRECTORY (identity-svc, StaffRead-gated; Round 3).
 *  Therapists serve at tenant level in this codebase, so this is every
 *  therapist a caseload could be rebalanced to — deactivated rows carry
 *  their deactivatedAt so consumers filter honestly. */
export interface SchoolTherapistRow {
  id: string;
  email: string | null;
  name: string | null;
  schoolId: string | null;
  deactivatedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}
export const listSchoolTherapists = () =>
  viaService<{ therapists?: SchoolTherapistRow[] }, SchoolTherapistRow[]>(
    "identity",
    "/api/school/therapists",
    (w) => (Array.isArray(w?.therapists) ? w.therapists : []),
    identityBackendUnavailable,
  );

/** The caller's OWN durable school assignments with real names (Round 3) —
 *  the read model behind the in-tenant campus switcher. What this returns
 *  is exactly what `hasSchoolAssignment` authorizes on school routes. */
export interface MySchoolAssignment {
  schoolId: string;
  schoolName: string | null;
  role: string;
}
export const listMySchoolAssignments = () =>
  viaService<
    { assignments?: MySchoolAssignment[]; primarySchoolId?: string | null },
    { assignments: MySchoolAssignment[]; primarySchoolId: string | null }
  >(
    "identity",
    "/api/school/assignments",
    (w) => ({
      assignments: Array.isArray(w?.assignments) ? w.assignments : [],
      primarySchoolId: w?.primarySchoolId ?? null,
    }),
    identityBackendUnavailable,
  );

/** Full school learner directory (identity-svc, LearnerRead-gated). LEGACY
 *  shape: the endpoint answers the unpaginated roster when called without
 *  directory params. Kept until every caller migrates to
 *  `fetchSchoolLearnerPage` (contract C-1) below. */
export interface SchoolLearnerDirectoryRow {
  id: string;
  userId: string | null;
  name: string;
  gradeLevel: string | null;
  schoolId: string | null;
}
export const listSchoolLearnersDirectory = (schoolId?: string | null) =>
  viaService<{ learners?: SchoolLearnerDirectoryRow[] }, SchoolLearnerDirectoryRow[]>(
    "identity",
    `/api/school/learners${schoolStaffQs(schoolId)}`,
    (w) => (Array.isArray(w?.learners) ? w.learners : []),
    identityBackendUnavailable,
  );

/**
 * Paged, SERVER-searched school learner directory (contract C-1). The same
 * identity-svc route answers a GridPage-shaped envelope when directory
 * params are present: search, sort, view filters and pagination all run in
 * SQL, so the browser never downloads a full roster to filter it. `baseline`
 * comes from the real learner_profiles table; `enrollment` has no
 * source-of-record column anywhere and is null + named in `missingSources`
 * — never fabricated.
 */
export interface SchoolLearnerPageRowWire {
  id: string;
  userId: string | null;
  name: string;
  gradeLevel: string | null;
  schoolId: string | null;
  enrollment: string | null;
  baseline: string | null;
  seat?: { assigned: boolean; planId?: string | null } | null;
}
export interface SchoolLearnerPageWire {
  school?: { id: string; name: string };
  rows: SchoolLearnerPageRowWire[];
  total: number;
  asOf: string;
  nextCursor: string | null;
  prevCursor: string | null;
  serverSearched: boolean;
  missingSources: string[];
  hiddenColumns: { key: string; label: string; reason: string }[];
}
export const fetchSchoolLearnerPage = (
  schoolId: string | null | undefined,
  params: { q?: string; cursor?: string; limit?: number; sort?: string; dir?: string; view?: string },
) => {
  const qs = new URLSearchParams();
  if (schoolId) qs.set("schoolId", schoolId);
  qs.set("limit", String(params.limit ?? 50));
  if (params.q) qs.set("q", params.q);
  if (params.cursor) qs.set("cursor", params.cursor);
  if (params.sort) qs.set("sort", params.sort);
  if (params.dir) qs.set("dir", params.dir);
  if (params.view && params.view !== "all") qs.set("view", params.view);
  return viaService<SchoolLearnerPageWire, SchoolLearnerPageWire>(
    "identity",
    `/api/school/learners?${qs.toString()}`,
    (w) => w,
    identityBackendUnavailable,
  );
};

/** Roster mutation behind the "resolve roster conflict" work-queue action.
 *  The response is the server's read-back of the changed roster — the UI
 *  re-renders from it (and a follow-up roster GET), never from an echo. */
export const updateSchoolClassroomRoster = (
  schoolId: string,
  classroomId: string,
  changes: {
    addLearnerIds?: string[];
    removeLearnerIds?: string[];
    addCoTeacherIds?: string[];
    removeCoTeacherIds?: string[];
  },
) =>
  viaServiceWrite<
    { ok: boolean; classroom: { id: string; learnerIds: string[]; coTeacherIds: string[]; updatedAt?: string } },
    { ok: boolean; classroom: { id: string; learnerIds: string[]; coTeacherIds: string[]; updatedAt?: string } }
  >(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/classrooms/${encodeURIComponent(classroomId)}/roster`,
    { method: "POST", body: changes },
    (w) => w,
    adminBackendUnavailable,
  );

/** Escalate a REAL IEP review deadline to the school's admins (durable
 *  task-center rows + hash-chained audit; admin-svc verifies the deadline). */
export interface IepEscalationReceipt {
  escalated: boolean;
  alreadyEscalated?: boolean;
  learnerId: string;
  reviewDate: string;
  notified: Array<{ taskId: string; userId: string }>;
  deduped: number;
}
export const escalateIepDeadline = (schoolId: string, learnerId: string, note?: string) =>
  viaServiceWrite<IepEscalationReceipt, IepEscalationReceipt>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/iep/${encodeURIComponent(learnerId)}/escalate`,
    { method: "POST", body: note ? { note } : {} },
    (w) => w,
    adminBackendUnavailable,
  );

/** Resend the consent request for a learner with a VERIFIED consent gap.
 *  Errors surface as-is: 409 consent_already_active / resend_rate_limited,
 *  502/503 when comms can't deliver — no fake success, ever. */
export interface ConsentResendReceipt {
  sent: boolean;
  learnerId: string;
  parentId: string;
  notificationId: string | null;
  sentAt: string;
}
export const resendConsentRequest = (schoolId: string, learnerId: string) =>
  viaServiceWrite<ConsentResendReceipt, ConsentResendReceipt>(
    "admin",
    `/admin/schools/${encodeURIComponent(schoolId)}/consent/${encodeURIComponent(learnerId)}/resend`,
    { method: "POST", body: {} },
    (w) => w,
    adminBackendUnavailable,
  );

/** Atomic caseload rebalance (family-svc owns caseload_assignments): ends the
 *  active assignment and creates the new one in ONE transaction; the returned
 *  rows are the server read-back. Reason is required (audit trail). */
export interface CaseloadReassignReceipt {
  ended: string;
  assignment: {
    id: string;
    therapistUserId: string;
    learnerId: string;
    organizationId: string | null;
    schoolId: string | null;
    status: string;
  };
}
export const reassignCaseload = (assignmentId: string, toTherapistUserId: string, reason: string) =>
  viaServiceWrite<CaseloadReassignReceipt, CaseloadReassignReceipt>(
    "family",
    `/api/access/caseload/${encodeURIComponent(assignmentId)}/reassign`,
    { method: "POST", body: { toTherapistUserId, reason } },
    (w) => w,
    () =>
      unavailable<CaseloadReassignReceipt>(
        "FAMILY_SERVICE_UNAVAILABLE",
        "Caseload changes are unavailable right now.",
        "AIVO-FAMILY-503",
      ),
  );

// ---------- Round 2: baseline policy locks + exceptions (assessment-svc) ----------

function assessmentBackendUnavailable<T>(): Promise<Result<T>> {
  return unavailable<T>(
    "ASSESSMENT_BACKEND_UNAVAILABLE",
    "Assessment backend is unavailable.",
    "AIVO-ASSESS-503",
  );
}

/** Tenant aggregate of org-mandated, non-waivable requirement rows — what
 *  "inherited policy locks" truthfully are (same-tenant stamped enforcement). */
export interface BaselinePolicyLocks {
  tenantId: string;
  asOf: string;
  lockedRequirements: number;
  learnersUnderOrgPolicy: number;
  policySources: number;
  policyVersions: number;
  waivedLockedRequirements: number;
  pendingExceptions: number;
  rows?: BaselinePolicyLockRow[];
  rowsTruncated?: boolean;
}
export interface BaselinePolicyLockRow {
  requirementId: string;
  learnerId: string;
  learnerName: string;
  evidenceType: string;
  source: string;
  dueAt: string | null;
  policyHash: string;
  pendingExceptionId: string | null;
}
function locksQs(opts: { includeRows?: boolean; limit?: number }): string {
  return opts.includeRows ? `?include=rows&limit=${opts.limit ?? 25}` : "";
}
export const getBaselinePolicyLocks = (opts: { includeRows?: boolean; limit?: number } = {}) =>
  viaService<BaselinePolicyLocks, BaselinePolicyLocks>(
    "assessment",
    `/api/assessments/baseline-policy-locks${locksQs(opts)}`,
    (w) => w,
    assessmentBackendUnavailable,
  );

export interface PolicyExceptionRow {
  id: string;
  requirementId: string;
  learnerId: string;
  learnerName: string;
  templateId: string | null;
  templateName: string | null;
  reason: string;
  status: "pending" | "approved" | "denied" | "revoked";
  requestedBy: string;
  requestedRole: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  evidenceType: string;
  requirementSource: string;
  createdAt: string;
}
function exceptionsQs(status?: string): string {
  return status ? `?status=${encodeURIComponent(status)}` : "";
}
export const listPolicyExceptions = (status?: string) =>
  viaService<{ exceptions?: PolicyExceptionRow[] }, PolicyExceptionRow[]>(
    "assessment",
    `/api/assessments/baseline-policy-exceptions${exceptionsQs(status)}`,
    (w) => (Array.isArray(w?.exceptions) ? w.exceptions : []),
    assessmentBackendUnavailable,
  );
export const requestPolicyException = (requirementId: string, reason: string) =>
  viaServiceWrite<{ exception: PolicyExceptionRow }, { exception: PolicyExceptionRow }>(
    "assessment",
    "/api/assessments/baseline-policy-exceptions",
    { method: "POST", body: { requirementId, reason } },
    (w) => w,
    assessmentBackendUnavailable,
  );
/** Approve requires a fresh step-up grant (`config:update`) — forwarded as
 *  x-step-up-token; the backend consumes the single-use jti. Deny is a
 *  decision with a reason, no step-up (doc 03 specifies approve only). */
export interface PolicyExceptionDecision {
  exception: PolicyExceptionRow;
  readiness?: { canStart: boolean; canFinalize: boolean } | null;
}
type PolicyExceptionDecisionWire = PolicyExceptionDecision & { requirement?: unknown };
export const approvePolicyException = (
  exceptionId: string,
  decisionReason: string,
  stepUpToken?: string,
) =>
  viaServiceWrite<PolicyExceptionDecisionWire, PolicyExceptionDecision>(
    "assessment",
    `/api/assessments/baseline-policy-exceptions/${encodeURIComponent(exceptionId)}/approve`,
    {
      method: "POST",
      body: { decisionReason },
      ...(stepUpToken ? { headers: { "x-step-up-token": stepUpToken } } : {}),
    },
    (w) => w,
    assessmentBackendUnavailable,
  );
export const denyPolicyException = (exceptionId: string, decisionReason: string) =>
  viaServiceWrite<PolicyExceptionDecisionWire, PolicyExceptionDecision>(
    "assessment",
    `/api/assessments/baseline-policy-exceptions/${encodeURIComponent(exceptionId)}/deny`,
    { method: "POST", body: { decisionReason } },
    (w) => w,
    assessmentBackendUnavailable,
  );
// ---------- platform security policy / system health / tenant record (admin-svc) ----------
// The /admin/settings surface is wired STRAIGHT through the BFF to admin-svc —
// no local success is ever fabricated here. Authorization is owned by the
// backend: the platform namespace admits platform operators (and any
// identity-granted `platform:read` / `tenant:read` holders) and 403s everyone
// else, which AdminSettingsClient renders as an explicit "managed by platform
// operators" state instead of pretending a policy loaded or saved. Org-scoped
// settings remain under `/api/district/settings` (`getDistrictSettings`).

/** Platform-wide admin policy toggles, read from the durable admin-svc settings store. */
export const getAdminSettings = () =>
  viaService<Partial<AdminSettings> | null, AdminSettings>(
    "admin",
    "/api/admin-svc/settings/platform",
    (w) => ({
      adminMfaRequired: w?.adminMfaRequired !== false,
      auditLogging: w?.auditLogging !== false,
      scheduledExports: w?.scheduledExports === true,
    }),
    adminBackendUnavailable,
  );

/**
 * Persist the platform-wide "admins must use MFA" policy. The write is
 * hash-chain audited server-side; success reflects the SERVER-confirmed value,
 * so the toggle can never show a state the backend did not store.
 */
export const setAdminMfaRequired = (enabled: boolean) =>
  viaServiceWrite<{ enabled?: boolean } | null, { enabled: boolean }>(
    "admin",
    "/api/admin-svc/settings/admin-mfa-required",
    { method: "POST", body: { enabled } },
    (w) => ({ enabled: Boolean(w?.enabled) }),
    adminBackendUnavailable,
  );

/**
 * Live platform system health — admin-svc aggregates real tenant/user/learner/
 * lesson-run/AI-usage reads and names any degraded source, adapted here into
 * per-domain status rows for the settings console.
 */
export const getAdminSystemHealth = () =>
  viaService<AdminPlatformHealth, AdminService[]>(
    "admin",
    "/api/admin-svc/platform/system-health",
    adaptAdminSystemHealth,
    adminBackendUnavailable,
  );

/** Compact tenant record for the settings console's organization card. */
export interface AdminTenantRecord {
  id: string;
  name: string;
  type: string;
  status: string;
  createdAt: string | null;
  userCount: number;
  learnerCount: number;
}

/** One tenant's record from the admin-svc tenant route (proxied to identity-svc). */
export const getAdminTenant = (id: string) =>
  viaService<Record<string, unknown> | null, AdminTenantRecord>(
    "admin",
    `/api/admin-svc/tenants/${encodeURIComponent(id)}`,
    (w) => ({
      id: String(w?.id ?? id),
      name: String(w?.name ?? ""),
      type: String(w?.type ?? ""),
      status: String(w?.status ?? ""),
      createdAt: typeof w?.createdAt === "string" ? w.createdAt : null,
      userCount: Number(w?.userCount ?? 0),
      learnerCount: Number(w?.learnerCount ?? 0),
    }),
    adminBackendUnavailable,
  );

// ---------- Living IEP (IEPLifecycle.dc.html) — REAL backend ----------
// Staff + read-scoped parent. null = no access / no IEP on file → PermissionDenied.
export const getLivingIep = (id: ID) => call<LivingIEP | null>(`/api/iep/${encodeURIComponent(id)}`);
export const listGoalBank = (query?: string) => {
  const qs = query ? `?q=${encodeURIComponent(query)}` : "";
  return call<GoalBankItem[]>(`/api/goal-bank${qs}`);
};
/** Record an N-of-M team agreement on an AIVO-proposed update; applies at N (server-enforced). */
export const agreeProposal = (iepId: ID, proposalId: ID) =>
  call<{ agreed: number; needed: number; status: string; applied: boolean }>(`/api/iep/${encodeURIComponent(iepId)}/proposal/${encodeURIComponent(proposalId)}/agree`, { method: "POST", body: "{}" });
export const requestSignature = (iepId: ID, signerId: ID) =>
  call<{ requested: true }>(`/api/iep/${encodeURIComponent(iepId)}/signature`, { method: "POST", body: JSON.stringify({ signerId }) });
export const generatePwn = (iepId: ID) => call<{ generated: true; url: string }>(`/api/iep/${encodeURIComponent(iepId)}/pwn`, { method: "POST", body: "{}" });
/** Real export (F-12): returns a same-origin download URL + filename (server-rendered printable IEP doc). */
export const exportIep = (iepId: ID) => call<{ url: string; filename: string }>(`/api/iep/${encodeURIComponent(iepId)}/export`, { method: "POST", body: "{}" });

// ---------- Living IEP authoring writes (F-03 / F-11 / F-24 / F-04) — REAL persistence ----------
export interface AddIepGoalInput {
  domain: string; standard?: string; text: string;
  baseline?: string; target?: string; measure?: string; probesLabel?: string; objectives?: number; goalBankId?: string;
}
export interface IepGoalRow { id: ID; domain: string; standard: string; text: string; statusKind: string; statusLabel: string; pct: number; baseline: string; target: string; measure: string; probesLabel: string; objectives: number; }
/** Add a real annual goal to the IEP (used by "Add suggested goal" and "Add from goal bank"). */
export const addIepGoal = (learnerId: ID, input: AddIepGoalInput) =>
  call<{ goal: IepGoalRow }>(`/api/iep/${encodeURIComponent(learnerId)}/goal`, { method: "POST", body: JSON.stringify(input) });
/** Log a real manual progress observation on a goal; recomputes + persists the blended pct + status. */
export const logIepGoalProgress = (learnerId: ID, goalId: ID, value: number, note?: string) =>
  call<{ goal: { id: ID; pct: number; statusKind: string; statusLabel: string } }>(`/api/iep/${encodeURIComponent(learnerId)}/goal/${encodeURIComponent(goalId)}/progress`, { method: "POST", body: JSON.stringify({ value, note }) });
/** Unified manual + probe + AI progress timeline for one goal (most recent first) — version history. */
export interface IepGoalTimelineEntry { source: string; value: number; note: string; observedAt: string }
export const getIepGoalTimeline = (learnerId: ID, goalId: ID) =>
  call<IepGoalTimelineEntry[]>(`/api/iep/${encodeURIComponent(learnerId)}/goal/${encodeURIComponent(goalId)}/timeline`);
/** Add a real accommodation (or modification) to the IEP. */
export const addIepAccommodation = (learnerId: ID, input: { name: string; detail?: string; kind?: "accommodation" | "modification" }) =>
  call<{ accommodation: { id: ID; name: string; detail: string; enabled: boolean } }>(`/api/iep/${encodeURIComponent(learnerId)}/accommodation`, { method: "POST", body: JSON.stringify(input) });
/** Toggle an accommodation on/off (persisted — survives reload). */
export const toggleIepAccommodation = (learnerId: ID, accommodationId: ID, enabled: boolean) =>
  call<{ accommodation: { id: ID; name: string; detail: string; enabled: boolean } }>(`/api/iep/${encodeURIComponent(learnerId)}/accommodation/${encodeURIComponent(accommodationId)}`, { method: "PATCH", body: JSON.stringify({ enabled }) });
/** Edit a present-levels (PLAAFP) narrative (persisted + revisioned). */
export const editIepPlaafp = (learnerId: ID, plaafpId: ID, text: string) =>
  call<{ plaafp: { id: ID; area: string; text: string } }>(`/api/iep/${encodeURIComponent(learnerId)}/plaafp/${encodeURIComponent(plaafpId)}`, { method: "PATCH", body: JSON.stringify({ text }) });
/** Record an amendment (revision + real PWN artifact). */
export const amendIep = (learnerId: ID, summary: string) =>
  call<{ amended: true; pwnUrl: string }>(`/api/iep/${encodeURIComponent(learnerId)}/amend`, { method: "POST", body: JSON.stringify({ summary }) });
/** Schedule a real IEP meeting (persisted; appears on reload). */
export const scheduleIepMeeting = (learnerId: ID, input: { title: string; scheduledFor: string; detail?: string }) =>
  call<{ meeting: { id: ID; title: string; detail: string; scheduledFor: string; tagKind: string } }>(`/api/iep/${encodeURIComponent(learnerId)}/meeting`, { method: "POST", body: JSON.stringify(input) });
/** Capture a REAL e-signature (F-24): stores a signature record + signer + typed name + timestamp. */
export const captureIepSignature = (learnerId: ID, signerId: ID, typedName: string, consentStatement?: string) =>
  call<{ signatureId: ID; signerId: ID; signed: true; signedAt: string }>(`/api/iep/${encodeURIComponent(learnerId)}/signature`, { method: "POST", body: JSON.stringify({ signerId, typedName, consentStatement }) });
/**
 * @deprecated ADR 0010 — the direct promote path now delegates to the server-enforced
 * activation gate and FAILS CLOSED unless every review/approval/consent/signature/
 * compliance condition holds. Use `getActivationGate` + `activateIep` instead.
 */
export const promoteIepToActive = (learnerId: ID, profileId?: ID) =>
  call<{ profileId: ID; status: "active"; alreadyActive: boolean }>(`/api/iep/${encodeURIComponent(learnerId)}/promote`, { method: "POST", body: JSON.stringify({ profileId }) });

// ---------- ADR 0010 — automated IEP lifecycle (readiness → generation → review → activation → recommendations) ----------

export interface IepReadinessRequirement {
  evidenceType: string; required: boolean;
  status: "pending" | "in_progress" | "complete" | "stale" | "waived" | "not_applicable";
  responsibleRole: string; responsiblePersonId: string;
  sourceKind: string; sourceId: string;
  submittedVersion: number | null; submittedAt: string | null; expiresAt: string | null;
  waived: boolean; waiverReason: string;
}
export interface IepReadinessReport {
  learnerId: ID; profileId: ID; lifecycleState: string;
  policy: { id: string; name: string; version: number };
  requirements: IepReadinessRequirement[];
  readinessPct: number; blocking: string[]; ready: boolean;
  evidenceSnapshotId?: string; evidenceSetVersion?: number;
}
/** The evidence-readiness checklist (idempotent read; null = no workflow opened yet). */
export const getIepReadiness = (learnerId: ID) =>
  call<IepReadinessReport | null>(`/api/iep/${encodeURIComponent(learnerId)}/readiness`);
/** Force a readiness re-evaluation (staff; opens the workflow head when missing). */
export const evaluateIepReadiness = (learnerId: ID) =>
  call<IepReadinessReport | null>(`/api/iep/${encodeURIComponent(learnerId)}/readiness`, { method: "POST", body: "{}" });
/** Waive (or revoke a waiver on) an evidence requirement — staff, reason required, audited. */
export const waiveIepRequirement = (learnerId: ID, evidenceType: string, reason: string, revoke?: boolean) =>
  call<IepReadinessReport | null>(`/api/iep/${encodeURIComponent(learnerId)}/readiness/waive`, { method: "POST", body: JSON.stringify({ evidenceType, reason, revoke }) });

export interface IepGenerationAttempt {
  id: ID; status: "queued" | "running" | "succeeded" | "failed" | "dead_letter";
  attempts: number; maxAttempts: number; model: string; promptVersion: string;
  latencyMs: number; correlationRef: string; error: string; resultVersionId: string;
  startedAt: string | null; completedAt: string | null; createdAt: string;
}
/** Latest AI-generation attempts (pipeline status + GEN-XXXX-XX failure refs). */
export const listIepGenerations = (learnerId: ID) =>
  call<IepGenerationAttempt[]>(`/api/iep/${encodeURIComponent(learnerId)}/generation`);
/** Retry a failed generation (staff action from the failure card). */
export const retryIepGeneration = (learnerId: ID, generationId?: ID) =>
  call<{ status: string; generationId?: ID; versionId?: ID; correlationRef?: string; error?: string }>(`/api/iep/${encodeURIComponent(learnerId)}/generation`, { method: "POST", body: JSON.stringify({ generationId }) });

export interface IepVersionSummary {
  id: ID; versionNumber: number; versionHash: string; source: string; status: string;
  createdByKind: string; createdBy: string; changeSummary: string; evidenceSnapshotId: string;
  hasArtifact: boolean; activatedAt: string | null; supersededAt: string | null; createdAt: string;
}
/** The immutable version timeline (v0 = the untouched AI draft). */
export const listIepVersions = (learnerId: ID) =>
  call<IepVersionSummary[]>(`/api/iep/${encodeURIComponent(learnerId)}/versions`);
/** Full immutable version content (for review + version compare). */
export const getIepVersion = (learnerId: ID, versionId: ID) =>
  call<(IepVersionSummary & { parentVersionId: string; aiMeta: Record<string, unknown>; content: Record<string, unknown> }) | null>(`/api/iep/${encodeURIComponent(learnerId)}/versions/${encodeURIComponent(versionId)}`);
/** Same-origin URL for the immutable signed activation artifact. */
export const iepArtifactUrl = (learnerId: ID, versionId: ID) =>
  `/api/iep/${encodeURIComponent(learnerId)}/artifact/${encodeURIComponent(versionId)}`;

export interface IepComment {
  id: ID; profileId: ID; versionId: string; learnerId: ID; sectionKey: string; itemRef: string;
  authorId: string; authorRole: string;
  kind: "comment" | "suggest_edit" | "request_clarification" | "change_request";
  body: string; suggestedPatch: Record<string, unknown>;
  status: "open" | "resolved" | "accepted" | "rejected" | "withdrawn";
  blocking: boolean; parentId: string; resolvedBy: string; resolutionNote: string;
  resolvedAt: string | null; createdAt: string;
}
/** Threaded, version-scoped review discussion for a learner's IEP. */
export const listIepComments = (learnerId: ID, filter?: { versionId?: ID; sectionKey?: string }) => {
  const qs = new URLSearchParams();
  if (filter?.versionId) qs.set("versionId", filter.versionId);
  if (filter?.sectionKey) qs.set("sectionKey", filter.sectionKey);
  const q = qs.toString();
  return call<IepComment[]>(`/api/iep/${encodeURIComponent(learnerId)}/comments${q ? `?${q}` : ""}`);
};
/** Add a comment / suggested edit (typed patch) / clarification request / BLOCKING change request. */
export const addIepComment = (learnerId: ID, input: { versionId: ID; sectionKey: string; itemRef?: string; kind?: IepComment["kind"]; body: string; suggestedPatch?: unknown; parentId?: ID }) =>
  call<IepComment>(`/api/iep/${encodeURIComponent(learnerId)}/comments`, { method: "POST", body: JSON.stringify(input) });
/** accept (applies the typed patch as a NEW immutable version) | reject | resolve. */
export const actOnIepComment = (learnerId: ID, commentId: ID, action: "accept" | "reject" | "resolve", note?: string) =>
  call<Record<string, unknown>>(`/api/iep/${encodeURIComponent(learnerId)}/comments/${encodeURIComponent(commentId)}`, { method: "POST", body: JSON.stringify({ action, note }) });
/** Mark a section reviewed for a version (per-reviewer, idempotent). */
export const markIepSectionReviewed = (learnerId: ID, versionId: ID, sectionKey: string) =>
  call<{ versionId: ID; sectionKey: string; reviewedSections: string[] }>(`/api/iep/${encodeURIComponent(learnerId)}/review`, { method: "POST", body: JSON.stringify({ versionId, sectionKey }) });

export interface IepTeamMemberState {
  personId: string; name: string; avatarColor: string; role: string; advisory: boolean;
  canReview: boolean; canApprove: boolean; canConsent: boolean; signatureRequired: boolean;
  reviewStatus: string; consent: string; signed: boolean; active: boolean;
}
export interface IepApprovalState {
  versionId: ID; policy: { id: string; name: string; version: number };
  members: IepTeamMemberState[];
  reviewersComplete: boolean; approversComplete: boolean; quorumMet: boolean; unanimousMet: boolean;
  consentComplete: boolean; signaturesComplete: boolean;
  openBlockingDiscussions: number; declines: number; approvalsSatisfied: boolean;
}
/**
 * G1 parent task aggregate (doc 12 row 58): every inbox source composed
 * server-side into typed rows + per-source ok flags. Rows are TYPED — the
 * consumer localizes titles; strings that ARE data (task/rec titles, message
 * previews, projected finding explanations) travel verbatim. A consumer must
 * never claim all-clear while any source is not ok.
 */
export interface ParentAggregateTask {
  id: ID;
  category: string;
  type: "brain" | "iep_signature" | "assessment" | "recommendation" | "session" | "message";
  learnerId: ID;
  title?: string;
  context?: string;
  dueAt?: string;
  params?: Record<string, string | number>;
  href?: string;
}
export interface ParentTaskAggregate {
  tasks: ParentAggregateTask[];
  sources: Array<{ name: string; ok: boolean }>;
}
export const listParentTasks = (learnerId: ID) =>
  call<ParentTaskAggregate>(`/api/parent/tasks?learnerId=${encodeURIComponent(learnerId)}`);

/** Team roster + SERVER-computed approval state for the current version. */
export const getIepTeam = (learnerId: ID) =>
  call<{ profileId: ID; lifecycleState: string; currentVersionId: string; approval: IepApprovalState | null }>(`/api/iep/${encodeURIComponent(learnerId)}/team`);
/** Record a review / approval / consent / acknowledgement decision on an exact version. */
export const recordIepDecision = (learnerId: ID, input: { versionId: ID; authority: "review" | "approval" | "consent" | "acknowledgement"; decision: string; reason?: string }) =>
  call<{ decisionId: ID; advanced: { from: string; to: string } | null }>(`/api/iep/${encodeURIComponent(learnerId)}/decision`, { method: "POST", body: JSON.stringify(input) });

export interface IepGateCheck { key: string; label: string; passed: boolean; detail: string }
export interface IepActivationGateReport { canActivate: boolean; checks: IepGateCheck[]; approval?: IepApprovalState; versionId?: ID }
/** The activation-gate report — every check, no side effects (the UI checklist). */
export const getActivationGate = (learnerId: ID, profileId?: ID) =>
  call<IepActivationGateReport>(`/api/iep/${encodeURIComponent(learnerId)}/activate${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`);
/** The ONLY path from approved → active. Fails closed with the gate report. */
export const activateIep = (learnerId: ID, profileId?: ID) =>
  call<{ activated: boolean; profileId?: ID; versionId?: ID; supersededProfileId?: ID; report: IepActivationGateReport }>(`/api/iep/${encodeURIComponent(learnerId)}/activate`, { method: "POST", body: JSON.stringify({ profileId }) });

export interface IepLifecycleTransition {
  id: ID; from: string; to: string; actorId: string; actorRole: string; reason: string;
  versionId: string; correlationId: string; createdAt: string;
}
/** The lifecycle transition history (team activity timeline). */
export const getIepTimeline = (learnerId: ID) =>
  call<IepLifecycleTransition[]>(`/api/iep/${encodeURIComponent(learnerId)}/timeline`);

export interface IepRecommendationRecord {
  id: ID; learnerId: ID; profileId: ID; baseVersionId: string; type: string;
  urgency: string; materiality: string; title: string; rationale: string;
  sufficiencyText: string; confidence: number; patch: unknown[]; affects: string;
  requires: { amendment?: boolean; meeting?: boolean; consent?: boolean; signature?: boolean; pwn?: boolean };
  evidenceRefs: Array<{ kind: string; sourceId: string; note?: string }>;
  impactedRoles: string[]; status: string; decidedBy: string; decidedAt: string | null;
  decisionNote: string; expiresAt: string | null; modelVersion: string; policyVersion: string;
  createdAt: string;
}
/** The Main Brain recommendation inbox (relationship-scoped). */
export const listIepRecommendations = (filter?: { learnerId?: ID; status?: string }) => {
  const qs = new URLSearchParams();
  if (filter?.learnerId) qs.set("learnerId", filter.learnerId);
  if (filter?.status) qs.set("status", filter.status);
  const q = qs.toString();
  return call<IepRecommendationRecord[]>(`/api/iep/recommendations${q ? `?${q}` : ""}`);
};
/** Recommendation detail + current-vs-proposed impact preview (pure patch application). */
export const getIepRecommendation = (recommendationId: ID) =>
  call<{ recommendation: IepRecommendationRecord; impact: { current: Record<string, unknown> | null; proposed: Record<string, unknown> | null; stale: boolean }; decisions: Array<{ personId: string; personRole: string; decision: string; note: string; createdAt: string }> }>(`/api/iep/recommendations/${encodeURIComponent(recommendationId)}`);
/** Decide a recommendation: approve | modify | defer | reject | request_evidence (policy-routed; approval may start the atomic apply saga). */
export const decideIepRecommendation = (recommendationId: ID, decision: "approve" | "modify" | "defer" | "reject" | "request_evidence", note?: string, modifiedPatch?: unknown) =>
  call<{ recommendationId: ID; status: string; applied: boolean; awaiting: string[] }>(`/api/iep/recommendations/${encodeURIComponent(recommendationId)}`, { method: "POST", body: JSON.stringify({ decision, note, modifiedPatch }) });

export interface IepTask {
  id: ID; assigneeId: string; assigneeRole: string; learnerId: ID; profileId: string;
  versionId: string; sectionKey: string; kind: string; title: string; body: string;
  deepLink: string; dueAt: string | null; status: string; createdAt: string;
}
/** The caller's own deep-linked IEP task inbox. */
export const listIepTasks = (status?: string) =>
  call<IepTask[]>(`/api/iep/tasks${status ? `?status=${encodeURIComponent(status)}` : ""}`);
/** Complete or dismiss the caller's OWN task. */
export const actOnIepTask = (taskId: ID, action: "complete" | "dismiss") =>
  call<{ id: ID; status: string }>(`/api/iep/tasks/${encodeURIComponent(taskId)}`, { method: "POST", body: JSON.stringify({ action }) });

export interface IepNotification {
  id: ID; kind: string; subject: string; body: string; deepLink: string;
  status: string; readAt: string | null; createdAt: string; learnerId: string;
}
/** The caller's in-app IEP notifications. */
export const listIepNotifications = () => call<IepNotification[]>(`/api/iep/notifications`);
export const markIepNotificationRead = (notificationId: ID) =>
  call<{ read: boolean }>(`/api/iep/notifications/${encodeURIComponent(notificationId)}`, { method: "POST", body: "{}" });

/** Admin lifecycle analytics (platform/district/school oversight; aggregates only). */
export const getIepAdminAnalytics = () => call<Record<string, unknown>>(`/api/iep/admin/analytics`);
/** The tutor access plan built from the ACTIVE version. */
export const getIepAccessPlan = (learnerId: ID) =>
  call<Record<string, unknown> | null>(`/api/iep/${encodeURIComponent(learnerId)}/access-plan`);

// ---------- from-scratch IEP creation wizard (F-04) ----------
export interface AuthorableLearner { id: ID; name: string; grade: string; avatarColor: string; initials: string; hasIep: boolean; hasActive: boolean; hasDraft: boolean; }
export interface IepPerson { id: ID; name: string; role: string; avatarColor: string; }
export interface CreateIepDraftInput {
  learnerId: ID; schoolYear?: string; reviewDate?: string; reevalDue?: string;
  eligibilityPrimary?: string; eligibilitySecondary?: string; signLangs?: string;
  presentLevels?: Array<{ area: string; icon?: string; text: string }>;
  goals?: Array<{ domain: string; standard?: string; text: string; baseline?: string; target?: string; measure?: string; criteria?: string; reviewCadence?: string; responsible?: string }>;
  accommodations?: Array<{ name: string; detail?: string; kind?: "accommodation" | "modification" }>;
  services?: Array<{ name: string; freq?: string; setting?: string; providerId?: string; providerName?: string; minutesPerWeek?: number }>;
  signers?: Array<{ personId: string; role: string; required?: boolean }>;
}
/** Roster for the wizard's "select learner" step (who can have an IEP authored). */
export const listAuthorableLearners = () => call<AuthorableLearner[]>(`/api/iep/authorable-learners`);
/** Staff/provider directory for the wizard's responsible-staff & signers step. */
export const listIepPeople = () => call<IepPerson[]>(`/api/iep/people`);
/** Persist a brand-new DRAFT IEP authored from scratch (also used for draft save/resume). */
export const createIepDraft = (input: CreateIepDraftInput) =>
  call<{ profileId: ID; learnerId: ID; status: "draft" }>(`/api/iep/create`, { method: "POST", body: JSON.stringify(input) });

// ---------- IEP Ingestion (IepIngestion.dc.html) — import an existing IEP → review → DRAFT ----------
// WS7: the document pipeline is canonical on assessment-svc, reached through the BFF
// (`/api/bff/assessment/api/iep/...`). Uploads are REAL multipart (never base64-in-JSON):
// validate → mandatory malware scan (fail-closed in prod: unavailable ⇒ 503 held, infected ⇒
// 422) → object storage → deterministic extraction (OCR for images/scans via the hardened
// provider contract) → review rows. Nothing auto-finalizes; finalize stays a web route because
// the draft tables are web-local.

/** Raw call against an assessment-svc route via the BFF. Handles BOTH error shapes:
 * the BFF's { status:"error", error:{...} } envelope (unconfigured/unreachable) and
 * assessment-svc's native { error, code } bodies. */
async function assessmentRaw<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const res = await fetch(apiUrl(`/api/bff/assessment${path}`), {
      ...init,
      headers: { accept: "application/json", ...authHeaders(), ...init?.headers },
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok) return { status: "success", data: body as T };
    // BFF envelope (503 unconfigured / 502 unreachable) passes through as-is.
    if (body && body.status === "error" && body.error) return body as unknown as Result<T>;
    const err = (body ?? {}) as { error?: string; code?: string };
    const code =
      err.code?.toUpperCase() ??
      (res.status === 401 ? "UNAUTHENTICATED" : res.status === 403 ? "FORBIDDEN" : res.status === 404 ? "NOT_FOUND" : `SVC_${res.status}`);
    return { status: "error", error: { code, message: err.error ?? `Request failed (${res.status})`, ref: `AIVO-ASSESS-${res.status}` } };
  } catch {
    return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET" } };
  }
}

export interface IepSourceDocumentInfo {
  id: ID;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  /** clean | pending_scan (dev without a scanner — downloads stay blocked) */
  scanStatus: string;
  /** complete | unavailable (OCR provider down) | skipped (no readable text) */
  extractionStatus: string;
  retentionMode: "transient_delete" | "retain_30d";
}

export interface IepDocumentUploadResult {
  document: IepSourceDocumentInfo;
  /** Review-ready state when extraction completed; null with an honest
   * `extractionMessage` when OCR was unavailable / nothing was extractable. */
  ingestion: IepIngestion | null;
  extractionMessage?: string;
}

/** A file source for the multipart upload: a web File/Blob, or the React
 * Native FormData file shape ({ uri, name, type } from expo-image-picker —
 * no base64 anywhere). */
export type IepUploadSource =
  | { text: string; file?: undefined }
  | { text?: undefined; file: Blob | { uri: string; name?: string; type?: string } };

export const createIepIngestion = async (
  learnerId: ID,
  fileName: string,
  source: IepUploadSource,
  opts?: { retentionMode?: "transient_delete" | "retain_30d"; privateFamily?: boolean },
): Promise<Result<IepDocumentUploadResult>> => {
  const form = new FormData();
  form.append("learnerId", String(learnerId));
  form.append("fileName", fileName);
  form.append("retentionMode", opts?.retentionMode ?? "transient_delete");
  if (opts?.privateFamily) form.append("purpose", "private_family_import");
  if (source.file) {
    if (typeof Blob !== "undefined" && source.file instanceof Blob) {
      form.append("file", source.file, fileName);
    } else {
      const f = source.file as { uri: string; name?: string; type?: string };
      // React Native FormData file part — Metro's fetch uploads the asset by uri.
      form.append("file", { uri: f.uri, name: f.name ?? fileName, type: f.type ?? "application/octet-stream" } as unknown as Blob);
    }
  } else {
    form.append("text", source.text ?? "");
  }
  // No content-type header: fetch sets the multipart boundary itself.
  return assessmentRaw<IepDocumentUploadResult>(`/api/iep/documents`, { method: "POST", body: form as unknown as BodyInit });
};

/** Resume only the signed-in uploader's pending official review. */
export const resumeOfficialIepReview = (id: ID, scope: string) =>
  assessmentRaw<IepIngestion & { resumeVerified: true }>(
    `/api/iep/ingestions/${encodeURIComponent(id)}?resumeScope=${encodeURIComponent(scope)}`,
    { cache: "no-store" },
  );

export const getIepIngestion = (id: ID) =>
  assessmentRaw<IepIngestion>(`/api/iep/ingestions/${encodeURIComponent(id)}`);
/** Per-item human decision: accept / amend (edit+accept) / reject / reopen (pending). Returns refreshed state. */
export const decideIngestionItem = (id: ID, itemId: ID, decision: "accepted" | "amended" | "rejected" | "pending", editedText?: string) =>
  assessmentRaw<IepIngestion>(
    `/api/iep/ingestions/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}/decision`,
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision, editedText }) },
  );
/** Promote the accepted items into a DRAFT IEP (status=draft; enters the team-agreement flow).
 * Stays a WEB route: assessment-svc finalizes the review + returns the accepted payload, and the
 * web server persists the draft into its local Living-IEP tables exactly as before. */
export const finalizeIepIngestion = (id: ID, schedule: import("../iep/import-schedule").ReviewedImportSchedule) =>
  call<{ profileId: string; learnerId: string; importedCount: number }>(`/api/iep/ingestion/${encodeURIComponent(id)}/finalize`, { method: "POST", body: JSON.stringify(schedule) });

/** Canonical official-evidence counts assessment-svc's finalize returns
 * (services/official-evidence-materializer.ts — idempotent, append-only). */
export interface IepOfficialEvidenceResult {
  inserted: number;
  replayed: number;
  superseded: number;
  rejected: number;
  bundleSnapshotId: string | null;
}

/** Finalize DIRECTLY against assessment-svc's canonical pipeline (guardian-
 * capable — the service gates on the learner relationship, not the web RBAC
 * `iep:write` the draft-IEP route requires). Marks the review done and
 * materializes every reviewed claim as official-record evidence; it does NOT
 * create a web-local draft IEP — the onboarding official-record station uses
 * this because its outcome is profile evidence, not an IEP document. */
export const finalizeIepIngestionOfficialRecord = (id: ID, expectedReview: string) =>
  assessmentRaw<{
    learnerId: string;
    alreadyFinalized: boolean;
    draftProfileId?: string;
    acceptedItems: Array<{ id: ID; kind: string; text: string }>;
    officialEvidence: IepOfficialEvidenceResult;
  }>(`/api/iep/ingestions/${encodeURIComponent(id)}/finalize`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ expectedReview }),
  });
// ---------- AIVO Brain console (AivoBrain.dc.html) — admin oversight, REAL backend ----------
export const getMasterBrain = () => call<MasterBrain>(`/api/brain/master`);
export const listBrainClones = () => call<BrainClone[]>(`/api/brain/fleet`);
export const getBrainPipeline = () => call<BrainPipeline>(`/api/brain/improvements`);
/** Approve / amend (store the edited value) / deny a proposed improvement — never auto-applies. */
export const decideBrainImprovement = (id: ID, decision: "approve" | "amend" | "deny", amendedValue?: string) =>
  call<BrainImprovement>(`/api/brain/improvements/${encodeURIComponent(id)}/decide`, { method: "POST", body: JSON.stringify({ decision, amendedValue }) });
/** Per-student personalization: cached-context profile + LoRA readiness + adapter status. */
export const getPersonalization = (learnerId: ID) =>
  call<Personalization>(`/api/brain/personalization/${encodeURIComponent(learnerId)}`);
/** The readiness-gated "switch to per-student LoRA" trigger (defers when no trainer is configured). */
export const trainLearnerAdapter = (learnerId: ID) =>
  call<LoraTrainResult>(`/api/brain/personalization/${encodeURIComponent(learnerId)}/lora-train`, { method: "POST", body: "{}" });

// ---------- Special Needs interventions (SpecialNeeds.dc.html) — learner-facing, REAL backend ----------
export const getSpecialNeeds = (learnerId: ID) => call<SpecialNeedsData | null>(`/api/learn/special-needs/${encodeURIComponent(learnerId)}`);
/** Richer ASHA articulation detail for the SLP target — placement cue + developmental norm + progress. */
export const getSlpDetail = (learnerId: ID) => call<SlpDetail | null>(`/api/learn/slp/${encodeURIComponent(learnerId)}`);
export type SpecialNeedsRecord =
  | { mode: "dyslexia"; correct: boolean }
  | { mode: "slp" }
  | { mode: "ef"; step: number }
  | { mode: "sel"; emotion: string };
/** Record an attempt/toggle/check-in; returns the updated slice for that mode. */
export const recordSpecialNeeds = (learnerId: ID, payload: SpecialNeedsRecord) =>
  call<Partial<SpecialNeedsData>>(`/api/learn/special-needs/${encodeURIComponent(learnerId)}`, { method: "POST", body: JSON.stringify(payload) });

// ---------- Learner work surfaces (LearnerSurfaces.dc.html) — capture + a11y description ----------
// B12: the math task is resolved by learning-svc through the learner's per-subject
// instructional level (GET /api/learning/surfaces/math/task) and comes back with an
// open attempt; the web BFF fallback (aivo_web) no longer resolves a task of its own —
// it answers an explicit `unavailable` state when learning-svc is unconfigured/unreachable.
const INPUT_METHODS_FALLBACK = [
  { icon: "👆", label: "Touch" }, { icon: "⌨️", label: "Keyboard" }, { icon: "🔘", label: "Switch-scan" },
  { icon: "👁️", label: "Eye-gaze" }, { icon: "🗣️", label: "Voice / AAC" },
];
interface MathSurfaceTaskWire {
  task: MathSurfaceTaskPublic;
  taskVersion: number;
  attemptId: string;
  instructionalLevel: MathSurfaceInstructionalLevel;
  presentation?: { inputMethods?: Array<{ icon: string; label: string }> };
}
export const getLearnerSurfaces = (learnerId: ID) =>
  viaService<MathSurfaceTaskWire, LearnerSurfacesData | null>(
    "learning", `/api/learning/surfaces/math/task?learnerId=${encodeURIComponent(learnerId)}&subject=math`,
    (w) => ({
      state: "ready",
      problem: w.task.problem,
      ticks: w.task.ticks,
      inputMethods: w.presentation?.inputMethods ?? INPUT_METHODS_FALLBACK,
      task: w.task,
      taskVersion: w.taskVersion,
      attemptId: w.attemptId,
      instructionalLevel: w.instructionalLevel,
    }),
    () => call<LearnerSurfacesData | null>(`/api/learn/surfaces/${encodeURIComponent(learnerId)}`));
/** Ink / geometry / scratchpad capture (never scored). Math answers go through answerMathSurface. */
export const captureSurface = (learnerId: ID, surface: Exclude<WorkSurfaceKind, "math">, payload: Record<string, unknown>) =>
  viaServiceWrite<SurfaceCaptureResult, SurfaceCaptureResult>(
    "learning", `/api/learning/surfaces/${encodeURIComponent(learnerId)}`, { method: "POST", body: { surface, payload } },
    (w) => w,
    () => call<SurfaceCaptureResult>(`/api/learn/surfaces/${encodeURIComponent(learnerId)}`, { method: "POST", body: JSON.stringify({ surface, payload }) }));
/**
 * B12: score a math answer against the attempt the task came with. The server binds it to the
 * task id/version shown; an `Idempotency-Key` makes a retried send replay the same verdict.
 * No local fallback: without learning-svc there is no key to score against (SERVICE_UNCONFIGURED /
 * SERVICE_UNREACHABLE surface as the error envelope).
 */
export const answerMathSurface = (
  attemptId: ID,
  binding: { taskId: string; taskVersion: number },
  response: { tickLabel?: string; expr?: string },
  idempotencyKey: string,
) =>
  viaServiceWrite<MathSurfaceAnswerResult, MathSurfaceAnswerResult>(
    "learning", `/api/learning/surfaces/math/attempts/${encodeURIComponent(attemptId)}/answer`,
    { method: "POST", body: { ...binding, response }, headers: { "idempotency-key": idempotencyKey }, contractErrors: true },
    (w) => w,
    async () => ({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "The math surface needs learning-svc to score answers", ref: "AIVO-B12-MATH-UNAVAILABLE" } }));
/** B12: durable ink/drawing artifact for an attempt — save with the version you read (0 = none yet). */
export const saveMathSurfaceArtifact = (attemptId: ID, expectedVersion: number, artifact: Record<string, unknown>) =>
  viaServiceWrite<{ attemptId: string; artifactVersion: number; state: "complete" | "incomplete"; savedAt: string }, { attemptId: string; artifactVersion: number; state: "complete" | "incomplete"; savedAt: string }>(
    "learning", `/api/learning/surfaces/artifacts/${encodeURIComponent(attemptId)}`,
    { method: "PUT", body: { expectedVersion, artifact }, contractErrors: true },
    (w) => w,
    async () => ({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "Ink artifacts need learning-svc", ref: "AIVO-B12-ARTIFACT-UNAVAILABLE" } }));
export const loadMathSurfaceArtifact = (attemptId: ID) =>
  viaService<MathSurfaceArtifactWire, MathSurfaceArtifactWire>(
    "learning", `/api/learning/surfaces/artifacts/${encodeURIComponent(attemptId)}`,
    (w) => w,
    async () => ({ status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "Ink artifacts need learning-svc", ref: "AIVO-B12-ARTIFACT-UNAVAILABLE" } }),
    { contractErrors: true });

// ---------- Scratch pad (durable learner work sessions) ----------
// Canonical store is learning-svc /api/learning/scratch-pad/*; the BFF
// /api/learn/scratch-pad/* fallback serves the identical contract in dev/e2e.
export const createScratchPadSession = (learnerId: ID, input: Record<string, unknown>) =>
  viaServiceWrite<ScratchPadCreateResult, ScratchPadCreateResult>(
    "learning", `/api/learning/scratch-pad/sessions`, { method: "POST", body: { learnerId, ...input } },
    (w) => w,
    () => call<ScratchPadCreateResult>(`/api/learn/scratch-pad/sessions`, { method: "POST", body: JSON.stringify({ learnerId, ...input }) }));
export const getScratchPadSession = (sessionId: ID) =>
  viaService<ScratchPadSessionDetail, ScratchPadSessionDetail>(
    "learning", `/api/learning/scratch-pad/sessions/${encodeURIComponent(sessionId)}`,
    (w) => w,
    () => call<ScratchPadSessionDetail>(`/api/learn/scratch-pad/sessions/${encodeURIComponent(sessionId)}`));
export const autosaveScratchPad = (sessionId: ID, payload: Record<string, unknown>) =>
  viaServiceWrite<ScratchPadAutosaveResult, ScratchPadAutosaveResult>(
    "learning", `/api/learning/scratch-pad/sessions/${encodeURIComponent(sessionId)}/autosave`, { method: "POST", body: payload },
    (w) => w,
    () => call<ScratchPadAutosaveResult>(`/api/learn/scratch-pad/sessions/${encodeURIComponent(sessionId)}/autosave`, { method: "POST", body: JSON.stringify(payload) }));
export const submitScratchPad = (sessionId: ID) =>
  viaServiceWrite<ScratchPadSubmitResult, ScratchPadSubmitResult>(
    "learning", `/api/learning/scratch-pad/sessions/${encodeURIComponent(sessionId)}/submit`, { method: "POST", body: {} },
    (w) => w,
    () => call<ScratchPadSubmitResult>(`/api/learn/scratch-pad/sessions/${encodeURIComponent(sessionId)}/submit`, { method: "POST", body: JSON.stringify({}) }));
export const recognizeScratchPad = (sessionId: ID, input: { recognitionType?: string; expected?: string | string[] } = {}) =>
  viaServiceWrite<ScratchPadRecognizeResult, ScratchPadRecognizeResult>(
    "learning", `/api/learning/scratch-pad/sessions/${encodeURIComponent(sessionId)}/recognize`, { method: "POST", body: input },
    (w) => w,
    () => call<ScratchPadRecognizeResult>(`/api/learn/scratch-pad/sessions/${encodeURIComponent(sessionId)}/recognize`, { method: "POST", body: JSON.stringify(input) }));
export interface ScratchPadConfirmInput {
  resolutionMode?: "confirm_interpreted" | "stated_answer" | "correct_text" | "typed_fallback" | "switch_fallback" | "rewrite_ink";
  correctedValue?: string;
  operationId?: string;
  /** HW-DV1-1: how the learner stated the answer; learning-svc requires it with `stated_answer`. */
  inputMode?: "typed" | "number_pad" | "choice" | "spoken";
}
export interface ScratchPadConfirmResult {
  confirmed: boolean;
  duplicate?: boolean;
  by: string;
  recognitionId?: string;
  learnerConfirmed?: boolean;
  adultConfirmed?: boolean;
  resolutionMode?: string;
  scoringConstruct?: string;
  selectedAnswer?: string | null;
  receipt?: {
    scratchPadSessionId: string;
    recognitionId: string;
    artifactId: string | null;
    artifactRevision: number;
    lessonSessionId: string | null;
    lessonStepId: string | null;
    scoringConstruct: "academic_equivalent" | "handwriting_strokes_required";
    resolutionMode: "recognized" | "confirm_interpreted" | "stated_answer" | "correct_text" | "typed_fallback" | "switch_fallback" | "rewrite_ink";
    receiptDigest: string;
    issuedAt: string;
  };
}
export const confirmScratchPadRecognition = (
  sessionId: ID,
  recognitionId: ID,
  opts?: ScratchPadConfirmInput,
) => {
  const payload = {
    recognitionId,
    ...(opts?.resolutionMode ? { resolutionMode: opts.resolutionMode } : {}),
    ...(opts?.correctedValue !== undefined ? { correctedValue: opts.correctedValue } : {}),
    ...(opts?.operationId ? { operationId: opts.operationId } : {}),
    ...(opts?.inputMode ? { inputMode: opts.inputMode } : {}),
  };
  return viaServiceWrite<ScratchPadConfirmResult, ScratchPadConfirmResult>(
    "learning", `/api/learning/scratch-pad/sessions/${encodeURIComponent(sessionId)}/confirm`, { method: "POST", body: payload },
    (w) => w,
    () => call<ScratchPadConfirmResult>(`/api/learn/scratch-pad/sessions/${encodeURIComponent(sessionId)}/confirm`, { method: "POST", body: JSON.stringify(payload) }));
};
export const sendScratchPadFeedback = (sessionId: ID, feedbackText: string, rubric?: Record<string, unknown>) =>
  viaServiceWrite<{ feedbackId: ID; actorType: string }, { feedbackId: ID; actorType: string }>(
    "learning", `/api/learning/scratch-pad/sessions/${encodeURIComponent(sessionId)}/feedback`, { method: "POST", body: { feedbackText, rubric } },
    (w) => w,
    () => call<{ feedbackId: ID; actorType: string }>(`/api/learn/scratch-pad/sessions/${encodeURIComponent(sessionId)}/feedback`, { method: "POST", body: JSON.stringify({ feedbackText, rubric }) }));
export const getScratchPadHistory = (learnerId: ID, limit = 20) =>
  viaService<ScratchPadHistory, ScratchPadHistory>(
    "learning", `/api/learning/scratch-pad/learners/${encodeURIComponent(learnerId)}/history?limit=${limit}`,
    (w) => w,
    () => call<ScratchPadHistory>(`/api/learn/scratch-pad/learners/${encodeURIComponent(learnerId)}/history?limit=${limit}`));


// ---------- Device fleet + international billing (DeviceBilling.dc.html) — REAL backend ----------
/** Managed-tablet fleet: KPIs, device rows, OTA rings, MDM bridges (device:manage). */
export const getDeviceFleet = () => call<DeviceFleet>(`/api/devices`);
/** Remote action on a managed device — high-sensitivity, confirmed client-side + audited server-side. */
export const deviceRemoteAction = (deviceId: ID, action: "lock" | "locate" | "wipe") =>
  call<DeviceRowView>(`/api/devices/${encodeURIComponent(deviceId)}/action`, { method: "POST", body: JSON.stringify({ action }) });
/** Push the staged OTA update to every device in a ring. */
export const pushDeviceOta = (ring: number) =>
  call<{ ring: number; dispatched: number }>(`/api/devices/ota`, { method: "POST", body: JSON.stringify({ ring }) });
/** AIVO Pad policy scopes (fleet default + pools) — versioned + checksummed. */
export const getDevicePolicies = () => call<DevicePolicyView[]>(`/api/devices/policies`);
/** Update a policy scope's config (server bumps version + checksum; audited). */
export const updateDevicePolicy = (scope: string, config: DevicePolicyConfig) =>
  call<DevicePolicyView>(`/api/devices/policies`, { method: "PUT", body: JSON.stringify({ scope, config }) });
/** Recent Lesson Lock session activity across the fleet. */
export const getLockSessions = () => call<LockSessionView[]>(`/api/devices/lock-sessions`);
/** Admin early-unlock of a locked lesson session (device:manage; audited). */
export const overrideLockSession = (sessionId: ID, deviceId: ID) =>
  call<LockSessionView>(`/api/devices/lock-sessions/${encodeURIComponent(sessionId)}/override`, { method: "POST", body: JSON.stringify({ deviceId }) });
/** Mint a one-time device-enrollment code — the raw code + provisioning QR payload return ONCE. */
export const createDeviceEnrollment = (input: { name?: string; pool?: string; ttlMinutes?: number }) =>
  call<DeviceEnrollmentMint>(`/api/devices/enrollments`, { method: "POST", body: JSON.stringify(input) });
/**
 * Mint a one-time code for a managed Android (Device Owner) Focus tablet. The
 * provisioning QR payload marks the code for the Focus redemption door. The
 * server refuses with MANAGED_ANDROID_DISABLED unless the tenant's Focus and
 * managed-Android rollout are both on.
 */
export const createManagedAndroidFocusEnrollment = (input: { name?: string; pool?: string; ttlMinutes?: number }) =>
  call<DeviceEnrollmentMint>(`/api/devices/focus/enroll`, { method: "POST", body: JSON.stringify({ action: "mint", ...input }) });
/** Enrollment codes for this tenant (expiry applied server-side). */
export const listDeviceEnrollments = () => call<DeviceEnrollmentView[]>(`/api/devices/enrollments`);
/** Cancel a pending enrollment code so it can never be redeemed. */
export const cancelDeviceEnrollment = (id: ID) =>
  call<DeviceEnrollmentView>(`/api/devices/enrollments/${encodeURIComponent(id)}/cancel`, { method: "POST", body: "{}" });
/** Revoke a device's enrollment token (lost device) — device auth fails closed. */
export const revokeDeviceEnrollment = (deviceId: ID) =>
  call<{ revoked: true }>(`/api/devices/${encodeURIComponent(deviceId)}/revoke-enrollment`, { method: "POST", body: "{}" });
export const getCheckout = (country: string) => call<CheckoutOption>(`/api/billing/checkout?country=${encodeURIComponent(country)}`);
export const createCheckout = (country: string, plan = "family") =>
  call<CheckoutResult>(`/api/billing/checkout`, { method: "POST", body: JSON.stringify({ country, plan }) });

// ---------- surface enrichments ----------
/** S8 — Bayesian-Knowledge-Tracing calibrated mastery per CBM series (alongside EWMA/CBM). */
export const getLearnerBkt = (learnerId: ID) => call<BktSeries[]>(`/api/progress/${encodeURIComponent(learnerId)}/bkt`);
/** S9 — emit a Caliper/xAPI statement batch from the event spine. */
export const emitAnalytics = (format: "caliper" | "xapi") => call<AnalyticsEmitResult>(`/api/integrations/analytics/emit`, { method: "POST", body: JSON.stringify({ format }) });
/** S10 — generate draft QTI items for a lesson (SME review; never auto-published). */
export const generateItems = (lessonId: ID) => call<GenerateItemsResult>(`/api/content/${encodeURIComponent(lessonId)}/generate-items`, { method: "POST", body: "{}" });

/** Append-only audit trail — every sensitive child-record read/write is logged (Phase E). */
export const auditLog = (entry: AuditEntry) => call<{ logged: true }>(`/api/audit`, { method: "POST", body: JSON.stringify(entry) });

// ---------- Standards & progress monitoring (StandardsProgress.dc.html) — REAL backend ----------
// Staff + read-scoped parent. null = no access / no monitoring series on file.
// Canonical → learning-svc; falls back to the web BFF (aivo_web) when unconfigured/unreachable.
export const getLearnerProgress = (id: ID) =>
  viaService<LearnerProgress | null, LearnerProgress | null>(
    "learning", `/api/learning/progress/${encodeURIComponent(id)}`,
    (w) => w,
    () => call<LearnerProgress | null>(`/api/progress/${encodeURIComponent(id)}`));
export const flagDecision = (subjectId: ID, decisionId: ID) =>
  call<{ flagged: true }>(`/api/progress/${encodeURIComponent(subjectId)}/trace/${encodeURIComponent(decisionId)}/flag`, { method: "POST", body: "{}" });
export const overrideDecision = (subjectId: ID, decisionId: ID) =>
  call<{ overridden: true }>(`/api/progress/${encodeURIComponent(subjectId)}/trace/${encodeURIComponent(decisionId)}/override`, { method: "POST", body: "{}" });
export const exportTrace = (subjectId: ID) =>
  downloadArtifact(`/api/progress/${encodeURIComponent(subjectId)}/trace/export`, { method: "POST", body: "{}" });
/** Record a CBM probe — drives the 4-point rule and the Living-IEP dynamic-update engine. */
export const recordProbe = (subjectId: ID, seriesId: ID, score: number, task?: string) =>
  viaServiceWrite<{ week: number; score: number }, { week: number; score: number }>(
    "learning", `/api/learning/progress/${encodeURIComponent(subjectId)}/probe`, { method: "POST", body: { seriesId, score, task } },
    (w) => w,
    () => call<{ week: number; score: number }>(`/api/progress/${encodeURIComponent(subjectId)}/probe`, { method: "POST", body: JSON.stringify({ seriesId, score, task }) }));

// ---------- Integrations & data (Integrations.dc.html) — REAL backend ----------
// Admin-only. KPIs computed from synced roster + IEP service-compliance + decision-trace growth.
export const getIntegrations = () => call<IntegrationsData>(`/api/integrations`);
export interface ConnectIntegrationInput {
  credentials?: Record<string, unknown>;
  config?: Record<string, unknown>;
}
export interface ConnectIntegrationResult {
  connected: boolean;
  status: string;
  remoteConnectionId?: string;
  authorizationUrl?: string;
  expiresAt?: string;
}
export const connectIntegration = (id: ID, input: ConnectIntegrationInput = {}) =>
  call<ConnectIntegrationResult>(`/api/integrations/${encodeURIComponent(id)}/connect`, {
    method: "POST",
    body: JSON.stringify(input),
  });
export const exportData = (kind: ID) =>
  downloadArtifact(`/api/integrations/export`, { method: "POST", body: JSON.stringify({ kind }) });
/** Run a roster sync via the canonical integration-svc: no payload → durable
 *  provider sync (the SERVICE fetches the provider); CSV/user payload → the
 *  durable SIS import pipeline (real roster apply, not a row count). */
export const runRosterSync = (id: ID, payload: { csv?: string; cleverUsers?: unknown[]; oneRosterUsers?: unknown[] } = {}) =>
  call<{ accepted: true; mode: "provider_sync" | "roster_import"; syncId?: string; jobId?: string; counts?: Record<string, number> }>(`/api/integrations/${encodeURIComponent(id)}/sync`, { method: "POST", body: JSON.stringify(payload) });
/** LTI 1.3 AGS grade passback to a platform line item. */
/** LTI 1.3 AGS grade passback — `posted: true` means the PLATFORM confirmed
 *  the score (2xx from its /scores endpoint via integration-svc). */
export const postLtiScore = (lineItemId: ID, userId: ID, scoreGiven: number, comment?: string) =>
  call<{ posted: true; url: string; envelope: Record<string, unknown>; deduplicated?: boolean }>(`/api/integrations/lti/${encodeURIComponent(lineItemId)}/score`, { method: "POST", body: JSON.stringify({ userId, scoreGiven, comment }) });

// ---------- Trust, safety & accessibility (TrustSafety.dc.html) — REAL backend ----------
// Admin-only. KPIs computed from live safety counters + the human-review queue.
export const getTrustSafety = () => call<TrustSafetyData>(`/api/trust`);
export const setGuardrail = (id: ID, enabled: boolean) =>
  call<{ saved: true }>(`/api/trust/guardrail/${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ enabled }) });
export const exportAuditLog = () => downloadArtifact(`/api/trust/audit/export`, { method: "POST", body: "{}" });
export const downloadVpat = () => downloadArtifact(`/api/trust/vpat`, { method: "POST", body: "{}" });
/** Resolve a human-review item — clear (close) or escalate (notify counselor + raise crisis). */
export const resolveSafetyReview = (id: ID, decision: "clear" | "escalate") =>
  call<{ resolved: true }>(`/api/trust/review/${encodeURIComponent(id)}/resolve`, { method: "POST", body: JSON.stringify({ decision }) });
/** WORM tamper check on the audit chain. */
export const verifyAuditChain = () => call<{ ok: boolean; brokenAtSeq?: number }>(`/api/trust/audit/verify`);

// ---------- Compliance — data residency + IDEA transition rollup (REAL backend) ----------
// Admin-only (trust:manage / district oversight). Tenant-scoped + audited server-side.
export type ResidencyRegion = "us" | "eu" | "in" | "africa";
export interface ResidencyPolicy {
  id: ID;
  tenantId: ID;
  homeRegion: ResidencyRegion;
  allowedRegions: ResidencyRegion[];
  enforce: boolean;
  updatedAt: ISODate;
}
export interface ResidencyEvaluation {
  ip: string;
  country: string;
  region: ResidencyRegion;
  allowed: boolean;
  reason: string;
}
/** The tenant's data-residency policy (home region, allowed regions, enforcement). */
export const getResidencyPolicy = () => call<ResidencyPolicy>(`/api/residency`);
export const setResidencyPolicy = (input: { homeRegion?: ResidencyRegion; allowedRegions?: ResidencyRegion[]; enforce?: boolean }) =>
  call<ResidencyPolicy>(`/api/residency`, { method: "PUT", body: JSON.stringify(input) });
/** Data-localization check: geolocate an origin IP and evaluate it against the policy. */
export const evaluateResidencyAccess = (ip: string) =>
  call<ResidencyEvaluation>(`/api/residency/evaluate`, { method: "POST", body: JSON.stringify({ ip }) });

/** IDEA Indicator 13/14 district rollup for SPP/APR reporting. */
export interface TransitionComplianceRollup {
  indicator13: { eligible: number; compliant: number; pct: number };
  indicator14: { surveyed: number; engaged: number; engagementPct: number; higherEdPct: number; employedPct: number };
}
export const getTransitionCompliance = () => call<TransitionComplianceRollup>(`/api/transition/compliance`);

// ---------- Web handoff receipts ----------
export const createWebHandoff = async (destination: string): Promise<Result<WebHandoffReceipt>> =>
  parseWebHandoffResult(await call<unknown>("/api/handoffs", {
    method: "POST", cache: "no-store", body: JSON.stringify({ destination }),
  }, { requireHttpSuccess: true }), undefined, destination);
export const getWebHandoff = async (id: string): Promise<Result<WebHandoffReceipt>> =>
  parseWebHandoffResult(await call<unknown>(`/api/handoffs/${encodeURIComponent(id)}`, {
    cache: "no-store",
  }, { requireHttpSuccess: true }), id);
export const completeWebHandoff = async (id: string): Promise<Result<WebHandoffReceipt>> =>
  parseWebHandoffResult(await call<unknown>(`/api/handoffs/${encodeURIComponent(id)}/complete`, {
    method: "POST", cache: "no-store",
  }, { requireHttpSuccess: true }), id);

// ---------- Compliance — COPPA consent + FERPA data rights (REAL backend) ----------
/**
 * Grant/revoke a learner's verifiable parental consent (gates child-facing AI).
 * `guardianId` is optional: when a parent/caregiver grants for their own learner the
 * server records the signed-in actor as the guardian of record (onboarding path).
 */
export const grantConsent = (
  learnerId: ID,
  guardianId?: ID,
  method: "signed_form" | "credit_card" | "gov_id" | "district_authority" | "in_app_attestation" = "district_authority",
  // Optional consent SCOPE tokens (comma-separated) — the route already
  // accepts them; the server defaults to "ai_tutoring,data_processing" when
  // absent. Every enrollment consent surface shows the AI-use disclosure and
  // passes ENROLLMENT_CONSENT_SCOPE ("ai_tutoring,data_processing,
  // third_party_ai"; lib/consent/enrollment-ai-consent.ts, owner decision
  // 2026-12-03), following the same per-scope structural-gate pattern as
  // `speech_capture` (apps/web/src/server/services/compliance/consent.ts).
  // `evidenceRef` carries the versioned affirmation reference (surface +
  // disclosure text version), so the row records WHICH text the adult saw.
  opts?: { scope?: string; evidenceRef?: string },
) =>
  call<{ id: string; status: string }>(`/api/compliance/consent`, { method: "POST", body: JSON.stringify({ action: "grant", learnerId, ...(guardianId ? { guardianId } : {}), method, ...(opts?.scope ? { scope: opts.scope } : {}), ...(opts?.evidenceRef ? { evidenceRef: opts.evidenceRef } : {}) }) });
/** Narrow/extend ONLY the third-party-AI permission (base COPPA grant untouched).
 * The Settings revocation path WS6 requires: after `allowed=false`, no active
 * consent row carries the `third_party_ai` scope token, so scope-gated
 * routing refuses future third-party transfers. `evidenceRef` names the
 * surface + policy text the adult acted on (e.g. the web Settings control). */
export const setAiProcessingConsent = (learnerId: ID, allowed: boolean, evidenceRef?: string) =>
  call<{ updated: boolean; id?: string; allowed?: boolean }>(`/api/compliance/consent`, {
    method: "POST",
    body: JSON.stringify({ action: "set_ai_processing", learnerId, allowed, ...(evidenceRef ? { evidenceRef } : {}) }),
  });
/** Current consent state for one learner: whether a base COPPA grant is active
 * and whether the `third_party_ai` scope token is on it. The Settings control
 * renders from THIS, never from a default, so the box is only ever checked when
 * the ledger says the adult opted in. */
export interface ConsentStatus {
  learnerId: ID;
  active: boolean;
  thirdPartyAi: boolean;
}
export const getConsentStatus = async (learnerId: ID): Promise<Result<ConsentStatus>> => {
  const result = await call<unknown>(`/api/compliance/consent?learnerId=${encodeURIComponent(learnerId)}`);
  if (result.status !== "success") return { status: result.status, error: result.error };
  const data = parseConsentStatus(result.data, learnerId);
  return data ? { status: "success", data } : { status: "error", error: { code: "INVALID_CONSENT_STATUS", message: "Consent status unavailable" } };
};
/** The consent status plus the facts the one-time third-party-AI question
 * reads (owner decision 2026-12-03; lib/consent/enrollment-ai-consent.ts):
 * whether an active GUARDIAN decision exists, and whether any consent for the
 * learner ever carried `third_party_ai`. */
export interface ThirdPartyAiDecisionStatus extends ConsentStatus {
  guardianActive: boolean;
  thirdPartyAiEverGranted: boolean;
}
export const getThirdPartyAiDecisionStatus = async (learnerId: ID): Promise<Result<ThirdPartyAiDecisionStatus>> => {
  const result = await call<unknown>(`/api/compliance/consent?learnerId=${encodeURIComponent(learnerId)}&include=third_party_ai_decision`);
  if (result.status !== "success") return { status: result.status, error: result.error };
  const data = parseThirdPartyAiDecisionStatus(result.data, learnerId);
  return data ? { status: "success", data } : { status: "error", error: { code: "INVALID_CONSENT_STATUS", message: "Consent status unavailable" } };
};
export const revokeConsent = (learnerId: ID) =>
  call<{ revoked: boolean }>(`/api/compliance/consent`, { method: "POST", body: JSON.stringify({ action: "revoke", learnerId }) });
/** FERPA data-subject rights: export / correct / erase a learner's education record. */
/** 404 NOT_FOUND when the learner is missing or not readable by the caller (same answer for both). */
export const exportLearnerData = (learnerId: ID) =>
  call<LearnerRecordExport>(`/api/learners/${encodeURIComponent(learnerId)}/data-rights`, { method: "POST", body: JSON.stringify({ action: "export" }) });
export const eraseLearnerData = (learnerId: ID) =>
  call<{ erased: boolean; tables: number; pending?: string[] }>(`/api/learners/${encodeURIComponent(learnerId)}/data-rights`, { method: "POST", body: JSON.stringify({ action: "erase" }) });

// ---------- Account deletion requests (Apple 5.1.1(v) + Play policy — REAL backend) ----------
// BFF-local /api route (same-origin, session-cookie auth) → the compliance
// accountDeletion service. Creating a request deletes NOTHING: it queues the
// account for the admin-gated erasure workflow (30-day SLA). `call` surfaces
// honest typed errors (NETWORK / server envelope) — never a fabricated success.
export type { AccountDeletionRequestView } from "./account-deletion";
export const requestAccountDeletion = async (reason?: string) =>
  parseAccountDeletion(await call<unknown>("/api/account/deletion-request", {
    method: "POST",
    body: JSON.stringify(reason?.trim() ? { reason: reason.trim() } : {}),
  }, { requireHttpSuccess: true }), "POST");
export const getAccountDeletionRequest = async () =>
  parseAccountDeletion(await call<unknown>("/api/account/deletion-request", {
    cache: "no-store",
  }, { requireHttpSuccess: true }), "GET");
export const cancelAccountDeletionRequest = async () =>
  parseAccountDeletion(await call<unknown>("/api/account/deletion-request", {
    method: "DELETE",
  }, { requireHttpSuccess: true }), "DELETE");

export interface LearnerDeletionRequest {
  id: ID;
  learnerId: ID;
  scope: "learner";
  status: "pending" | "processing" | "held" | "completed" | "cancelled";
  requestedAt: ISODate;
  eligibleAt: ISODate;
  cancelledAt: ISODate | null;
  progressCode?: string | null;
  receipt: string | null;
}
export const listLearnerDeletionRequests = () =>
  call<LearnerDeletionRequest[]>("/api/account/deletion-request/learners", undefined, { requireHttpSuccess: true });
export const requestLearnerDeletion = (learnerId: ID, confirmation: string) =>
  call<LearnerDeletionRequest>(`/api/parent/learners/${encodeURIComponent(learnerId)}/deletion-request`, {
    method: "POST", body: JSON.stringify({ confirmation }),
  }, { requireHttpSuccess: true });
export const cancelLearnerDeletion = (learnerId: ID) =>
  call<LearnerDeletionRequest>(`/api/parent/learners/${encodeURIComponent(learnerId)}/deletion-request`, {
    method: "DELETE",
  }, { requireHttpSuccess: true });

// ---------- Content Studio (ContentStudio.dc.html) — REAL backend ----------
// Admin-only. Versioned draft → review → published, gated on curriculum + a11y reviewer checks.
export const getContentStudio = () => call<ContentStudioData>(`/api/content`);
export const createLesson = (lesson: { title?: string; objective?: string; tutorId?: string; subject?: string; standardCode?: string; surface?: string; activeLevels?: number[] } = {}) =>
  call<{ id: string }>(`/api/content`, { method: "POST", body: JSON.stringify({ title: "Untitled lesson", ...lesson }) });
export const submitLessonForReview = (id: ID) =>
  call<{ submitted: true }>(`/api/content/lesson/${encodeURIComponent(id)}/review`, { method: "POST", body: "{}" });
/** Reviewer sign-off on a curriculum | accessibility check (both must pass to publish). */
export const publishLesson = (id: ID) =>
  call<{ published: boolean; blocked?: string }>(`/api/content/lesson/${encodeURIComponent(id)}/publish`, { method: "POST", body: "{}" });

// ---------- Bucket B mutations ----------
// account / security — flipped → identity-svc (real argon2 / TOTP / session store)
export interface AccountSession {
  id: ID;
  createdAt: ISODate;
  expiresAt: ISODate;
  current?: boolean;
}

export const listAccountSessions = () =>
  viaService<{ sessions: AccountSession[] }, AccountSession[]>(
    "identity", "/api/auth/sessions",
    (w) => w.sessions ?? [],
    // Reached only in local demo/dev (viaService gates the fallback on
    // NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK); prod surfaces a real error when
    // identity-svc is down. The account-sessions list is security-sensitive
    // (used to review/revoke real logins), so we NEVER fabricate sessions —
    // an unavailable identity-svc shows an honest empty list, not invented
    // "this device" / "phone" sessions (RS-P1-03).
    () => ok<AccountSession[]>([]));

export const updateProfile = (patch: { name?: string; email?: string; phone?: string }) =>
  viaServiceWrite<{ user: { id: string; name: string; email: string; role: string } }, { updated: true }>(
    "identity", "/api/auth/profile", { method: "PUT", body: { name: patch.name, email: patch.email } },
    () => ({ updated: true }),
    () => unavailable<{ updated: true }>("IDENTITY_SERVICE_UNCONFIGURED", "Profile updates are unavailable.", "AIVO-IDENTITY-503"));
export const changePassword = (current: string, next: string) =>
  viaServiceWrite<{ success: true }, { changed: true }>(
    "identity", "/api/auth/password", { method: "PUT", body: { currentPassword: current, newPassword: next } },
    () => ({ changed: true }),
    () => unavailable<{ changed: true }>("IDENTITY_SERVICE_UNCONFIGURED", "Password changes are unavailable.", "AIVO-IDENTITY-503"));
export const setupTwoFactor = () =>
  viaServiceWrite<{ base32Secret: string; otpauthUrl: string; enrollToken: string }, { secret: string; otpauthUrl: string; enrollToken: string }>(
    "identity", "/api/auth/mfa/totp/enroll", { method: "POST", body: {} },
    (w) => ({ secret: w.base32Secret, otpauthUrl: w.otpauthUrl, enrollToken: w.enrollToken }),
    () => unavailable<{ secret: string; otpauthUrl: string; enrollToken: string }>("IDENTITY_SERVICE_UNCONFIGURED", "Two-factor enrollment is unavailable.", "AIVO-IDENTITY-503"));
export const setTwoFactor = (enabled: boolean) =>
  unavailable<{ enabled: boolean }>(
    enabled ? "MFA_ENROLLMENT_REQUIRED" : "MFA_DISABLE_REQUIRES_PASSWORD",
    enabled ? "Use the two-factor enrollment flow before enabling MFA." : "Disabling MFA requires password confirmation.",
    "AIVO-MFA-CONTRACT",
  );
/** Confirm TOTP enrollment with the 6-digit code → identity-svc enables MFA. */
export const confirmTwoFactor = (enrollToken: string, code: string) =>
  viaServiceWrite<{ success?: boolean }, { enabled: true }>(
    "identity", "/api/auth/mfa/totp/confirm", { method: "POST", body: { enrollToken, code } },
    () => ({ enabled: true }),
    () => unavailable<{ enabled: true }>("IDENTITY_SERVICE_UNCONFIGURED", "Two-factor confirmation is unavailable.", "AIVO-IDENTITY-503"));
export const signOutSession = (sessionId: ID) =>
  viaServiceWrite<{ revoked: true }, { signedOut: true }>(
    "identity", `/api/auth/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" },
    () => ({ signedOut: true }),
    () => unavailable<{ signedOut: true }>("IDENTITY_SERVICE_UNCONFIGURED", "Session revocation is unavailable.", "AIVO-IDENTITY-503"));
export const signOutAllSessions = () =>
  viaServiceWrite<{ revoked: true }, { signedOut: true }>(
    "identity", "/api/auth/sessions/revoke-all", { method: "POST", body: {} },
    () => ({ signedOut: true }),
    () => unavailable<{ signedOut: true }>("IDENTITY_SERVICE_UNCONFIGURED", "Session revocation is unavailable.", "AIVO-IDENTITY-503"));
// Connected accounts (identity-svc /api/auth/links) — real link/unlink with
// verified provider ID tokens, takeover/lockout protection and audit events.
export interface AccountLinkProvider {
  provider: "google" | "microsoft" | "apple";
  label: string;
  available: boolean;
  linked: boolean;
  email: string | null;
  linkedAt: string | null;
}
export const listAccountLinks = () =>
  viaService<{ providers: AccountLinkProvider[] }, AccountLinkProvider[]>(
    "identity", "/api/auth/links",
    (w) => w.providers ?? [],
    // Security surface: never fabricate link state — unavailable is honest.
    () => unavailable<AccountLinkProvider[]>("IDENTITY_SERVICE_UNCONFIGURED", "Connected accounts are unavailable.", "AIVO-IDENTITY-503"));
export const connectAccount = (provider: string, idToken: string) =>
  viaServiceWrite<{ connected: true; provider: string }, { connected: true; provider: string }>(
    "identity", `/api/auth/links/${encodeURIComponent(provider)}`, { method: "POST", body: { idToken } },
    (w) => w,
    () => unavailable<{ connected: true; provider: string }>("IDENTITY_SERVICE_UNCONFIGURED", "Account linking is unavailable.", "AIVO-IDENTITY-503"));
export const disconnectAccount = (provider: string) =>
  viaServiceWrite<{ disconnected: true; provider: string }, { disconnected: true; provider: string }>(
    "identity", `/api/auth/links/${encodeURIComponent(provider)}`, { method: "DELETE" },
    (w) => w,
    () => unavailable<{ disconnected: true; provider: string }>("IDENTITY_SERVICE_UNCONFIGURED", "Account unlink is unavailable.", "AIVO-IDENTITY-503"));
// Guardian/co-parent invite → family-svc invite-guardian (per-parent, not learner-bound). Falls
// back to a clear unavailable Result so the calling UI can surface a real error instead of
// silently flipping its "invited" state.
export const inviteGuardian = (email: string, role: string) =>
  viaServiceWrite<unknown, { sent: true }>(
    "family",
    "/api/family/invite-guardian",
    { method: "POST", body: { email, role } },
    () => ({ sent: true }),
    () => unavailable<{ sent: true }>("FAMILY_SERVICE_UNAVAILABLE", "Guardian invite service is unavailable.", "AIVO-FAMILY-503"));
export const requestDataExport = (_opts: { include: string[]; format: string }) =>
  unavailable<{ requested: true }>("DATA_EXPORT_REQUIRES_LEARNER", "Data export is learner-scoped and must use /api/family/data-export/:learnerId.", "AIVO-DATA-EXPORT");
// calendar
export const createCalendarEvent = (evt: { title: string; date: string; kind?: string }) =>
  viaServiceWrite<{ id: ID; title: string; date: string; kind: string }, { id: ID } & typeof evt>(
    "family", "/api/family/calendar", { method: "POST", body: evt },
    (w) => ({ id: w.id, title: w.title, date: w.date, kind: w.kind }),
    // A locally-invented event id vanishes on reload — the meeting was never saved.
    () => unavailable<{ id: ID } & typeof evt>("FAMILY_SERVICE_UNAVAILABLE", "Calendar updates are unavailable right now.", "AIVO-FAMILY-503"));
// onboarding brain review — both writes carry the learner id so the context /
// change-request is attributable to the learner whose brain is under review.
export const sendContextToAivo = (learnerId: ID, text: string) =>
  viaServiceWrite<{ sent: true }, { sent: true }>(
    "family", "/api/family/aivo-context", { method: "POST", body: { learnerId, text } },
    () => ({ sent: true }),
    () => unavailable<{ sent: true }>("FAMILY_SERVICE_UNAVAILABLE", "Sending context is unavailable right now.", "AIVO-FAMILY-503"));
export const submitChangeRequest = (learnerId: ID, text: string) =>
  viaServiceWrite<{ submitted: true }, { submitted: true }>(
    "family", "/api/family/change-request", { method: "POST", body: { learnerId, text } },
    () => ({ submitted: true }),
    // "Changes requested" must mean a request row exists — the brain profile is
    // otherwise applied unrevised while the parent believes it will be corrected.
    () => unavailable<{ submitted: true }>("FAMILY_SERVICE_UNAVAILABLE", "Change requests are unavailable right now.", "AIVO-FAMILY-503"));
// Learner stage PIN-gate "Ask a grown-up" → emits a help-requested event so the parent
// gets a notification (and the rate-limit counter is preserved server-side rather than discarded).
export const requestPinHelp = (learnerId: ID) =>
  viaServiceWrite<{ notified: true }, { notified: true }>(
    "family", "/api/family/pin-gate/help-requested", { method: "POST", body: { learnerId } },
    () => ({ notified: true }),
    // Learner-facing: "notified" must mean the help-requested event was actually emitted.
    () => unavailable<{ notified: true }>("FAMILY_SERVICE_UNAVAILABLE", "PIN help is unavailable right now.", "AIVO-FAMILY-503"));

// ---------- marketing (public website lead capture) ----------
// Both routes are public (no session). The BFF forwards to comms-svc public endpoints which
// persist the lead to contact_submissions; fails closed (503) in production when COMMS_SVC_URL
// is unset so visitors aren't shown a fake "Sent" while the lead disappears.
export const submitContactForm = (input: { name?: string; email: string; message: string; source?: string; hp?: string }) =>
  call<{ success: boolean }>("/api/marketing/contact", { method: "POST", body: JSON.stringify(input) });
export const submitNewsletterSignup = (input: { email: string; source?: string; hp?: string }) =>
  call<{ success: boolean }>("/api/marketing/newsletter", { method: "POST", body: JSON.stringify(input) });
// Discovery / partner-enquiry intake (M05). One idempotencyKey per mounted form, resent on every
// retry: the BFF forwards to comms-svc, which answers a replay with the ORIGINAL reference and
// duplicate:true instead of a second lead. The reference is a receipt, never a booked meeting.
export const submitEnquiry = (input: {
  kind: "discovery" | "partner";
  name: string;
  email: string;
  organization: string;
  role: "district" | "school" | "provider" | "foundation" | "referral" | "research" | "other";
  message?: string;
  idempotencyKey: string;
  hp?: string;
}, init?: { signal?: AbortSignal }) =>
  // `status` / `appointment` / `nextStep` (UX pack M-2) say what the receipt
  // IS: a received request with its next step, never a booked meeting.
  call<{
    success: boolean;
    reference: string | null;
    duplicate: boolean;
    status?: "received";
    appointment?: null;
    nextStep?: { code: "team_reply_with_proposed_times" | "partnerships_team_reply"; replyWithinBusinessDays: number };
  }>("/api/marketing/enquiry", { method: "POST", body: JSON.stringify(input), signal: init?.signal });

// ---------- AIVO Pad waitlist + refundable deposits (design_handoff_aivo_pad) ----------
// Public intake persists to the BFF's own store (no session): sign-up (409 = already on the
// list), then the optional deposit charge through the country-aware gateway adapters.
// The reservation reads/refund are session-scoped to the caller's own email.
export const submitPadWaitlist = (input: PadWaitlistSubmission) =>
  call<{ ok: true; waitlistId: ID; duplicate?: boolean }>("/api/waitlist", { method: "POST", body: JSON.stringify(input) });
export const createPadDeposit = (input: { waitlistId: ID; amount: number; preferredColor?: string }) =>
  call<PadDepositReceipt>("/api/waitlist/deposit", { method: "POST", body: JSON.stringify(input) });
export const getMyPadDeposits = () =>
  call<{ deposits: PadDeposit[] }>("/api/waitlist/reservations");
/** `refunded` is true only when the provider confirmed the refund; otherwise `receipt.state` says what is pending. */
export const refundPadDeposit = (id: ID) =>
  call<{ refunded: boolean; receipt: PadRefundReceipt }>(`/api/waitlist/reservations/${encodeURIComponent(id)}/refund`, { method: "POST" });

// ---------- Main Brain role surfaces (design handoff BD-01/BD-02/BD-12) ----------
// Wire shapes live in ./main-brain (typed contract); the dispatch lives here
// with every other api.* function, so web and mobile share one implementation
// and one audited surface. Every one of these is a real service call: on
// service failure the transport surfaces the error envelope — an empty list is
// only ever returned for a genuinely empty 200, never as a fallback.
export const listFindings = (learnerId: ID, status: "open" | "all" = "open") =>
  viaService<{ findings?: MainBrainFinding[] }, MainBrainFinding[]>(
    "recommendations",
    `/api/findings/learner/${encodeURIComponent(learnerId)}?status=${status}`,
    (w) => (Array.isArray(w?.findings) ? w.findings : []),
    () => unavailable<MainBrainFinding[]>(
      "RECOMMENDATION_SERVICE_UNAVAILABLE", "Findings are unavailable right now.", "AIVO-REC-503"));

/** The findings envelope WITH the monitoring discriminator (ATM-08): lets the
 *  feed distinguish "monitoring is off" from "monitoring found nothing". */
export const getFindingsReport = (learnerId: ID, status: "open" | "all" = "open") =>
  viaService<FindingsReport, FindingsReport>(
    "recommendations",
    `/api/findings/learner/${encodeURIComponent(learnerId)}?status=${status}`,
    (w) => ({
      findings: Array.isArray(w?.findings) ? w.findings : [],
      monitoring: w?.monitoring,
    }),
    () => unavailable<FindingsReport>(
      "RECOMMENDATION_SERVICE_UNAVAILABLE", "Findings are unavailable right now.", "AIVO-REC-503"));

export const listMasteryEvidence = (
  learnerId: ID,
  opts: { subject?: string; skill?: string; limit?: number } = {},
) => {
  const params = new URLSearchParams();
  if (opts.subject) params.set("subject", opts.subject);
  if (opts.skill) params.set("skill", opts.skill);
  if (opts.limit) params.set("limit", String(opts.limit));
  const suffix = params.toString() ? `?${params.toString()}` : "";
  return viaService<{ evidence?: MasteryEvidenceRow[] }, MasteryEvidenceRow[]>(
    "learning",
    `/api/learning/learners/${encodeURIComponent(learnerId)}/mastery-evidence${suffix}`,
    (w) => (Array.isArray(w?.evidence) ? w.evidence : []),
    () => unavailable<MasteryEvidenceRow[]>(
      "LEARNING_SERVICE_UNAVAILABLE", "Skill evidence is unavailable right now.", "AIVO-LEARN-503"));
};

/**
 * BK-F2: one page of mastery evidence with the server's paging envelope —
 * pass `nextCursor` back as `cursor` for the next page. Filters (`subject`,
 * `subDomain`, `grade`, `state`) and search (`q`) run server-side; every row
 * carries the catalogue's readable `label` / `subDomain` / `gradeBand` /
 * `frameworkRefs` (null for a skill the catalogue does not know).
 */
export const listMasteryEvidencePage = (learnerId: ID, query: SkillListQuery & { skill?: string } = {}) => {
  const params = skillListParams(query);
  const suffix = params.toString() ? `?${params.toString()}` : "";
  type Wire = Partial<Omit<MasteryEvidencePage, "rows">> & { evidence?: MasteryEvidenceRow[] };
  return viaService<Wire, MasteryEvidencePage>(
    "learning",
    `/api/learning/learners/${encodeURIComponent(learnerId)}/mastery-evidence${suffix}`,
    (w) => {
      const rows = Array.isArray(w?.evidence) ? w.evidence : [];
      return {
        rows,
        state: w?.state === "ok" || w?.state === "empty" ? w.state : rows.length > 0 ? "ok" : "empty",
        reason: w?.reason ?? null,
        matched: typeof w?.matched === "number" ? w.matched : rows.length,
        nextCursor: typeof w?.nextCursor === "string" ? w.nextCursor : null,
        limit: typeof w?.limit === "number" ? w.limit : rows.length,
        filters: w?.filters ?? null,
        skillCatalogue: w?.skillCatalogue ?? null,
        sourceAsOf: w?.sourceAsOf ?? null,
      };
    },
    () => unavailable<MasteryEvidencePage>(
      "LEARNING_SERVICE_UNAVAILABLE", "Skill evidence is unavailable right now.", "AIVO-LEARN-503"));
};

export const listBrainTasks = (status: "active" | "all" | "completed" = "active") =>
  viaService<TaskCenter, TaskCenter | null>(
    "comms",
    `/api/comms/tasks?status=${status}`,
    (w) => (w && Array.isArray(w.tasks) ? w : null),
    () => unavailable<TaskCenter | null>(
      "COMMS_SERVICE_UNAVAILABLE", "Your tasks are unavailable right now.", "AIVO-COMMS-503"));

export const markBrainTaskRead = (taskId: ID) =>
  viaServiceWrite<{ id?: string }, { id: string } | null>(
    "comms", `/api/comms/tasks/${encodeURIComponent(taskId)}/read`, { method: "POST", body: {} },
    (w) => (w?.id ? { id: w.id } : null),
    // A task marked read locally but not server-side would silently defeat the
    // escalation sweep, so a failed write must surface as a failure.
    () => unavailable<{ id: string } | null>(
      "COMMS_SERVICE_UNAVAILABLE", "Could not mark the task as read.", "AIVO-COMMS-503"));

export const completeBrainTask = (taskId: ID) =>
  viaServiceWrite<{ id?: string }, { id: string } | null>(
    "comms", `/api/comms/tasks/${encodeURIComponent(taskId)}/complete`, { method: "POST", body: {} },
    (w) => (w?.id ? { id: w.id } : null),
    () => unavailable<{ id: string } | null>(
      "COMMS_SERVICE_UNAVAILABLE", "Could not complete the task.", "AIVO-COMMS-503"));

export const getDistrictAdaptiveDaily = (tenantId: string, days = 30) =>
  viaService<DistrictAdaptiveDaily, DistrictAdaptiveDaily | null>(
    "admin",
    `/api/admin-svc/district/${encodeURIComponent(tenantId)}/adaptive-daily?days=${days}`,
    (w) => (w && Array.isArray(w.rows) ? w : null),
    () => unavailable<DistrictAdaptiveDaily | null>(
      "ADMIN_SERVICE_UNAVAILABLE", "District figures are unavailable right now.", "AIVO-ADMIN-503"));

// ─────────────────────────────────────────────────────────────────────────────
// GEN-ED Curriculum Alignment (ADR 0013) — affiliation resolution/confirmation
// (identity-svc), parent curriculum hub + requests (family-svc), and the
// teacher curriculum workspace (family-svc). All reads/writes are real service
// calls; fallbacks are honest-unavailable, never fabricated data.
// ─────────────────────────────────────────────────────────────────────────────

export interface AffiliationCandidate {
  districtId: string;
  districtName: string;
  schoolId: string | null;
  schoolName: string | null;
  region: string | null;
  confidence: number;
  evidence: string[];
  source: string;
}

export interface AffiliationResolveResult {
  requiresConfirmation: boolean;
  queryKind: "zip" | "city" | "name";
  candidates: AffiliationCandidate[];
  frameworkFallback: { framework: string | null; status: string; jurisdiction: string | null };
}

export const resolveAffiliation = (input: {
  country: string;
  postalCode?: string;
  city?: string;
  region?: string;
  schoolName?: string;
  gradeLevel?: string;
}) =>
  viaServiceWrite<AffiliationResolveResult, AffiliationResolveResult | null>(
    "identity",
    "/api/curriculum/affiliations/resolve",
    { method: "POST", body: input },
    (w) => (w && Array.isArray(w.candidates) ? w : null),
    () => unavailable<AffiliationResolveResult | null>(
      "IDENTITY_SERVICE_UNAVAILABLE", "District lookup is unavailable right now.", "AIVO-CURR-503"));

export interface LearnerAffiliation {
  schoolingMode: string | null;
  districtId: string | null;
  districtName: string | null;
  schoolId: string | null;
  externalSchool: { name?: string; type?: string; city?: string; state?: string } | null;
  academicYear: string | null;
  gradeLevel?: string | null;
  affiliationStatus: string | null;
  classroomHint: string | null;
  subjectSourcePolicies: Record<string, string> | null;
  /** Education-context CTX fields (identity affiliation snapshot). */
  curriculumFramework?: string | null;
  scheduleRhythm?: string | null;
  parentConfirmedAt?: string | null;
}

export const confirmAffiliation = (
  learnerId: ID,
  input: {
    schoolingMode: string;
    districtId?: string | null;
    districtName?: string | null;
    schoolId?: string | null;
    externalSchool?: { name: string; type?: string; city?: string; state?: string } | null;
    academicYear?: string;
    gradeLevel?: string;
    classroomHint?: string;
    confirmed: boolean;
    subjectSourcePolicies?: Record<string, string>;
    evidence?: Record<string, unknown>;
    dispute?: boolean;
    /** Education-context CTX fields — same command, extended payload. */
    curriculumFramework?: string;
    scheduleRhythm?: string;
    effectiveFrom?: string;
  },
) =>
  viaServiceWrite<{ learnerId: string; affiliation: LearnerAffiliation; confirmed: boolean }, { learnerId: string; affiliation: LearnerAffiliation; confirmed: boolean } | null>(
    "identity",
    `/api/users/learners/${encodeURIComponent(learnerId)}/affiliation`,
    { method: "PATCH", body: input },
    (w) => (w && w.learnerId ? w : null),
    () => unavailable<{ learnerId: string; affiliation: LearnerAffiliation; confirmed: boolean } | null>(
      "IDENTITY_SERVICE_UNAVAILABLE", "We couldn't save the school connection. Nothing was changed.", "AIVO-CURR-503"));

export const getAffiliation = (learnerId: ID) =>
  viaService<{ learnerId: string; affiliation: LearnerAffiliation; history: Array<{ id: string; changeType: string; at: string; previous: Record<string, unknown>; next: Record<string, unknown> }> }, { learnerId: string; affiliation: LearnerAffiliation; history: Array<{ id: string; changeType: string; at: string; previous: Record<string, unknown>; next: Record<string, unknown> }> } | null>(
    "identity",
    `/api/users/learners/${encodeURIComponent(learnerId)}/affiliation`,
    (w) => (w && w.learnerId ? w : null),
    () => unavailable<null>(
      "IDENTITY_SERVICE_UNAVAILABLE", "School information is unavailable right now.", "AIVO-CURR-503"));

export interface CurriculumHubSubject {
  subject: string;
  state: string;
  source: { type: string; id: string | null; versionId: string | null; status: string | null; authority: string | null } | null;
  nowLearning: {
    unit: string | null;
    unitId: string | null;
    objectives: Array<{ id: string; text: string; standardCodes: string[] }>;
    standards: string[];
    course: { id: string; code: string | null; name: string | null } | null;
  } | null;
  framework: string | null;
  deliveryMode: string | null;
  degradationReason: string | null;
  fallbackUsed: boolean | null;
  request: { id: string; status: string; teacherEmail: string | null; expiresAt: string | null } | null;
  upcoming: Array<{ id: string; versionId: string; effectiveFrom: string }>;
  resolverUnavailable: boolean;
}

export interface CurriculumHub {
  learnerId: string;
  affiliation: {
    schoolingMode: string | null;
    districtId: string | null;
    districtName: string | null;
    schoolId: string | null;
    externalSchool: Record<string, unknown> | null;
    academicYear: string | null;
    /** Education-context CTX fields (prefill for the canonical editor). */
    curriculumFramework?: string | null;
    scheduleRhythm?: string | null;
    subjectSourcePolicies?: Record<string, string> | null;
    status: string | null;
    confirmed: boolean;
    parentConfirmedAt: string | null;
  };
  subjects: CurriculumHubSubject[];
  versions: Array<{ id: string; title: string; subject: string; status: string; versionNumber: number; publishedAt: string | null; supersedesVersionId: string | null; changeSummary: string | null }>;
  affiliationHistory: Array<{ id: string; changeType: string; at: string; previous: Record<string, unknown>; next: Record<string, unknown> }>;
  readOnly: boolean;
}

export const getCurriculumHub = (learnerId: ID) =>
  viaService<CurriculumHub, CurriculumHub | null>(
    "family",
    `/api/family/learners/${encodeURIComponent(learnerId)}/curriculum`,
    (w) => (w && Array.isArray(w.subjects) ? w : null),
    () => unavailable<CurriculumHub | null>(
      "FAMILY_SERVICE_UNAVAILABLE", "Curriculum status is unavailable right now.", "AIVO-CURR-503"));

/** The canonical resolved education context (CTX) — fact-by-fact states. */
export interface ResolvedEducationContextWire {
  learnerId: string;
  schoolingMode: string | null;
  academicYear: string | null;
  curriculumFramework: string | null;
  scheduleRhythm: string | null;
  subjectSourcePolicies: Record<string, string>;
  facts: Record<string, string>;
  complete: boolean;
  missing: string[];
}

export const getEducationContext = (learnerId: ID) =>
  viaService<ResolvedEducationContextWire, ResolvedEducationContextWire | null>(
    "family",
    `/api/family/learners/${encodeURIComponent(learnerId)}/education-context`,
    (w) => (w && w.learnerId ? w : null),
    () => unavailable<ResolvedEducationContextWire | null>(
      "FAMILY_SERVICE_UNAVAILABLE", "Learning context is unavailable right now.", "AIVO-CTX-503"));

export interface CurriculumRequest {
  id: string;
  learnerId: string;
  subject: string;
  gradeLevel: string | null;
  courseName: string | null;
  academicYear: string | null;
  term: string | null;
  message: string | null;
  status: string;
  declineReason: string | null;
  teacherUserId: string | null;
  teacherEmail: string | null;
  expiresAt: string | null;
  linkedVersionId: string | null;
  statusEvents: Array<{ at: string; from: string | null; to: string; actorId: string }>;
  createdAt: string;
  learnerName?: string | null;
  learnerGrade?: string | null;
}

export interface CurriculumEmailDelivery { status: "sent" | "pending" | "failed"; reason?: string }

export const createCurriculumRequest = (
  learnerId: ID,
  input: {
    subject: string;
    teacherUserId?: string;
    teacherEmail?: string;
    gradeLevel?: string;
    courseName?: string;
    academicYear?: string;
    term?: string;
    message?: string;
  },
) =>
  viaServiceWrite<{ request?: CurriculumRequest; emailDelivery?: CurriculumEmailDelivery; idempotent?: boolean; error?: string; entitlement?: unknown }, { request: CurriculumRequest; emailDelivery?: CurriculumEmailDelivery; idempotent?: boolean } | null>(
    "family",
    `/api/learners/${encodeURIComponent(learnerId)}/curriculum-requests`,
    { method: "POST", body: input },
    (w) => (w?.request ? { request: w.request, emailDelivery: w.emailDelivery, idempotent: w.idempotent } : null),
    () => unavailable<null>(
      "FAMILY_SERVICE_UNAVAILABLE", "The request couldn't be sent. Nothing was saved.", "AIVO-CURR-503"));

export const listCurriculumRequests = (learnerId: ID) =>
  viaService<{ requests?: CurriculumRequest[] }, CurriculumRequest[]>(
    "family",
    `/api/learners/${encodeURIComponent(learnerId)}/curriculum-requests`,
    (w) => (Array.isArray(w?.requests) ? w.requests : []),
    () => unavailable<CurriculumRequest[]>(
      "FAMILY_SERVICE_UNAVAILABLE", "Requests are unavailable right now.", "AIVO-CURR-503"));

export const resendCurriculumRequest = (requestId: ID) =>
  viaServiceWrite<{ request?: CurriculumRequest; emailDelivery?: CurriculumEmailDelivery }, { request: CurriculumRequest; emailDelivery?: CurriculumEmailDelivery } | null>(
    "family",
    `/api/curriculum-requests/${encodeURIComponent(requestId)}/resend`,
    { method: "POST", body: {} },
    (w) => (w?.request ? { request: w.request, emailDelivery: w.emailDelivery } : null),
    () => unavailable<null>(
      "FAMILY_SERVICE_UNAVAILABLE", "The request couldn't be resent.", "AIVO-CURR-503"));

export const cancelCurriculumRequest = (requestId: ID) =>
  viaServiceWrite<{ request?: CurriculumRequest }, CurriculumRequest | null>(
    "family",
    `/api/curriculum-requests/${encodeURIComponent(requestId)}/cancel`,
    { method: "POST", body: {} },
    (w) => w?.request ?? null,
    () => unavailable<CurriculumRequest | null>(
      "FAMILY_SERVICE_UNAVAILABLE", "The request couldn't be cancelled.", "AIVO-CURR-503"));

export const listTeacherCurriculumRequests = () =>
  viaService<{ requests?: CurriculumRequest[] }, CurriculumRequest[]>(
    "family",
    "/api/teacher/curriculum-requests",
    (w) => (Array.isArray(w?.requests) ? w.requests : []),
    () => unavailable<CurriculumRequest[]>(
      "FAMILY_SERVICE_UNAVAILABLE", "Your request inbox is unavailable right now.", "AIVO-CURR-503"));

export const actOnCurriculumRequest = (requestId: ID, action: "accept" | "decline" | "start", reason?: string) =>
  viaServiceWrite<{ request?: CurriculumRequest }, CurriculumRequest | null>(
    "family",
    `/api/curriculum-requests/${encodeURIComponent(requestId)}`,
    { method: "PATCH", body: { action, reason } },
    (w) => w?.request ?? null,
    () => unavailable<CurriculumRequest | null>(
      "FAMILY_SERVICE_UNAVAILABLE", "The request couldn't be updated.", "AIVO-CURR-503"));

export interface CurriculumTeacherDocument {
  id: string;
  fileName: string;
  mimeType?: string;
  byteSize: number;
  malwareScanStatus: string;
  extractionStatus?: string;
  parseStatus: string;
  errorMeta?: Record<string, unknown>;
  uploadedAt?: string;
  parseJob?: { id: string; status: string; attempts: number; lastError: string | null; resultVersionId: string | null } | null;
}

export const uploadCurriculumDocument = (input: {
  filename: string;
  contentBase64: string;
  contentType: string;
  subject?: string;
  title?: string;
  gradeLevel?: string;
  academicYear?: string;
  term?: string;
  termCount?: number;
  curriculumRequestId?: string;
}) =>
  viaServiceWrite<{ document?: CurriculumTeacherDocument; parseJobId?: string; error?: string; code?: string }, { document: CurriculumTeacherDocument; parseJobId?: string } | null>(
    "family",
    "/api/teacher/curriculum/documents",
    { method: "POST", body: input },
    (w) => (w?.document ? { document: w.document, parseJobId: w.parseJobId } : null),
    () => unavailable<null>(
      "FAMILY_SERVICE_UNAVAILABLE", "The upload couldn't be saved.", "AIVO-CURR-503"));

export const listCurriculumDocuments = () =>
  viaService<{ documents?: CurriculumTeacherDocument[] }, CurriculumTeacherDocument[]>(
    "family",
    "/api/teacher/curriculum/documents",
    (w) => (Array.isArray(w?.documents) ? w.documents : []),
    () => unavailable<CurriculumTeacherDocument[]>(
      "FAMILY_SERVICE_UNAVAILABLE", "Documents are unavailable right now.", "AIVO-CURR-503"));

export const retryCurriculumParse = (documentId: ID) =>
  viaServiceWrite<{ queued?: boolean; jobId?: string }, { queued: boolean; jobId?: string } | null>(
    "family",
    `/api/teacher/curriculum/documents/${encodeURIComponent(documentId)}/parse`,
    { method: "POST", body: {} },
    (w) => (w?.queued ? { queued: true, jobId: w.jobId } : null),
    () => unavailable<null>(
      "FAMILY_SERVICE_UNAVAILABLE", "Parsing couldn't be restarted.", "AIVO-CURR-503"));

export interface CurriculumVersionSummary {
  id: string;
  title: string;
  subject: string;
  gradeLevel: string | null;
  academicYear: string | null;
  term: string | null;
  status: string;
  versionNumber: number;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  supersedesVersionId: string | null;
  changeSummary: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export interface CurriculumVersionUnit {
  id: string;
  termNumber: number;
  orderIndex: number;
  title: string;
  durationWeeks: number;
  topics: string[];
  vocabulary: string[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  objectives: Array<{
    id: string;
    orderIndex: number;
    text: string;
    requirement: string;
    cognitiveLevel: string | null;
    confidence: number | null;
    standards: Array<{ id: string; code: string; framework: string | null; validationStatus: string; validationEvidence: Record<string, unknown> }>;
  }>;
}

export const listCurriculumVersions = (status?: string) => {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return viaService<{ versions?: CurriculumVersionSummary[] }, CurriculumVersionSummary[]>(
    "family",
    `/api/teacher/curriculum/versions${qs}`,
    (w) => (Array.isArray(w?.versions) ? w.versions : []),
    () => unavailable<CurriculumVersionSummary[]>(
      "FAMILY_SERVICE_UNAVAILABLE", "Curriculum versions are unavailable right now.", "AIVO-CURR-503"));
};

export const getCurriculumVersion = (versionId: ID) =>
  viaService<{ version?: CurriculumVersionSummary & Record<string, unknown>; units?: CurriculumVersionUnit[]; assignments?: Array<Record<string, unknown>> }, { version: CurriculumVersionSummary & Record<string, unknown>; units: CurriculumVersionUnit[]; assignments: Array<Record<string, unknown>> } | null>(
    "family",
    `/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}`,
    (w) => (w?.version ? { version: w.version, units: w.units ?? [], assignments: w.assignments ?? [] } : null),
    () => unavailable<null>(
      "FAMILY_SERVICE_UNAVAILABLE", "This version is unavailable right now.", "AIVO-CURR-503"));

export const updateCurriculumVersionMeta = (versionId: ID, patch: Record<string, unknown>) =>
  viaServiceWrite<{ ok?: boolean }, boolean>(
    "family",
    `/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}`,
    { method: "PATCH", body: patch },
    (w) => Boolean(w?.ok),
    () => unavailable<boolean>(
      "FAMILY_SERVICE_UNAVAILABLE", "The draft couldn't be saved.", "AIVO-CURR-503"));

export const saveCurriculumVersionUnits = (versionId: ID, units: Array<Record<string, unknown>>) =>
  viaServiceWrite<{ ok?: boolean; units?: CurriculumVersionUnit[] }, CurriculumVersionUnit[] | null>(
    "family",
    `/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}/units`,
    { method: "PUT", body: { units } },
    (w) => (w?.ok ? (w.units ?? []) : null),
    () => unavailable<CurriculumVersionUnit[] | null>(
      "FAMILY_SERVICE_UNAVAILABLE", "The draft couldn't be saved.", "AIVO-CURR-503"));

export const validateCurriculumStandards = (versionId: ID) =>
  viaServiceWrite<{ validated?: number; valid?: number; invalid?: number; catalogueAvailable?: boolean }, { validated: number; valid: number; invalid: number; catalogueAvailable: boolean } | null>(
    "family",
    `/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}/validate-standards`,
    { method: "POST", body: {} },
    (w) => (typeof w?.validated === "number" ? { validated: w.validated, valid: w.valid ?? 0, invalid: w.invalid ?? 0, catalogueAvailable: w.catalogueAvailable !== false } : null),
    () => unavailable<null>(
      "FAMILY_SERVICE_UNAVAILABLE", "Standards couldn't be verified right now.", "AIVO-CURR-503"));

export const publishCurriculumVersion = (
  versionId: ID,
  input: { learnerIds?: string[]; classroomId?: string; effectiveFrom?: string; effectiveTo?: string; changeSummary?: string; acceptUnverifiedStandards?: boolean },
) =>
  viaServiceWrite<{ published?: boolean; versionId?: string; status?: string; assignmentIds?: string[]; effectiveFrom?: string; error?: string; code?: string }, { published: boolean; status: string; assignmentIds: string[]; effectiveFrom: string } | null>(
    "family",
    `/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}/publish`,
    { method: "POST", body: input },
    (w) => (w?.published ? { published: true, status: w.status ?? "ACTIVE", assignmentIds: w.assignmentIds ?? [], effectiveFrom: w.effectiveFrom ?? "" } : null),
    () => unavailable<null>(
      "FAMILY_SERVICE_UNAVAILABLE", "Publishing failed — nothing was changed.", "AIVO-CURR-503"));

export const archiveCurriculumVersion = (versionId: ID) =>
  viaServiceWrite<{ archived?: boolean }, boolean>(
    "family",
    `/api/teacher/curriculum/versions/${encodeURIComponent(versionId)}/archive`,
    { method: "POST", body: {} },
    (w) => Boolean(w?.archived),
    () => unavailable<boolean>(
      "FAMILY_SERVICE_UNAVAILABLE", "The version couldn't be archived.", "AIVO-CURR-503"));

export const listAssignableCurriculumTargets = () =>
  viaService<{ learners?: Array<{ id: string; name: string; gradeLevel: string | null }>; classrooms?: Array<{ id: string; name: string; gradeLevel: string | null; subject: string | null }> }, { learners: Array<{ id: string; name: string; gradeLevel: string | null }>; classrooms: Array<{ id: string; name: string; gradeLevel: string | null; subject: string | null }> }>(
    "family",
    "/api/teacher/curriculum/assignable-learners",
    (w) => ({ learners: w?.learners ?? [], classrooms: w?.classrooms ?? [] }),
    () => unavailable<{ learners: Array<{ id: string; name: string; gradeLevel: string | null }>; classrooms: Array<{ id: string; name: string; gradeLevel: string | null; subject: string | null }> }>(
      "FAMILY_SERVICE_UNAVAILABLE", "Your students are unavailable right now.", "AIVO-CURR-503"));

// ---------- human support cases ----------
const supportCaseUnavailable = <T>() =>
  unavailable<T>("SUPPORT_CASES_UNAVAILABLE", "Support cases are unavailable right now.", "AIVO-CASES-503");

export const listSupportCases = (filters: SupportCaseFilters) => {
  const query = new URLSearchParams({ tenantId: filters.tenantId });
  if (filters.status) query.set("status", filters.status);
  if (filters.ownerUserId) query.set("ownerUserId", filters.ownerUserId);
  if (filters.learnerId?.trim()) query.set("learnerId", filters.learnerId.trim());
  return viaService<{ cases: SupportCaseRecord[] }, SupportCaseRecord[]>(
    "recommendations",
    `/api/support-cases?${query.toString()}`,
    (wire) => wire.cases,
    supportCaseUnavailable,
  );
};

export const getSupportCase = (caseId: string) =>
  viaService<SupportCaseDetail, SupportCaseDetail>(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}`,
    (wire) => wire,
    supportCaseUnavailable,
  );

export const assignSupportCase = (caseId: string, body: SupportCaseWriteBody) =>
  viaServiceWrite<{ case: SupportCaseRecord }, { case: SupportCaseRecord }>(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}/assign`,
    { method: "POST", body },
    (wire) => wire,
    supportCaseUnavailable,
  );

export const acknowledgeSupportCase = (caseId: string, body: SupportCaseWriteBody) =>
  viaServiceWrite<{ case: SupportCaseRecord }, { case: SupportCaseRecord }>(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}/acknowledge`,
    { method: "POST", body },
    (wire) => wire,
    supportCaseUnavailable,
  );

export const recordSupportCaseAction = (caseId: string, body: SupportCaseWriteBody) =>
  viaServiceWrite<
    { case: SupportCaseRecord; action: SupportCaseAction },
    { case: SupportCaseRecord; action: SupportCaseAction }
  >(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}/actions`,
    { method: "POST", body },
    (wire) => wire,
    supportCaseUnavailable,
  );

export const recordSupportCaseOutcome = (caseId: string, actionId: string, body: SupportCaseWriteBody) =>
  viaServiceWrite<
    { case: SupportCaseRecord; action: SupportCaseAction },
    { case: SupportCaseRecord; action: SupportCaseAction }
  >(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}/actions/${encodeURIComponent(actionId)}/outcome`,
    { method: "POST", body },
    (wire) => wire,
    supportCaseUnavailable,
  );

export const handoffSupportCase = (caseId: string, body: SupportCaseWriteBody) =>
  viaServiceWrite<{ case: SupportCaseRecord }, { case: SupportCaseRecord }>(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}/handoff`,
    { method: "POST", body },
    (wire) => wire,
    supportCaseUnavailable,
  );

export const resolveSupportCase = (caseId: string, body: SupportCaseWriteBody) =>
  viaServiceWrite<{ case: SupportCaseRecord }, { case: SupportCaseRecord }>(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}/resolve`,
    { method: "POST", body },
    (wire) => wire,
    supportCaseUnavailable,
  );

export const closeSupportCase = (caseId: string, body: SupportCaseWriteBody) =>
  viaServiceWrite<{ case: SupportCaseRecord }, { case: SupportCaseRecord }>(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}/close`,
    { method: "POST", body },
    (wire) => wire,
    supportCaseUnavailable,
  );

export const reopenSupportCase = (caseId: string, body: SupportCaseWriteBody) =>
  viaServiceWrite<{ case: SupportCaseRecord }, { case: SupportCaseRecord }>(
    "recommendations",
    `/api/support-cases/${encodeURIComponent(caseId)}/reopen`,
    { method: "POST", body },
    (wire) => wire,
    supportCaseUnavailable,
  );

export const setSupportCaseAvailability = (
  userId: string,
  body: { status: "available" | "on_leave"; from?: string; until?: string; backupUserId?: string },
) =>
  viaServiceWrite<{ availability: ReviewerAvailability }, ReviewerAvailability>(
    "recommendations",
    `/api/support-cases/reviewers/${encodeURIComponent(userId)}/availability`,
    { method: "PUT", body },
    (wire) => wire.availability,
    supportCaseUnavailable,
  );

// ── Domain adult-review queue (abc-design §A) -------------------------------
export interface DomainReviewQueueItem {
  reviewId: string;
  status: string;
  responseId: string;
  learnerId: string;
  /** Server-provided display name on the roster queue (no learnerId param). */
  learnerName?: string;
  domain?: string;
  sessionId: string;
  stepId: string;
  itemId: string;
  itemVersion: number;
  response: unknown;
  result: string;
  createdAt: string;
  rubricVersion: string | null;
  aiSuggestion: unknown | null;
  // ── K3 (contracts-k1-k6.md): every row carries these; a legacy row reads
  // `kind: "domain_item"` with nulls for what its item never recorded.
  /** A K summative checked against the pack rubric, or a legacy banked response. */
  kind?: "k_summative" | "domain_item";
  /** The item's rubric (`domain_items.rubric`); criteria empty for a legacy rubric stub. */
  rubric?: { version: string | null; criteria: DomainReviewRubricCriterion[] } | null;
  title?: string | null;
  prompt?: string | null;
  /** The learner's answer as shown to the adult (the choice label on K rows). */
  answer?: string | null;
  /** Touch-trace counts when the K step recorded one. */
  touches?: number | null;
  objects?: number | null;
  subject?: string | null;
  grade?: string | null;
}

export interface DomainReviewRubricCriterion {
  id: string;
  description: string;
  levels: { score: number; label: string; descriptor: string }[];
}

/** Legacy boolean decision (banked lesson-shell responses). */
export type DomainReviewLegacyDecision = { decision: "confirmed" | "rejected"; score?: { correct: boolean } };
/** K3 rubric decision for `kind === "k_summative"` rows. */
export type DomainReviewKDecision = { decision: "confirm" | "needs_another_look"; criteria: { id: string; score: number }[] };
export type DomainReviewLegacyOutcome = { ok: true; confirmedResult: boolean | null };
export type DomainReviewKOutcome = { ok: true; decision: "confirm" | "needs_another_look"; reviewId: string; skillId: string; masteryEnqueued: boolean };

export const listDomainReviews = (learnerId?: string): Promise<Result<{ reviews: DomainReviewQueueItem[] }>> =>
  viaService<{ reviews: DomainReviewQueueItem[] }, { reviews: DomainReviewQueueItem[] }>(
    "learning",
    `/api/learning/domain-reviews?learnerId=${learnerId ?? ""}`,
    (wire) => wire,
    () =>
      unavailable<{ reviews: DomainReviewQueueItem[] }>(
        "SERVICE_UNAVAILABLE",
        "The review queue is unavailable.",
        "AIVO-DOMAINREVIEWS-503",
      ),
  );

export function decideDomainReview(responseId: string, input: DomainReviewLegacyDecision): Promise<Result<DomainReviewLegacyOutcome>>;
export function decideDomainReview(responseId: string, input: DomainReviewKDecision): Promise<Result<DomainReviewKOutcome>>;
export function decideDomainReview(
  responseId: string,
  input: DomainReviewLegacyDecision | DomainReviewKDecision,
): Promise<Result<DomainReviewLegacyOutcome | DomainReviewKOutcome>> {
  // A 409 `review_already_decided` carries `decidedBy` / `decidedAt` in the
  // error details (viaServiceWrite keeps the body), so the K review screen
  // can name who checked it first.
  return viaServiceWrite<DomainReviewLegacyOutcome | DomainReviewKOutcome, DomainReviewLegacyOutcome | DomainReviewKOutcome>(
    "learning",
    `/api/learning/domain-reviews/${encodeURIComponent(responseId)}/decide`,
    { method: "POST", body: input },
    (wire) => wire,
    () =>
      unavailable<DomainReviewLegacyOutcome | DomainReviewKOutcome>(
        "SERVICE_UNAVAILABLE",
        "The review queue is unavailable.",
        "AIVO-DOMAINREVIEWS-503",
      ),
  );
}

export * from "./learning-experience/co-learning";
export * from "./learning-experience/projects";
export * from "./learning-experience/classroom";
export * from "./learning-experience/offline";
export * from "./learning-experience/learner-voice";
