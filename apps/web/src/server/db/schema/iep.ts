/**
 * Living IEP (PROMPT 1) — the moat.
 *
 * Ports the legacy IEP document model (iep_profiles/goals/present_levels/services/signatures)
 * and BUILDS the missing "living" loop: a dynamic-update engine emits *proposals* that require
 * N-of-M team agreement before applying; PLAAFP claims link to evidence (event/probe IDs);
 * a standards-aligned goal bank; accommodations vs modifications; service minutes planned vs
 * delivered (Medicaid/CPT); meetings + Prior Written Notice; e-signatures with a sign gate.
 */
import { pgTable, text, timestamp, integer, real, boolean, jsonb, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

/** The IEP document head (one active per learner). */
export const iepProfiles = pgTable(
  "iep_profiles",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    /**
     * Legacy coarse status (active | draft | archived). As of ADR 0010 this is a
     * DERIVED projection of `lifecycleState` via `statusForLifecycle()`
     * (services/iep/lifecycle.ts) — kept for existing readers, never written
     * independently of a lifecycle transition.
     */
    status: text("status").notNull().default("active"),
    /**
     * Canonical lifecycle state (ADR 0010): evidence_collecting |
     * ready_for_generation | generating | generation_failed | draft |
     * team_review | changes_requested | approval_pending | signature_pending |
     * approved | active | amendment_proposed | amendment_review | superseded |
     * archived. All writes go through services/iep/lifecycle.ts `transition()`,
     * which rejects illegal moves and appends iep_lifecycle_transitions.
     */
    lifecycleState: text("lifecycle_state").notNull().default("draft"),
    /** The immutable iep_versions row currently representing this profile's live document. */
    currentVersionId: text("current_version_id").notNull().default(""),
    schoolYear: text("school_year").notNull().default("2025–2026"),
    reviewDate: timestamp("review_date", { withTimezone: true }).notNull(),
    reevalDue: text("reeval_due").notNull().default(""),
    eligibilityPrimary: text("eligibility_primary").notNull().default(""),
    eligibilitySecondary: text("eligibility_secondary").notNull().default(""),
    signLangs: text("sign_langs").notNull().default("English, Spanish"),
    lastAutoUpdateAt: timestamp("last_auto_update_at", { withTimezone: true }),
    lastAutoUpdateSource: text("last_auto_update_source").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("iep_profile_learner_idx").on(t.tenantId, t.learnerId)],
);

/** Present Levels (PLAAFP) — one row per area, each backed by linked evidence. */
export const iepPlaafp = pgTable(
  "iep_plaafp",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    area: text("area").notNull(),
    icon: text("icon").notNull().default("reading"), // reading | math | speech | social
    text: text("text").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [index("iep_plaafp_profile_idx").on(t.profileId)],
);

/** Evidence linking a PLAAFP claim to its source event/probe (the "with evidence" requirement). */
export const iepPlaafpEvidence = pgTable(
  "iep_plaafp_evidence",
  {
    id: pk(),
    tenantId: tenantCol(),
    plaafpId: text("plaafp_id").notNull(),
    label: text("label").notNull(),
    sourceEventId: text("source_event_id").notNull().default(""),
    sourceProbeId: text("source_probe_id").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("iep_evidence_plaafp_idx").on(t.plaafpId)],
);

export const iepGoals = pgTable(
  "iep_goals",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    learnerId: text("learner_id").notNull(),
    domain: text("domain").notNull(),
    standard: text("standard").notNull().default(""),
    text: text("text").notNull(),
    statusKind: text("status_kind").notNull().default("on_track"), // on_track | monitor | off_track
    statusLabel: text("status_label").notNull().default("On track"),
    pct: integer("pct").notNull().default(0),
    baseline: text("baseline").notNull().default(""),
    target: text("target").notNull().default(""),
    measure: text("measure").notNull().default(""),
    /** ADR 0010 — structured-goal fields (success criteria, review cadence, responsible party). */
    criteria: text("criteria").notNull().default(""),
    reviewCadence: text("review_cadence").notNull().default("quarterly"),
    responsible: text("responsible").notNull().default(""),
    probesLabel: text("probes_label").notNull().default(""),
    objectives: integer("objectives").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("iep_goal_profile_idx").on(t.profileId)],
);

/** Accommodations and modifications (kind discriminates). */
export const iepAccommodations = pgTable(
  "iep_accommodations",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    kind: text("kind").notNull().default("accommodation"), // accommodation | modification
    name: text("name").notNull(),
    detail: text("detail").notNull().default(""),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("iep_accom_profile_idx").on(t.profileId)],
);

/** Service lines (planned). Medicaid-billable + CPT flagged for billing export. */
export const iepServices = pgTable(
  "iep_services",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    name: text("name").notNull(),
    freq: text("freq").notNull().default(""),
    setting: text("setting").notNull().default(""),
    providerId: text("provider_id").notNull().default(""),
    providerName: text("provider_name").notNull().default(""),
    minutesPerWeek: integer("minutes_per_week").notNull().default(0),
    medicaidBillable: boolean("medicaid_billable").notNull().default(false),
    cptCode: text("cpt_code").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("iep_service_profile_idx").on(t.profileId)],
);

/** Delivered service minutes (planned-vs-delivered tracking). */
export const iepServiceDelivery = pgTable(
  "iep_service_delivery",
  {
    id: pk(),
    tenantId: tenantCol(),
    serviceId: text("service_id").notNull(),
    deliveredMinutes: integer("delivered_minutes").notNull().default(0),
    deliveredOn: timestamp("delivered_on", { withTimezone: true }).notNull().defaultNow(),
    cptCode: text("cpt_code").notNull().default(""),
    medicaidClaimed: boolean("medicaid_claimed").notNull().default(false),
    note: text("note").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("iep_delivery_service_idx").on(t.serviceId)],
);

export const iepMeetings = pgTable(
  "iep_meetings",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    tagKind: text("tag_kind").notNull().default("upcoming"), // upcoming | complete | archived
    pwnUrl: text("pwn_url").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("iep_meeting_profile_idx").on(t.profileId)],
);

/** Required signer roster + signature state (the N-of-M sign gate operates on this). */
export const iepSigners = pgTable(
  "iep_signers",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    personId: text("person_id").notNull(),
    role: text("role").notNull(),
    required: boolean("required").notNull().default(true),
    signed: boolean("signed").notNull().default(false),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    typedName: text("typed_name").notNull().default(""),
    ipHash: text("ip_hash").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("iep_signer_profile_idx").on(t.profileId)],
);

/**
 * AIVO dynamic-update PROPOSAL — generated by the living engine from learner evidence.
 * Never auto-applies; needs N-of-M team agreement (proposal_votes) to reach `agreed`.
 */
export const iepProposals = pgTable(
  "iep_proposals",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    profileId: text("profile_id").notNull(),
    title: text("title").notNull(),
    rationale: text("rationale").notNull(),
    appliesTo: text("applies_to").notNull().default(""),
    needed: integer("needed").notNull().default(3),
    status: text("status").notNull().default("open"), // open | agreed | discussing | applied
    proposedChange: jsonb("proposed_change").notNull().default({}),
    sourceEventIds: text("source_event_ids").array().notNull().default([]),
    appliedAt: timestamp("applied_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("iep_proposal_learner_idx").on(t.tenantId, t.learnerId)],
);

export const iepProposalVotes = pgTable(
  "iep_proposal_votes",
  {
    id: pk(),
    tenantId: tenantCol(),
    proposalId: text("proposal_id").notNull(),
    personId: text("person_id").notNull(),
    vote: text("vote").notNull().default("agree"), // agree | discuss
    createdAt: createdAt(),
  },
  (t) => [index("iep_vote_proposal_idx").on(t.proposalId)],
);

/** Append-only revision history (every applied change + diff). */
export const iepRevisions = pgTable(
  "iep_revisions",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    section: text("section").notNull(),
    summary: text("summary").notNull(),
    diff: jsonb("diff").notNull().default({}),
    authorId: text("author_id").notNull().default(""),
    proposalId: text("proposal_id").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("iep_revision_profile_idx").on(t.profileId)],
);

/** Standards-aligned goal-bank templates, searchable by domain/standard. */
export const goalBank = pgTable(
  "goal_bank",
  {
    id: pk(),
    tenantId: tenantCol(),
    domain: text("domain").notNull(),
    standard: text("standard").notNull().default(""),
    text: text("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("goal_bank_domain_idx").on(t.tenantId, t.domain)],
);

/**
 * IEP INGESTION (S1) — import an existing IEP PDF/text → OCR/extract → per-item human review → draft.
 * Never auto-finalizes: extracted items land here for accept/edit/reject before they are promoted
 * into a DRAFT iep_profiles + goals/services/accommodations/plaafp. One row per uploaded document.
 */
export const iepIngestions = pgTable(
  "iep_ingestions",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    sourceFileName: text("source_file_name").notNull().default(""),
    sourceRef: text("source_ref").notNull().default(""), // encrypted-blob pointer (tenant-isolated)
    status: text("status").notNull().default("review"), // review | done | failed
    overallConfidence: integer("overall_confidence").notNull().default(0), // 0–100
    draftProfileId: text("draft_profile_id").notNull().default(""),
    createdBy: text("created_by").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("iep_ingestion_learner_idx").on(t.tenantId, t.learnerId)],
);

/** One extracted candidate (goal/service/accommodation/present-level) awaiting human decision. */
export const iepIngestionItems = pgTable(
  "iep_ingestion_items",
  {
    id: pk(),
    tenantId: tenantCol(),
    ingestionId: text("ingestion_id").notNull(),
    kind: text("kind").notNull(), // goal | service | accommodation | present_level
    text: text("text").notNull(),
    confidence: text("confidence").notNull().default("medium"), // high | medium | low
    smart: jsonb("smart").notNull().default({}), // {specific,measurable,achievable,relevant,timeBound}
    flag: text("flag").notNull().default(""), // SMART/extraction warning surfaced for review
    sourceStart: integer("source_start").notNull().default(0), // char offset into source text
    sourceEnd: integer("source_end").notNull().default(0),
    decision: text("decision").notNull().default("pending"), // pending | accepted | amended | rejected
    editedText: text("edited_text").notNull().default(""),
    decidedBy: text("decided_by").notNull().default(""),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("iep_ingestion_item_idx").on(t.ingestionId)],
);

/**
 * Unified goal-progress timeline (bidirectional sync). Every progress observation on a goal —
 * whether a manual teacher entry, a CBM probe, or AI-tutor session evidence — lands here. The goal's
 * `pct` is recomputed as an exponential-decay weighted blend so recent evidence dominates and no
 * single source overwrites the others (no last-write-wins). Ported from the legacy progress_sync.
 */
export const iepGoalProgress = pgTable(
  "iep_goal_progress",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    goalId: text("goal_id").notNull(),
    source: text("source").notNull().default("manual"), // manual | ai | probe
    value: integer("value").notNull().default(0), // 0..100
    weight: real("weight").notNull().default(1),
    note: text("note").notNull().default(""),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("iep_goal_progress_idx").on(t.tenantId, t.goalId)],
);

/**
 * Captured e-signature record (F-24). Distinct from `iep_signers` (the roster + current sign state):
 * this is the append-only evidence of an actual signing event — who signed, the typed legal name, the
 * profile version consented to, and a timestamp — so a signature is a real, auditable artifact rather
 * than a "request". Flipping `iep_signers.signed` is driven from a row inserted here.
 */
export const iepSignatures = pgTable(
  "iep_signatures",
  {
    id: pk(),
    tenantId: tenantCol(),
    profileId: text("profile_id").notNull(),
    signerId: text("signer_id").notNull(), // -> iep_signers.id
    signerPersonId: text("signer_person_id").notNull().default(""),
    typedName: text("typed_name").notNull(),
    role: text("role").notNull().default(""),
    ipHash: text("ip_hash").notNull().default(""),
    consentStatement: text("consent_statement").notNull().default(""),
    signedByActorId: text("signed_by_actor_id").notNull().default(""),
    /**
     * ADR 0010 — the EXACT immutable version this signature binds to. The
     * activation gate only counts signatures whose `version_hash` matches the
     * version being activated: a signature for an older version can never
     * satisfy a newer one. Blank on pre-ADR-0010 rows (legacy signatures).
     */
    versionId: text("version_id").notNull().default(""),
    versionHash: text("version_hash").notNull().default(""),
    /** valid | voided — voided when the content changed after signing (record preserved). */
    validity: text("validity").notNull().default("valid"),
    voidedReason: text("voided_reason").notNull().default(""),
    voidedAt: timestamp("voided_at", { withTimezone: true }),
    signedAt: timestamp("signed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("iep_signature_profile_idx").on(t.profileId), index("iep_signature_signer_idx").on(t.signerId)],
);

export type IepSignatureRow = typeof iepSignatures.$inferSelect;
export type IepProfile = typeof iepProfiles.$inferSelect;
export type IepGoalRow = typeof iepGoals.$inferSelect;
export type IepGoalProgressRow = typeof iepGoalProgress.$inferSelect;
export type IepProposalRow = typeof iepProposals.$inferSelect;
export type IepIngestionRow = typeof iepIngestions.$inferSelect;
export type IepIngestionItemRow = typeof iepIngestionItems.$inferSelect;

/**
 * Read-only Drizzle handle for the canonical `sped_team_memberships` table
 * owned by `@aivo/db` (used by `iep-svc`'s `resolveIepLearnerAccess` and
 * `apps/web/src/server/core/scope.ts` for case-manager/counselor caseloads).
 */
export const spedTeamMemberships = pgTable("sped_team_memberships", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id").notNull(),
  learnerId: text("learner_id").notNull(),
  planId: text("plan_id").notNull(),
  personId: text("person_id").notNull(),
  role: text("role").notNull(),
  state: text("state").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
});
