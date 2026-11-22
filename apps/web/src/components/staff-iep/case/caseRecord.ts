/**
 * W4 §5 learner case workspace — composition read over the canonical IEP
 * plane (`@/lib/api/iepCanonical`, which only ever talks to the
 * `/api/iep-canonical/*` proxy).
 *
 * Why this exists alongside `getCanonicalLearnerOverview`: that helper
 * silently leaves a failed sub-read's slice EMPTY, which is fine for the
 * single overview screen but not for a workspace whose data-state banner
 * (w4-spec §3.4) must come from REAL read outcomes. Here every sub-read is
 * tracked as its own `CaseSlice` — `{ok:true,data}` or `{ok:false,error}` —
 * so the workspace can say exactly which sections failed to load instead of
 * rendering an empty section that looks like a served answer.
 *
 * Composition only: every call goes through the existing typed client;
 * nothing here fabricates a state, blends severities, or invents a count.
 */
import {
  getGoalProgress,
  getLearnerImplementation,
  getLearnerTimeline,
  getSignatureStatus,
  getStaffCaseload,
  getVersion,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  listConsents,
  listLearnerNotices,
  listLearnerPlans,
  listPlanMeetings,
  listPlanRecommendations,
  listPlanTeamMemberships,
  listPlanVersions,
  getMeeting,
  type CanonicalGoalWire,
  type CanonicalPlanWire,
  type CanonicalServicePrescriptionWire,
  type CanonicalVersionDetailWire,
  type CanonicalVersionSummaryWire,
  type ConsentWire,
  type GoalProgressSnapshotWire,
  type LearnerImplementationWire,
  type LearnerTimelineWire,
  type MeetingDetailWire,
  type MeetingSummaryWire,
  type NoticeWire,
  type RecommendationDetailWire,
  type SignatureStatusWire,
  type TeamMembershipWire,
} from "@/lib/api/iepCanonical";
import type { Result } from "@/lib/contracts/types";

export type CaseError = { code: string; message: string; ref?: string };

/** One sub-read's honest outcome. */
export type CaseSlice<T> = { ok: true; data: T } | { ok: false; error: CaseError };

function toSlice<T>(r: Result<T>): CaseSlice<T> {
  if (r.status === "success") return { ok: true, data: r.data as T };
  return {
    ok: false,
    error: r.error ?? { code: "UNKNOWN", message: "Request failed" },
  };
}

export interface CaseGoal {
  id: string;
  statement: string;
  domain: string;
  /** Per-goal progress read outcome — null means the goal simply has no snapshot read yet, a failed read keeps its error. */
  progress: CaseSlice<GoalProgressSnapshotWire> | null;
}

export interface CaseRenderedVersion {
  id: string;
  versionNumber: number;
  state: string;
  reason: string;
  effectiveStart: string | null;
  effectiveEnd: string | null;
  content: CanonicalVersionDetailWire["content"];
  goals: CaseGoal[];
}

export interface CaseMeetingDetailSlice {
  meetingId: string;
  detail: CaseSlice<MeetingDetailWire>;
}

export interface CaseRecord {
  learnerId: string;
  plan: CanonicalPlanWire;
  /** Resolved from the signed-in staff member's own caseload rows when this learner is on it — best-effort, never fabricated. */
  learnerName: string | null;
  versions: CaseSlice<CanonicalVersionSummaryWire[]>;
  /** null = the plan genuinely has no version yet (not an error). */
  renderedVersion: CaseSlice<CaseRenderedVersion> | null;
  signatureStatus: CaseSlice<SignatureStatusWire> | null;
  consents: CaseSlice<ConsentWire[]>;
  meetings: CaseSlice<MeetingSummaryWire[]>;
  /** Per-meeting detail reads (for human-recorded decisions) — aligned to the meetings list, capped. */
  meetingDetails: CaseMeetingDetailSlice[];
  recommendations: CaseSlice<RecommendationDetailWire[]>;
  notices: CaseSlice<NoticeWire[]>;
  team: CaseSlice<TeamMembershipWire[]>;
  timeline: CaseSlice<LearnerTimelineWire>;
  /** Live implementation view: in-force + scheduled versions and responsibilities. */
  implementation: CaseSlice<LearnerImplementationWire>;
  /** When this client-side composition finished — not a server timestamp. */
  assembledAt: string;
}

/** How many meeting-detail reads we fan out (decisions live on the detail row only). */
const MEETING_DETAIL_CAP = 8;

/**
 * True when the plane answered with permission semantics (403) or a
 * not-found (404). iep-svc deliberately returns the SAME generic 403 for
 * "no such learner" and "not your learner" (existence must not leak), so
 * the caller renders ONE honest denied screen for both.
 */
export function isCaseAccessDenied(error: CaseError | undefined): boolean {
  if (!error) return false;
  if (error.code === "SVC_403" || error.code === "SVC_404" || error.code === "FORBIDDEN" || error.code === "IEP_CAPABILITY_REQUIRED") return true;
  return error.ref === "AIVO-IEP-CANONICAL-403" || error.ref === "AIVO-IEP-CANONICAL-404";
}

export function isCaseUnauthorized(error: CaseError | undefined): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

export async function loadCaseRecord(learnerId: string): Promise<Result<CaseRecord>> {
  const plansResult = await listLearnerPlans(learnerId);
  if (plansResult.status !== "success") {
    return { status: "error", error: plansResult.error };
  }
  const plan = (plansResult.data ?? [])[0];
  if (!plan) {
    return {
      status: "error",
      error: {
        code: "IEP_CANONICAL_NO_PLAN",
        message: "No IEP plan exists yet for this learner.",
        ref: "AIVO-IEP-CANONICAL-NO-PLAN",
      },
    };
  }

  const [versionsR, consentsR, meetingsR, recommendationsR, noticesR, teamR, timelineR, caseloadR, implementationR] =
    await Promise.all([
      listPlanVersions(plan.id),
      listConsents(learnerId),
      listPlanMeetings(plan.id),
      listPlanRecommendations(plan.id),
      listLearnerNotices(learnerId),
      listPlanTeamMemberships(plan.id),
      getLearnerTimeline(learnerId),
      // Name resolution is best-effort: the caseload read model resolves
      // learner names server-side for the caller's own caseload. A learner
      // the caller serves in another capacity simply stays unresolved.
      getStaffCaseload(),
      getLearnerImplementation(learnerId),
    ]);

  const versions = toSlice(versionsR);
  const meetings = toSlice(meetingsR);

  const learnerName =
    caseloadR.status === "success"
      ? ((caseloadR.data ?? []).find((row) => row.learnerId === learnerId)?.learnerName ?? null)
      : null;

  // Rendered version: the plan's active version, else its newest.
  const targetVersionId =
    plan.activeVersionId ?? (versions.ok ? (versions.data[0]?.id ?? null) : null);

  let renderedVersion: CaseRecord["renderedVersion"] = null;
  let signatureStatus: CaseRecord["signatureStatus"] = null;
  if (targetVersionId) {
    const [versionR, sigR] = await Promise.all([
      getVersion(targetVersionId),
      getSignatureStatus(targetVersionId),
    ]);
    signatureStatus = toSlice(sigR);
    if (versionR.status === "success" && versionR.data) {
      const v = versionR.data;
      const goalsRaw: CanonicalGoalWire[] = v.content?.goals ?? [];
      const progressResults = await Promise.all(goalsRaw.map((g) => getGoalProgress(g.id)));
      renderedVersion = {
        ok: true,
        data: {
          id: v.id,
          versionNumber: v.versionNumber,
          state: v.state,
          reason: v.reason,
          effectiveStart: v.effectiveStart ?? null,
          effectiveEnd: v.effectiveEnd ?? null,
          content: v.content ?? {
            goals: [],
            servicePrescriptions: [] as CanonicalServicePrescriptionWire[],
            transitionPlans: [],
          },
          goals: goalsRaw.map((g, i) => ({
            id: g.id,
            statement: g.statement,
            domain: g.domain,
            progress: progressResults[i] ? toSlice(progressResults[i]!) : null,
          })),
        },
      };
    } else {
      renderedVersion = {
        ok: false,
        error: versionR.error ?? { code: "UNKNOWN", message: "Request failed" },
      };
    }
  }

  // Human-recorded decisions live only on the meeting DETAIL row.
  let meetingDetails: CaseMeetingDetailSlice[] = [];
  if (meetings.ok && meetings.data.length > 0) {
    const targets = meetings.data.slice(0, MEETING_DETAIL_CAP);
    const details = await Promise.all(targets.map((m) => getMeeting(m.id)));
    meetingDetails = targets.map((m, i) => ({ meetingId: m.id, detail: toSlice(details[i]!) }));
  }

  return {
    status: "success",
    data: {
      learnerId,
      plan,
      learnerName,
      versions,
      renderedVersion,
      signatureStatus,
      consents: toSlice(consentsR),
      meetings,
      meetingDetails,
      recommendations: toSlice(recommendationsR),
      notices: toSlice(noticesR),
      team: toSlice(teamR),
      timeline: toSlice(timelineR),
      implementation: toSlice(implementationR),
      assembledAt: new Date().toISOString(),
    },
  };
}

export { isCanonicalNotEnabled, isCanonicalRetired };
