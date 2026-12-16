/**
 * AIVO Frontend — Domain Contract (Phase 1)
 * ------------------------------------------------------------------
 * The single source of truth for the data shape of every screen.
 * The mock layer (lib/api) returns these types; in Phase 3 the real
 * backend is built to satisfy them. Derived from the design screens
 * + BACKEND-WIRING.md. Keep field names stable — they ARE the API.
 */

import type {
  PurchaseOrigin,
  SubscriptionLifecycleStatus,
} from "@aivo/billing-entitlements";
import type {
  HomeworkSolutionRevealBlockPayload,
  HomeworkSolutionRevealItemPayload,
  HomeworkSolutionRevealReplyPayload,
  HomeworkSolutionRevealResponsePayload,
  HomeworkExampleCardReleasePayload,
} from "@aivo/ui-state-contracts";
import type { PadDepositState, PadRefundReceipt } from "@aivo/admin-contracts/pad-deposit";
export type { PadDepositState, PadRefundReceipt };

// ---------- shared ----------
export type ID = string;
export type ISODate = string; // "2026-05-12" or full ISO timestamp

export type FetchStatus = "loading" | "error" | "success";
export interface Result<T> {
  status: FetchStatus;
  data?: T;
  error?: {
    code: string;
    message: string;
    ref?: string;
    details?: Record<string, unknown>;
    /**
     * Typed-error fields some BFF routes send (server/core/http.ts failTyped):
     * `retryable` false = refused for certain, nothing written; true = the
     * outcome is unknown or transient, retry the same operation. `detail`
     * narrows the code; `action` names the step that clears it.
     */
    retryable?: boolean;
    detail?: string;
    action?: string;
  };
}

export type Role = "learner" | "parent" | "caregiver" | "teacher" | "therapist"
  | "counselor" | "paraprofessional" | "case_manager"
  | "community_facilitator"
  | "platform_admin" | "district_admin" | "sponsor_admin" | "school_admin" | "sped_lead";

export type FunctioningLevel = 1 | 2 | 3 | 4 | 5; // 1 = standard … 5 = pre-symbolic

// ---------- identity ----------
export interface User {
  id: ID;
  name: string;
  email: string;
  role: Role;
  avatarUrl?: string;
  initials: string;
  tenantId?: ID;
  locale: string;
}

export interface Tenant {
  id: ID;
  name: string;
  type: "district" | "school" | "family";
  plan: PlanId;
  brandingColor?: string;
  seats: { used: number; total: number };
}

// ---------- learner ----------
export interface Learner {
  id: ID;
  firstName: string;
  lastName: string;
  age: number;
  gradeBand: string;
  functioningLevel: FunctioningLevel;
  avatarUrl?: string;
  /**
   * D12 (owner accepted the recommended default on 2026-11-15): `unknown`
   * means no service answered for this learner's setup (assessment-svc did
   * not answer, or the roster read carries no status). Screens render no
   * status badge for it; it is never shown as active, set up or inactive.
   */
  status: "active" | "setup_needed" | "inactive" | "unknown";
  streakDays: number;
  hasIep: boolean;
  guardianIds: ID[];
  /**
   * C01: fields family-svc WITHHELD from this reader because their grant does
   * not carry the corresponding policy (functioning level = clinical,
   * hasIep = IEP goals). When present, `functioningLevel` holds the
   * safe-unknown fallback and `hasIep` is `false` in the sense of "not
   * disclosed", never "the learner has no IEP" — surfaces must not present
   * either as a fact about the learner.
   */
  withheld?: ("functioningLevel" | "hasIep")[];
  /**
   * OD-2 §1 (parent roster only): the canonical onboarding stage, which is
   * assessment-svc's onboarding projection `currentStage`, and whether every
   * stage that is not optional is complete. Both are present only when the
   * canonical service answered for this learner. Absent means unknown, never
   * "not started": route on them only when they are present.
   */
  onboardingStage?:
    | "add_learner"
    | "parent_assessment"
    | "contributors"
    | "official_record"
    | "baseline"
    | "profile_review"
    | "brain_approval";
  setupComplete?: boolean;
  /*
   * Onboarding date-of-birth contract (docs/onboarding/dob-grade-wire-contract.md).
   * Optional: only the parent learner routes and identity-svc reads carry
   * them today. The date of birth itself is never on this DTO; `ageYears` and
   * `ageBand` are derived from it, and are null when no date was given.
   */
  /** Stored grade spelling: "PreK", "K", "Grade 6". */
  gradeLevel?: string;
  gradeSource?: LearnerGradeSource | null;
  /** School year the grade was chosen for, e.g. "2026-27". */
  gradeSchoolYear?: string | null;
  gradeRuleVersion?: string | null;
  /** Completed years from the date of birth; null when no date was given. */
  ageYears?: number | null;
  /** Presentation band from the age (the look follows age; content follows grade). */
  ageBand?: LearnerAgeBandCode | null;
  /** Ask the parent once to confirm the grade (never blocking). */
  needsGradeConfirmation?: boolean;
  /** No date of birth on file: ask the parent once. */
  needsDateOfBirth?: boolean;
  /** Under 13 on the date of birth, or no date on file (safe default). */
  requiresParentConsent?: boolean;
  /**
   * Parent roster only: this learner's grade and age could not be read. The
   * learner is known only to family-svc (no local row) and identity-svc gave
   * no usable placement for it. `age` (0) and `gradeBand` ("") are then
   * placeholders, never facts about the learner, and the placement fields
   * above are absent: surfaces say "not available" instead of printing them,
   * and nothing may be inferred from them.
   */
  placementUnavailable?: boolean;
}

export type LearnerGradeSource =
  | "suggested_auto"
  | "suggested_confirmed"
  | "parent_selected"
  | "parent_override"
  | "legacy_band"
  | "legacy_default";

export type LearnerAgeBandCode = "prek2" | "g35" | "g68" | "g912";

export interface WeekActivity { date: ISODate; active: boolean }

export interface LearnerEngagement {
  learnerId: ID;
  currentStreakDays: number;
  stars: number;
  minutesToday: number;
  lessonsToday: number;
  week: WeekActivity[];
}

/** A badge the learner actually earned (family-svc learner_badges). */
export interface LearnerRewardBadge { key: string; earnedAt?: ISODate }
export interface LearnerRewardMilestone { id: ID; type: string; title: string; createdAt?: ISODate }
/** Real rewards read (family-svc /learners/:id/rewards) — never fabricated. */
export interface LearnerRewards {
  learnerId: ID;
  stars: number;
  currentStreakDays: number;
  longestStreakDays: number;
  lessonsCompleted: number;
  badges: LearnerRewardBadge[];
  milestones: LearnerRewardMilestone[];
}

export interface SkillMastery {
  skill: string;
  subject: Subject;
  pct: number;
  level: MasteryLevel;
  /** BK-F2 (family-svc /mastery): the catalogue's readable fields when `skill` is a
   *  catalogue skill id; null otherwise (most keys are lesson topics today). Absent on older servers. */
  label?: string | null;
  /** The catalogue's canonical subject id (`subject` stays the legacy bucket). */
  catalogueSubject?: string | null;
  subDomain?: string | null;
  gradeBand?: string | null;
  frameworkRefs?: Array<{ framework: string; code: string; label?: string }> | null;
}
export type MasteryLevel = "new" | "building" | "on_grade" | "advanced";
export interface MasteryMap {
  learnerId: ID;
  overallPct: number;
  deltaPct: number; // vs prior period (0 when deltaComparable === false)
  deltaComparable?: boolean;
  deltaReason?: string | null;
  sourceAsOf?: ISODate;
  skills: SkillMastery[];
  bySubject: { subject: Subject; pct: number; level: MasteryLevel }[];
  /** BK-F2: whether family-svc could read the skill catalogue (absent on older servers). */
  skillCatalogue?: "available" | "unavailable";
}

export type Subject = "math" | "ela" | "science" | "history" | "coding" | "speech"
  | "sel" | "geography" | "music" | "pe" | "languages" | "stem" | "life_skills" | "creative";

// ---------- tutors ----------
export interface Tutor {
  id: TutorId;
  name: string;
  subject: Subject;
  emoji: string;
  color: string;        // var(--tutor-*)
  tier: "core" | "expansion";
  surface: SurfaceKind; // which study surface this tutor renders
  unlocked: boolean;    // entitlement
}
export type TutorId = "nova" | "sage" | "spark" | "chrono" | "pixel" | "echo" | "harmony"
  | "atlas" | "cadence" | "vigor" | "lingua" | "forge" | "compass" | "muse";
export type SurfaceKind = "number_line" | "choice" | "word_match" | "diagram" | "emotion" | "text";

export interface LessonRun {
  id: ID;
  learnerId: ID;
  tutorId: TutorId;
  subject: Subject;
  title: string;
  status: "ready" | "in_progress" | "completed";
  startedAt?: ISODate;
  completedAt?: ISODate;
}

// ---------- IEP ----------
/**
 * How a goal's progress is known (GL-F05).
 *
 * The therapist projection used to return `progressPct: 0` for every goal,
 * so a goal with NO measurement was indistinguishable from one measured at
 * zero, and the UI drew a 0% bar for both. A measurement is now explicit
 * about which of those it is, and carries the clinician's own recorded words
 * so an unquantifiable observation ("emerging") is shown rather than
 * silently turned into a number.
 */
export type GoalMeasurement =
  | {
      kind: "measured";
      pct: number;
      recorded: string;
      observedAt: ISODate | null;
      baseline: string | null;
      target: string | null;
    }
  | {
      kind: "stale";
      pct: number;
      recorded: string;
      observedAt: ISODate;
      staleAfterDays: number;
      baseline: string | null;
      target: string | null;
    }
  | {
      kind: "insufficient_evidence";
      reason: "no_progress_recorded" | "unparseable_progress";
      recorded: string | null;
      baseline: string | null;
      target: string | null;
    };

export interface IEPGoal {
  id: ID;
  learnerId: ID;
  title: string;
  description: string;
  /** null when the goal records no domain — not the word "Therapy". */
  area: string | null;
  /** null = NOT MEASURED. Never 0 as a stand-in for unknown. */
  progressPct: number | null;
  /** Present on therapy goals; absent on IEP-progress-derived goals. */
  measurement?: GoalMeasurement;
  sessionsDone: number;
  /** null when no trial target is recorded — not 0. */
  sessionsTotal: number | null;
  /** null when no review date is recorded — never "". */
  nextReview: ISODate | null;
  evidenceCount: { sessions: number; docs: number; media: number };
  /** "unknown" is a real answer: measured, current evidence is absent. */
  status: "on_track" | "review_due" | "completed" | "unknown";
  baseline?: string | null;
  targetCriteria?: string | null;
  updatedAt?: ISODate | null;
}
export interface IEP {
  learnerId: ID;
  updatedAt: ISODate;
  goals: IEPGoal[];
  accommodations: string[];
  acceptedAccommodations: string[];
  confirmedAt?: ISODate;
  /**
   * Set when the read degraded because the service was unreachable or
   * unconfigured (502/503): the empty goal list is UNKNOWN state, not a
   * genuine no-goals-yet — state-honest surfaces render "unavailable"
   * instead (doc 13). Absent for real reads and clean setup states.
   */
  degraded?: true;
}

// ---------- brain profile ----------
export interface BrainProfile {
  learnerId: ID;
  tutorPersona: string;
  sensory: { pattern: string; sensitivities: string[] };
  attention: { focusWindowMin: number; breakStyle: string; movementHelps: boolean };
  comfort: { reading: MasteryLevel; math: MasteryLevel };
  modalities: string[];
  supports: string[];
  motivators: string[];
  superpowers: string[];
  supportAreas: string[];
  status: "draft" | "pending_review" | "approved";
  /**
   * M04: which parts of this profile rest on REAL reported evidence for this
   * learner (parent answers or a stored brain state) versus engine defaults.
   * Surfaces use it to render derived values as findings, defaults as labeled
   * suggestions, and absences as honest not-assessed states — two different
   * children must never see the same unsupported "individualized" conclusion.
   * Optional for backward compatibility with older projections.
   */
  evidence?: { sensoryReported: boolean; energyReported: boolean; interestsReported: boolean; guideChosen: boolean };
  /** J4: brain-svc's visual_identity — hex hues + pulse derived from the child's evidence. */
  visualIdentity?: { primaryHue: string; secondaryHues: string[]; pulseRate: number | null };
  /**
   * WEB-DB-02 (CS2 / AG1): present for adult callers when reading mastery had
   * legacy Special Needs self-report writes and is waiting for a measured re-check.
   */
  readingMasteryRecheck?: ReadingMasteryRecheck | null;
}

// ---------- assessment ----------
export type AssessmentSectionId = "basics" | "focus" | "interests" | "sensory"
  | "energy" | "comfort" | "goals";
export interface ParentAssessment {
  learnerId: ID;
  answers: Record<string, unknown>; // keyed by `${sectionId}.${field}`
  completedSections: AssessmentSectionId[];
  submitted: boolean;
  /** The actor this instrument belongs to: the one who drafts and submits it. */
  respondentId?: string;
  /**
   * How far the SUBMITTED version has travelled (contract ledger 6.3); null
   * before a submit. `counted` is reported only for a version the canonical
   * service acknowledged and counts toward a requirement.
   */
  syncState?: "accepted" | "sync_pending" | "canonically_accepted" | "counted" | null;
  /**
   * The caller's authorized task for this learner (contract ledger 6.2).
   * `access` is null when the canonical service could not be read: unknown,
   * never "observe". Offer Start / Resume / View submission only for a
   * `contribute_*` access.
   */
  task?: {
    access: "observe" | "contribute_required" | "contribute_optional" | null;
    assessmentTaskId: string;
    requirementId: string | null;
    taskState: "not_started" | "draft" | "submitted";
  };
}

// ---------- team & invites ----------
export interface TeamMember {
  id: ID; name: string; email: string;
  // "parent" is a co-parent/guardian seat (learner_parents), invitable like
  // the professional roles.
  teamRole: "parent" | "teacher" | "caregiver" | "therapist";
  // invited/accepted/contributed are active; expired/revoked/declined are
  // terminal states surfaced so the parent sees a definitive outcome.
  status: "invited" | "accepted" | "contributed" | "expired" | "revoked" | "declined";
  /** True on the owning parent's own seat (learners.parent_id) — the member
   *  list includes it so the parent's own versions/touched fields join. */
  isPrimary?: boolean;
  provisioning?: "district" | "parent";
  invitedAt?: ISODate; acceptedAt?: ISODate; contributedAt?: ISODate;
}
// Per-learner care-team seat entitlement, mirroring the family-svc
// /api/learners/:learnerId/team/entitlements payload (which is the canonical
// CollaborationEntitlementResult from @aivo/billing-entitlements). Frontend
// checks are advisory — the server is authoritative — but they drive the
// "X of Y", upgrade/replace, and disabled-invite UI.
export type CollaborationSeatRole = "parent" | "caregiver" | "therapist" | "teacher";
export interface RoleSeatEntitlement {
  role: CollaborationSeatRole;
  limit: number | null;
  activeCount: number;
  pendingReservedCount: number;
  suspendedCount: number;
  availableCount: number | null;
  allowed: boolean;
  denialReason: string;
  recommendedPlanId: "pro" | "premium" | "enterprise" | null;
  availableActions: string[];
}
export interface TeamEntitlements {
  learnerId: ID;
  planId: "free" | "pro" | "premium" | "enterprise";
  sponsorshipType: "free" | "consumer" | "enterprise";
  offerVersion?: string;
  offerVersionBasis?: "stamped" | "baseline_default" | "acquisition";
  roles: Record<CollaborationSeatRole, RoleSeatEntitlement>;
}

// Platform-admin provisioning of an Enterprise contract's per-learner
// collaboration limits. `null` on a limit = unlimited for that role on this
// contract (explicit choice); until provisioned the resolver fails safe.
export interface ContractCollaborationLimits {
  contractId: ID;
  organizationName?: string | null;
  collaborationLimitsProvisioned: boolean;
  contractVersion?: string | null;
  limits: {
    parentsPerLearner: number | null;
    caregiversPerLearner: number | null;
    parentInvitedTherapistsPerLearner: number | null;
    parentInvitedTeachersPerLearner: number | null;
    districtAssignedTeachers?: number | null;
    districtAssignedTherapists?: number | null;
  };
  allow: {
    allowParentInvitations: boolean;
    allowCaregiverInvitations: boolean;
    allowTeacherInvitations: boolean;
    allowTherapistInvitations: boolean;
  };
}
export interface Invite {
  id: ID; learnerId: ID; learnerName: string;
  inviterName: string; inviterRole: Role;
  inviteeEmail: string; role: TeamMember["teamRole"];
  // NET-NEW (Step 8, flagged): the role the recipient assumes on accept. For
  // care-team invites this equals `role`; for the teacher→parent account-claim
  // flow it is "parent", which `role` (teamRole) cannot express. Optional so
  // existing team-invite call sites are unaffected.
  inviteeRole?: Role;
  permissions: string[];
  // "revoked": the inviter cancelled or removed it. `expiresAt` is "" for a
  // legacy invitation stored without an expiry.
  status: "pending" | "accepted" | "declined" | "expired" | "revoked";
  sentAt: ISODate; expiresAt: ISODate;
}

// ---------- sessions / calendar ----------
export interface Session {
  id: ID; learnerId: ID; title: string;
  kind: "ai_lesson" | "therapy" | "meeting" | "assessment";
  tutorId?: TutorId;
  /**
   * The recorded discipline (SLP / OT / PT / ...). ABSENT when the care-team
   * link records no specialty — the therapist feed used to report "SLP" for
   * every session in the fleet (GL-F05).
   */
  provider?: string;
  discipline?: string;
  credentials?: string;
  startsAt: ISODate;
  /**
   * null when no duration was recorded. The therapist feed used to assume 45
   * minutes for every session; a renderer must show an open-ended time
   * rather than a fabricated end.
   */
  endsAt: ISODate | null;
  durationMinutes?: number | null;
  focus?: string;
  hasNote?: boolean;
}
export interface CalendarEvent extends Session { color: string }

// ---------- messaging ----------
export interface Conversation {
  id: ID; name: string; initials: string; avatarColor: string;
  preview: string; lastAt: ISODate; unread: number; archived: boolean;
  /**
   * The learner this thread is about, when it is about one (GL-F07).
   *
   * comms-svc has always recorded it; the wire adapter dropped it, which is
   * why callers that needed "the thread for this learner" took `threads[0]`
   * — the most recently active thread, whoever it was about — and then
   * reported success naming the learner the user had selected.
   */
  learnerId: ID | null;
  /**
   * The thread's members (D03 §1: "the thread's participants are always
   * visible"). comms-svc `ThreadsWire.threads[].participants` — names are
   * `users.name` resolved inside the thread's tenant, so a member the service
   * could not name is carried with `displayName: null`, never invented.
   */
  participants: ConversationParticipant[];
  /**
   * C02 — the reader's access to this thread, as comms-svc reports it (the
   * `access` object on `ThreadsWire`). Undefined when the service did not
   * send one. The messages and preview the service returned are already
   * bounded by the reader's cutoff; this only names the state so the inbox
   * can render it (a later design slice owns those states).
   */
  access?: ConversationAccess;
}
export interface ConversationAccess {
  state: "current" | "suspended" | "pending" | "ended";
  /**
   * null | access_suspended | access_pending | access_revoked | access_expired
   * | access_absent (no relationship row at all: refused, never recorded)
   */
  reason: string | null;
  /**
   * When the reader's AUTHORITY ended — the proven cutoff (the ledger's
   * revoked_at / expires_at, or the pause the relationship ended in), never
   * the instant the service recorded it. Null otherwise (including an
   * absence, and an ended seat whose history is withheld).
   */
  endedAt: ISODate | null;
  /** The immutable visibility cutoff; null while current or when the history is withheld. */
  visibleThrough: ISODate | null;
  historyWithheld: boolean;
}
/**
 * The label a participant's `users.role` resolves to, or null when the
 * service sent no role. `learner` is the child themself on their own thread;
 * every school- or platform-side role reads as `staff`.
 */
export type ConversationParticipantRole =
  | "parent" | "teacher" | "therapist" | "caregiver" | "learner" | "staff";
export interface ConversationParticipant {
  id: ID;
  displayName: string | null;
  role: ConversationParticipantRole | null;
  /** The signed-in reader (comms-svc marks the JWT subject), like `Message.mine`. */
  self: boolean;
}
export interface Message {
  id: ID; conversationId: ID; authorId: ID; mine: boolean;
  body: string; sentAt: ISODate; readReceipt?: boolean;
}

// ---------- reports ----------
export interface Report {
  id: ID; learnerId: ID; title: string;
  type: "progress" | "iep" | "subject" | "therapy" | "assessment";
  generatedAt: ISODate; pdfUrl?: string;
  /** M05: live derived-on-view report — `generatedAt` carries the REAL
   *  source-data as-of time, and surfaces label it "Data as of", never
   *  "Generated" (there is no stored artifact to have generated). */
  derivedLive?: boolean;
  sourceAsOf?: ISODate;
  datasetVersion?: string;
  summary?: string;
  baselineSummary?: string;
  currentSummary?: string;
  supportSummary?: string;
  domainLines?: string[];
}

// ---------- recommendations (AIVO → parent) ----------
// One durable brain_recommendations row (family-svc GET /api/family/
// recommendations/:learnerId), adapted by lib/api adaptRecommendation. Every
// field below names the row column it derives from; nothing is invented when a
// column is empty.
export type RecommendationCategory = "plan" | "schedule" | "accommodation" | "pacing";
/** brain_recommendations.status: PENDING→pending, APPROVED→applied, DECLINED→declined,
 *  ADJUSTED→amended (amended_payload stored) | context_added (notes only — the route still
 *  applied the ORIGINAL payload with the note, so this is a decided, applied row). */
export type RecommendationStatus = "pending" | "applied" | "amended" | "context_added" | "declined";
export interface Recommendation {
  id: ID; learnerId: ID;
  category: RecommendationCategory;
  /** The row's recommendation_type enum value (e.g. accommodation_add), as stored. */
  type: string;
  /** `title`; `summary` is `description` ("" when the row has none). */
  title: string; summary: string;
  /** `to` = payload.proposedValue (or the type's domain key — accommodation / tutor /
   *  level / curriculumId — the effect handler applies first), `from` = payload.currentValue
   *  (payload.accommodation for a removal). null when the row carries neither: a surface
   *  must then render WITHOUT a from→to. */
  proposedChange: { from: string | null; to: string | null } | null;
  /** Short prose from source_signals[].summary or evidence.rationale/summary; null when
   *  the row recorded none (never a placeholder). */
  evidence: string | null;
  status: RecommendationStatus;
  /** For an amended row, the value it records as APPLIED: applied_payload read the way the
   *  effect handler reads it (the type's domain key, then proposedValue); the parent's own
   *  edit (amended_payload.amendedTo / proposedValue) only when no applied_payload was stored.
   *  null when neither records one. */
  amendedValue: string | null;
  /** `created_at`. */
  createdAt: ISODate;
}

// ============================================================================
// AIVO Brain console (S3) — master brain · clone fleet · improvement pipeline.
// Backs AivoBrain.dc.html. Improvements NEVER auto-apply: approve / amend / deny.
// ============================================================================
export interface BrainDomain { key: string; tutor: string; subject: string; emoji: string; tint: string; skills: string }
export interface MasterBrain {
  domains: number; skillsMapped: number; activeClones: number; clonesThisWeek: number; modelVersion: string;
  domainList: BrainDomain[];
}
export interface BrainClone { learnerId: ID; name: string; tenant: string; level: string; masteryPct: number; pendingRecs: number }
export type ImprovementStatus = "open" | "approved" | "amended" | "denied";
export interface BrainImprovement {
  id: ID; learnerId: ID; learner: string; domain: string; text: string;
  changeFrom: string; changeTo: string; appliedValue: string; signal: string;
  audience: "parent" | "teacher"; status: ImprovementStatus;
}
export interface BrainPipeline {
  stages: { proposed: number; reported: number; decided: number; merged: number };
  queue: BrainImprovement[];
}

// Per-student personalization (Phase A Claude+context / Phase B LoRA). Backs the console's
// Personalization tab. Mirrors the server shapes in services/brain/personalization.ts.
export interface ProfileFactsView {
  functioningLevel: string;
  subjects: string[];
  accommodations: string[];
  sensory: [string, string][];
  tutors: string[];
  memories: string[];
  strategies: { action: string; successRate: number; samples: number }[];
  goals: { domain: string; text: string; target: string }[];
}
export interface LoraReadiness {
  learnerId: ID; samples: number; accepted: number; threshold: number;
  minReward: number; ready: boolean; recommendation: string;
}
export type AdapterStatus = "pending" | "training" | "ready" | "failed";
export interface LearnerAdapterView { status: AdapterStatus; adapterId: string; baseModel: string; datasetSize: number }
export interface Personalization {
  version: number; cacheKey: string; profileText: string;
  facts: ProfileFactsView; readiness: LoraReadiness; adapter: LearnerAdapterView | null;
}
export interface LoraTrainResult {
  status: "not_ready" | "deferred" | "submitted" | "error";
  reason?: string; jobRef?: string; datasetSize?: number; readiness: LoraReadiness;
}

// ============================================================================
// Special Needs interventions (S4) — dyslexia · SLP · EF · SEL. Backs SpecialNeeds.dc.html.
// Learner-facing; attempts feed mastery + the IEP. Dignity-first, no surveillance.
// ============================================================================
export interface VaktBeat { icon: string; label: string; mode: string }
export interface AdaptLevel { level: string; detail: string; current: boolean }
/** RT-04: `skillCode` + `level` are what clients translate; `skillLabel` is the English fallback. */
export interface DyslexiaSession {
  skillLabel: string; skillCode: "reading_og"; level: "L1" | "L2" | "L3" | "L4" | "L5"; sound: string; word: string; letters: string[]; vakt: VaktBeat[];
  masteryPct: number; gate: number; gateReached: boolean; adapts: AdaptLevel[];
}
/** `scoringAvailable`: whether this flow can currently produce a genuine (non-fabricated) pronunciation
 *  score — false until a real speech-eval-svc backend AND an audio-capture UI both exist. */
export interface SlpSession { target: string; word: string; trials: number; lastScore: number; feedback: string; scoringAvailable: boolean }
/** ASHA-aligned articulation detail for the current SLP target (GET /api/learn/slp/:learnerId). */
export interface SlpDetail {
  target: string; word: string; ageOfAcquisition: number; placementCue: string;
  cueLevel: string; errorType: string; lastScore: number; trials: number;
  masteredCount: number; inventorySize: number; commonErrors: string[];
  cueingHierarchy: readonly string[]; feedback: string; scoringAvailable: boolean;
}
export interface EfStep { n: number; title: string; time: string; energy: string; done: boolean }
export interface EfPlan { title: string; dueLabel: string; steps: EfStep[] }
export type SelEmotionCode = "happy" | "calm" | "worried" | "sad" | "frustrated" | "tired";
/** RT-04: `code` / `picked` / `messageCode` are stable codes; `label` / `message` are the English fallback. */
export interface SelOption { code: SelEmotionCode; emoji: string; label: string }
export interface SelCheckin { options: SelOption[]; picked?: SelEmotionCode; message?: string; messageCode?: "calming" | "positive" }
export interface SelCheckinEntry { code: SelEmotionCode; at: string }
/**
 * WEB-DB-02 (CS2 / AG1): flags learners whose reading mastery in `brain_states`
 * had legacy Special Needs self-report writes (`source = 'special-needs'`).
 * Shown only to parents/teachers; cleared by the next measured reading evidence.
 */
export interface ReadingMasteryRecheck {
  subject: string;
  status: "pending" | "cleared";
  eventCount: number;
  summedDeltaPct: number;
  lastEventAt: string | null;
  clearedAt: string | null;
  clearedBySource: string | null;
}
/** `ef` is null until an adult creates a plan (RT-04: reads never invent one). `recentCheckins` and
 *  `readingMasteryRecheck` are present only for an adult caller; never for the learner. */
export interface SpecialNeedsData {
  dyslexia: DyslexiaSession;
  slp: SlpSession;
  ef: EfPlan | null;
  sel: SelCheckin;
  recentCheckins?: SelCheckinEntry[];
  readingMasteryRecheck?: ReadingMasteryRecheck | null;
}

// ============================================================================
// Learner work surfaces (S5) — ink · geometry · number-line+math · scratchpad. Backs
// LearnerSurfaces.dc.html. Input-method parity (touch/keyboard/switch/eye-gaze/voice).
// ============================================================================
export type WorkSurfaceKind = "ink" | "geometry" | "math" | "scratchpad";
export interface InputMethod { icon: string; label: string }
/**
 * B12 — the math surface task as learning-svc serves it (PUBLIC projection:
 * prompt, ticks, response modes — never a key). `instructionalLevel` names
 * the band the learner is INSTRUCTED at and where that came from; the task
 * is pinned by (taskId, taskVersion) and every answer names an attempt.
 */
export interface MathSurfaceTaskPublic {
  taskId: string;
  version: number;
  band: "K-2" | "3-5" | "6-8" | "9-12";
  title: string;
  problem: string;
  ticks: string[];
  line: { min: number; max: number; step: string };
  responseModes: Array<"tick" | "expression">;
  acceptedForms: Array<"integer" | "decimal" | "fraction" | "mixed">;
  hint: string;
}
export interface MathSurfaceInstructionalLevel {
  subject: string;
  band: string | null;
  source: string;
  presentationGrade: string | null;
  presentationRegister: "early" | "elementary" | "middle" | "secondary";
  governance: "governed" | "degraded";
  measurementState: string;
}
/**
 * The surfaces page's data. `ready` carries the resolved task + an open
 * attempt; `unavailable` is the honest state when the canonical learning-svc
 * surface cannot be reached — the web-local fallback no longer resolves a
 * task (or holds a key) on its own.
 */
export type LearnerSurfacesData =
  | {
      state: "ready";
      problem: string;
      ticks: string[];
      inputMethods: InputMethod[];
      task: MathSurfaceTaskPublic;
      taskVersion: number;
      attemptId: string;
      instructionalLevel: MathSurfaceInstructionalLevel;
    }
  | {
      state: "unavailable";
      reason: "learning_svc_unavailable" | "learning_svc_unconfigured" | "instructional_level_unresolved" | "profile_authority_withdrawn" | "profile_temporarily_unavailable";
      retryable: boolean;
      inputMethods: InputMethod[];
    };
export interface SurfaceCaptureResult { surface: WorkSurfaceKind; description: string; correct: number; state?: "scored" | "captured" | "unavailable"; reason?: string } // -1 n/a · 0 no · 1 yes
/** B12 — server verdict for one attempt; never carries the key. */
export interface MathSurfaceAnswerResult {
  attemptId: string;
  taskId: string;
  taskVersion: number;
  verdict: "correct" | "incorrect";
  accepted: { form: string | null; precision: number | null };
  description: string;
  deduped: boolean;
}
export type MathSurfaceArtifactState = "complete" | "incomplete" | "unreadable";
export interface MathSurfaceArtifactWire {
  attemptId: string;
  artifactVersion: number;
  state: MathSurfaceArtifactState;
  artifact: Record<string, unknown> | null;
  savedAt: string;
}

// ============================================================================
// Scratch pad — durable learner work sessions (vector strokes + objects,
// idempotent autosave, confidence-aware recognition, adult review + feedback).
// Client-side canvas state comes from @aivo/scratch-pad; these are the wire
// shapes web/mobile exchange with learning-svc (or the BFF fallback).
// ============================================================================
export interface ScratchPadSessionWire {
  id: ID;
  learnerId: ID;
  lessonId: string;
  subjectId: string;
  tutorKey: string;
  mode: string;
  template: string;
  prompt: string;
  status: "draft" | "active" | "submitted" | "reviewed" | "abandoned";
  supportLevel: string;
  recognitionPolicy: string;
  pageCount: number;
  lastSeq: number;
  adaptationJson?: Record<string, unknown>;
  createdAt: string | Date;
  submittedAt?: string | Date | null;
}
export interface ScratchPadCreateResult {
  session: ScratchPadSessionWire;
  pageId: ID;
  adaptation: Record<string, unknown>;
  accessibilityAlternatives: string[];
}
export interface ScratchPadSessionDetail {
  session: ScratchPadSessionWire;
  pages: Array<{ id: ID; pageIndex: number; strokesJson: unknown[]; objectsJson: unknown[] }>;
  feedback: Array<{ id: ID; actorType: string; feedbackText: string; createdAt: string | Date }>;
  recognition: Array<{
    id: ID;
    recognitionType: string;
    confidence: number;
    confidenceBand: string;
    requiresHumanReview: boolean;
    learnerConfirmed: boolean;
    adultConfirmed: boolean;
  }>;
}
export interface ScratchPadAutosaveResult {
  applied: boolean;
  duplicate: boolean;
  lastSeq: number;
  strokeCount: number;
  objectCount: number;
  savedAt: string;
}
export interface ScratchPadSubmitResult {
  submitted: boolean;
  duplicate: boolean;
  artifactId: ID | null;
  strokeCount?: number;
  objectCount?: number;
  durationMs?: number;
  description?: string;
  recognition?: {
    recognitionType: string;
    confidenceBand: string;
    requiresHumanReview: boolean;
    nextStep: string;
  } | null;
}
export interface ScratchPadRecognizeResult {
  recognitionId: ID;
  recognitionType: string;
  confidence: number;
  confidenceBand: string;
  requiresHumanReview: boolean;
  decision: { nextStep: string; mayMarkIncorrect: boolean; usableForScoring: boolean };
  result: Record<string, unknown>;
}
export interface ScratchPadHistoryEntry {
  session: ScratchPadSessionWire;
  feedbackCount: number;
  latestFeedback: { actorType: string; feedbackText: string; createdAt: string | Date } | null;
  recognitionSummary: { confidenceBand: string; requiresHumanReview: boolean } | null;
}
export interface ScratchPadHistory { learnerId: ID; history: ScratchPadHistoryEntry[] }

// StagePlan-driven tutor surfaces. These mirror the learning-svc
// `stagePlan.beats` envelope while keeping the client tolerant of generator
// drift: individual beats remain passthrough records until the renderer
// normalizes them.
export type TutorStageSurfaceType =
  | "scratchpad"
  | "geometry_workspace"
  | "graph"
  | "number_line"
  | "drag_manipulative"
  | "reading_annotation"
  | "science_diagram"
  | "choice_grid"
  | "math_expression"
  | "voice_response"
  | "multi_step_workspace";
export interface TutorStageSurfaceAccessibility {
  altText: string;
  audioPrompt?: string;
  reduceMotionSafe: boolean;
  keyboardAlternative: boolean;
  screenReaderSummary?: string;
}
export interface TutorStageChoice {
  id: string;
  label: string;
  correct?: boolean;
}
export interface TutorStageSurfaceSpec {
  id: string;
  servedSurfaceId?: string;
  type: TutorStageSurfaceType | "free_text";
  prompt: string;
  instructions?: string;
  accessibility: TutorStageSurfaceAccessibility;
  choices?: TutorStageChoice[];
  correctAnswer?: string;
  numberLine?: { min: number; max: number; step?: number; ticks?: Array<string | number> };
  diagram?: { shapes?: Array<Record<string, unknown>> };
  scratchpad?: { enabled: boolean };
  capture?: Record<string, unknown>;
  scoring?: Record<string, unknown>;
}
export interface TutorStageBeat {
  id: string;
  type?: string;
  narration?: string;
  prompt?: string;
  surfaceId?: string;
  surface?: Record<string, unknown>;
  interaction?: Record<string, unknown>;
  [key: string]: unknown;
}
export interface BeatProgress {
  lastBeatIndex: number;
  completedBeatIds: string[];
  captures: number;
  correctCount: number;
  updatedAt: string;
}
/** Weekly-quota warning level (matches @aivo/billing-entitlements). */
export type QuotaWarningLevel = "none" | "fifteen_minutes" | "five_minutes" | "exhausted";
/** Quota snapshot returned by session-create for usage-limited plans. */
export interface StageSessionUsage {
  usageLimited?: boolean;
  usageSessionId?: string;
  reservedSeconds?: number;
  weeklyLimitSeconds?: number | null;
  remainingSeconds?: number | null;
  resetsAt?: string | null;
}
/** Quota heartbeat returned with each beat capture on metered sessions. */
export interface StageBeatUsage {
  remainingSeconds: number | null;
  warningLevel?: QuotaWarningLevel | string;
  exhausted?: boolean;
}
export interface LessonStageSession {
  /** Preserved only if the server forwards the actual tutor surface-beats pin map. */
  servedSurfaces?: Array<{ surfaceId: string; servedSurfaceId: string }>;
  sessionId: string;
  learnerId: ID;
  tutorSku: string;
  subject?: string;
  functioningLevel?: string | null;
  status?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  xpEarned?: number | null;
  /** GEN-ED Curriculum Alignment: persisted run provenance (lesson_sessions
   * columns, migration 0132/0182) exposed by learning-svc session GET so the
   * learner-facing "Why this lesson?" chip reads REAL provenance — when the
   * row has none, these are null and the chip falls back honestly. */
  schoolingMode?: string | null;
  curriculumSource?: string | null;
  curriculumProvenance?: Record<string, unknown> | null;
  stagePlan: { beats: TutorStageBeat[] };
  /**
   * CC-08: server-issued digest of the beats served (`cv1:<sha256>`); echoed
   * on completion so a payload built against other content is refused.
   */
  contentVersion?: string | null;
  /** Published curriculum version the session was created against (or null). */
  curriculumVersionId?: string | null;
  /** Durable beat cursor — lets a resumed session continue where the learner left off. */
  beatProgress?: BeatProgress | null;
  /** Weekly-quota reservation opened by session-create (Free plan only). */
  usage?: StageSessionUsage | null;
  contentStatus?: {
    serving: boolean;
    quarantined: boolean;
    incidentId?: string;
    savedWorkPolicy?: "keep_saved_work" | "resubmit_against_replacement" | "review_required";
    replacementRef?: Record<string, unknown> | null;
  };
}

/** CC-08: the server's verdict on submitted observations (never a mastery value). */
export interface CompletionObservationReceipt {
  contractVersion: string;
  attemptId: string;
  accepted: boolean;
  replay: boolean;
  verifiedItems: number;
  unverifiableItems: number;
  clientDisagreements: number;
  masteryDerived?: boolean;
  quarantined?: {
    incidentId: string;
    savedWorkPolicy: "keep_saved_work" | "resubmit_against_replacement" | "review_required";
    replacementRef: Record<string, unknown> | null;
  };
}
export interface BeatAdvanceInput {
  learnerId: ID;
  beatId: string;
  beatIndex: number;
  surfaceType: string;
  response: Record<string, unknown>;
  correct?: boolean;
}
export interface BeatAdvanceResult {
  accepted: true;
  /** Quota heartbeat for metered sessions — absent on unlimited plans. */
  usage?: StageBeatUsage | null;
}

// ============================================================================
// Device fleet + international billing (S6) — backs DeviceBilling.dc.html.
// ============================================================================
export interface DeviceRowView { id: ID; name: string; serial: string; assignedTo: string; status: string; statusKind: "compliant" | "offline" | "drift" | "locked" | "wiped" }
export interface OtaRing { name: string; pct: number; tint: string; kind: "done" | "active" | "pending" }
export interface MdmBridge { name: string; status: string; synced: boolean }
export interface DeviceFleet { kpis: EnterpriseKpi[]; devices: DeviceRowView[]; rings: OtaRing[]; bridges: MdmBridge[]; driftCount: number }

// ---- AIVO Pad device policy + Lesson Lock (mirrors the server's canonical
// zod PolicyConfig in services/devices/policy.ts — keep the shapes in sync) ----
export interface DevicePolicyConfig {
  kiosk: { enabled: boolean; mode: "single_app" | "multi_app"; allowedApps: string[]; lockHome: boolean; blockStatusBar: boolean; autoLaunch: boolean; exitPasscode: string | null };
  lessonLock: { enabled: boolean; lockOnSessionStart: boolean; unlockOn: "lesson_complete" | "session_end"; allowTeacherOverride: boolean; maxSessionMinutes: number | null };
  studyWindows: { days: string[]; start: string; end: string; timezone: string }[];
  restrictions: { camera: boolean; bluetooth: boolean; installUnknownApps: boolean };
  limits: { dailyScreenTimeMinutes?: number; allowedStartHour?: number; allowedEndHour?: number; maxOfflineDays: number; minimumAppVersion?: string; gradeBand?: string };
  flags: { restrictExternalLinks: boolean; requireWifiForSync: boolean; autoUpdateEnabled: boolean };
}
export interface DevicePolicyView { id: ID; scope: string; version: number; checksum: string; config: DevicePolicyConfig; updatedAt: string }
export type LockSessionState = "locked" | "completed" | "overridden" | "expired";
export interface LockSessionView {
  id: ID; deviceId: ID; learnerId: ID; lessonRef: string; state: LockSessionState;
  startedAt: string; endedAt: string | null; expiresAt: string | null; overriddenBy: string | null;
}

// ---- Device enrollment issuance (one-time codes → enrolled devices) ----
export interface DeviceEnrollmentView {
  id: ID; name: string; pool: string;
  status: "pending" | "redeemed" | "revoked" | "expired";
  expiresAt: string; redeemedDeviceId: ID | null; createdAt: string;
}
export interface DeviceEnrollmentMint {
  enrollment: DeviceEnrollmentView;
  /** The one-time code — shown once, never stored raw server-side. */
  code: string;
  /** Android Enterprise provisioning QR payload; complete=false until the
   *  APK URL/checksum env is configured. */
  provisioning: { payload: Record<string, unknown>; complete: boolean };
}
export interface CheckoutOption {
  country: string; flag: string; countryName: string; price: string;
  gateway: { name: string; mark: string; bg: string; detail: string };
  payLabel: string; trust: string; countries: { code: string; flag: string; name: string }[];
}
export interface CheckoutResult { gateway: string; status: string; reference: string; redirectUrl?: string }

// ---------- surface enrichments (S8 BKT · S9 egress · S10 item-gen) ----------
export interface BktSeries { seriesId: ID; subject: string; pKnown: number; observations: number }
export interface AnalyticsEmitResult { format: string; count: number; url: string }
export interface GenerateItemsResult { created: number; lessonId: ID }

// ---------- billing ----------
// Canonical plan ids — aligned with the real catalog (@aivo/billing-entitlements
// PLAN_CATALOG: free/pro/premium/enterprise). Legacy stored ids
// (family/single/district/school) are normalized in lib/api/wire/billing.ts.
export type PlanId = "free" | "pro" | "premium" | "enterprise";
export interface BillingPlan {
  id: PlanId; name: string; pricePerMonth: number;
  /** Exact catalog amount in cents (null for contract-priced Enterprise). */
  amountCents: number | null;
  /** Catalog display price, e.g. "$119/learner/month" — never re-derive. */
  priceLabel: string;
  /** Billing interval ("month" | "none"). */
  interval: string;
  /** Self-serve free-trial length in days (0 = no trial). */
  trialDays: number;
  /** Card collected up front; not charged until the trial converts. */
  requiresPaymentMethodForTrial: boolean;
  /** Pooled weekly instruction minutes, or null for unlimited. */
  weeklyInstructionMinutes: number | null;
  /** Learners a guardian may enroll (null = contract-governed). */
  learnerLimit: number | null;
  /** Tutors structurally included by the plan. */
  includedTutors: string[];
  /** Purchasable through Stripe Checkout (Pro/Premium). */
  selfServeCheckout: boolean;
  features: string[]; current: boolean;
}
export interface BillingState {
  tenantId: ID; plan: PlanId;
  status: "active" | "trialing" | "past_due" | "cancel_at_period_end" | "cancelled";
  renewsAt: ISODate;
  /** Raw gateway payment state (e.g. "failed") — drives the update-card banner. */
  paymentStatus?: string | null;
  /**
   * True when a Stripe subscription backs the plan. Legacy/manual grants are
   * NOT stripeManaged — the in-place plan-change/cancel endpoints 404 for them
   * by design, so the UI must route those tenants through checkout.
   */
  stripeManaged?: boolean;
  /** When the free trial converts to the first charge (ISO), if trialing. */
  trialEndsAt?: string | null;
  trialStartedAt?: string | null;
  /** Card on file (brand + last4) as reported by the billing provider. */
  paymentMethod?: { brand: string; last4: string } | null;
  /**
   * Purchase rail the subscription lives on (@aivo/billing-entitlements
   * PurchaseOrigin). Absent for Free / older backends. A subscription may
   * only be changed or managed on its own rail (design F6/F7).
   */
  origin?: PurchaseOrigin;
  /**
   * Canonical 11-value lifecycle enum (@aivo/billing-entitlements
   * SUBSCRIPTION_LIFECYCLE_STATUSES) fed by Stripe webhooks, App Store Server
   * Notifications and Play RTDN. Status surfaces switch on THIS — never on
   * raw store payloads. Absent for older backends.
   */
  lifecycleStatus?: SubscriptionLifecycleStatus;
  /** Deadline of the grace/billing-retry window (ISO), when in one. */
  graceExpiresAt?: string | null;
  /** Server-tracked store purchase awaiting completion (Play PENDING etc.). */
  pendingPurchase?: {
    rail: PurchaseOrigin;
    orderRef: string | null;
    productId: string | null;
    createdAt: string | null;
  } | null;
}
export interface Invoice { id: ID; date: ISODate; amount: string; status: "paid" | "open" | "failed"; pdfUrl?: string }

// ---------- per-learner billing (canonical 4-plan model) ----------
// Distinct from the tenant-level `PlanId`/`BillingState` above: these carry
// the canonical Free/Pro/Premium/Enterprise plan ids and per-learner state.
export type LearnerPlanId = "free" | "pro" | "premium" | "enterprise";

export interface LearnerPlanInfo {
  isFamilyTrial?: boolean;
  canManagePlan?: boolean;
  learnerId: ID;
  planId: LearnerPlanId;
  planVersion: string;
  offerVersion?: string;
  offerVersionBasis?: "stamped" | "baseline_default" | "acquisition";
  needsReconciliation?: boolean;
  displayName: string;
  priceLabel: string;
  amountCents?: number | null;
  sponsorshipType: "free" | "consumer" | "enterprise";
  sponsor?: {
    name: string;
    contractId: string | null;
    tierDisplayName: string;
    termEndsAt: string | null;
    whatSponsorSees: "aggregate_only" | "consented_summary";
    dataOwnership: "family";
  } | null;
  status: string;
  source: "assignment" | "tenant" | "none";
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
  selectedSubjects: string[];
  selectableSubjectLimit: number;
  collaborationLimits?: {
    parent: number | null;
    caregiver: number | null;
    therapist: number | null;
    teacher: number | null;
  };
  homeworkHelper?: {
    access: "unavailable" | "limited" | "unlimited";
    monthlyActiveSeconds: number | null;
    drawsOnWeeklyLearningPool: boolean;
  } | null;
  parentIepReport?: {
    access: "unavailable" | "included";
    cadence: "none" | "on_demand" | "monthly" | "weekly";
  } | null;
}

export interface LearnerUsageInfo {
  learnerId: ID;
  planId: LearnerPlanId;
  offerVersion?: string;
  usageWeek: string;
  usageLimited: boolean;
  weeklyLimitSeconds: number | null;
  usedSeconds: number;
  reservedSeconds: number;
  remainingSeconds: number | null;
  resetsAt: string | null;
  homeworkHelper?: {
    access: "unavailable" | "limited" | "unlimited" | "unknown";
    monthlyLimitSeconds: number | null;
    usedSeconds: number;
    remainingSeconds: number | null;
    resetsAt: string | null;
    periodStart?: string | null;
    periodEnd?: string | null;
  } | null;
}

export interface LearnerSubjectOption { id: string; name: string }
export interface LearnerSubjectsInfo {
  learnerId: ID;
  planId: LearnerPlanId;
  selectableSubjectLimit: number;
  selectedSubjects: LearnerSubjectOption[];
  remainingSelections: number;
  eligibleSubjects: LearnerSubjectOption[];
}

export interface LearnerEntitlementSubject {
  subjectId: string;
  subjectName: string;
  tutorKey: string;
  allowed: boolean;
  entitlementSource: string;
  denialReason: string;
  usageLimited: boolean;
  remainingSeconds: number | null;
  resetsAt: string | null;
  recommendedPlanId: LearnerPlanId | null;
  upgradeAction: string;
}
export interface LearnerEntitlementSnapshot {
  learnerId: ID;
  planId: LearnerPlanId;
  sponsorshipType: "free" | "consumer" | "enterprise";
  subjects: LearnerEntitlementSubject[];
}

export interface UpgradeRequestResult {
  allowed: boolean;
  requestId?: string;
  status?: string;
  created?: boolean;
  reason?: string;
  recommendedPlanId?: LearnerPlanId | null;
  upgradeAction?: string;
  confirmationRoute?: string;
  message?: string;
}

// ---------- classroom / caseload (Step 9, flagged NET-NEW) ----------
// One row type serving the teacher roster and the therapist caseload. Optional
// fields carry role-specific columns (provisioning + goal counts for therapists;
// IEP + mastery + attention flag for teachers).
/**
 * What a mastery figure is entitled to claim (D03 `RosterRowVM.mastery`).
 * Mirrors family-svc's canonical `MasteryStatus` — see
 * services/family-svc/src/lib/mastery.ts.
 */
export type MasteryStatus = "measured" | "stale" | "insufficient_evidence";
export interface MasteryEvidence {
  status: MasteryStatus;
  /** Real percentage for `measured`/`stale`; null otherwise — never 0 for unknown. */
  value: number | null;
  /** Observations the value rests on ("14 observations"). */
  observationCount: number;
  lastObservedAt?: ISODate | null;
  /** Age in whole days; drives "stale — 21 days old". */
  ageDays?: number | null;
}
/**
 * The two attention lists from D03 — "Measured difficulty and missing
 * evidence are different lists — never merged." A learner with no
 * observations needs a first assessment, NOT an intervention.
 */
export type MasteryAttention = "measured_difficulty" | "needs_first_evidence" | null;

export interface RosterStudent {
  id: ID;
  name: string;
  initials: string;
  avatarColor: string;        // hex or gradient for the avatar chip
  focus: string;              // subject / area of focus shown under the name
  hasIep: boolean;
  /**
   * null when nothing has been measured. It used to be a non-nullable number
   * that the service filled with 0 for an unassessed learner, which read as a
   * real score of zero (F09).
   */
  masteryPct: number | null;
  masteryLevel: MasteryLevel | null;
  /** The measurement with its provenance — render this, not a bare number. */
  mastery?: MasteryEvidence;
  attention?: MasteryAttention;
  lastActive: string;         // human label, e.g. "2h ago"
  lastActiveAt?: string | null; // ISO timestamp of the latest real session (clients localize)
  /**
   * How the learner reached this roster — the REAL source, not the hardcoded
   * "district" every row used to carry (F09). Same vocabulary as
   * `TeacherRosterSource`; `both` is a learner holding a district enrollment
   * AND an accepted parent invite.
   */
  provisioning?: TeacherRosterSource | "district" | "parent";
  goalsCount?: number;
  nextSession?: string;       // human label, e.g. "Today 9:00"
  time?: string;              // session time for "today" rows
  /** `kind` is the stable machine value clients translate; tag/note are English fallbacks. */
  flag?: { kind?: string; note: string; tag: string; tone: "warn" | "info" | "ok" };
}

/** D03 `RosterPage` — one bounded aggregate query per page, never 4x per learner. */
export interface RosterPage {
  rows: RosterStudent[];
  cursor: string | null;
  total: number;
  /** The roster exceeded the server's scan bound, so counts are partial. */
  truncated?: boolean;
}

// Unified teacher roster (family-svc GET /api/teacher/roster): district classroom
// enrollments + parent-invited learners, deduplicated by learnerId. `source` tells the
// teacher HOW each learner reached their roster — the two onboarding tracks converging.
export type TeacherRosterSource = "classroom" | "parent_invite" | "both";
export interface TeacherRosterEntry {
  learnerId: ID;
  learnerName: string;
  gradeLevel?: string | null;
  functioningLevel?: string | null;
  source: TeacherRosterSource;
  classroomId?: string | null;
  classroomName?: string | null;
  parentName?: string | null;
  parentEmail?: string | null;
}

// A pending invite addressed to the signed-in user's email (family-svc
// GET /api/family/collaboration/pending-invites) — the entry point for an
// invited teacher/caregiver/therapist, or a co-parent/guardian ("parent"
// learner_parents seat), to come on board (Track 2).
export interface PendingInvite {
  role: "parent" | "teacher" | "caregiver" | "therapist";
  learnerId: ID;
  invitedAt?: ISODate;
  /** The address the invitation was sent to, when family-svc discloses it —
   *  lets the accept surface render the account-mismatch panel (DDR-0001
   *  handoff §02.4) instead of a generic failure. Optional: absent rows never
   *  fabricate a mismatch. */
  invitedEmail?: string;
}

// Derived teacher calendar event (family-svc GET /api/family/teacher/calendar):
// IEP reviews, parent-invite expiries (meetings), and recent lessons across the roster.
export interface TeacherCalendarEvent {
  id: ID;
  title: string;
  date: ISODate;
  kind: "iep" | "lessons" | "meetings";
  learnerId?: ID;
}

// Real per-learner report content (family-svc GET /api/family/teacher/reports/:id/data) that the
// teacher reports page renders into a downloadable PDF — overall mastery + per-goal IEP progress.
export interface TeacherReportData {
  learnerId: ID;
  learnerName: string;
  gradeLevel?: string | null;
  /**
   * null when nothing has been measured. This document is printed and filed
   * about a child, so it must not state "Overall mastery: 0%" on the strength
   * of no evidence (F09) — `mastery` carries what the figure rests on.
   */
  masteryPct: number | null;
  mastery?: MasteryEvidence;
  hasIep: boolean;
  generatedAt: ISODate;
  goals: {
    domain: string;
    goal: string;
    /** null when no progress has been recorded against the goal. */
    progress: number | null;
    status: string;
    target?: string | null;
  }[];
}

// Mastery gradebook (family-svc GET /api/family/teacher/gradebook): AIVO's mastery-driven
// gradebook — per-learner skill mastery pivoted by subject for the grid.
export interface TeacherGradebookEntry {
  subject: string;
  skill: string;
  /** 0–100, or null when the skill row carries no recorded score. */
  mastery: number | null;
  trend: string; // up | down | stable
  lastAssessedAt?: ISODate | null;
}
export interface TeacherGradebookLearner {
  learnerId: ID;
  name: string;
  hasIep: boolean;
  /** null when neither skill rows nor a brain state have measured this learner. */
  avgMastery: number | null;
  masteryStatus?: MasteryStatus;
  observationCount?: number;
  subjectAvgs: Record<string, number>;
  entries: TeacherGradebookEntry[];
}
export interface TeacherGradebook {
  subjects: string[];
  learners: TeacherGradebookLearner[];
  /** Present when the caller paged the request. */
  cursor?: string | null;
  total?: number;
  truncated?: boolean;
}

// Points/letter-grade gradebook (family-svc /api/family/teacher/grade-* + /grades).
export interface GradeCategory {
  id: ID;
  name: string;
  weight: number;
  sortOrder?: number;
  /** Version token for If-Match optimistic concurrency (row updated_at, migration 0190). */
  updatedAt?: ISODate;
}
export interface GradeAssignment {
  id: ID;
  title: string;
  categoryId?: ID | null;
  maxPoints: number;
  dueDate?: ISODate | null;
  /** Existing column, vocabulary published (open) | closed — closed blocks score saving (403 assignment_closed). */
  status: string;
  scoredCount?: number;
  /** Version token for If-Match optimistic concurrency. */
  updatedAt?: ISODate;
}
/**
 * Grade weighting policy (family-svc GET /api/family/teacher/grade-policy).
 * `relative` is the live engine's truth (weights normalised at compute time);
 * `percent_100` is reserved for a future tenant policy — the client renders
 * both branches driven by this value, never by a local assumption.
 */
export interface GradePolicy {
  weightMode: "relative" | "percent_100";
  source: string;
}
export interface GradeScoreRow { learnerId: ID; name: string; pointsEarned: number | null; notes?: string | null }
export interface PointsGradebookLearner {
  learnerId: ID;
  name: string;
  categoryAverages: Record<string, number>;
  weightedGrade: number;
  letterGrade: string;
  scoredCount: number;
}
export interface PointsGradebook {
  categories: { id: ID; name: string; weight: number }[];
  learners: PointsGradebookLearner[];
}

// Teacher quizzes + auto-grading (family-svc /api/family/teacher/quizzes + /api/family/quizzes).
export type QuizStatus = "draft" | "published" | "archived";
export type QuizQuestionType = "multiple_choice" | "true_false" | "short_answer";
export interface TeacherQuiz {
  id: ID;
  title: string;
  subject?: string | null;
  description?: string | null;
  status: QuizStatus;
  questionCount?: number;
  submissionCount?: number;
  /** Version token for If-Match optimistic concurrency. */
  updatedAt?: ISODate;
}
/**
 * Pre-delete impact read (family-svc GET /teacher/quizzes/:id/impact).
 * Everything the delete dialog shows comes from THIS payload — no
 * client-derived counts (AC-04). reportCount / linkedAssignmentCount are
 * deliberately absent: nothing in the schema backs them, and omitting a count
 * is honest where fabricating a zero is not.
 */
export interface QuizImpact {
  canDelete: boolean;
  reason?: "published";
  status: QuizStatus;
  questionCount: number;
  submissionCount: number;
  /** Distinct learners with at least one submission. */
  learnerCount: number;
  shareLinkActive: boolean;
  updatedAt: ISODate;
  /** Version token to echo back via If-Match on the DELETE. */
  version: string;
}
export interface QuizQuestion {
  id: ID;
  quizId?: ID;
  type: QuizQuestionType;
  prompt: string;
  options?: string[];
  correctAnswer?: string;
  points: number;
  sortOrder?: number;
}
export interface QuizForTaking {
  quiz: { id: ID; title: string; subject?: string | null; description?: string | null };
  questions: { id: ID; type: QuizQuestionType; prompt: string; options?: string[]; points: number }[];
}
export interface QuizSubmissionResult {
  submissionId: ID;
  score: number;
  maxScore: number;
  pctCorrect: number;
  results: { questionId: ID; isCorrect: boolean; pointsEarned: number }[];
}
export interface QuizResultRow {
  id: ID;
  learnerId: ID;
  name: string;
  score: number;
  maxScore: number;
  pctCorrect: number;
  status: string;
  submittedAt?: ISODate | null;
}
/** One row of the learner's own quiz list (family-svc GET /api/family/learner/quizzes):
 *  published quizzes from the learner's linked/classroom teachers + THIS learner's
 *  submission status. Never carries an answer key. */
export interface LearnerQuizListItem {
  id: ID;
  title: string;
  subject?: string | null;
  description?: string | null;
  questionCount: number;
  submitted: boolean;
  score?: number | null;
  maxScore?: number | null;
  pctCorrect?: number | null;
  submittedAt?: ISODate | null;
}

// ---------- admin ----------
export interface Kpi { label: string; value: string; delta?: string; trend?: number[] }
export interface AdminUser { id: ID; name: string; email: string; role: Role; tenant: string; lastActive: ISODate; status: "active" | "invited" | "suspended" }
export interface DistrictRow { id: ID; name: string; schools: number; learners: number; plan: PlanId; status: "live" | "pilot" | "trial" }
export interface AdminTenant { id: ID; name: string; type: "District" | "School" | "Family"; learners: string; mrr: string; status: "live" | "pilot" | "trial" }
export interface AdminPilot { id: ID; name: string; seats: string; parents: string; therapists: string; learners: string; expires: string }
export interface AdminLearnerRow { id: ID; name: string; initials: string; avatarColor: string; tenant: string; level: number; mastery: string }
export interface AdminBillingRow { id: ID; name: string; plan: string; mrr: string; renewal: string }
export interface AdminBillingKpis { mrr: string; mrrDelta: string; arr: string; arrDelta: string; retention: string; retentionSub: string }
export interface AdminService { name: string; detail: string; status: string; tone: "ok" | "warn" | "down" }
export interface AdminTeamMember { id: ID; name: string; email: string; initials: string; avatarColor: string; role: string; status: "active" | "invited" | "suspended" }
export interface AdminRoleCard { id: string; name: string; count: string; perms: string; color: string }
export interface AdminFlag { id: string; name: string; desc: string; on: boolean }
export interface AdminSettings {
  adminMfaRequired: boolean;
  auditLogging: boolean;
  scheduledExports: boolean;
}
export interface AdminPlatformHealth {
  tenantCounts: { district: number; school: number; family: number; unknown: number };
  tenantsTotal: number;
  usersTotal: number;
  learnersTotal: number;
  lessonRunsTotal: number;
  lessonRunsCompleted: number;
  aiRequests24h: number;
  aiModelsActive24h: number;
  aiAvgLatencyMs24h: number;
  aiEstimatedCostUsd24h: number;
  degraded: boolean;
  issues: { source: string; error: string }[];
}

// ---------- engagement / gamification (engagement-svc) ----------
export interface EngagementBadge { id: ID; type: string; name: string; rarity: string; earnedAt?: ISODate }
export interface EngagementState {
  streakDays: number;
  xp: number;
  level: number;
  badges: EngagementBadge[];
  currency: { coins: number; gems: number };
}

// ---------- learner experience: homework / quests / shop / breaks / xp ----------
export interface HomeworkAssignment {
  id: ID;
  subject: string;
  status: string;
  problemCount: number;
  adaptedCount?: number;
  detectedSubject?: string | null;
  version?: number;
  artifactId?: string | null;
  homeworkMode?: string;
  createdAt: ISODate;
  confirmation?: HomeworkConfirmationState | null;
  solutionReveals?: Array<{
    sessionId: string;
    itemNumber: string;
    questionId: string;
    questionRevision: number;
    revealedAt: string | null;
    revealedBy: string;
    verification: string;
  }>;
}
export type HomeworkRecognitionStatus = "confirmed" | "unconfirmed" | "legacy_unrecorded";
export type HomeworkRecognitionReason = "never_confirmed" | "recognition_uncertain" | "corrected_since_confirmation";
export interface HomeworkRecognitionItem {
  itemNumber: string;
  questionIndex: number;
  questionId: string;
  questionRevision: number;
  revisedAt: string | null;
  status: HomeworkRecognitionStatus;
  basis: "explicit" | "typed_source" | "stage_intake" | null;
  reason: HomeworkRecognitionReason | null;
  confirmedBy: "learner" | "adult" | null;
  confirmedAt: string | null;
  coachingBlocked: boolean;
  question: { text: string; choices: string[]; visualSupports: string[] };
  needsConfirmation: boolean;
  confidence: number | null;
  confidenceSource: string | null;
  uncertainSpans: unknown[];
  uncertainSpansAvailable: false;
}
export interface HomeworkConfirmationState {
  contract: "homework-confirmation/1" | null;
  required: boolean;
  assignmentId: ID;
  assignmentVersion: number;
  source: { kind: "photo" | "typed"; artifactId: string | null };
  unconfirmedCount: number;
  items: HomeworkRecognitionItem[];
}
export interface HomeworkConfirmedItem {
  itemNumber: string;
  questionIndex: number;
  questionId: string;
  questionRevision: number;
  status: HomeworkRecognitionStatus;
  reason: HomeworkRecognitionReason | null;
  replayed?: boolean;
  confirmedBy?: "learner" | "adult" | null;
  confirmedAt?: string | null;
}
export interface HomeworkConfirmationRequest {
  learnerId: string;
  expectedVersion: number;
  artifactId?: string;
  all?: boolean;
  items?: Array<{ itemIndex?: number; itemNumber?: string | number }>;
}
export interface HomeworkConfirmationResponse {
  assignmentId: ID;
  assignmentVersion: number;
  artifactId: string | null;
  questionId?: string;
  questionRevision?: number;
  confirmed: HomeworkConfirmedItem[];
  confirmation: HomeworkConfirmationState;
}
/**
 * One problem stored on a tutor-svc homework assignment. Adapted problems come
 * from ai-svc /api/ai/homework/adapt ({ problem_number, original, adapted,
 * scaffolding, choices, … }); when adaptation fails tutor-svc stores the raw
 * OCR problems instead ({ number, problem_text, problem_type,
 * extracted_choices }) — the working surface must render either shape.
 */
export interface HomeworkProblem {
  problem_number?: number;
  number?: number;
  questionId?: string;
  questionRevision?: number;
  adapted?: string;
  original?: string;
  problem_text?: string;
  text?: string;
  scaffolding?: string;
  accommodation_notes?: string;
  visual_supports?: string[];
  diagram_description?: string;
  choices?: string[];
  extracted_choices?: string[];
  confidence?: number | null;
  needs_confirmation?: boolean;
  corrected?: boolean;
  parent_guide?: string;
}
export type HomeworkSolutionRevealItem = HomeworkSolutionRevealItemPayload;
export type HomeworkSolutionRevealBlock = HomeworkSolutionRevealBlockPayload;
export type HomeworkSolutionRevealReply = HomeworkSolutionRevealReplyPayload;
export type HomeworkSolutionRevealResponse = HomeworkSolutionRevealResponsePayload;
export type HomeworkStudioPhase = "model" | "guided" | "attempt";
export interface HomeworkQuestionDraft {
  answerText?: string;
  workNotes?: string;
  selectedChoice?: string | null;
  selectedChoiceIndex?: number | null;
  selectedIndex?: number | null;
  studioPhase?: HomeworkStudioPhase;
  representationNotes?: string;
  updatedAt?: string;
  clientRevision?: number;
}
export interface HomeworkSessionRuntimeState {
  currentProblemNumber?: string | number | null;
  drafts?: Record<string, HomeworkQuestionDraft>;
  studioPhases?: Record<string, HomeworkStudioPhase>;
  lastSavedRevision?: number;
  lastSavedAt?: string;
  lastClientEventId?: string;
}
export interface HomeworkWorkEnvelope {
  contractVersion: "learner-work/v1";
  disposition?: "response" | "skipped" | "capture_denied";
  responseMode?: "tap" | "type" | "pen" | "voice" | "aac" | "switch" | "partner" | "look" | "draw" | "ink";
  parts: Array<Record<string, unknown>>;
  stimulus?: Record<string, unknown> | null;
}
export interface HomeworkWorkRecord {
  workId: string;
  workRevision: number;
  itemNumber: string;
  attemptId: string;
  savedAt: string;
  questionId: string;
  questionRevision: number;
  current: boolean;
  rebindRequired: boolean;
  value: HomeworkWorkEnvelope;
  receipt: { status: "draft" | "conflict"; reasonCode: string | null; revision: number };
  steps: Array<{ stepId: string; kind: string; workRef: string }>;
  rebinds: unknown[];
}
export interface HomeworkWorkView {
  adapter: string;
  contract: "learner-work/v1";
  attemptId: string;
  items: Record<string, HomeworkWorkRecord>;
}
export interface HomeworkWorkSaveRequest {
  itemNumber: string | number;
  questionRevision: number;
  questionId?: string;
  baseRevision: number;
  value: HomeworkWorkEnvelope;
}
export interface HomeworkWorkSaveResponse {
  saved: boolean;
  replayed: boolean;
  workId: string;
  workRevision: number;
  savedAt: string;
  work: HomeworkWorkRecord;
  receipt: HomeworkWorkRecord["receipt"];
}
export interface HomeworkNormalizedQuestion {
  index: number;
  number: number;
  text: string;
  choices: string[];
  visualSupports: string[];
  confidence: number | null;
  needsConfirmation: boolean;
  corrected: boolean;
}
export interface HomeworkRecognizedQuestion {
  index: number;
  number: number;
  questionNumber: number;
  itemNumber?: string;
  questionId?: string;
  questionRevision?: number;
  text: string;
  promptText: string;
  choices: string[];
  visualSupports: string[];
  confidence: number | null;
  needsConfirmation: boolean;
  corrected: boolean;
  status?: HomeworkRecognitionStatus;
  reason?: HomeworkRecognitionReason | null;
  coachingBlocked?: boolean;
  uncertainSpansAvailable?: false;
  editedByLearner?: boolean;
}
export interface HomeworkRecognitionResponse {
  assignmentId: ID;
  version: number;
  currentVersion?: number;
  status?: string;
  pages?: unknown[];
  questions?: HomeworkProblem[];
  normalizedQuestions?: HomeworkNormalizedQuestion[];
  recognition?: { pages?: unknown[]; questions?: unknown[] };
  confirmation?: HomeworkConfirmationState | null;
  selectedProblem?: { questionIndex?: number; problemNumber?: number; text?: string } | null;
  subject: string;
  tutorSlug?: string | null;
  artifactId?: string | null;
  hasArtifactPreview?: boolean;
  provenance?: Record<string, unknown>;
}
export interface HomeworkArtifactPreview {
  assignmentId: ID;
  artifactId: string;
  mimeType: string;
  byteSize: number | null;
  contentBase64: string | null;
}
/** POST /api/tutors/homework/session/start → the guided homework working session. */
export interface HomeworkSessionStart {
  sessionId: ID;
  assignmentId: ID;
  assignmentVersion?: number;
  artifactId?: string | null;
  resumed?: boolean;
  tutorSku: string;
  subject: string;
  detectedSubject?: string | null;
  extractedProblems?: HomeworkProblem[];
  adaptedProblems: HomeworkProblem[];
  messages?: HomeworkChatMessage[];
  runtimeState?: HomeworkSessionRuntimeState;
  work?: HomeworkWorkView | null;
  solutionReveal?: HomeworkSolutionRevealBlock;
  exampleCards?: HomeworkExampleCardReleasePayload;
}
export interface HomeworkChatMessage {
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
  /** HW-06: tutor-svc replaced a policy-denied reply with its deterministic fallback. */
  integrityGated?: boolean;
  policyOutcome?: "pass" | "deny" | "unavailable" | "not_applicable";
  solutionReveal?: HomeworkSolutionRevealReply;
  /** 1-based question position this assistant reply answers in the workspace. */
  problemNumber?: number;
  questionNumber?: number;
  /** Studio phase active when the turn occurred. */
  studioPhase?: HomeworkStudioPhase;
  /** BX07: the server's answer-withholding check rewrote or blocked an answer request. */
  answerWithheld?: true;
  /** BX07: the help-ladder rung the server wrote this reply for. */
  rung?: HomeworkRung;
}
/** BX07 help-ladder rungs, the same closed set as `HomeworkHintStepSpec["kind"]`. */
export type HomeworkRung = "reread" | "prompt" | "scaffold" | "review_chat";
/**
 * The item number tutor-svc matches against the stored assignment
 * (`problem_number`, or `number` on raw-OCR rows); the 1-based position only
 * when the row carries neither.
 */
export function homeworkProblemNumber(p: HomeworkProblem | string | undefined, position: number): number {
  if (p && typeof p === "object") return p.problem_number ?? p.number ?? position;
  return position;
}
export interface QuestWorld { key: string; name: string; tutorKey: string; subject: string; description: string; chapters: number }
export interface QuestProgress { id: ID; learnerId: ID; questId: ID; status: "LOCKED" | "IN_PROGRESS" | "COMPLETED"; score?: number; completedAt?: ISODate }
export interface ShopItem { id: ID; name: string; category: string; coinPrice: number; gemPrice: number; levelRequired: number; isFree: boolean }
export interface BreakActivity { type: string; name: string; description: string; durationSeconds: number; trigger?: string }
export interface XpAwardResult { xpAwarded: number; totalXp: number; level: number; xpForNext?: number; coinsAwarded?: number; gemsAwarded?: number; newBadges: string[] }
export interface Challenge { id: ID; title: string; challengeType: string; subject?: string; status?: string; inviteCode?: string }
export interface LeaderboardEntry { learnerId: ID; name?: string; totalXp: number; rank?: number }

// ---------- notifications ----------
/**
 * Where an update points, decided by comms-svc
 * (services/comms-svc/src/lib/notification-destination.ts) and validated
 * there — the client never parses `link` and never infers a destination from
 * a title, a kind, or the first learner in the roster. `kind: "none"` carries
 * a reason and renders as an informational row.
 *
 * Possession of a notification authorizes nothing: the destination's own read
 * decides whether the parent may see it.
 */
export interface NotificationDestination {
  v: 1;
  kind: "thread" | "recommendation" | "session" | "iep" | "report" | "billing" | "team" | "learner" | "assessment_request" | "none";
  path: string | null;
  learnerId: ID | null;
  resourceId: string | null;
  reason?: "no_link" | "unresolved" | "foreign" | "learner_mismatch";
}
export interface Notification {
  id: ID; kind: "message" | "report" | "session" | "system" | "recommendation";
  text: string; at: ISODate; read: boolean;
  destination: NotificationDestination;
  /** The row's learner, verbatim from storage (null for account-level updates). */
  learnerId: ID | null;
  category: string | null;
  template: string | null;
  /**
   * Localizable parameters for rows whose `template` the client recognizes
   * (docs/onboarding/part-b-frontend-requests.md item 1 — grade_rollover:
   * learnerName, fromGrade, toGrade, schoolYear). `text` stays the server's
   * English fallback.
   */
  params: Record<string, string> | null;
}

// ---------- live feed (net-new; poll→SSE) ----------
export interface ActivityEvent {
  id: ID; learnerId: ID;
  kind: "lesson" | "mastery" | "message" | "streak" | "iep" | "tutor";
  text: string; occurredAt: ISODate;
}

// ============================================================================
// Living IEP — enterprise surface (IEPLifecycle.dc.html). ADDITIVE / NEW CONTRACT.
// Flag for the backend team: powers Phase A "Living IEP service" + dynamic-update
// engine (see enterprise CAPABILITY-ROADMAP.md). Nothing above this line changed.
// ============================================================================
export type IEPGoalStatusKind = "on_track" | "monitor" | "off_track";
export type IEPPlaafpIcon = "reading" | "math" | "speech" | "social";

export interface IEPPlaafpArea {
  id: ID; area: string; icon: IEPPlaafpIcon; text: string; evidence: string[];
}
export interface IEPGoalDetail {
  id: ID; domain: string; standard: string; status: string; statusKind: IEPGoalStatusKind;
  text: string; pct: number; baseline: string; target: string; measure: string;
  probes: string; objectives: number;
}
export interface GoalBankItem { id: ID; domain: string; standard: string; text: string }
export interface IEPAccommodation { id: ID; name: string; detail: string; enabled: boolean }
export interface IEPServiceLine {
  id: ID; name: string; freq: string; setting: string; provider: string; deliveredPct: number;
}
export interface IEPMeeting {
  id: ID; mon: string; day: string; title: string; detail: string;
  tag: string; tagKind: "upcoming" | "complete" | "archived";
}
export interface IEPSigner {
  id: ID; name: string; role: string; initials: string; avatarColor: string;
  signed: boolean; date?: string; personId?: string;
}
/** AIVO dynamic-update proposal requiring N-of-M team agreement before it applies. */
export interface IEPProposal {
  id: ID; title: string; rationale: string; appliesTo: string;
  agreed: number; needed: number; status: "open" | "agreed" | "discussing";
}
export interface LivingIEP {
  learnerId: ID; learnerName: string; initials: string; avatarColor: string;
  grade: string; caseManager: string; schoolYear: string; status: string;
  reviewInDays: number; nextReview: string;
  eligibility: { primary: string; secondary: string; reevalDue: string };
  completeness: { pct: number; complete: number; total: number };
  lastAutoUpdate: { at: string; source: string };
  proposal?: IEPProposal;
  plaafp: IEPPlaafpArea[];
  goals: IEPGoalDetail[];
  accommodations: IEPAccommodation[];
  modifications: string[];
  serviceSummary: { minutesPerWeek: number; deliveredPct: number; providers: number; medicaid: string };
  services: IEPServiceLine[];
  meetings: IEPMeeting[];
  signers: IEPSigner[];
  signLangs: string;
}
/**
 * IEP Ingestion (S1) — import an existing IEP document, review every extracted item, then promote
 * the accepted set into a DRAFT IEP. Backs IepIngestion.dc.html (upload → extracting → review → done).
 */
export interface IepIngestionItem {
  id: ID;
  kind: "goal" | "service" | "accommodation" | "present_level";
  type: string; // display label (Goal | Service | Accommodation | Present level)
  text: string;
  confidence: "high" | "medium" | "low";
  smart?: { specific: boolean; measurable: boolean; achievable: boolean; relevant: boolean; timeBound: boolean };
  flag: string; // SMART/extraction warning surfaced for review ("" = none)
  decision: "pending" | "accepted" | "amended" | "rejected";
  sourceStart: number;
  sourceEnd: number;
}
export interface IepIngestion {
  /** Opaque digest of the reviewed decisions and claim text. */
  reviewToken?: string;
  id: ID;
  learnerId: ID;
  learnerName: string;
  fileName: string;
  status: "review" | "done" | "failed";
  sourceText: string;
  items: IepIngestionItem[];
  counts: { accepted: number; pending: number; rejected: number };
  draftProfileId?: ID;
}

/** Immutable audit-log entry — every child-record read/write is recorded (Phase E). */
export interface AuditEntry { action: string; subjectId: ID; resource: string; at?: ISODate }

// ============================================================================
// Standards & progress monitoring — enterprise surface (StandardsProgress.dc.html).
// ADDITIVE / NEW CONTRACT. Phase A (CBM progress monitoring) + Phase C (standards
// graph) + AI decision trace (Phase E transparency). Nothing above this changed.
// ============================================================================
export interface CbmProbe { id: ID; date: string; task: string; score: number }
export interface CbmMethod {
  instrument: string; cadence: string; decisionRule: string; reliability: string; normSource: string;
}
export interface ProgressMonitoring {
  trendSlope: string; trendNote: string;
  probesCollected: number; cadence: string;
  decisionRule: string; decisionRuleNote: string;
  projection: string; projectionNote: string;
  chartTitle: string;
  scores: number[]; baseline: number; goal: number; weeks: string[];
  probes: CbmProbe[];
  method: CbmMethod;
}
export interface StandardAlignmentRow { id: ID; code: string; desc: string; lessons: number; pct: number; iep: boolean }
export type TraceStageKind = "signal" | "profile" | "rule" | "action";
export interface DecisionTraceStep { id: ID; stage: string; title: string; detail: string; kind: TraceStageKind }
export interface DecisionTrace { time: string; decision: string; steps: DecisionTraceStep[] }
export interface LearnerProgress {
  learnerId: ID; learnerName: string;
  monitoring: ProgressMonitoring;
  framework: string; grade: string; subject: string; frameworks: string;
  standards: StandardAlignmentRow[];
  trace: DecisionTrace;
}

/** Shared KPI tile for the enterprise admin surfaces. */
export interface EnterpriseKpi { label: string; value: string; note: string; color: string; noteUp?: boolean }

// ============================================================================
// Integrations & data — enterprise surface (Integrations.dc.html). ADDITIVE.
// Phase B (rostering/SSO/LTI write-back) + Phase D (analytics & egress).
// ============================================================================
export interface RosterConnection {
  id: ID; name: string; mark: string; brand: string; detail: string;
  connected: boolean; records?: string; lastSync?: string;
  /** B02: authorized (OAuth done, discovery next) is a usable next-step
   *  state, distinct from connected AND from disconnected. */
  phase?: "connected" | "authorized" | "disconnected";
  /** Connector id (e.g. "google_classroom") — keys the Classroom Sync provider catalog. */
  provider?: string;
  /** Canonical integration-svc connection uuid — the id every /api/classroom-sync/connections/* route takes. */
  remoteConnectionId?: string | null;
  /** D20 N6/N7: whether platform OAuth credentials are configured for this provider. */
  configured?: boolean;
  /** D20 N7: canonical integration-svc status (active, authorized, syncing, error, needs_reauth, not_configured). */
  remoteStatus?: string;
  /** D20 N7: human-readable error reason from the last failed sync or watchdog error. */
  lastSyncError?: string | null;
  /** D20 N7: true when the provider grant has expired or been revoked and requires Reconnect. */
  needsReauth?: boolean;
}
export interface WritebackConnector {
  id: ID; name: string; icon: string; iconBg: string; detail: string;
  status: string; statusKind: "active" | "available";
}
export interface SubgroupOutcome { id: ID; name: string; growth: string; n: number; pct: number }
export interface DataExport { id: ID; name: string; detail: string; cta: string; icon: string }
export interface IntegrationsData {
  district: string;
  rostering: RosterConnection[];
  writeback: WritebackConnector[];
  specs: string[];
  analytics: { kpis: EnterpriseKpi[]; subgroups: SubgroupOutcome[]; exports: DataExport[] };
}

// ============================================================================
// Trust, safety & accessibility — enterprise surface (TrustSafety.dc.html). ADDITIVE.
// Phase E (guardrails, escalation, transparency, audit, compliance) + Phase F (a11y).
// ============================================================================
export interface Guardrail { id: ID; name: string; detail: string; icon: string; iconBg: string; enabled: boolean }
/** A functioning-level UI tier (L1–L5) in the accessibility engine. */
export interface EngineLevel { tier: string; name: string; desc: string; color: string; active: boolean }
export interface AccessMethod { id: ID; name: string; detail: string; icon: string; status: "on" | "available" }
export interface AuditRow { id: ID; time: string; actor: string; action: string; subject: string; result: "OK" | "Blocked" }
export interface ComplianceCert {
  id: ID; name: string; detail: string; status: string; statusKind: "certified" | "onfile";
  icon: string; iconBg: string; iconColor: string;
}
/** A09 delivery lifecycle as the operator may see it (`safety_notifications.status`,
 *  with the legacy `sent` folded into `queued` — never upgraded to a claim). */
/**
 * `safety_notifications.status` as the operator sees it (C09 vocabulary,
 * services/safety/status.ts). `claimed` = a worker holds the lease and is
 * talking to the provider; `suppressed` = cancelled before send because the
 * adult lost current authority (`suppressedReason` carries the reason code).
 * The legacy `sent` value is folded into `queued` (no provider receipt).
 * "overdue" is never a status: it is derived per row (`overdue`).
 */
export type SafetyDeliveryStatus = "queued" | "claimed" | "accepted" | "delivered" | "failed" | "suppressed" | "acknowledged";
/**
 * One per-recipient delivery INTENT (a `safety_notifications` row), the only
 * evidence the operator view is allowed to treat as "an adult was reached"
 * (D03 §3). The message CONTENT — subject, body, reason — never crosses this
 * wire; only who (the responsible adult's display name and role — D01 §4),
 * over what channel, and how far the attempt actually got.
 */
export interface SafetyDelivery {
  recipientRole: "guardian" | "counselor";
  /** people.name of the responsible adult in this tenant; "" when the person row is gone. */
  recipientName: string;
  channel: string;
  status: SafetyDeliveryStatus;
  attempts: number;
  /** Short provider/channel diagnostic. Never learner text. */
  lastError: string;
  /** safety_notifications.next_attempt_at — when a queued retry is due; null when due now or not scheduled. */
  nextAttemptAt: string | null;
  /** services/safety/authority.ts reason code on a `suppressed` row; "" otherwise. */
  suppressedReason: string;
  /** A `queued` row the drainer HELD before sending because the recipient's
   *  authority could not be decided right now (services/safety/delivery.ts
   *  deferClaimedRow: budget uncharged, backoff scheduled): the authority
   *  reason code (today `canonical_unavailable`). "" on every other row,
   *  including a queued row waiting on an ordinary retry. */
  deferredReason: string;
  /** Why a `queued` row is HELD — the drainer touched it and put it back
   *  without charging an attempt, so it is neither "waiting for a sender"
   *  nor a retry of a failed attempt. `""` when not held. Otherwise the
   *  authority reason code (same value as `deferredReason`), `"no_channel"`
   *  (no delivery channel configured — services/safety/delivery.ts
   *  finalizeNonAccepted), `"requeued"` (released by the intra-pass loop
   *  guard — releaseReclaimedRow), or `"unknown"` (bounced with a
   *  diagnostic the wire does not recognise; `lastError` carries it). */
  holdReason: string;
  escalationDueAt: string | null;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  /** Decided on the SERVER clock: `escalation_due_at` passed with no
   *  acknowledgement. A skewed browser must never be able to hide it. */
  overdue: boolean;
  /** Decided on the SERVER clock: a `claimed` row whose `lease_expires_at` has
   *  passed — or carries no lease deadline at all — is the drainer's own
   *  definition of an abandoned send (claimAbandonedSafetyNotification): the
   *  recovery pass will take the row over. Always false on any other status. */
  leaseExpired: boolean;
}
/**
 * What the database can PROVE about one review's notification attempts — three
 * different facts that must not be collapsed into "no rows = nobody assigned":
 *  - `recorded`     at least one delivery intent is linked to this review;
 *  - `noRecipients` the notifier RAN for this review id and audited that the
 *                   learner has no assigned responsible adult;
 *  - `unknown`      nothing is linked to this review — intents may exist and be
 *                   unlinked, so no claim about assignment can be made.
 */
export type SafetyDeliveryEvidence = "recorded" | "noRecipients" | "unknown";
/** Operator backlog across the tenant's delivery intents (safety/delivery.ts `SafetyBacklog`). */
export interface SafetyBacklog {
  queued: number;
  /** Lease held — in flight, not yet accepted (D01 §4: counted as itself, not as queued). */
  claimed: number;
  accepted: number; delivered: number; failed: number;
  /** Cancelled before send after authority loss (D01 §4: counted as itself, not as failed). */
  suppressed: number;
  acknowledged: number;
  /** Unacknowledged past their escalation deadline. */
  overdue: number;
}
/** D14 / CC17 / AG19: optional retention metadata supplied on adult safeguarding records. */
export interface SafetyReviewRetentionWire {
  alertId?: string | null;
  jurisdiction?: string | null;
  serviceContext?: "school" | "family" | null;
  servedUnderIdea?: boolean | null;
  learnerAge?: number | null;
  safetyCategory?: "suicide" | "self_harm" | "abuse_disclosure" | "distress" | null;
  retentionRuleId?: string | null;
  retainUntil?: string | null;
  deleteDueAt?: string | null;
  /** 0510: abuse-disclosure decision target date (never auto-destroyed). */
  decisionDueAt?: string | null;
  /** 0510: true when decisionDueAt has passed without a fresh keep/destroy decision. */
  overdue?: boolean | null;
  /** 0510: review date from the latest recorded keep decision, if any. */
  lastKeepReviewAt?: string | null;
}
/** A human-in-the-loop safety review (flagged content → clear / escalate). */
export interface SafetyReview {
  id: ID; learner: string; severity: "crisis" | "escalation"; reason: string;
  /** Derived from `deliveries` ALONE — a delivered/acknowledged row for that
   *  role — never from the stored `guardrail_reviews.notified_*` flags. */
  notifiedGuardian: boolean; notifiedCounselor: boolean; time: string;
  deliveries: SafetyDelivery[];
  /** How much of this case's notification story the database can actually back. */
  deliveryEvidence: SafetyDeliveryEvidence;
  /** At least one intent is unacknowledged past its escalation deadline. */
  overdue: boolean;
  /** D14 / AG19: retention law metadata for this safety record (when supplied by server). */
  retention?: SafetyReviewRetentionWire;
}
export interface TrustSafetyData {
  ai: { kpis: EnterpriseKpi[]; guardrails: Guardrail[] };
  a11y: { levels: EngineLevel[]; access: AccessMethod[] };
  audit: AuditRow[];
  certs: ComplianceCert[];
  reviewQueue: SafetyReview[];
  safetyDelivery: SafetyBacklog;
}

// ============================================================================
// Content Studio — enterprise surface (ContentStudio.dc.html). ADDITIVE.
// Phase C (content CMS + authoring, standards graph, QTI 3.0 items, review/publish).
// ============================================================================
export type ContentStatusKind = "published" | "review" | "draft";
export interface ContentLesson {
  id: ID; title: string; tutor: string; tutorColor: string; subject: string;
  standard: string; level: string; status: string; statusKind: ContentStatusKind;
}
export type StepKind = "warmup" | "teach" | "practice" | "check";
export interface ActivityStep { id: ID; n: number; type: string; kind: StepKind; text: string }
export interface ContentStandardTag { label: string; kind: "standard" | "iep" }
export interface ReviewCheck { label: string; ok: boolean }
export interface ReviewItem {
  id: ID; title: string; tutor: string; tutorColor: string; standard: string;
  author: string; when: string; checks: ReviewCheck[];
}
export interface ContentEditor {
  title: string; objective: string; steps: ActivityStep[];
  tutorName: string; tutorEmoji: string; tutorSubject: string; surface: string;
  standards: ContentStandardTag[]; activeLevels: number[];
}
export interface ContentStudioData {
  kpis: EnterpriseKpi[];
  lessons: ContentLesson[];
  editor: ContentEditor;
  reviewQueue: ReviewItem[];
}

// ============================================================================
// AIVO Pad waitlist + refundable deposits (design_handoff_aivo_pad). ADDITIVE.
// Public pre-sale records keyed by email (never by tenant/learner); admin and
// billing surfaces receive masked emails only.
// ============================================================================
export interface PadWaitlistSubmission {
  productId: "aivo-pad";
  firstName: string;
  lastName: string;
  email: string;
  country: string;
  relationship: "parent" | "educator" | "school-admin" | "therapist" | "organization" | "other";
  organization: string;
  preferredColor: string;
  estimatedQuantity: string;
  intendedUse: string;
  comments: string;
  marketingConsent: boolean;
  marketingSource: string;
  plan: "free" | "deposit";
  /** Honeypot — rendered off-screen; humans never fill it. */
  website?: string;
  source: {
    pageUrl: string; referrer: string; utmSource: string; utmMedium: string;
    utmCampaign: string; utmContent: string; utmTerm: string;
  };
  timestamp: string;
  locale: string;
}
/**
 * B07 — FERPA record export (POST /api/learners/:id/data-rights {action:"export"}).
 * A success always carries this bundle; an unreadable or missing learner is a
 * 404 NOT_FOUND error, never `data: null`. Rows are passed through as stored.
 */
export interface LearnerRecordExport {
  learner: { id: ID } & Record<string, unknown>;
  iep: { profile: Record<string, unknown>; goals: Record<string, unknown>[]; plaafp: Record<string, unknown>[]; services: Record<string, unknown>[] } | null;
  progress: { series: Record<string, unknown>[]; probes: Record<string, unknown>[]; alignments: Record<string, unknown>[] };
  brain: { state: Record<string, unknown>[]; traces: Record<string, unknown>[]; profile: Record<string, unknown>[]; interactions: Record<string, unknown>[]; adapters: Record<string, unknown>[] };
  learn: { efPlans: Record<string, unknown>[]; slpTrials: Record<string, unknown>[]; selCheckins: Record<string, unknown>[]; surfaces: Record<string, unknown>[]; goalProgress: Record<string, unknown>[] };
  transition: { plans: Record<string, unknown>[]; activities: Record<string, unknown>[]; exitOutcomes: Record<string, unknown>[] };
  consent: { ledger: unknown };
  generatedAt: string;
}
export interface PadDepositReceipt {
  reservationId: ID;
  /** Human-facing receipt id ("RSV-…"). */
  code: string;
  amountCents: number;
  currency: string;
  gateway: string;
  status: "held" | "pending" | "failed";
  redirectUrl?: string;
  sandbox: boolean;
}
export interface PadDeposit {
  id: ID;
  code: string;
  maskedEmail: string;
  color: string;
  colorName: string;
  amountCents: number;
  currency: string;
  gateway: string;
  /**
   * Raw persisted reservation status (created | held | canceled |
   * refund_pending | refunded). Render `state`, not this.
   */
  status: string;
  /**
   * Canonical deposit state (@aivo/admin-contracts/pad-deposit). `refunded`
   * only when the provider confirmed the refund; uncertainty stays visible as
   * refund_pending / refund_reconciling / refund_unverified / unknown.
   */
  state: PadDepositState;
  /** Whether a refund request is currently accepted for this deposit. */
  refundable: boolean;
  /** The deposit's refund operation, when one exists. */
  refund: PadRefundReceipt | null;
  createdAt: string;
}
