/**
 * Composite learner READ authorization — the canonical learner READ policy
 * (dashboard/insight reads: engagement, mastery, brain, lesson history,
 * recommendations, …).
 *
 * Moved verbatim from family-svc `src/lib/learner-read-access.ts` together
 * with the action engine (./action-policy.ts); family-svc re-exports it from
 * there and keeps its Fastify helpers (`requireLearnerRead`,
 * `sendLearnerReadDenied`). The one additive change: an ALLOW decision also
 * carries the `relationship` and the `grantId` of the row that carried the
 * authority wherever the engine already knows them (see
 * `LearnerReadDecision`), so a projection built on the decision can say which
 * audience it serves without re-deciding.
 *
 * WHY THIS EXISTS (audit A01)
 * ---------------------------
 * The Boolean `verifyLearnerAccess` helper in family-svc src/auth.ts
 * authorized on relationship EXISTENCE alone: an ACCEPTED
 * `learner_access_grants` row was accepted even when it carried ZERO
 * permission keys or had already EXPIRED, and it never distinguished
 * sensitive (clinical/health) fields from ordinary academic progress. A
 * parent who granted a caregiver "view-only academic" scope, or whose grant
 * lapsed, still leaked the full brain/sensory profile.
 *
 * This helper keeps the fast-paths that are pure relationship facts and NOT
 * the grant hole — the learner themself, the parent-owner, PLATFORM_ADMIN and
 * an active district-therapist caseload — routes the co-parent and teacher
 * relationships through their canonical, tombstone-aware decisions
 * (`resolveGuardianSeat` / `resolveTeacherLink`, ./action-policy.ts), and
 * routes every caregiver / parent-invited-therapist decision through the
 * canonical fine-grained resolver (`resolveLearnerActionAccess`,
 * ./action-policy.ts). That resolver:
 *   - requires the grant to actually CARRY one of the endpoint's action keys
 *     (a zero-permission grant resolves to no candidate → denied),
 *   - drops time-expired and revoked grants and honours canonical tombstones
 *     (a lapsed caregiver cannot read),
 *   - enforces the sensitive-category gate for clinical fields.
 *
 * Endpoints declare the action keys that legitimately authorize the read
 * (per relationship) plus any sensitive categories the payload carries. The
 * helper allows the read when ANY declared action resolves — so a caregiver
 * authorized via `caregiver.progress.view` and a therapist authorized via
 * `therapist.progress.view` both keep access, while a scope-less or expired
 * grant does not.
 */
import { and, eq, inArray } from "drizzle-orm";
import { getLearnerPermission, type RelationshipKind } from "@aivo/security";
import type { Database } from "../index.js";
import { caseloadAssignments, learnerParents, learners } from "../schema/index.js";
import {
  listAccessibleLearnerGrants,
  listAccessibleLearners,
  resolveGuardianSeat,
  resolveLearnerActionAccess,
  resolveTeacherLink,
  type AccessibleLearnerGrant,
  type PolicyDenyReason,
} from "./action-policy.js";
import { isUuid, runPrincipalScoped, verifyParentOwnership, type PolicyPrincipal } from "./principal.js";

export interface LearnerReadPolicy {
  /**
   * Fine-grained action keys (from the learner-permission catalogue) that
   * authorize this read for a caregiver / therapist grant. The read is
   * allowed when ANY of them resolves for the caller.
   */
  actions: readonly string[];
  /**
   * Sensitive categories the payload carries. When set, a caregiver/therapist
   * grant must explicitly carry every category (clinical/health/…) — ordinary
   * academic scope cannot read a clinical profile.
   */
  sensitiveCategories?: readonly string[];
  /**
   * Whether a LIVE teacher relationship alone authorizes this read. Teachers
   * are a vetted education-team relationship with no field-level catalogue
   * (no `teacher.*` keys exist in @aivo/security yet), so their access is
   * relationship-based — decided by `resolveTeacherLink`, which applies the
   * canonical revoked / expired / suspended tombstones before honouring an
   * ACCEPTED legacy link. Defaults to true for academic reads; set false for
   * clinical-only surfaces that a teacher should not see.
   *
   * KNOWN LIMITATION (reported, not fixed here): because there are no
   * teacher keys, a policy with `allowTeacher: true` discloses its whole
   * payload — including IEP existence (IEP_GOALS_READ) and the IEP profile
   * (IEP_PROFILE_READ) — to every live teacher relationship. Replacing this
   * Boolean with `teacher.*` actions needs the catalogue in packages/security
   * first.
   */
  allowTeacher?: boolean;
}

/**
 * On ALLOW, `relationship` / `grantId` are set wherever the engine already
 * knows them (additive — every field the decision carried before is
 * unchanged):
 *   - `owner` via learners.parent_id: relationship `guardian`, no grantId
 *     (the ownership FK is the authority, not a grant row);
 *   - `owner` via a co-parent: relationship `guardian`, grantId = the
 *     ACCEPTED `guardian` grant or the ACCEPTED/ACTIVE `learner_parents` seat;
 *   - `teacher`: the teacher relationship and the canonical grant or legacy
 *     `learner_teachers` link that decided it;
 *   - `caseload`: `district_therapist` and the caseload assignment id;
 *   - `grant`: the resolver candidate's relationship and id (a canonical
 *     grant or a synthesized legacy link);
 *   - `self` / `platform_admin`: neither (no relationship row decides them).
 */
export type LearnerReadDecision =
  | {
      allow: true;
      via: "self" | "owner" | "platform_admin" | "teacher" | "caseload" | "grant";
      reason?: string;
      relationship?: RelationshipKind;
      grantId?: string;
    }
  | { allow: false; reason: PolicyDenyReason | "no_relationship" | "authorization_unavailable" };

/** Academic / progress dashboards: engagement, mastery, lesson history. */
export const PROGRESS_READ: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "caregiver.dashboard.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * Clinical brain / sensory / accommodation profile. Requires a clinical-scoped
 * grant; a view-only academic caregiver is intentionally denied. Teachers are
 * not auto-granted the clinical profile.
 */
export const CLINICAL_PROFILE_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.support_plan.view",
    "caregiver.interventions.view",
    "therapist.support_plan.view",
    "therapist.accommodations.view",
  ],
  sensitiveCategories: ["clinical"],
  allowTeacher: false,
};

// ---------------------------------------------------------------------------
// Audit A01 (C01) — per-action policies for every remaining family read.
//
// Each mounted learner read declares the catalogue action(s) that legitimately
// authorize it and the MINIMUM payload that action covers. Anything beyond
// that minimum (functioning level, IEP/therapy existence, clinical support
// metadata) is projected only when the corresponding policy ALSO resolves —
// see `authorizeLearnerReadTiers`. The keys are the canonical
// `@aivo/security` learner-permission catalogue; nothing here invents a
// parallel policy.
// ---------------------------------------------------------------------------

/**
 * Basic learner record: id, display name, age, grade band, streak and the
 * guardian ids. `functioningLevel` and `hasIep` are NOT part of this
 * minimum — they ride on CLINICAL_PROFILE_READ / IEP_GOALS_READ.
 */
export const LEARNER_DETAIL_READ: LearnerReadPolicy = {
  actions: ["caregiver.profile.view", "caregiver.dashboard.view", "therapist.profile.view"],
  allowTeacher: true,
};

/** Derived report list. The IEP and therapy entries are tiered separately. */
export const REPORTS_READ: LearnerReadPolicy = {
  actions: ["caregiver.reports.view", "therapist.reports.view"],
  allowTeacher: true,
};

/**
 * Durable report export / download (PR-05): caregivers must hold the explicit
 * `caregiver.reports.download` permission (not mere `caregiver.reports.view`),
 * while therapists (`therapist.reports.view`), live teachers, parent-owners,
 * co-parents, caseload clinicians, and the learner themself retain export
 * authority.
 */
export const REPORTS_EXPORT: LearnerReadPolicy = {
  actions: ["caregiver.reports.download", "therapist.reports.view"],
  allowTeacher: true,
};

/** Lesson sessions shaped as the session list / calendar. */
export const SESSIONS_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.schedule.view",
    "caregiver.progress.view",
    "therapist.schedule.view",
    "therapist.progress.view",
  ],
  allowTeacher: true,
};

/** Milestone activity feed (IEP-kind rows are tiered on IEP_GOALS_READ). */
export const ACTIVITY_READ: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "caregiver.dashboard.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * IEP goal existence / progress (the `hasIep` flag, the "IEP goals summary"
 * report entry, iep-kind activity rows, GET /iep/:id/progress). A grant must
 * carry the goals action — a schedule-only or zero-permission grant does not.
 */
export const IEP_GOALS_READ: LearnerReadPolicy = {
  actions: ["caregiver.goals.view", "therapist.goals.view"],
  allowTeacher: true,
};

/**
 * IEP profile (disability categories, accommodations, assistive technology,
 * recommended functioning level): a clinical record. Teachers keep the
 * accommodation view they implement in class (an ACCEPTED education-team
 * link is a vetted relationship); caregiver/therapist grants must carry a
 * clinical-category permission.
 */
export const IEP_PROFILE_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.support_plan.view",
    "caregiver.interventions.view",
    "therapist.support_plan.view",
    "therapist.accommodations.view",
  ],
  sensitiveCategories: ["clinical"],
  allowTeacher: true,
};

/**
 * Therapy-collaboration existence (the "Therapy collaboration summary"
 * entry). A FRESH object with the clinical read's content — never the same
 * reference, so editing one policy cannot silently change another.
 */
export const THERAPY_SUMMARY_READ: LearnerReadPolicy = {
  actions: [...CLINICAL_PROFILE_READ.actions],
  sensitiveCategories: [...(CLINICAL_PROFILE_READ.sensitiveCategories ?? [])],
  allowTeacher: false,
};

/**
 * Therapy goal text / progress (GET /api/family/therapy-goals,
 * GET /api/family/therapist/goals/:learnerId, goal-progress states). Goals
 * are goals in the catalogue (`*.goals.view`, non-sensitive, default-granted
 * to a parent-invited therapist so the clinician's own goals surface keeps
 * working); therapy COLLABORATION existence stays clinical (above).
 */
export const THERAPY_GOALS_READ: LearnerReadPolicy = {
  actions: ["caregiver.goals.view", "therapist.goals.view"],
  allowTeacher: true,
};

/**
 * A row on the therapist's caseload (GET /api/family/therapist/caseload,
 * /today, /kpis): the learner's name and initials. Keyed on the therapist
 * profile action; the row's extras are tiered separately —
 * `hasIep`/`goalsCount` on IEP_GOALS_READ, `mastery` on PROGRESS_READ, the
 * day's therapy sessions on THERAPY_SESSIONS_READ — so a caseload row never
 * carries more than the reader's grant covers. The teacher relationship does
 * not put a learner on a clinician's caseload.
 */
export const THERAPIST_CASELOAD_READ: LearnerReadPolicy = {
  actions: ["therapist.profile.view"],
  allowTeacher: false,
};

/**
 * Therapy sessions and their note obligations (GET /api/family/therapist/
 * sessions, /notes-due-count, the session-note list and history, the
 * therapist reports list, the therapist task feed): the clinician's
 * schedule/progress view of the learner. `therapist.schedule.view` is the
 * catalogue key for the calendar and `therapist.progress.view` (default-
 * granted to every therapist relationship) keeps a parent-invited clinician's
 * own session panel working. Authoring a session note stays on its own write
 * gate (lib/session-notes.ts). A reader whose relationship the parent
 * revoked / suspended, or whose grant expired, holds neither key.
 *
 * Reported, not changed here: reading OTHER clinicians' filed notes through
 * the session-note list rides on this same schedule/progress authority rather
 * than on the clinical `therapist.notes.write` key (which the parent-invited
 * default denies); gating the note READ on the clinical key is a product
 * decision that would also have to move the note WRITE off the legacy link.
 */
export const THERAPY_SESSIONS_READ: LearnerReadPolicy = {
  actions: ["therapist.schedule.view", "therapist.progress.view"],
  allowTeacher: false,
};

/**
 * A caregiver's "learners I support" set for the task feed
 * (lib/role-tasks.ts sharedAssignmentToday): homework shared with a learner
 * is an assignments/dashboard read. The education-team relationship keeps
 * it (a teacher's own shared assignments).
 */
export const CAREGIVER_ASSIGNMENTS_READ: LearnerReadPolicy = {
  actions: ["caregiver.assignments.view", "caregiver.dashboard.view", "caregiver.progress.view"],
  allowTeacher: true,
};

/**
 * Holiday-learning plans (routes/holiday-plans.ts: list / detail /
 * eligibility): the learner's break schedule, subjects, minutes, rationale,
 * the family's rest / travel-offline days and the governing school-break
 * calendar. A schedule / assignments / dashboard read for a caregiver grant;
 * the parent-owner, co-parent, self, an active district caseload and
 * PLATFORM_ADMIN hold it through the fast paths. Teachers are not part of
 * the documented reader set ("caregivers / PLATFORM_ADMIN read-only"), so
 * the education-team relationship is not consulted (audit A01 / C01 fix
 * round 5, F1: previously a CAREGIVER role claim alone read any learner id).
 */
export const HOLIDAY_PLAN_READ: LearnerReadPolicy = {
  actions: ["caregiver.schedule.view", "caregiver.assignments.view", "caregiver.dashboard.view"],
  allowTeacher: false,
};

/** Rubric dimension states over work artefacts: an academic assessment read. */
export const RUBRIC_STATE_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.assignments.view",
    "caregiver.progress.view",
    "therapist.assignments.view",
    "therapist.progress.view",
  ],
  allowTeacher: true,
};

/** brain_recommendations list / history / conflicts (responding stays parent-only). */
export const RECOMMENDATIONS_READ: LearnerReadPolicy = {
  actions: ["caregiver.recommendations.view", "therapist.recommendations.view"],
  allowTeacher: true,
};

/** Teacher-graded assignment rows (guardian gradebook). */
export const GRADEBOOK_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.assignments.view",
    "caregiver.progress.view",
    "therapist.assignments.view",
    "therapist.progress.view",
  ],
  allowTeacher: true,
};

/** Curriculum hub (education context + school identity) — caregiver read-only view. */
export const CURRICULUM_HUB_READ: LearnerReadPolicy = {
  actions: ["caregiver.assignments.view", "caregiver.resources.view"],
  allowTeacher: false,
};

/**
 * Accommodation change requests: support metadata about the learner's
 * accessibility floor. Clinical category for grants; teachers implement the
 * accommodations and keep the read.
 */
export const ACCOMMODATION_REQUESTS_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.support_plan.view",
    "caregiver.interventions.view",
    "therapist.support_plan.view",
    "therapist.accommodations.view",
  ],
  sensitiveCategories: ["clinical"],
  allowTeacher: true,
};

/**
 * The parent's intake questionnaire about the learner
 * (GET /api/family/learners/:learnerId/assessment, parent_assessments): the
 * answers include reported diagnoses, sensory triggers and regulation needs,
 * so it is a CLINICAL record as well as an assessment. A grant must carry an
 * assessments key (`caregiver.assessments.view` / `therapist.assessments.view`)
 * AND the clinical category (granted only by a clinical-scoped permission —
 * `caregiver.support_plan.view` / `caregiver.interventions.view`, or a
 * therapist's clinical keys). An academic-only or view-only caregiver grant
 * carries the assessments key but not the clinical category and is denied
 * with `policy.denied_sensitivity`. Teachers are not readers: these are the
 * family's own reported answers, not an education-team record (decision 3,
 * workstream G, 2026-11-02 — added because no existing constant covered the
 * intake questionnaire).
 */
export const INTAKE_ASSESSMENT_READ: LearnerReadPolicy = {
  actions: ["caregiver.assessments.view", "therapist.assessments.view"],
  sensitiveCategories: ["clinical"],
  allowTeacher: false,
};

/** Care-team observation notes (mood / free-text notes by the team). */
export const OBSERVATIONS_READ: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "caregiver.dashboard.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — observations are the one write surface whose
 * contributor set is, by product decision, the care-team PROGRESS read set
 * (an accepted team member who may follow the learner's progress may submit
 * an observation tagged with their role). A schedule-/transport-only
 * caregiver (`caregiver.dashboard.view` without `caregiver.progress.view`)
 * may NOT author notes about the child. Therapists contribute on
 * `therapist.progress.view` by pinned product decision
 * (test/observation-therapist-access.test.ts: an accepted parent-invited
 * therapist submits observations); the catalogue's `therapist.notes.write`
 * is the clinical SESSION-note key, not this care-team note. It is declared
 * as its own constant so the write never silently inherits a read policy:
 * change contributor authority HERE, not by editing a read.
 */
export const OBSERVATION_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — proposing a field-level correction to the
 * brain profile requires being allowed to READ that (clinical) profile; the
 * correction itself changes nothing until the parent reviews it. A FRESH
 * object (not the read's reference): editing CLINICAL_PROFILE_READ must not
 * silently change who may submit corrections.
 */
export const BRAIN_CORRECTION_SUBMIT: LearnerReadPolicy = {
  actions: [...CLINICAL_PROFILE_READ.actions],
  sensitiveCategories: [...(CLINICAL_PROFILE_READ.sensitiveCategories ?? [])],
  allowTeacher: false,
};

/**
 * EXPLICIT mutation authority — authoring a therapy goal
 * (POST /api/family/therapy-goals) is the catalogue's clinical write key
 * `therapist.goals.write` (district default: grant; parent-invited default:
 * deny — the parent grants it with the "Clinical (full)" preset). The
 * parent-owner, a co-parent and an active district caseload keep it.
 */
export const THERAPY_GOAL_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["therapist.goals.write"],
  sensitiveCategories: ["clinical"],
  allowTeacher: false,
};

/** EXPLICIT mutation authority — recording a therapy session note (POST /api/family/therapy-sessions). */
export const THERAPY_SESSION_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["therapist.sessions.write"],
  sensitiveCategories: ["clinical"],
  allowTeacher: false,
};

/**
 * EXPLICIT mutation authority — a structured goal-progress measurement
 * (POST /api/family/goals/:goalId/measurements): evidence recorded by the
 * clinician holding the goals write key or by the classroom teacher
 * (supported/independent evidence channel).
 */
export const GOAL_MEASUREMENT_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["therapist.goals.write"],
  sensitiveCategories: ["clinical"],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — a teacher's qualitative insight
 * (POST /api/family/teacher-insights) is authored by the education-team
 * relationship; no caregiver/therapist grant key authorizes it.
 */
export const TEACHER_INSIGHT_CONTRIBUTE: LearnerReadPolicy = {
  actions: [],
  allowTeacher: true,
};

/** EXPLICIT mutation authority — scoring a rubric dimension on a work artefact (teacher act). */
export const RUBRIC_ASSESSMENT_CONTRIBUTE: LearnerReadPolicy = {
  actions: [],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — contributing a goal to the learner's legacy
 * IEP goal list (POST /api/family/iep/:learnerId/contribute). Previously "an
 * ACCEPTED learner_teachers / learner_therapists row exists" (C01 fix round
 * 3, F8): a relationship the parent had revoked / suspended, or whose grant
 * expired, could still author an IEP goal it could no longer read. Now the
 * canonical decision: the education-team relationship (tombstone-aware), an
 * active district caseload, or a therapist grant carrying the goals write
 * key — or, by pinned product decision (test/iep-cutover.test.ts flag-OFF
 * case: an accepted parent-invited therapist at the catalogue defaults
 * contributes), the goals VIEW key the parent-invited default grants.
 * Narrowing this to `therapist.goals.write` alone is a product call; change
 * it HERE, not by editing a read policy.
 */
export const IEP_GOAL_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["therapist.goals.write", "therapist.goals.view"],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — a care-team insight about the learner
 * (POST /api/family/collaboration/:learnerId/insight): the same contributor
 * set as the observation notes (an accepted team member who may follow the
 * learner's progress), decided canonically instead of on the union of
 * ACCEPTED legacy links, so an ended relationship cannot keep writing.
 */
export const INSIGHT_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — ASKING a team member for an observation or
 * IEP input (POST /api/family/task-requests, C01 fix round 4 / F5). The
 * requester must hold a LIVE team relationship to the learner: the
 * parent-owner / co-parent (owner path), a tombstone-surviving teacher
 * relationship, an active district caseload, or a therapist grant carrying
 * the progress key (the catalogue default for every therapist relationship).
 * Previously "an ACCEPTED learner_teachers / learner_therapists row exists":
 * a revoked / expired teacher or therapist could still file requests (and
 * their private notes) about a child they could no longer read. Caregivers
 * do not raise requests (unchanged).
 */
export const TASK_REQUEST_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["therapist.progress.view"],
  allowTeacher: true,
};

/**
 * RECEIVING authority for an `observation_requested` task request: the
 * recipient reads the request card (learner + the requester's private note)
 * and may complete it only while they CURRENTLY hold the authority to author
 * the requested contribution — the parent-owner / co-parent, or a caregiver
 * relationship carrying the observation-authoring key (the caregiver side of
 * OBSERVATION_CONTRIBUTE). The education-team relationship is not an
 * observation recipient (the request kind is addressed to caregivers). An
 * active district caseload holds every tier (documented rule of
 * `authorizeLearnerRead`). Decided canonically (tombstones, expiry,
 * permission rows) instead of on legacy-link existence
 * (lib/task-request-eligibility.ts, C01 fix round 4 / F3).
 */
export const OBSERVATION_REQUEST_RECEIVE: LearnerReadPolicy = {
  actions: ["caregiver.progress.view"],
  allowTeacher: false,
};

/**
 * RECEIVING authority for an `iep_input_requested` task request: the same
 * contributor set that may author the requested IEP contribution
 * (IEP_GOAL_CONTRIBUTE — the education-team relationship, an active district
 * caseload, a therapist grant carrying the goals write/view key, the
 * parent-owner / co-parent). A FRESH object so editing the write policy
 * never silently changes who reads the request cards.
 */
export const IEP_INPUT_REQUEST_RECEIVE: LearnerReadPolicy = {
  actions: [...IEP_GOAL_CONTRIBUTE.actions],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — proposing a "suggested adjustment" routed to
 * the parent for approval (POST /api/family/suggestions). The route's
 * documented contributor set is the care team that may follow the learner's
 * progress — a teacher on the roster, an accepted caregiver or therapist —
 * decided canonically (previously an ACCEPTED legacy learner_caregivers row
 * only, so a revoked caregiver kept proposing and a canonical-grant-only
 * caregiver could not). The suggestion never mutates brain state; parent
 * approval applies it.
 */
export const SUGGESTION_CONTRIBUTE: LearnerReadPolicy = {
  actions: ["caregiver.progress.view", "therapist.progress.view"],
  allowTeacher: true,
};

/**
 * EXPLICIT mutation authority — filing or amending a clinical SESSION note
 * (POST /api/family/therapist/session-notes, lib/session-notes.ts). The
 * write moves together with the note READ (THERAPY_SESSIONS_READ): the same
 * schedule/progress authority that may list the learner's sessions and notes
 * may file one, decided canonically — a clinician whose relationship the
 * parent revoked / suspended, or whose grant expired, holds neither key at
 * submit time (previously an ACCEPTED legacy learner_therapists row alone,
 * with no tombstone). The legacy link is still recorded as attribution
 * (`authorLinkId`) when it exists. A FRESH object: editing the read policy
 * must not silently change who may write.
 */
export const SESSION_NOTE_CONTRIBUTE: LearnerReadPolicy = {
  actions: [...THERAPY_SESSIONS_READ.actions],
  allowTeacher: false,
};

/**
 * Whole-learner (health & SEL) district policy — the parent's per-topic
 * consent view and the PPRA inspection of instruments and materials
 * (docs/redesign/whole-learner-district-policy.md §4, §6; family-svc
 * `routes/whole-learner-consents.ts`). Consent is a guardian decision: only
 * the learner's guardian (the `owner` fast path — learners.parent_id or an
 * ACCEPTED co-parent seat / guardian grant) or the learner themself (`self`,
 * the rights-transferred student path) may read it. No caregiver or
 * therapist action key authorizes a consent read, and a live teacher
 * relationship never does — `actions` is empty on purpose so the grant
 * resolver can never allow it.
 */
export const WHOLE_LEARNER_CONSENT_READ: LearnerReadPolicy = {
  actions: [],
  allowTeacher: false,
};

/**
 * Deciding a whole-learner consent (grant / revoke per topic). A FRESH
 * object with the same gate as the read: the route additionally requires the
 * decision's `via` to be `owner` or `self` before it writes the ledger.
 */
export const WHOLE_LEARNER_CONSENT_WRITE: LearnerReadPolicy = {
  actions: [],
  allowTeacher: false,
};

/** Least → most specific denial reason (see `authorizeLearnerRead`). */
const DENY_SPECIFICITY: readonly PolicyDenyReason[] = [
  "policy.denied_no_grant",
  "policy.denied_invalid_token",
  "policy.denied_consent",
  "policy.denied_not_in_scope",
  "policy.denied_sensitivity",
  "policy.denied_status_suspended",
  "policy.denied_status_expired",
  "policy.denied_status_revoked",
];

/**
 * Decide a learner-scoped READ. Returns a structured decision so callers can
 * emit consistent audit/telemetry. Never authorizes a mutation.
 */
export async function authorizeLearnerRead(
  db: Database,
  claims: Pick<PolicyPrincipal, "tenantId" | "sub" | "role" | "learnerId">,
  learnerId: string,
  policy: LearnerReadPolicy,
): Promise<LearnerReadDecision> {
  if (claims.role === "PLATFORM_ADMIN") return { allow: true, via: "platform_admin" };

  // The learner themself (token sub === learners-row id, or the signed
  // learnerId claim for PIN sessions).
  if (typeof learnerId === "string" && learnerId.length > 0 && claims.sub === learnerId) {
    return { allow: true, via: "self" };
  }
  if (isUuid(claims.learnerId ?? "") && claims.learnerId === learnerId) {
    return { allow: true, via: "self" };
  }

  if (!isUuid(learnerId)) return { allow: false, reason: "no_relationship" };

  // Parent-owner (learners.parent_id) — the ownership FK is the authority;
  // handles the non-uuid web-BFF tenant claim too.
  if (isUuid(claims.sub) && (await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId))) {
    return { allow: true, via: "owner", relationship: "guardian" };
  }

  // Keep the MOST SPECIFIC denial across every relationship consulted below:
  // the co-parent / teacher decisions and the resolver only report
  // "expired"/"revoked" for the relationship they cover, so a later "no
  // grant" must not overwrite the reason that actually describes the
  // caller's ended relationship.
  let lastReason: PolicyDenyReason = "policy.denied_no_grant";
  const keepMostSpecific = (reason: PolicyDenyReason) => {
    if (DENY_SPECIFICITY.indexOf(reason) > DENY_SPECIFICITY.indexOf(lastReason)) lastReason = reason;
  };

  // Co-parent: an ACCEPTED canonical `guardian` grant or an ACCEPTED/ACTIVE
  // learner_parents seat holds the owner's read authority (tombstoned by an
  // ended row in EITHER store — see resolveGuardianSeat).
  if (isUuid(claims.sub) && isUuid(claims.tenantId)) {
    try {
      const guardian = await resolveGuardianSeat(db, claims, learnerId);
      if (guardian.allow) {
        return {
          allow: true,
          via: "owner",
          reason: guardian.reason,
          relationship: guardian.relationship,
          grantId: guardian.grantId,
        };
      }
      keepMostSpecific(guardian.reason);
    } catch {
      return { allow: false, reason: "authorization_unavailable" };
    }
  }

  // LIVE teacher relationship (education team) — academic surfaces only.
  // Decided canonically: revoked / expired / suspended teacher grants
  // tombstone the legacy learner_teachers link (F1).
  if (policy.allowTeacher !== false && isUuid(claims.sub) && isUuid(claims.tenantId)) {
    try {
      const teacher = await resolveTeacherLink(db, claims, learnerId);
      if (teacher.allow) {
        return {
          allow: true,
          via: "teacher",
          reason: teacher.reason,
          relationship: teacher.relationship,
          grantId: teacher.grantId,
        };
      }
      keepMostSpecific(teacher.reason);
    } catch {
      return { allow: false, reason: "authorization_unavailable" };
    }
  }

  // Active district-therapist caseload (district clinical service delivery).
  // Membership IS the authorization for the district-default clinical set, so
  // this covers both academic and clinical reads.
  if (isUuid(claims.sub)) {
    try {
      const [caseload] = await db
        .select({ id: caseloadAssignments.id })
        .from(caseloadAssignments)
        .where(
          and(
            eq(caseloadAssignments.learnerId, learnerId),
            eq(caseloadAssignments.therapistUserId, claims.sub),
            eq(caseloadAssignments.status, "active"),
          ),
        )
        .limit(1);
      if (caseload) return { allow: true, via: "caseload", relationship: "district_therapist", grantId: caseload.id };
    } catch {
      // fail-closed on a lookup error; fall through to the grant resolver.
    }
  }

  // Caregiver / parent-invited-therapist grants + legacy links go through the
  // fine-grained resolver: permission-carrying, expiry-aware, sensitivity-gated.
  // A policy with NO actions (an explicit teacher-only write) never resolves
  // a grant.
  try {
    for (const action of policy.actions) {
      const decision = await resolveLearnerActionAccess(db, {
        user: claims as PolicyPrincipal,
        action,
        learnerId,
        resourceCategories: policy.sensitiveCategories,
      });
      if (decision.allow) {
        return {
          allow: true,
          via: "grant",
          reason: decision.reason,
          relationship: decision.relationship,
          grantId: decision.grantId,
        };
      }
      keepMostSpecific(decision.reason);
    }
  } catch {
    // Authorization lookup failure (connection, schema drift, RLS refusing
    // the relationship read) is a DENY, never an allow and never a 500 the
    // caller could mistake for "retry without the gate".
    return { allow: false, reason: "authorization_unavailable" };
  }
  return { allow: false, reason: lastReason };
}

/**
 * Tiered decision for reads whose payload is a base projection plus
 * policy-gated extras (e.g. /detail = basic record + `functioningLevel`
 * [clinical] + `hasIep` [IEP goals]). The base policy decides the read; each
 * extra is resolved on its own policy and reported as a boolean so the route
 * projects exactly what the caller may see.
 *
 * Principals whose authority is not grant-based (self, parent-owner,
 * PLATFORM_ADMIN, active district caseload) hold every tier. Teacher links and
 * caregiver/therapist grants are resolved per extra policy, so an
 * academic-only grant reads the base and is denied the clinical extra.
 */
export async function authorizeLearnerReadTiers<K extends string>(
  db: Database,
  claims: Pick<PolicyPrincipal, "tenantId" | "sub" | "role" | "learnerId">,
  learnerId: string,
  base: LearnerReadPolicy,
  extras: Record<K, LearnerReadPolicy>,
): Promise<
  | { allow: true; decision: Extract<LearnerReadDecision, { allow: true }>; extras: Record<K, boolean> }
  | { allow: false; decision: Extract<LearnerReadDecision, { allow: false }> }
> {
  const decision = await authorizeLearnerRead(db, claims, learnerId, base);
  if (!decision.allow) return { allow: false, decision };
  const fullAuthority = decision.via !== "grant" && decision.via !== "teacher";
  const out = {} as Record<K, boolean>;
  for (const key of Object.keys(extras) as K[]) {
    if (fullAuthority) {
      out[key] = true;
      continue;
    }
    const extra = await authorizeLearnerRead(db, claims, learnerId, extras[key]);
    out[key] = extra.allow;
  }
  return { allow: true, decision, extras: out };
}

/**
 * Boolean seam for routes that only need allow/deny. This is what the
 * retired relationship-existence `verifyLearnerAccess` in family-svc src/auth.ts now
 * delegates to: a policy is REQUIRED, so no endpoint can authorize a read on
 * "some ACCEPTED row exists" again. Prefer `authorizeLearnerRead` when the
 * route should surface the denial reason.
 */
export async function canReadLearner(
  db: Database,
  claims: Pick<PolicyPrincipal, "tenantId" | "sub" | "role" | "learnerId">,
  learnerId: string,
  policy: LearnerReadPolicy,
): Promise<boolean> {
  try {
    const decision = await authorizeLearnerRead(db, claims, learnerId, policy);
    return decision.allow;
  } catch {
    // Authorization lookup failure denies — never escapes as a 500 that a
    // caller might treat as "try again without the check".
    return false;
  }
}

/**
 * Every learner the caller may READ under `policy`, for the "across all my
 * learners" list endpoints (GET /api/family/iep-goals, /therapy-goals).
 *
 * Candidates come from ownership (learners.parent_id), the canonical
 * `listAccessibleLearners` (ACCEPTED grants, active caseloads and legacy
 * links, minus B11 tombstones) and ACCEPTED/ACTIVE co-parent seats; every
 * non-owned candidate is then decided by `authorizeLearnerRead` under the
 * endpoint's policy, so a zero-permission, expired, revoked, suspended or
 * wrong-scope relationship lists nothing. PLATFORM_ADMIN is NOT special-cased
 * here — callers that serve the tenant catalogue to platform staff do so
 * explicitly. A lookup failure is reported, never an empty "success".
 */
export async function listReadableLearnerIds(
  db: Database,
  claims: Pick<PolicyPrincipal, "tenantId" | "sub" | "role" | "learnerId">,
  policy: LearnerReadPolicy,
): Promise<{ ok: true; learnerIds: string[] } | { ok: false; reason: "authorization_unavailable" }> {
  if (!isUuid(claims.sub)) return { ok: true, learnerIds: [] };
  try {
    const owned = await runPrincipalScoped(db, claims, (tx) =>
      tx.select({ id: learners.id }).from(learners).where(eq(learners.parentId, claims.sub)),
    );
    const out = new Set<string>(owned.map((r) => r.id));

    const candidates = new Set<string>();
    if (isUuid(claims.tenantId)) {
      for (const row of await listAccessibleLearners(db, claims)) candidates.add(row.learnerId);
      const seats = await db
        .select({ learnerId: learnerParents.learnerId })
        .from(learnerParents)
        .where(and(eq(learnerParents.userId, claims.sub), inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"])));
      for (const row of seats) candidates.add(row.learnerId);
    }
    for (const learnerId of candidates) {
      if (out.has(learnerId)) continue;
      const decision = await authorizeLearnerRead(db, claims, learnerId, policy);
      if (decision.allow) out.add(learnerId);
      else if (decision.reason === "authorization_unavailable") return { ok: false, reason: "authorization_unavailable" };
    }
    return { ok: true, learnerIds: [...out] };
  } catch {
    return { ok: false, reason: "authorization_unavailable" };
  }
}

const TEACHER_RELATIONSHIPS: readonly string[] = ["parent_invited_teacher", "district_teacher"];

/**
 * The grant-path decision of `authorizeLearnerRead`, evaluated over the
 * resolver's bulk-loaded entries for ONE learner (audit A01 / C01 fix round
 * 2, F2). Mirrors the per-learner path branch for branch:
 *   - teacher: a LIVE (ACCEPTED, tombstone-surviving) teacher relationship
 *     authorizes an `allowTeacher` read (resolveTeacherLink);
 *   - caseload: an active district caseload assignment authorizes every tier;
 *   - grant: per declared action, the FIRST entry (resolver order) whose
 *     relationship is valid for the action and which carries the key is the
 *     candidate; it must be ACCEPTED (a SUSPENDED or PENDING candidate fails
 *     closed) and must carry every sensitive category the payload declares.
 * A learner with no entries (no live relationship, or every relationship
 * tombstoned) is simply not listed.
 */
export function decideFromGrants(entries: readonly AccessibleLearnerGrant[], policy: LearnerReadPolicy): boolean {
  if (entries.length === 0) return false;
  if (policy.allowTeacher !== false) {
    if (entries.some((e) => e.status === "ACCEPTED" && TEACHER_RELATIONSHIPS.includes(e.relationship))) return true;
  }
  if (entries.some((e) => e.via === "caseload" && e.status === "ACCEPTED")) return true;
  for (const action of policy.actions) {
    const def = getLearnerPermission(action);
    if (!def) continue;
    const candidate = entries.find(
      (e) => e.status !== "PENDING" && def.validFor.includes(e.relationship) && e.permissions.includes(action),
    );
    if (!candidate || candidate.status !== "ACCEPTED") continue;
    const categories = policy.sensitiveCategories ?? [];
    if (categories.every((c) => candidate.sensitiveCategories.includes(c))) return true;
  }
  return false;
}

/**
 * Every learner the caller may READ under `policy` through a CARE-TEAM
 * relationship (canonical grants, legacy links, caseload assignments — never
 * ownership or a co-parent seat), decided in bulk from
 * `listAccessibleLearnerGrants` (six flat statements for the whole set) with
 * `decideFromGrants`. This is what the roster/caseload LIST surfaces call, so
 * a relationship the per-learner reads deny (revoked, expired, suspended,
 * zero-permission, wrong scope) lists nothing. `extras` are decided from the
 * SAME entries so a list row can withhold the tiers the reader's grant does
 * not cover. PLATFORM_ADMIN is not special-cased. A lookup failure is
 * reported, never an empty "success".
 */
export async function listCareTeamLearnerIds<K extends string = never>(
  db: Database,
  claims: Pick<PolicyPrincipal, "tenantId" | "sub" | "role">,
  policy: LearnerReadPolicy,
  extras?: Record<K, LearnerReadPolicy>,
  now: Date = new Date(),
): Promise<
  | { ok: true; learnerIds: string[]; extras: Map<string, Record<K, boolean>> }
  | { ok: false; reason: "authorization_unavailable" }
> {
  const extrasOut = new Map<string, Record<K, boolean>>();
  if (!isUuid(claims.sub) || !isUuid(claims.tenantId)) return { ok: true, learnerIds: [], extras: extrasOut };
  try {
    const grants = await listAccessibleLearnerGrants(db, claims, now);
    const learnerIds: string[] = [];
    for (const [learnerId, entries] of grants) {
      if (!decideFromGrants(entries, policy)) continue;
      learnerIds.push(learnerId);
      const tiers = {} as Record<K, boolean>;
      for (const key of Object.keys(extras ?? {}) as K[]) tiers[key] = decideFromGrants(entries, extras![key]);
      extrasOut.set(learnerId, tiers);
    }
    return { ok: true, learnerIds, extras: extrasOut };
  } catch {
    return { ok: false, reason: "authorization_unavailable" };
  }
}
