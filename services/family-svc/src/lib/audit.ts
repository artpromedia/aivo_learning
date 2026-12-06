/**
 * family-svc audit helper. Wraps `appendAudit` for every parent
 * mutation (interests added/removed, observations submitted,
 * collaboration invites). Audit-write failures log a warn-level
 * breadcrumb and do NOT break the parent dashboard flow.
 */
import type { FastifyRequest } from "fastify";
import { auditEvents, appendAudit } from "@aivo/db";
import { familyRouteLog } from "./route-log.js";

export type FamilyAuditEventType =
  | "CONTENT_EXCLUSION_SET"
  | "CONTENT_EXCLUSION_CLEARED"
  | "DAILY_SHEET_WRITTEN"
  | "THERAPIST_DISCIPLINE_CONFIRMED"
  | "RECOGNITION_STAMP_SENT"
  | "PARENT_INTEREST_ADDED"
  | "PARENT_INTEREST_REMOVED"
  | "PARENT_OBSERVATION_SUBMITTED"
  | "CAREGIVER_OBSERVATION_EDITED"
  | "CAREGIVER_SUGGESTION_SUBMITTED"
  | "THERAPY_SESSION_RECORDED"
  | "THERAPY_GOAL_CREATED"
  | "THERAPY_GOAL_UPDATED"
  // GL-F06: the canonical session-note lifecycle. DRAFTED is a working copy
  // and does NOT clear the notes-due obligation; FILED is the note of record
  // and mirrors onto therapy_sessions.notes; AMENDED supersedes an earlier
  // filed note without erasing it.
  | "THERAPY_SESSION_NOTE_DRAFTED"
  | "THERAPY_SESSION_NOTE_FILED"
  | "THERAPY_SESSION_NOTE_AMENDED"
  | "TEACHER_INSIGHT_SUBMITTED"
  | "CAREGIVER_INVITED"
  | "CAREGIVER_ACCEPTED"
  | "CAREGIVER_REVOKED"
  | "PARENT_CONSENT_CHANGED"
  | "PARENT_INVITED"
  | "TEAM_INVITE_RESENT"
  | "TEAM_INVITE_REVOKED"
  | "TEAM_MEMBER_REMOVED"
  // Per-learner care-team seat lifecycle (plan-based access limits).
  | "RELATIONSHIP_INVITE_CREATED"
  | "RELATIONSHIP_INVITE_DENIED_LIMIT"
  | "RELATIONSHIP_SUSPENDED"
  | "RELATIONSHIP_SUSPENDED_PLAN_LIMIT"
  // Parent IEP progress report bundles (family offer): a parent opened or
  // exported one. Disclosure rows; the bundle id is the resource.
  | "PARENT_IEP_REPORT_VIEWED"
  | "PARENT_IEP_REPORT_EXPORTED"
  | "RELATIONSHIP_REACTIVATED"
  | "RELATIONSHIP_LIMIT_RECALCULATED"
  | "RELATIONSHIP_UPGRADE_REQUESTED"
  | "TEAM_INVITE_ACCEPTED"
  | "TEAM_INVITE_ACCEPT_REFUSED"
  | "TEAM_INVITE_DECLINED"
  | "COLLABORATION_INVITE_CONTRIBUTION_OPT_OUT"
  | "CAREGIVER_INVITE_RESPONDED"
  | "LANGUAGE_PROFILE_UPDATED"
  | "PARENT_PREFERENCES_UPDATED"
  | "RECOMMENDATION_DECIDED"
  | "SPEECH_BUDDY_CONSENT_CHANGED"
  // Whole-learner (health & SEL) district policy: the guardian's — or, after
  // rights transfer, the student's — per-topic consent decision, written to
  // the canonical `consents` ledger through data-governance-svc. Details
  // carry the topic, the decision and the district policy version only.
  | "WHOLE_LEARNER_CONSENT_CHANGED"
  | "TRANSITION_PLAN_UPDATED"
  | "FAMILY_GOAL_DECIDED"
  // R19: durable role-task requests (observation / IEP input asks)
  | "ROLE_TASK_REQUESTED"
  | "ROLE_TASK_COMPLETED"
  // Caregiver/therapist learner-scoped access grants
  | "ACCESS_GRANT_CREATED"
  | "ACCESS_GRANT_ACCEPTED"
  | "ACCESS_GRANT_DECLINED"
  | "ACCESS_GRANT_PERMISSIONS_UPDATED"
  | "ACCESS_GRANT_SUSPENDED"
  | "ACCESS_GRANT_RESTORED"
  | "ACCESS_GRANT_REVOKED"
  | "ACCESS_INVITATION_CREATED"
  | "ACCESS_INVITATION_RESENT"
  | "ACCESS_INVITATION_CANCELLED"
  | "ACCESS_INVITATION_EXPIRED"
  | "ACCESS_INVITATION_DECLINED"
  | "TEACHER_PARENT_INVITE_CREATED"
  | "TEACHER_CLASS_SETUP_UPDATED"
  | "TEACHER_ROSTER_DISCREPANCY_REPORTED"
  | "ACCESS_INVITATION_ACCEPTED"
  | "ACCESS_INVITATION_DECLINED"
  | "ACCESS_DENIED"
  | "ACCESS_GRANTED"
  | "SENSITIVE_RECORD_ACCESSED"
  | "CASELOAD_ASSIGNED"
  | "CASELOAD_REMOVED"
  | "CASELOAD_REASSIGNED"
  | "THERAPY_NOTE_WRITTEN"
  | "THERAPY_DOCUMENT_UPLOADED"
  | "THERAPY_DOCUMENT_DOWNLOADED"
  // Planning assistant (teacher syllabus / parent holiday learning) — every
  // session, turn, fallback, and human apply is audited; payloads carry ids
  // and counts only, never model text or learner content.
  | "PLANNING_ASSISTANT_SESSION_STARTED"
  | "PLANNING_ASSISTANT_TURN_COMPLETED"
  | "PLANNING_ASSISTANT_FALLBACK"
  | "PLANNING_ASSISTANT_PROPOSAL_APPLIED"
  | "PLANNING_ASSISTANT_SESSION_CANCELLED"
  // Staging-only fixture mutations (test-helpers converge routes) — audited
  // like every product write; the routes never exist in production.
  | "E2E_FIXTURE_PRO_ENTITLEMENT"
  // Staging-only fixture teardown: an E2E-managed learner removed from the
  // canonical roster during namespace convergence. Same contract as its
  // sibling above — a real destructive write, so it is audited like one.
  | "E2E_FIXTURE_LEARNER_REMOVED"
  | "ADMINISTRATIVE_OVERRIDE"
  | "CONSENT_RECORDED"
  | "CONSENT_WITHDRAWN"
  // Instruction depth (teacher gradebook / quizzes) — child-record mutations.
  | "LEARNER_ENROLLED"
  | "GRADE_RECORDED"
  | "QUIZ_SUBMITTED"
  // Teacher-authored instruction records (web parity wave): quiz + gradebook
  // CRUD is audited with field names / counts only — never learner content.
  | "QUIZ_UPDATED"
  | "QUIZ_QUESTION_CREATED"
  | "QUIZ_QUESTION_UPDATED"
  | "QUIZ_QUESTIONS_REORDERED"
  | "QUIZ_QUESTION_DUPLICATED"
  | "QUIZ_QUESTION_DELETED"
  | "QUIZ_DELETED"
  | "GRADE_CATEGORY_UPDATED"
  | "GRADE_CATEGORY_DELETED"
  | "GRADE_ASSIGNMENT_UPDATED"
  // Sprint C-12 (ADR 0042) — FERPA cross-role read of a child's profile.
  | "CHILD_PROFILE_DISCLOSED"
  // Parent-issued guardian/co-parent invite (the per-parent shortcut surfaced
  // from /settings → "Invite a co-parent / caregiver" rather than the
  // learner-scoped access-grants flow).
  | "GUARDIAN_INVITED"
  // Learner-stage PIN gate "Ask a grown-up" — the kid asked for help, the
  // parent's inbox gets the request so the call site has context.
  | "PIN_GATE_HELP_REQUESTED"
  // Parent free-text → AIVO surface-flip: context note persisted as a
  // caregiver observation, and free-text plan/profile change requests.
  | "PARENT_AIVO_CONTEXT_SUBMITTED"
  | "PARENT_CHANGE_REQUEST_SUBMITTED"
  // Parent field-level correction on the learning-brain profile. Recorded as a
  // review request against a revision — it never mutates the governed profile.
  | "PARENT_BRAIN_CORRECTION_SUBMITTED"
  // Parent "Request custom report" — opens a support ticket for the team.
  | "CUSTOM_REPORT_REQUESTED"
  // Parent-created family calendar event.
  | "FAMILY_CALENDAR_EVENT_CREATED"
  // Teacher syllabus document upload (object store).
  | "TEACHER_SYLLABUS_UPLOADED"
  // Care-team (teacher/therapist/parent) contribution of a goal to a
  // learner's IEP.
  | "IEP_GOAL_CONTRIBUTED"
  // Web-BFF onboarding approval propagated to the shared brain_states row
  // (the parent's teach-gate decision mirrored into the services store).
  | "BRAIN_APPROVAL_SYNCED"
  | "BRAIN_APPROVAL_SYNC_RETIRED"
  // Structured goal-progress measurement recorded (GL-A6-2).
  | "GOAL_MEASUREMENT_RECORDED"
  // Multidimensional rubric dimension scored (GL-A6-3).
  | "RUBRIC_DIMENSION_SCORED"
  // GEN-ED Curriculum Alignment (ADR 0013) — parent↔teacher curriculum
  // request lifecycle + the teacher curriculum pipeline (documents →
  // review → publish → assign). Every transition is audited.
  | "CURRICULUM_REQUEST_CREATED"
  | "CURRICULUM_REQUEST_RESENT"
  | "CURRICULUM_REQUEST_CANCELLED"
  | "CURRICULUM_REQUEST_ACCEPTED"
  | "CURRICULUM_REQUEST_DECLINED"
  | "CURRICULUM_REQUEST_EXPIRED"
  | "CURRICULUM_DOCUMENT_UPLOADED"
  // D13: a teacher removed their own never-published document (routes/curriculum-workspace.ts).
  | "CURRICULUM_DOCUMENT_DELETED"
  | "CURRICULUM_DOCUMENT_PARSE_REQUESTED"
  | "CURRICULUM_VERSION_EDITED"
  | "CURRICULUM_VERSION_SUBMITTED"
  | "CURRICULUM_VERSION_PUBLISHED"
  | "CURRICULUM_VERSION_ARCHIVED"
  | "CURRICULUM_VERSION_SUPERSEDED"
  | "CURRICULUM_STANDARDS_VALIDATED"
  // BX06: a teacher confirmed / replaced / no-matched objective → skill mappings.
  | "CURRICULUM_OBJECTIVE_MAPPING_DECIDED"
  // FX-backend §14 (FX06 items 1 + 4): the teacher re-ran objective → skill
  // suggestions (POST …/mappings/run), or asked to read the document again
  // (POST …/reparse). Details carry ids, counts and states only.
  | "CURRICULUM_OBJECTIVE_MAPPING_RUN"
  | "CURRICULUM_VERSION_REPARSE_REQUESTED"
  // FX-backend §15 (FX06 item 2): the teacher set a unit's start date on the
  // pacing calendar (PATCH …/units/:unitId/pacing), or acknowledged a pacing
  // recompute (POST …/pacing/acknowledge).
  | "CURRICULUM_UNIT_PACING_EDITED"
  | "CURRICULUM_PACING_RECOMPUTE_ACKNOWLEDGED"
  | "SYLLABUS_LINKED"
  | "WEEKLY_PLAN_CREATED"
  | "WEEKLY_PLAN_CORRECTED"
  | "WEEKLY_PLAN_WITHDRAWN"
  | "WEEKLY_PLAN_CONFLICT_RESOLVED"
  | "WEEKLY_PLAN_RETRIED"
  | "CURRICULUM_ASSIGNMENT_CREATED"
  | "CURRICULUM_ASSIGNMENT_ENDED"
  // Holiday-learning plans (syllabus-sync WS10/11) — parent-approved break
  // plans. Lifecycle transitions (approve/activate/pause/resume/archive)
  // audit through transitionHolidayPlan's audit-chain append with the SAME
  // event-type strings; the route-level emits below cover the mutations the
  // helper does not see (preferences, draft create/edit, replan, marks).
  | "HOLIDAY_PREFERENCES_SAVED"
  | "HOLIDAY_PLAN_CREATED"
  // Family-defined learning period (education-contexts §F): a LEARNER-scope
  // calendar break created by the parent for the generalized planner.
  | "LEARNING_PERIOD_CREATED"
  | "HOLIDAY_PLAN_EDITED"
  | "HOLIDAY_PLAN_APPROVED"
  | "HOLIDAY_PLAN_ACTIVATED"
  | "HOLIDAY_PLAN_PAUSED"
  | "HOLIDAY_PLAN_RESUMED"
  | "HOLIDAY_PLAN_REPLANNED"
  | "HOLIDAY_PLAN_ARCHIVED"
  | "HOLIDAY_ITEM_MARKED"
  // Learner self-service (design handoff D3/D4/D5). These are the first
  // family-svc events whose actor is the LEARNER rather than an adult, so the
  // details carry the action taken and never anything the learner typed: the
  // interest slug, the closed action/reason key, and the request id.
  | "LEARNER_INTEREST_ACTION"
  | "ACCOMMODATION_CHANGE_REQUESTED"
  | "ACCOMMODATION_CHANGE_CANCELLED"
  | "ACCOMMODATION_CHANGE_APPROVED"
  | "ACCOMMODATION_CHANGE_DECLINED"
  | "LEARNER_ADULT_NOTIFY"
  // F2 — learner continuity (feature-contracts.md § F2). Every transition
  // mutation, every refusal, every link/duplicate/recovery effect. Details
  // carry ids, kinds, parties and outcomes only — never another family's
  // raw record values.
  | "CONTINUITY_TRANSITION_DRAFTED"
  | "CONTINUITY_TRANSITION_PREVIEWED"
  | "CONTINUITY_TRANSITION_DECIDED"
  | "CONTINUITY_TRANSITION_AUTHORIZED"
  | "CONTINUITY_TRANSITION_COMMITTED"
  | "CONTINUITY_TRANSITION_FAILED"
  | "CONTINUITY_TRANSITION_CANCELLED"
  | "CONTINUITY_TRANSITION_COMPENSATED"
  | "CONTINUITY_TRANSITION_REFUSED"
  | "RECORD_LINK_CREATED"
  | "RECORD_LINK_ENDED"
  | "DUPLICATE_CANDIDATE_DISCOVERED"
  | "DUPLICATE_CANDIDATE_RESOLVED"
  | "ACCOUNT_MANAGER_RECOVERED"
  // E5 — learner voice (contract learner-voice/v1). Details carry ids, closed
  // keys and outcome categories only — never what the learner expressed.
  | "LEARNER_GOAL_CREATED"
  | "LEARNER_GOAL_UPDATED"
  | "LEARNER_REFLECTION_RECORDED"
  | "LEARNER_SUPPORT_CARD_REVISED"
  | "LEARNER_VOICE_SHARED"
  | "LEARNER_VOICE_SHARE_REVOKED"
  | "LEARNER_VOICE_SHARE_ACKNOWLEDGED"
  | "LEARNER_VOICE_SHARED_READ"
  | "LEARNER_VOICE_REVIEW_RESOLVED"
  // Round 2 / D2: mobile → web hand-off lifecycle (routes/web-handoffs.ts).
  | "WEB_HANDOFF_CREATED"
  | "WEB_HANDOFF_COMPLETED"
  | "WEB_HANDOFF_CANCELLED";

export interface EmitFamilyAuditInput {
  db: any;
  request: FastifyRequest;
  eventType: FamilyAuditEventType;
  tenantId: string | null;
  learnerId?: string | null;
  resourceId?: string | null;
  details?: Record<string, unknown>;
  /**
   * Explicit actor override. `emitFamilyAudit` normally reads
   * `(request as any).auth`, which family-svc routes do NOT set (they resolve
   * claims as a return value from `authenticateRequest`). Pass the reader here
   * so the disclosure row records the real `userId` + role rather than null.
   */
  actor?: { userId: string | null; role: string | null };
  /**
   * Rethrow an append failure after logging it, for a caller whose action
   * must not happen unaudited (it writes the row in its own transaction).
   * Unset: an audit outage never breaks the caller.
   */
  strict?: boolean;
}

export async function emitFamilyAudit(input: EmitFamilyAuditInput): Promise<void> {
  const auth = (input.request as any).auth ?? {};
  const userId =
    input.actor !== undefined
      ? input.actor.userId
      : typeof auth.sub === "string" && auth.sub !== "service"
        ? auth.sub
        : null;
  const callerRole = input.actor !== undefined ? input.actor.role : (auth.role ?? null);
  try {
    await appendAudit(input.db, "audit_events", auditEvents, {
      tenantId: input.tenantId || null,
      userId,
      onBehalfOfId: null,
      eventType: input.eventType,
      resourceType: "family",
      resourceId: input.resourceId ?? null,
      details: {
        ...(input.learnerId ? { learnerId: input.learnerId } : {}),
        callerRole,
        ...input.details,
      },
      ipAddress:
        (input.request.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ||
        input.request.ip ||
        null,
      userAgent: input.request.headers["user-agent"] ?? null,
    });
  } catch (err) {
    familyRouteLog.logger.warn(
      {
        eventType: input.eventType,
        learnerId: input.learnerId,
        err: (err as Error).message,
      },
      "family-svc audit append failed",
    );
    if (input.strict) throw err;
  }
}

/**
 * Sprint C-12 (ADR 0042) — record a FERPA cross-role read of a child's profile.
 *
 * Writes a `CHILD_PROFILE_DISCLOSED` event to the hash-chained, append-only
 * `audit_events` table (ADR 0032 chain) carrying the disclosure tuple
 * `(tenantId, learnerId, readerUserId, readerRole, surface, dataClass,
 * timestamp)`. `learnerId` is on the row + in details so the compliance query
 * endpoint can scope per-learner; the timestamp is the row's `createdAt`.
 * Best-effort: a degraded audit path must never break a scoped read.
 */
export async function emitChildProfileDisclosure(input: {
  db: any;
  request: FastifyRequest;
  tenantId: string | null;
  learnerId: string;
  readerUserId: string | null;
  readerRole: string | null;
  surface: string;
  dataClass: string;
}): Promise<void> {
  await emitFamilyAudit({
    db: input.db,
    request: input.request,
    eventType: "CHILD_PROFILE_DISCLOSED",
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    resourceId: input.learnerId,
    actor: { userId: input.readerUserId, role: input.readerRole },
    details: {
      readerUserId: input.readerUserId,
      readerRole: input.readerRole,
      surface: input.surface,
      dataClass: input.dataClass,
    },
  });
}
