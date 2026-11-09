/**
 * Living IEP lifecycle (ADR 0010) — the canonical automated-IEP state machine.
 *
 * These tables carry the full production lifecycle around the existing Living IEP
 * document tables (schema/iep.ts):
 *
 *   evidence_collecting → ready_for_generation → generating → draft → team_review
 *   → (changes_requested ⇄) → approval_pending → signature_pending → approved
 *   → active → (amendment_proposed → amendment_review →) active → superseded/archived
 *
 * Design invariants (mission + ADR 0007/0009):
 *  - `iep_profiles.lifecycle_state` is canonical; the legacy `status` column is a
 *    derived coarse projection (draft|active|archived) via `statusForLifecycle` —
 *    never written independently.
 *  - Versions are IMMUTABLE — `iep_versions.content` is the full document at that
 *    version; edits create new versions; the AI's v0 is preserved untouched forever.
 *  - Generation is idempotent — `iep_generations.idempotency_key` =
 *    sha256(profile + evidence-set version + snapshot hash + prompt version) is UNIQUE;
 *    a replayed IEP_EVIDENCE_READY event can never create a second draft.
 *  - Signatures bind to a version hash (schema/iep.ts iep_signatures.version_hash);
 *    a signature for an older version never satisfies a newer one.
 *  - Recommendations are proposals — nothing here mutates an active IEP; the apply
 *    saga (iep_apply_sagas) creates a new version + updates the learning profile
 *    atomically through the notification/event outbox.
 */
import { pgTable, text, timestamp, integer, real, boolean, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

/* ═══════════════════════════ Phase 2 — lifecycle transitions ═══════════════════════════ */

/**
 * Append-only record of every lifecycle transition. One row per accepted transition;
 * invalid transitions are rejected by services/iep/lifecycle.ts and never land here.
 */
export const iepLifecycleTransitions = pgTable(
  "iep_lifecycle_transitions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    profileId: text("profile_id").notNull(),
    versionId: text("version_id").notNull().default(""), // iep_versions.id when version-scoped
    fromState: text("from_state").notNull(),
    toState: text("to_state").notNull(),
    /** Human actor id, or a system principal like "system:orchestrator". */
    actorId: text("actor_id").notNull(),
    actorRole: text("actor_role").notNull().default("system"),
    reason: text("reason").notNull().default(""),
    evidenceSnapshotId: text("evidence_snapshot_id").notNull().default(""),
    correlationId: text("correlation_id").notNull().default(""),
    causationId: text("causation_id").notNull().default(""),
    sourceEvent: text("source_event").notNull().default(""), // event type/id that caused this
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index("iep_lc_transition_profile_idx").on(t.profileId),
    index("iep_lc_transition_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* ═══════════════════════════ Phase 3 — assessment readiness ═══════════════════════════ */

/**
 * Tenant-configurable readiness policy: which evidence is required before AI
 * generation may start. `rules` is an array of
 *   { evidenceType, requirement: "always"|"if_assigned"|"optional",
 *     staleAfterDays?, responsibleRole? }
 * "if_assigned" requirements only block when the learner has an active assignment
 * of the responsible role (e.g. therapist_assessment blocks only when a therapist
 * is on the care team). A code-level default policy applies when no row is active.
 */
export const iepReadinessPolicies = pgTable(
  "iep_readiness_policies",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull().default("Default readiness policy"),
    policyVersion: integer("policy_version").notNull().default(1),
    rules: jsonb("rules").notNull().default([]),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("iep_readiness_policy_tenant_idx").on(t.tenantId)],
);

/**
 * One row per (learner, evidence type) in the current evidence-collection cycle —
 * the readiness checklist. Recomputed idempotently by the readiness evaluator on
 * every qualifying trigger (assessment completed/revised, team change, waiver,
 * ingestion, baseline completed/invalidated). Waivers and staleness are explicit
 * states, never silent skips.
 */
export const iepEvidenceRequirements = pgTable(
  "iep_evidence_requirements",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    profileId: text("profile_id").notNull().default(""), // workflow profile once one exists
    evidenceType: text("evidence_type").notNull(), // learner_baseline | parent_assessment | ...
    required: boolean("required").notNull().default(true),
    responsibleRole: text("responsible_role").notNull().default(""),
    responsiblePersonId: text("responsible_person_id").notNull().default(""),
    /** pending | in_progress | complete | stale | waived | not_applicable */
    status: text("status").notNull().default("pending"),
    /** Where the satisfying evidence came from (assessment id, baseline id, ingestion id …). */
    sourceKind: text("source_kind").notNull().default(""),
    sourceId: text("source_id").notNull().default(""),
    submittedVersion: integer("submitted_version"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    waived: boolean("waived").notNull().default(false),
    waiverReason: text("waiver_reason").notNull().default(""),
    waivedBy: text("waived_by").notNull().default(""),
    waivedAt: timestamp("waived_at", { withTimezone: true }),
    updatedAt: updatedAt(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("iep_evidence_req_unique").on(t.tenantId, t.learnerId, t.evidenceType),
    index("iep_evidence_req_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* ═══════════════════════════ Phase 4 — immutable evidence snapshots ═══════════════════════════ */

/**
 * Immutable snapshot of exactly what the AI (and the team) saw. `payload` is the
 * full normalized evidence set; `content_hash` = sha256(normalized payload) and is
 * part of the generation idempotency key. Never updated after insert.
 */
export const iepEvidenceSnapshots = pgTable(
  "iep_evidence_snapshots",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    profileId: text("profile_id").notNull().default(""),
    /** Monotonic per-learner evidence-set version (bumped each time readiness completes). */
    evidenceSetVersion: integer("evidence_set_version").notNull().default(1),
    contentHash: text("content_hash").notNull(),
    policyId: text("policy_id").notNull().default(""),
    policyVersion: integer("policy_version").notNull().default(1),
    promptVersion: text("prompt_version").notNull().default(""),
    modelConfig: jsonb("model_config").notNull().default({}),
    /** Normalized evidence payload: sources, role inputs, baseline, domain scores, profile + IEP versions, provenance. */
    payload: jsonb("payload").notNull().default({}),
    /** Evidence declared missing / waived / stale at snapshot time. */
    missingEvidence: jsonb("missing_evidence").notNull().default([]),
    /** Conflicting evidence retained as ranges (never averaged). */
    conflicts: jsonb("conflicts").notNull().default([]),
    learningProfileVersion: integer("learning_profile_version"),
    existingIepVersionId: text("existing_iep_version_id").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    index("iep_snapshot_learner_idx").on(t.tenantId, t.learnerId),
    uniqueIndex("iep_snapshot_set_unique").on(t.tenantId, t.learnerId, t.evidenceSetVersion),
  ],
);

/* ═══════════════════════════ versions — immutable document history ═══════════════════════════ */

/**
 * Immutable IEP document versions. v0 = the raw AI draft (never edited); each human
 * or team change appends a new version with `parent_version_id` lineage. `content`
 * is the FULL document (plaafp, goals, accommodations, services, monitoring,
 * transition, behavior supports, assistive tech) so history survives edits to the
 * live child tables. `version_hash` = sha256(normalized content) — signatures bind
 * to it.
 */
export const iepVersions = pgTable(
  "iep_versions",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    learnerId: text("learner_id").notNull(),
    versionNumber: integer("version_number").notNull(),
    versionHash: text("version_hash").notNull(),
    /** ai_draft | human_edit | team_decision | amendment | ingestion */
    source: text("source").notNull().default("human_edit"),
    /** draft | approved | active | superseded | archived | void */
    status: text("status").notNull().default("draft"),
    evidenceSnapshotId: text("evidence_snapshot_id").notNull().default(""),
    parentVersionId: text("parent_version_id").notNull().default(""),
    content: jsonb("content").notNull().default({}),
    changeSummary: text("change_summary").notNull().default(""),
    /** AI authorship metadata, kept separate from human edits: model, promptVersion, confidence, risks, conflicts, questions. */
    aiMeta: jsonb("ai_meta").notNull().default({}),
    /** ai | human | team | system */
    createdByKind: text("created_by_kind").notNull().default("human"),
    createdBy: text("created_by").notNull().default(""),
    activatedAt: timestamp("activated_at", { withTimezone: true }),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    /** Self-contained signed HTML artifact rendered at activation (downloadable record). */
    signedArtifact: text("signed_artifact").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("iep_version_number_unique").on(t.profileId, t.versionNumber),
    index("iep_version_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* ═══════════════════════════ Phase 5/6 — AI generation ═══════════════════════════ */

/**
 * Generation attempts (queued by the orchestrator on IEP_EVIDENCE_READY).
 * `idempotency_key` is UNIQUE — the same evidence-set can never generate twice.
 * Failure keeps all inputs intact and carries a human-facing correlation ref
 * (GEN-XXXX-XX) + bounded retry state before dead-lettering to the assistance queue.
 */
export const iepGenerations = pgTable(
  "iep_generations",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    profileId: text("profile_id").notNull().default(""),
    evidenceSnapshotId: text("evidence_snapshot_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    /** queued | running | succeeded | failed | dead_letter */
    status: text("status").notNull().default("queued"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    model: text("model").notNull().default(""),
    promptVersion: text("prompt_version").notNull().default(""),
    tokensIn: integer("tokens_in").notNull().default(0),
    tokensOut: integer("tokens_out").notNull().default(0),
    latencyMs: integer("latency_ms").notNull().default(0),
    /** Responsible-AI evaluation result recorded per attempt. */
    safety: jsonb("safety").notNull().default({}),
    qualityGate: jsonb("quality_gate").notNull().default({}),
    error: text("error").notNull().default(""),
    correlationRef: text("correlation_ref").notNull().default(""),
    resultVersionId: text("result_version_id").notNull().default(""),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("iep_generation_idem_unique").on(t.idempotencyKey),
    index("iep_generation_learner_idx").on(t.tenantId, t.learnerId),
    index("iep_generation_status_idx").on(t.status),
  ],
);

/* ═══════════════════════════ Phase 7 — team, review, approval ═══════════════════════════ */

/**
 * The learner's IEP team roster with explicit, per-member authority. Membership is
 * derived from ACTIVE relationships (guardianship, accepted teacher links, service
 * caseloads) + the approval policy — never from role name alone. Authority flags
 * are what the server enforces; advisory members (caregivers by default) get all
 * flags false.
 */
export const iepTeamMembers = pgTable(
  "iep_team_members",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    learnerId: text("learner_id").notNull(),
    personId: text("person_id").notNull(),
    /** case_manager | teacher | therapist | specialist | parent | caregiver | school_admin | lea_rep */
    role: text("role").notNull(),
    canReview: boolean("can_review").notNull().default(false),
    canApprove: boolean("can_approve").notNull().default(false),
    canConsent: boolean("can_consent").notNull().default(false), // parent-only by policy
    signatureRequired: boolean("signature_required").notNull().default(false),
    advisory: boolean("advisory").notNull().default(false),
    assignedSections: text("assigned_sections").array().notNull().default([]),
    /** Whether the underlying relationship is still active (revocation clears it). */
    active: boolean("active").notNull().default(true),
    source: text("source").notNull().default("policy"), // policy | manual
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("iep_team_member_unique").on(t.profileId, t.personId),
    index("iep_team_profile_idx").on(t.profileId),
  ],
);

/**
 * Threaded, section-scoped review discussion: comments, suggested edits (typed
 * patch attached), clarification requests, and formal change requests. Change
 * requests are BLOCKING until resolved — activation is gated on zero open blockers.
 */
export const iepComments = pgTable(
  "iep_comments",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    versionId: text("version_id").notNull().default(""),
    learnerId: text("learner_id").notNull(),
    sectionKey: text("section_key").notNull(), // plaafp | goals | accommodations | services | ...
    itemRef: text("item_ref").notNull().default(""), // goalId / accommodationId / plaafpId …
    authorId: text("author_id").notNull(),
    authorRole: text("author_role").notNull().default(""),
    /** comment | suggest_edit | request_clarification | change_request */
    kind: text("kind").notNull().default("comment"),
    body: text("body").notNull(),
    /** For suggest_edit: the typed patch ops (services/iep/patches.ts contract). */
    suggestedPatch: jsonb("suggested_patch").notNull().default({}),
    /** open | resolved | accepted | rejected | withdrawn */
    status: text("status").notNull().default("open"),
    blocking: boolean("blocking").notNull().default(false),
    parentId: text("parent_id").notNull().default(""),
    resolvedBy: text("resolved_by").notNull().default(""),
    resolutionNote: text("resolution_note").notNull().default(""),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("iep_comment_profile_idx").on(t.profileId),
    index("iep_comment_version_idx").on(t.versionId),
    index("iep_comment_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/** Per-reviewer, per-section "mark reviewed" state, scoped to a version. */
export const iepReviewMarks = pgTable(
  "iep_review_marks",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    versionId: text("version_id").notNull(),
    sectionKey: text("section_key").notNull(),
    reviewerId: text("reviewer_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("iep_review_mark_unique").on(t.versionId, t.sectionKey, t.reviewerId),
    index("iep_review_mark_profile_idx").on(t.profileId),
  ],
);

/**
 * Tenant/district-configurable approval policy. `config`:
 *   { requiredReviewRoles[], requiredApprovalRoles[], quorum, unanimous,
 *     advisoryRoles[], parentConsentRequired, requiredSignatureRoles[],
 *     prohibitSelfApproval, conflictResolverRoles[],
 *     changeClasses: { material: {requiresAmendment, requiresMeeting, requiresConsent,
 *                                 requiresSignature, requiresPwn}, minor: {...} } }
 * A code-level default applies when no row is active for the tenant.
 */
export const iepApprovalPolicies = pgTable(
  "iep_approval_policies",
  {
    id: pk(),
    tenantId: tenantCol(),
    name: text("name").notNull().default("Default approval policy"),
    policyVersion: integer("policy_version").notNull().default(1),
    config: jsonb("config").notNull().default({}),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("iep_approval_policy_tenant_idx").on(t.tenantId)],
);

/**
 * Append-only review/approval/consent decisions bound to an exact version.
 * The server computes the approval state from these + the policy — client-supplied
 * counts are never trusted. The latest decision per (version, person, authority) wins.
 */
export const iepDecisions = pgTable(
  "iep_decisions",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    versionId: text("version_id").notNull(),
    learnerId: text("learner_id").notNull(),
    personId: text("person_id").notNull(),
    personRole: text("person_role").notNull().default(""),
    /** review | approval | consent | acknowledgement */
    authority: text("authority").notNull(),
    /** reviewed | approved | declined | abstained | consented | consent_declined | acknowledged | changes_requested */
    decision: text("decision").notNull(),
    reason: text("reason").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    index("iep_decision_version_idx").on(t.versionId),
    index("iep_decision_profile_idx").on(t.profileId),
  ],
);

/* ═══════════════════════════ Phase 9/10 — recommendations + typed patches ═══════════════════════════ */

/**
 * Main Brain recommendations — evidence-backed PROPOSALS only. Nothing here can
 * mutate an active IEP; approval routes through the policy engine and the apply
 * saga, which creates a new immutable version. `idempotency_key` is UNIQUE so a
 * replayed signal can never duplicate a recommendation.
 */
export const iepRecommendations = pgTable(
  "iep_recommendations",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    profileId: text("profile_id").notNull(),
    /** The active version the recommendation was computed against (staleness guard). */
    baseVersionId: text("base_version_id").notNull().default(""),
    /** goal_target | goal_new | goal_revise | goal_retire | plaafp_revision | accommodation_change |
     *  modification_change | service_review | progress_monitoring | assistive_tech | behavior_support |
     *  profile_adjustment | tutor_scaffolding | reevaluation | meeting_request */
    type: text("type").notNull(),
    /** low | medium | high | urgent */
    urgency: text("urgency").notNull().default("medium"),
    /** minor | material — drives the required approval chain per policy change class. */
    materiality: text("materiality").notNull().default("minor"),
    title: text("title").notNull(),
    rationale: text("rationale").notNull(),
    /** Worded evidence-sufficiency statement (never a bare score). */
    sufficiencyText: text("sufficiency_text").notNull().default(""),
    /** 0..1 internal confidence (UI renders worded sufficiency, not this number). */
    confidence: real("confidence").notNull().default(0),
    /** Typed patch ops (services/iep/patches.ts) — the exact proposed change. */
    patch: jsonb("patch").notNull().default([]),
    /** profile | iep | both */
    affects: text("affects").notNull().default("iep"),
    /** { amendment, meeting, consent, signature } booleans resolved from the policy change class. */
    requires: jsonb("requires").notNull().default({}),
    evidenceRefs: jsonb("evidence_refs").notNull().default([]),
    impactedRoles: text("impacted_roles").array().notNull().default([]),
    /** open | approved | modified | deferred | rejected | expired | applying | applied | superseded */
    status: text("status").notNull().default("open"),
    decidedBy: text("decided_by").notNull().default(""),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note").notNull().default(""),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    modelVersion: text("model_version").notNull().default(""),
    policyVersion: text("policy_version").notNull().default(""),
    sourceEventIds: text("source_event_ids").array().notNull().default([]),
    idempotencyKey: text("idempotency_key").notNull(),
    correlationId: text("correlation_id").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("iep_reco_idem_unique").on(t.idempotencyKey),
    index("iep_reco_learner_idx").on(t.tenantId, t.learnerId),
    index("iep_reco_status_idx").on(t.status),
  ],
);

/** Per-person decisions on a recommendation (approve / modify / defer / reject / request_evidence). */
export const iepRecommendationDecisions = pgTable(
  "iep_recommendation_decisions",
  {
    id: pk(),
    tenantId: tenantCol(),
    recommendationId: text("recommendation_id").notNull(),
    learnerId: text("learner_id").notNull(),
    personId: text("person_id").notNull(),
    personRole: text("person_role").notNull().default(""),
    /** approve | modify | defer | reject | request_evidence */
    decision: text("decision").notNull(),
    note: text("note").notNull().default(""),
    /** For modify: the amended typed patch that supersedes the proposed one. */
    modifiedPatch: jsonb("modified_patch").notNull().default([]),
    createdAt: createdAt(),
  },
  (t) => [index("iep_reco_decision_idx").on(t.recommendationId)],
);

/* ═══════════════════════════ Phase 11 — atomic apply saga ═══════════════════════════ */

/**
 * Saga state for applying an approved recommendation that touches the learning
 * profile and/or the IEP. Steps are executed in order and journaled; a crash
 * resumes from the last completed step; a hard failure compensates (the amendment
 * version is voided, the profile restored from before_state). The learning profile
 * is never left updated while the IEP amendment is unapplied.
 */
export const iepApplySagas = pgTable(
  "iep_apply_sagas",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    recommendationId: text("recommendation_id").notNull(),
    /** pending | amendment_created | iep_applied | profile_applied | access_plan_rebuilt | events_published | completed | failed | compensated */
    state: text("state").notNull().default("pending"),
    /** Ordered journal of executed steps: [{step, at, detail}] */
    steps: jsonb("steps").notNull().default([]),
    amendmentVersionId: text("amendment_version_id").notNull().default(""),
    /** Snapshot of profile/IEP state before the apply — the compensation source. */
    beforeState: jsonb("before_state").notNull().default({}),
    error: text("error").notNull().default(""),
    attempts: integer("attempts").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("iep_saga_reco_unique").on(t.recommendationId),
    index("iep_saga_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* ═══════════════════════════ Phase 13 — tasks + notification outbox ═══════════════════════════ */

/**
 * Role-scoped task center. Tasks deep-link to the exact learner, version, and
 * section; they resolve when the underlying action completes (server-side), and
 * `dedupe_key` keeps event replays from duplicating them.
 */
export const iepTasks = pgTable(
  "iep_tasks",
  {
    id: pk(),
    tenantId: tenantCol(),
    assigneeId: text("assignee_id").notNull(),
    assigneeRole: text("assignee_role").notNull().default(""),
    learnerId: text("learner_id").notNull(),
    profileId: text("profile_id").notNull().default(""),
    versionId: text("version_id").notNull().default(""),
    sectionKey: text("section_key").notNull().default(""),
    /** missing_assessment | draft_ready | review_assigned | mention | changes_requested |
     *  approval_required | signature_required | recommendation_pending | amendment_proposed |
     *  recommendation_applied | review_overdue | generation_failed */
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    deepLink: text("deep_link").notNull().default(""),
    dueAt: timestamp("due_at", { withTimezone: true }),
    /** open | completed | dismissed */
    status: text("status").notNull().default("open"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completedBy: text("completed_by").notNull().default(""),
    sourceRef: text("source_ref").notNull().default(""),
    dedupeKey: text("dedupe_key").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("iep_task_dedupe_unique").on(t.dedupeKey),
    index("iep_task_assignee_idx").on(t.tenantId, t.assigneeId, t.status),
    index("iep_task_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/**
 * Notification outbox (in-app + email). Written in the same transaction as the
 * domain change, delivered by a retrying worker; delivered/failed/read states are
 * recorded, never silently dropped.
 */
export const iepNotificationOutbox = pgTable(
  "iep_notification_outbox",
  {
    id: pk(),
    tenantId: tenantCol(),
    recipientId: text("recipient_id").notNull(),
    recipientRole: text("recipient_role").notNull().default(""),
    learnerId: text("learner_id").notNull().default(""),
    /** inapp | email */
    channel: text("channel").notNull().default("inapp"),
    kind: text("kind").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull().default(""),
    deepLink: text("deep_link").notNull().default(""),
    payload: jsonb("payload").notNull().default({}),
    /** pending | delivered | failed | read */
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error").notNull().default(""),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
    dedupeKey: text("dedupe_key").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("iep_notification_dedupe_unique").on(t.dedupeKey),
    index("iep_notification_recipient_idx").on(t.tenantId, t.recipientId, t.status),
    index("iep_notification_status_idx").on(t.status),
  ],
);

/* ═══════════════════════════ tutor access plan ═══════════════════════════ */

/**
 * The learner access plan tutors consume — rebuilt from the ACTIVE IEP version at
 * activation and on every applied amendment (accommodations, scaffolding, modality
 * directives). One row per learner; `plan_version` bumps on every rebuild and the
 * personalization profile card (learner_profiles) is re-rendered from it.
 */
export const iepAccessPlans = pgTable(
  "iep_access_plans",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    activeVersionId: text("active_version_id").notNull().default(""),
    planVersion: integer("plan_version").notNull().default(1),
    plan: jsonb("plan").notNull().default({}),
    rebuiltAt: timestamp("rebuilt_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("iep_access_plan_learner_unique").on(t.tenantId, t.learnerId)],
);

export type IepLifecycleTransitionRow = typeof iepLifecycleTransitions.$inferSelect;
export type IepReadinessPolicyRow = typeof iepReadinessPolicies.$inferSelect;
export type IepEvidenceRequirementRow = typeof iepEvidenceRequirements.$inferSelect;
export type IepEvidenceSnapshotRow = typeof iepEvidenceSnapshots.$inferSelect;
export type IepVersionRow = typeof iepVersions.$inferSelect;
export type IepGenerationRow = typeof iepGenerations.$inferSelect;
export type IepTeamMemberRow = typeof iepTeamMembers.$inferSelect;
export type IepCommentRow = typeof iepComments.$inferSelect;
export type IepReviewMarkRow = typeof iepReviewMarks.$inferSelect;
export type IepApprovalPolicyRow = typeof iepApprovalPolicies.$inferSelect;
export type IepDecisionRow = typeof iepDecisions.$inferSelect;
export type IepRecommendationRow = typeof iepRecommendations.$inferSelect;
export type IepRecommendationDecisionRow = typeof iepRecommendationDecisions.$inferSelect;
export type IepApplySagaRow = typeof iepApplySagas.$inferSelect;
export type IepTaskRow = typeof iepTasks.$inferSelect;
export type IepNotificationRow = typeof iepNotificationOutbox.$inferSelect;
export type IepAccessPlanRow = typeof iepAccessPlans.$inferSelect;
