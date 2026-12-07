/**
 * Canonical IEP legal record — process entities (`sped_` family, contracts
 * domain-process.ts): meetings, participation, excusals, notices, PWN,
 * consent, signatures, team membership, implementation responsibilities,
 * recommendations + decisions, the atomic apply saga, compliance packs and
 * results, and deep-linked tasks.
 *
 * Governance rules encoded structurally:
 *   * A signature binds to the EXACT immutable version (`version_id` +
 *     `version_hash` NOT NULL) and is never treated as consent unless the
 *     signed language establishes it (`consent_establishing`).
 *   * Recommendations are typed-patch PROPOSALS with a per-tenant
 *     idempotency key; only the human decision chain applies them, and the
 *     application is a journaled saga (`sped_apply_sagas`) with explicit
 *     compensation state.
 *   * Compliance rules live in versioned, legally-reviewed packs; results
 *     are findings that feed human remediation — never a legal verdict.
 */
import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";
import {
  spedAudit,
  spedGovernance,
  spedIepPlans,
  spedIepScope,
  spedIepVersions,
  spedLearnerScope,
  spedLineage,
  spedMigrationProvenance,
} from "./sped-iep-core.js";

/* ----------------------------- Lifecycle ledger ---------------------------- */

/**
 * Append-only ledger of every `sped_iep_plans.lifecycle_state` transition —
 * one row per move, written in the SAME transaction as the state change
 * (`routes/plans.ts` transition route) alongside the existing hash-chained
 * audit-log entry and outbox event. Transitions were previously journaled
 * ONLY to the audit ledger + outbox; this table lets transition history be
 * queried directly (per plan, per actor-kind) without replaying either.
 * `actor_kind` is `human` for a JWT-authenticated team member or
 * `system` for a service-originated move; `evidence_snapshot_id` is the
 * evidence snapshot bound at transition time when the move followed one
 * (nullable — most transitions have none).
 */
export const spedLifecycleTransitions = pgTable(
  "sped_lifecycle_transitions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    fromState: varchar("from_state", { length: 30 }).notNull(),
    toState: varchar("to_state", { length: 30 }).notNull(),
    actorPersonId: uuid("actor_person_id"),
    /** 'human' | 'system'. */
    actorKind: varchar("actor_kind", { length: 10 }).notNull().default("human"),
    reason: text("reason").notNull(),
    evidenceSnapshotId: uuid("evidence_snapshot_id"),
    correlationId: varchar("correlation_id", { length: 160 }),
    causationId: varchar("causation_id", { length: 160 }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("sped_lifecycle_transitions_tenant_plan_idx").on(t.tenantId, t.planId)],
);

export type SpedLifecycleTransitionRow = typeof spedLifecycleTransitions.$inferSelect;

/* -------------------------------- Meetings -------------------------------- */

/**
 * IEP team meeting. `meeting_type` is a MEETING_TYPES member; `status` is
 * proposed | scheduled | held | cancelled | rescheduled. `notes` and
 * `decisions` are human-recorded — no agent pathway writes them.
 *
 * `linked_recommendation_id` (0278) binds an amendment meeting to the ONE
 * recommendation it was held for — mirroring `spedNotices.
 * linkedRecommendationId`. The material chain's
 * `amendment_meeting_or_written_agreement` step is satisfied ONLY by a HELD
 * amendment meeting carrying this link (`lib/apply-saga-runner.ts#
 * resolveChainContext`); an unbound plan-level meeting held for some earlier,
 * unrelated change can never authorize a new amendment. One meeting binds one
 * recommendation (the notices precedent); a meeting covering several
 * recommendations is recorded as one row per recommendation.
 */
export const spedMeetings = pgTable(
  "sped_meetings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    linkedRecommendationId: uuid("linked_recommendation_id"),
    meetingType: varchar("meeting_type", { length: 40 }).notNull(),
    purpose: text("purpose").notNull(),
    proposedTimes: jsonb("proposed_times").notNull().default([]),
    agreedTime: timestamp("agreed_time", { withTimezone: true }),
    timezone: varchar("timezone", { length: 60 }).notNull(),
    /** {kind: physical|virtual|hybrid, detail}. */
    location: jsonb("location"),
    /** TEAM_ROLES members required for this meeting type under the active pack. */
    requiredRoles: jsonb("required_roles").notNull().default([]),
    /** {language, status: not_required|requested|booked|confirmed}. */
    interpreter: jsonb("interpreter"),
    parentLanguage: varchar("parent_language", { length: 30 }),
    communicationMode: varchar("communication_mode", { length: 60 }),
    /** [{item, decisionNeeded}]. */
    agenda: jsonb("agenda").notNull().default([]),
    documentIds: jsonb("document_ids").notNull().default([]),
    notes: text("notes"),
    /** [{subject, decision, decidedAt, recordedBy}] — human-recorded decisions. */
    decisions: jsonb("decisions").notNull().default([]),
    unresolvedIssues: jsonb("unresolved_issues").notNull().default([]),
    followUpTaskIds: jsonb("follow_up_task_ids").notNull().default([]),
    noticeIds: jsonb("notice_ids").notNull().default([]),
    recordingPolicy: text("recording_policy"),
    resultingVersionId: uuid("resulting_version_id"),
    pwnNoticeId: uuid("pwn_notice_id"),
    status: varchar("status", { length: 20 }).notNull().default("proposed"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_meetings_plan_idx").on(t.planId),
    index("sped_meetings_tenant_status_idx").on(t.tenantId, t.status),
    index("sped_meetings_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/**
 * One participant per meeting per role. `attendance` is an
 * ATTENDANCE_STATUSES member; a required role's agreed excusal demands
 * written pre-meeting input (`written_input_document_id`).
 */
export const spedMeetingParticipants = pgTable(
  "sped_meeting_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => spedMeetings.id),
    personId: uuid("person_id"),
    /** TEAM_ROLES member. */
    displayRole: varchar("display_role", { length: 40 }).notNull(),
    required: boolean("required").notNull().default(false),
    attendance: varchar("attendance", { length: 20 }).notNull().default("invited"),
    writtenInputDocumentId: uuid("written_input_document_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_meeting_participants_meeting_idx").on(t.meetingId),
    index("sped_meeting_participants_tenant_person_idx").on(t.tenantId, t.personId),
  ],
);

/**
 * Excusal of a required team member — requires written parent agreement, and
 * (when the member's area is discussed) written input plus parent consent.
 * `state` is requested | parent_agreed | denied | withdrawn.
 */
export const spedExcusals = pgTable(
  "sped_excusals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    meetingId: uuid("meeting_id")
      .notNull()
      .references(() => spedMeetings.id),
    participantId: uuid("participant_id")
      .notNull()
      .references(() => spedMeetingParticipants.id),
    /** TEAM_ROLES member. */
    role: varchar("role", { length: 40 }).notNull(),
    areaDiscussed: boolean("area_discussed").notNull(),
    parentAgreementDocumentId: uuid("parent_agreement_document_id"),
    parentConsentId: uuid("parent_consent_id"),
    writtenInputDocumentId: uuid("written_input_document_id"),
    state: varchar("state", { length: 20 }).notNull().default("requested"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_excusals_meeting_idx").on(t.meetingId),
    index("sped_excusals_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/**
 * Documented attempt to secure parent participation. `method` is phone |
 * email | mail | in_app | home_visit | other; `outcome` is reached |
 * no_answer | declined | rescheduled | message_left. The attempt trail is
 * the compliance evidence for proceeding without a parent.
 */
export const spedParentParticipationAttempts = pgTable(
  "sped_parent_participation_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    meetingId: uuid("meeting_id"),
    method: varchar("method", { length: 20 }).notNull(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull(),
    outcome: varchar("outcome", { length: 20 }).notNull(),
    detail: text("detail"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_parent_attempts_tenant_learner_idx").on(t.tenantId, t.learnerId, t.attemptedAt),
    index("sped_parent_attempts_meeting_idx").on(t.meetingId),
  ],
);

/* --------------------------------- Notices -------------------------------- */

/**
 * Notice head (meeting notice, procedural safeguards, PWN carrier, …).
 * `notice_type` is a NOTICE_TYPES member; `delivery_state` a DELIVERY_STATES
 * member; `translation` a TRANSLATION_STATES member. Delivery/view times are
 * the parent-communication evidence trail. `linked_recommendation_id` binds
 * this notice to the ONE recommendation it serves as parent notification
 * for — the minor-chain `parent_notification` required-chain step
 * (`domain/recommendations.ts`) is satisfied ONLY by an ISSUED notice row
 * carrying this link, never by staff approval alone.
 */
export const spedNotices = pgTable(
  "sped_notices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id"),
    noticeType: varchar("notice_type", { length: 40 }).notNull(),
    meetingId: uuid("meeting_id"),
    linkedRecommendationId: uuid("linked_recommendation_id"),
    language: varchar("language", { length: 30 }).notNull().default("en"),
    translation: varchar("translation", { length: 30 }).notNull().default("not_required"),
    deliveryState: varchar("delivery_state", { length: 20 }).notNull().default("draft"),
    issuedBy: uuid("issued_by"),
    issuedAt: timestamp("issued_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    deliveryMethod: varchar("delivery_method", { length: 60 }),
    deliveryReceiptId: uuid("delivery_receipt_id"),
    documentId: uuid("document_id"),
    /**
     * Why the team found a translation clearly not feasible, who decided and
     * when (DB-15, 0480). Set exactly when `translation` is `not_feasible`,
     * all three together (CHECK in the migration).
     */
    translationNotFeasibleReason: text("translation_not_feasible_reason"),
    translationNotFeasibleRecordedBy: uuid("translation_not_feasible_recorded_by"),
    translationNotFeasibleRecordedAt: timestamp("translation_not_feasible_recorded_at", { withTimezone: true }),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_notices_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("sped_notices_delivery_idx").on(t.tenantId, t.deliveryState),
  ],
);

/** Each family member records only their own receipt of a particular issued notice. */
export const spedNoticeFamilyReceipts = pgTable(
  "sped_notice_family_receipts",
  {
    noticeId: uuid("notice_id").notNull().references(() => spedNotices.id, { onDelete: "cascade" }),
    recipientId: uuid("recipient_id").notNull(),
    tenantId: uuid("tenant_id").notNull(),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.noticeId, t.recipientId] })],
);

/**
 * Typed Prior Written Notice. The narrative may be drafted ONLY from the
 * completed typed fields; an empty required field blocks issuance upstream
 * (contracts `validatePwnReadyForIssuance`). `action_kind` is proposed |
 * refused; `narrative_provenance` is ai_summary | team.
 */
export const spedPriorWrittenNotices = pgTable(
  "sped_prior_written_notices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    noticeId: uuid("notice_id")
      .notNull()
      .references(() => spedNotices.id),
    planId: uuid("plan_id"),
    linkedVersionId: uuid("linked_version_id"),
    linkedRecommendationId: uuid("linked_recommendation_id"),
    actionKind: varchar("action_kind", { length: 12 }).notNull(),
    actionDescription: text("action_description").notNull(),
    explanation: text("explanation").notNull(),
    /** EvidenceRef[] — evaluation data/records/reports relied upon. */
    evidenceReliedUpon: jsonb("evidence_relied_upon").notNull().default([]),
    proceduralSafeguardsStatement: text("procedural_safeguards_statement").notNull(),
    assistanceResources: jsonb("assistance_resources").notNull().default([]),
    /** [{option, rejectedReason}] — every rejected option keeps its reason. */
    optionsConsidered: jsonb("options_considered").notNull().default([]),
    otherRelevantFactors: text("other_relevant_factors"),
    effectiveDate: date("effective_date"),
    issuingAgency: varchar("issuing_agency", { length: 200 }).notNull(),
    language: varchar("language", { length: 30 }).notNull().default("en"),
    translationState: varchar("translation_state", { length: 30 }),
    translationReviewerId: uuid("translation_reviewer_id"),
    narrativeText: text("narrative_text"),
    narrativeProvenance: varchar("narrative_provenance", { length: 20 }),
    narrativeDraftedAt: timestamp("narrative_drafted_at", { withTimezone: true }),
    authorId: uuid("author_id").notNull(),
    reviewerId: uuid("reviewer_id"),
    reviewerCountersignedAt: timestamp("reviewer_countersigned_at", { withTimezone: true }),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_pwn_notice_idx").on(t.noticeId),
    index("sped_pwn_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/* --------------------------- Consent & signatures -------------------------- */

/**
 * Consent record holding the EXACT language presented (`consent_text`).
 * `kind` is a CONSENT_KINDS member; `state` a CONSENT_STATES member. Only a
 * guardian (or eligible student after rights transfer) may decide; the
 * deciding person and method are recorded, and revocation keeps the row.
 *
 * `linked_recommendation_id` (0278) binds an amendment consent to the ONE
 * recommendation whose specific change the family was asked about —
 * mirroring `spedNotices.linkedRecommendationId`. The material chain's
 * `parent_consent` step is satisfied ONLY by a GRANTED amendment consent
 * carrying this link AND `version_id` = the recommendation's base version
 * (`lib/apply-saga-runner.ts#resolveChainContext`), so consent granted for a
 * previous amendment's consent_text can never authorize a new, different
 * change.
 */
export const spedConsents = pgTable(
  "sped_consents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id"),
    versionId: uuid("version_id"),
    /**
     * C07 (0289): `sped_iep_versions.content_hash` of the bound version AT
     * REQUEST TIME — the exact content the family is asked about. A draft
     * edited in place afterwards no longer matches, and the consent reads
     * `stale` (grant refused) like a superseded base. NULL when no version
     * is bound or on rows that predate the pin.
     */
    versionContentHash: text("version_content_hash"),
    linkedRecommendationId: uuid("linked_recommendation_id"),
    kind: varchar("kind", { length: 30 }).notNull(),
    state: varchar("state", { length: 20 }).notNull().default("pending"),
    consentText: text("consent_text").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull(),
    requestedBy: uuid("requested_by").notNull(),
    decidedByPersonId: uuid("decided_by_person_id"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionMethod: varchar("decision_method", { length: 60 }),
    language: varchar("language", { length: 30 }).notNull().default("en"),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revocationReason: text("revocation_reason"),
    linkedSignatureId: uuid("linked_signature_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_consents_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("sped_consents_state_idx").on(t.tenantId, t.state),
    // C07 (0285): a consent's plan must be ITS learner's plan and its version
    // must be of THAT plan — a foreign plan / another plan's version is
    // structurally unstorable (backing UNIQUE (id, learner_id) on
    // sped_iep_plans from 0275; UNIQUE (id, plan_id) on sped_iep_versions
    // from 0285). NULL plan_id / version_id pass MATCH SIMPLE, so the real
    // plan-less and version-less workflow states stay valid; the CHECK
    // closes the one MATCH SIMPLE gap (a version without its plan).
    foreignKey({
      name: "sped_consents_plan_learner_fk",
      columns: [t.planId, t.learnerId],
      foreignColumns: [spedIepPlans.id, spedIepPlans.learnerId],
    }),
    foreignKey({
      name: "sped_consents_version_plan_fk",
      columns: [t.versionId, t.planId],
      foreignColumns: [spedIepVersions.id, spedIepVersions.planId],
    }),
    check("sped_consents_version_requires_plan_chk", sql`${t.versionId} IS NULL OR ${t.planId} IS NOT NULL`),
  ],
);

/**
 * Signature bound to the EXACT immutable version: `version_id` and
 * `version_hash` are NOT NULL, so a signature on mutable or unpinned content
 * is structurally impossible. `intent` is agreement | attendance | receipt |
 * consent; a signature establishes consent ONLY when the signed language
 * itself does (`consent_establishing`). `authority_basis` records the
 * relationship/appointment the signer's authority derives from — never
 * inferred from a role name. Voiding never deletes (`validity` valid |
 * voided + reason/at).
 */
export const spedSignatures = pgTable(
  "sped_signatures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    versionId: uuid("version_id")
      .notNull()
      .references(() => spedIepVersions.id),
    versionHash: varchar("version_hash", { length: 80 }).notNull(),
    signerPersonId: uuid("signer_person_id").notNull(),
    /** TEAM_ROLES member. */
    signerRole: varchar("signer_role", { length: 40 }).notNull(),
    authorityBasis: varchar("authority_basis", { length: 200 }).notNull(),
    intent: varchar("intent", { length: 20 }).notNull(),
    consentEstablishing: boolean("consent_establishing").notNull().default(false),
    signedText: text("signed_text").notNull(),
    /** typed | drawn | external_esign. */
    signatureKind: varchar("signature_kind", { length: 20 }).notNull(),
    typedName: varchar("typed_name", { length: 200 }),
    drawnSignatureDocumentId: uuid("drawn_signature_document_id"),
    externalEnvelopeId: varchar("external_envelope_id", { length: 160 }),
    signedAt: timestamp("signed_at", { withTimezone: true }).notNull(),
    ipHash: varchar("ip_hash", { length: 80 }),
    userAgentHash: varchar("user_agent_hash", { length: 80 }),
    stepUpVerified: boolean("step_up_verified").notNull().default(false),
    deliveryEvidenceId: uuid("delivery_evidence_id"),
    validity: varchar("validity", { length: 10 }).notNull().default("valid"),
    voidedReason: text("voided_reason"),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_signatures_version_idx").on(t.versionId),
    index("sped_signatures_tenant_learner_idx").on(t.tenantId, t.learnerId),
    index("sped_signatures_signer_idx").on(t.tenantId, t.signerPersonId),
  ],
);

/* -------------------------- Team & implementation -------------------------- */

/**
 * Standing team membership — separate from any one meeting's attendance.
 * `relationship_basis` anchors the ACTIVE relationship row in the
 * identity/family domain; authority booleans are first-class because the
 * approval/consent chains query them. `state` is active | revoked | expired;
 * invited specialists are time-boxed via `expires_at`.
 */
export const spedTeamMemberships = pgTable(
  "sped_team_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    personId: uuid("person_id").notNull(),
    /** TEAM_ROLES member. */
    role: varchar("role", { length: 40 }).notNull(),
    relationshipBasis: varchar("relationship_basis", { length: 200 }).notNull(),
    canReview: boolean("can_review").notNull().default(false),
    canApprove: boolean("can_approve").notNull().default(false),
    canConsent: boolean("can_consent").notNull().default(false),
    signatureRequired: boolean("signature_required").notNull().default(false),
    advisory: boolean("advisory").notNull().default(false),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /**
     * When this roster relationship takes effect (case-manager assignment /
     * reassignment is effective-dated — design handoff 2026-09, S5). Null on
     * rows created before the column existed: treat as `created_at`.
     */
    effectiveAt: timestamp("effective_at", { withTimezone: true }),
    state: varchar("state", { length: 20 }).notNull().default("active"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_team_memberships_plan_idx").on(t.planId, t.state),
    index("sped_team_memberships_person_idx").on(t.tenantId, t.personId),
  ],
);

/**
 * A named staff member's implementation duty on the ACTIVE version. The
 * `subject_*` columns identify what they implement (goal, accommodation,
 * modification, aid, service, support); acknowledgement is their recorded
 * receipt of the duty.
 */
export const spedImplementationResponsibilities = pgTable(
  "sped_implementation_responsibilities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    personId: uuid("person_id").notNull(),
    staffRole: varchar("staff_role", { length: 80 }).notNull(),
    subjectKind: varchar("subject_kind", { length: 40 }).notNull(),
    subjectId: uuid("subject_id").notNull(),
    subjectSummary: text("subject_summary").notNull(),
    classContext: varchar("class_context", { length: 200 }),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    acknowledgementNote: text("acknowledgement_note"),
    /**
     * Implementation-loop lifecycle (design handoff 2026-09, S12 / red-team
     * P0-08): pending_ack | acknowledged | reassigned | superseded | blocked.
     * Acknowledgment confirms RECEIPT — never consent, never a compliance
     * promise. `superseded` is set when the owning version stops being the
     * active legal document or the person's relationship ends; history is
     * never erased.
     */
    state: varchar("state", { length: 20 }).notNull().default("pending_ack"),
    effectiveStart: date("effective_start"),
    effectiveEnd: date("effective_end"),
    assignedBy: uuid("assigned_by"),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).defaultNow().notNull(),
    supersededAt: timestamp("superseded_at", { withTimezone: true }),
    /** Client idempotency key for assign/reassign — a retried request returns the same row. */
    idempotencyKey: varchar("idempotency_key", { length: 120 }),
    /** Optimistic-concurrency revision; every state change increments it. */
    revision: integer("revision").notNull().default(1),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_impl_responsibilities_version_idx").on(t.versionId),
    index("sped_impl_responsibilities_person_idx").on(t.tenantId, t.personId),
    index("sped_impl_responsibilities_person_state_idx").on(t.tenantId, t.personId, t.state),
    uniqueIndex("sped_impl_responsibilities_idem_uq")
      .on(t.tenantId, t.idempotencyKey)
      .where(sql`idempotency_key IS NOT NULL`),
  ],
);

/**
 * "I can't implement this" — a classroom teacher's / provider's first-class
 * escalation against ONE assigned responsibility (design handoff 2026-09,
 * Surface F ann. 8; red-team P0-08). Raising a blocker notifies the case
 * manager and yields a receipt; it NEVER pauses the legal plan. `reason` /
 * `temporary_mitigation` / `response` are narrative and live only here (the
 * audited record store) — telemetry and outbox payloads carry the codes.
 */
export const spedImplementationBlockers = pgTable(
  "sped_implementation_blockers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedIepScope(),
    responsibilityId: uuid("responsibility_id")
      .notNull()
      .references(() => spedImplementationResponsibilities.id),
    raisedBy: uuid("raised_by").notNull(),
    /** Enum code for telemetry: scheduling | staffing | materials | training | conflict | safety | other. */
    reasonCode: varchar("reason_code", { length: 40 }).notNull(),
    reason: text("reason").notNull(),
    /** today | this_week | next_review */
    urgency: varchar("urgency", { length: 20 }).notNull(),
    /** classroom | testing | transition | related_service | other */
    contextCode: varchar("context_code", { length: 40 }),
    classContext: varchar("class_context", { length: 200 }),
    temporaryMitigation: text("temporary_mitigation"),
    /** open | responded | resolved */
    state: varchar("state", { length: 20 }).notNull().default("open"),
    notifiedCaseManagerId: uuid("notified_case_manager_id"),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
    response: text("response"),
    respondedBy: uuid("responded_by"),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by"),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    idempotencyKey: varchar("idempotency_key", { length: 120 }),
    ...spedAudit(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
  },
  (t) => [
    index("sped_impl_blockers_tenant_state_idx").on(t.tenantId, t.state),
    index("sped_impl_blockers_responsibility_idx").on(t.responsibilityId),
    index("sped_impl_blockers_case_manager_idx").on(t.tenantId, t.notifiedCaseManagerId, t.state),
    uniqueIndex("sped_impl_blockers_idem_uq")
      .on(t.tenantId, t.idempotencyKey)
      .where(sql`idempotency_key IS NOT NULL`),
  ],
);

/* ------------------------------ Recommendations ---------------------------- */

/**
 * Typed-patch proposal into the human decision chain. `patches` holds the
 * closed IepPatch union (validated upstream — arbitrary field paths are
 * structurally impossible); `base_version_id`/`base_version_hash` pin the
 * exact version the patches bind to, so staleness is detectable. `origin` is
 * iep_agent | brain_engine | team_member | parent_request; `state` is open |
 * in_review | decided | applied | expired | withdrawn. Duplicate submission
 * is suppressed by the per-tenant `idempotency_key`.
 */
export const spedRecommendations = pgTable(
  "sped_recommendations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    baseVersionId: uuid("base_version_id")
      .notNull()
      .references(() => spedIepVersions.id),
    baseVersionHash: varchar("base_version_hash", { length: 80 }).notNull(),
    origin: varchar("origin", { length: 30 }).notNull(),
    originAgentTurnId: uuid("origin_agent_turn_id"),
    title: text("title").notNull(),
    rationale: text("rationale").notNull(),
    /** AGENT_REASON_CODES members. */
    reasonCodes: jsonb("reason_codes").notNull().default([]),
    /** EvidenceRef[]. */
    evidence: jsonb("evidence").notNull().default([]),
    /** Worded sufficiency, never a bare score. */
    sufficiency: text("sufficiency").notNull(),
    /** material | minor. */
    materiality: varchar("materiality", { length: 10 }).notNull(),
    /** IepPatch[] (closed discriminated union, typed in contracts). */
    patches: jsonb("patches").notNull().default([]),
    /** [{step, satisfied, satisfiedBy?, at?}] — policy-resolved requirements chain. */
    requiredChain: jsonb("required_chain").notNull().default([]),
    impact: text("impact").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    state: varchar("state", { length: 20 }).notNull().default("open"),
    idempotencyKey: varchar("idempotency_key", { length: 160 }).notNull(),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    uniqueIndex("sped_recommendations_idem_uq").on(t.tenantId, t.idempotencyKey),
    index("sped_recommendations_plan_idx").on(t.planId),
    index("sped_recommendations_state_idx").on(t.tenantId, t.state),
    index("sped_recommendations_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/**
 * Human decision on one recommendation. `outcome` is a
 * RECOMMENDATION_DECISION_OUTCOMES member (approved | modified | deferred |
 * rejected | expired); `modified_patches` holds the amended patch set when
 * modified. The decider's authority basis is recorded, and an approved
 * decision's atomic application is tracked via `apply_saga_id` /
 * `resulting_version_id`.
 */
export const spedRecommendationDecisions = pgTable(
  "sped_recommendation_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => spedRecommendations.id),
    outcome: varchar("outcome", { length: 20 }).notNull(),
    decidedBy: uuid("decided_by").notNull(),
    /** TEAM_ROLES member. */
    decidedByRole: varchar("decided_by_role", { length: 40 }).notNull(),
    authorityBasis: varchar("authority_basis", { length: 200 }).notNull(),
    reason: text("reason").notNull(),
    modifiedPatches: jsonb("modified_patches"),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull(),
    applySagaId: uuid("apply_saga_id"),
    resultingVersionId: uuid("resulting_version_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("iep_legal_record", "legal_record_retention"),
    ...spedMigrationProvenance(),
  },
  (t) => [
    index("sped_rec_decisions_recommendation_idx").on(t.recommendationId),
    index("sped_rec_decisions_tenant_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

/**
 * Journaled saga executing an approved recommendation atomically. `steps` is
 * the append-only journal [{step, status, at, detail?}]; `state` is pending |
 * running | completed | compensating | compensated | failed. A failed apply
 * compensates in reverse step order — `compensation_error` records a
 * compensation that itself failed and requires operator attention.
 */
export const spedApplySagas = pgTable(
  "sped_apply_sagas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    recommendationId: uuid("recommendation_id")
      .notNull()
      .references(() => spedRecommendations.id),
    decisionId: uuid("decision_id")
      .notNull()
      .references(() => spedRecommendationDecisions.id),
    state: varchar("state", { length: 20 }).notNull().default("pending"),
    /** Journaled steps [{step, status, at, detail?}] — append-only. */
    steps: jsonb("steps").notNull().default([]),
    currentStep: varchar("current_step", { length: 80 }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    error: text("error"),
    compensatedAt: timestamp("compensated_at", { withTimezone: true }),
    compensationError: text("compensation_error"),
    resultingVersionId: uuid("resulting_version_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [
    index("sped_apply_sagas_state_idx").on(t.tenantId, t.state),
    index("sped_apply_sagas_recommendation_idx").on(t.recommendationId),
  ],
);

/* -------------------------------- Compliance -------------------------------- */

/**
 * Versioned compliance rule pack. `layer` is a COMPLIANCE_RULE_LAYERS member
 * (federal_baseline | state_required | district_policy |
 * recommended_practice); `state` a COMPLIANCE_PACK_STATES member (draft →
 * legal_review → approved → scheduled → active, or rolled_back/retired).
 * `rules`/`forms` are the pack payload; `legal_review` records who reviewed
 * under which engagement. `source_authority` cites the statute/regulation
 * the pack encodes.
 */
export const spedCompliancePacks = pgTable(
  "sped_compliance_packs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    districtId: uuid("district_id"),
    /** e.g. "US-federal", "US-CA", "US-TX". */
    jurisdiction: varchar("jurisdiction", { length: 40 }).notNull(),
    layer: varchar("layer", { length: 30 }).notNull(),
    version: varchar("version", { length: 40 }).notNull(),
    state: varchar("state", { length: 20 }).notNull().default("draft"),
    approvedBy: uuid("approved_by"),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    sourceAuthority: text("source_authority").notNull(),
    effectiveStart: date("effective_start"),
    effectiveEnd: date("effective_end"),
    /** Rule payload: required sections/roles, timeline rules, validation rules. */
    rules: jsonb("rules").notNull().default({}),
    /** Jurisdiction form definitions (form ids, versions, field bindings). */
    forms: jsonb("forms").notNull().default({}),
    /** {reviewer, firm?, engagementRef?, reviewedAt} legal-review record. */
    legalReview: jsonb("legal_review"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [
    uniqueIndex("sped_compliance_packs_version_uq").on(t.tenantId, t.jurisdiction, t.layer, t.version),
    index("sped_compliance_packs_state_idx").on(t.tenantId, t.state),
  ],
);

/**
 * One rule evaluation against a plan/version under a pack. `severity` is
 * blocking | required | advisory. Findings feed human remediation
 * (`remediation_task_id`) — a result is never a legal-compliance verdict.
 */
export const spedComplianceResults = pgTable(
  "sped_compliance_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ...spedLearnerScope(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => spedIepPlans.id),
    versionId: uuid("version_id"),
    compliancePackId: uuid("compliance_pack_id")
      .notNull()
      .references(() => spedCompliancePacks.id),
    compliancePackVersion: varchar("compliance_pack_version", { length: 40 }).notNull(),
    ruleId: varchar("rule_id", { length: 120 }).notNull(),
    ruleLayer: varchar("rule_layer", { length: 30 }).notNull(),
    severity: varchar("severity", { length: 12 }).notNull(),
    passed: boolean("passed").notNull(),
    finding: text("finding"),
    evaluatedAt: timestamp("evaluated_at", { withTimezone: true }).notNull(),
    remediationTaskId: uuid("remediation_task_id"),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [
    index("sped_compliance_results_plan_idx").on(t.planId, t.evaluatedAt),
    index("sped_compliance_results_severity_idx").on(t.tenantId, t.severity, t.passed),
  ],
);

/* ---------------------------------- Tasks ----------------------------------- */

/**
 * Deep-linked workflow task (deadline chase, missing signature, remediation,
 * agent-created review). Deduped per tenant on `dedupe_key` so recomputation
 * never floods assignees. `state` is open | in_progress | completed |
 * cancelled | expired. `deep_link` targets the exact screen that resolves
 * the task.
 */
export const spedTasks = pgTable(
  "sped_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").notNull(),
    districtId: uuid("district_id"),
    schoolId: uuid("school_id"),
    learnerId: uuid("learner_id"),
    planId: uuid("plan_id"),
    kind: varchar("kind", { length: 60 }).notNull(),
    title: text("title").notNull(),
    description: text("description"),
    deepLink: text("deep_link").notNull(),
    assigneeId: uuid("assignee_id"),
    /** TEAM_ROLES / staff-role audience when unassigned to a person. */
    assigneeRole: varchar("assignee_role", { length: 40 }),
    dueAt: timestamp("due_at", { withTimezone: true }),
    state: varchar("state", { length: 20 }).notNull().default("open"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completedBy: uuid("completed_by"),
    dedupeKey: varchar("dedupe_key", { length: 200 }).notNull(),
    /** Structured task context (rule id, subject entity ids). */
    payload: jsonb("payload").notNull().default({}),
    ...spedAudit(),
    ...spedLineage(),
    ...spedGovernance("operational_aggregate", "operational_retention"),
  },
  (t) => [
    uniqueIndex("sped_tasks_dedupe_uq").on(t.tenantId, t.dedupeKey),
    index("sped_tasks_state_idx").on(t.tenantId, t.state, t.dueAt),
    index("sped_tasks_assignee_idx").on(t.tenantId, t.assigneeId, t.state),
    index("sped_tasks_learner_idx").on(t.tenantId, t.learnerId),
  ],
);

export type SpedMeetingRow = typeof spedMeetings.$inferSelect;
export type SpedMeetingParticipantRow = typeof spedMeetingParticipants.$inferSelect;
export type SpedExcusalRow = typeof spedExcusals.$inferSelect;
export type SpedParentParticipationAttemptRow = typeof spedParentParticipationAttempts.$inferSelect;
export type SpedNoticeRow = typeof spedNotices.$inferSelect;
export type SpedPriorWrittenNoticeRow = typeof spedPriorWrittenNotices.$inferSelect;
export type SpedConsentRow = typeof spedConsents.$inferSelect;
export type SpedSignatureRow = typeof spedSignatures.$inferSelect;
export type SpedTeamMembershipRow = typeof spedTeamMemberships.$inferSelect;
export type SpedImplementationResponsibilityRow =
  typeof spedImplementationResponsibilities.$inferSelect;
export type SpedRecommendationRow = typeof spedRecommendations.$inferSelect;
export type SpedRecommendationDecisionRow = typeof spedRecommendationDecisions.$inferSelect;
export type SpedApplySagaRow = typeof spedApplySagas.$inferSelect;
export type SpedCompliancePackRow = typeof spedCompliancePacks.$inferSelect;
export type SpedComplianceResultRow = typeof spedComplianceResults.$inferSelect;
export type SpedTaskRow = typeof spedTasks.$inferSelect;
