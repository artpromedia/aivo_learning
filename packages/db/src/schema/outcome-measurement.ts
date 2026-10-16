/**
 * F4 — independent learning-outcome measurement infrastructure (migration 0309).
 *
 * Owner: research-svc. This is MEASUREMENT INFRASTRUCTURE: it records
 * protocols, participants, observations, reviewers and exports. It proves
 * nothing about efficacy or independence by itself — the public-claims
 * registry keeps `efficacy-metrics` withdrawn until an `external_report`
 * exists, and nothing here can change that.
 *
 * Truth rules:
 *   * a protocol is versioned; after activation every change is an
 *     amendment row (auditable) — the protocol row is never edited in place;
 *   * `purpose` separates an authorized operational pilot from a research
 *     study; a research study must name governance refs (consent purpose,
 *     ethics approval ref) and learner-private data stays forbidden for the
 *     `research` purpose by the existing contract policy;
 *   * participants carry the whole funnel (eligible → invited → consented →
 *     enrolled → activated → assessed → retained) with reasons; an unknown
 *     invitation denominator is stored as unknown, never as 0;
 *   * observations keep the evidence class (independent | supported |
 *     barrier | unassessed); accommodations never invalidate a measure by
 *     themselves; values are nullable with a missingness reason;
 *   * reviewer assignments are separately permissioned; a review record is
 *     signed/attributed to a human reviewer and NEVER to the model that
 *     produced the teaching;
 *   * exports are minimized, versioned and provenance-bearing, and carry
 *     the correction history and the suppression rules applied.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const MEASUREMENT_PROTOCOL_PURPOSES = ["operational_pilot", "research_study"] as const;
export const MEASUREMENT_PROTOCOL_STATUSES = ["draft", "active", "amended", "closed"] as const;

export const measurementProtocols = pgTable(
  "measurement_protocols",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    protocolKey: text("protocol_key").notNull(),
    tenantId: uuid("tenant_id"),
    title: text("title").notNull(),
    purpose: varchar("purpose", { length: 32 }).notNull(),
    status: varchar("status", { length: 16 }).notNull().default("draft"),
    version: integer("version").notNull().default(1),
    /** Pre-declared content (frozen at activation; see amendments). */
    objectives: jsonb("objectives").notNull().default([]),
    population: jsonb("population").notNull().default({}),
    /** [{ measureId, name, kind: 'outcome_probe'|'delayed_check'|'external_measure', assessmentVersion, instrumentRef }] */
    measures: jsonb("measures").notNull().default([]),
    assessmentVersions: jsonb("assessment_versions").notNull().default([]),
    baselineWindow: jsonb("baseline_window").notNull().default({}),
    followUpWindows: jsonb("follow_up_windows").notNull().default([]),
    /** { minSessions, minIndependentObservations, definition } */
    exposureDefinition: jsonb("exposure_definition").notNull().default({}),
    missingDataRules: jsonb("missing_data_rules").notNull().default({}),
    /** Pre-declared analysis plan: estimands, comparisons, suppression (k), minimum observations. */
    analysisPlan: jsonb("analysis_plan").notNull().default({}),
    /** Governance refs: { consentPurpose, ethicsApprovalRef, dataAgreementRef } — required for research_study. */
    governanceRefs: jsonb("governance_refs").notNull().default({}),
    /** Whether invitation counts are known for this population. */
    invitationDenominatorKnown: boolean("invitation_denominator_known").notNull().default(false),
    /** sha256 of the frozen pre-declared content at activation. */
    activatedDigest: varchar("activated_digest", { length: 80 }),
    activatedAt: timestamp("activated_at"),
    activatedBy: varchar("activated_by", { length: 128 }),
    closedAt: timestamp("closed_at"),
    createdBy: varchar("created_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_mp_protocol_key").on(t.protocolKey), index("idx_mp_tenant").on(t.tenantId, t.status)],
);

/** Auditable post-activation change. */
export const measurementProtocolAmendments = pgTable(
  "measurement_protocol_amendments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    protocolId: uuid("protocol_id")
      .notNull()
      .references(() => measurementProtocols.id, { onDelete: "cascade" }),
    fromVersion: integer("from_version").notNull(),
    toVersion: integer("to_version").notNull(),
    /** JSON patch-like list: [{ path, before, after }] */
    changes: jsonb("changes").notNull().default([]),
    reason: text("reason").notNull(),
    actorId: varchar("actor_id", { length: 128 }).notNull(),
    actorRole: varchar("actor_role", { length: 40 }).notNull(),
    digestBefore: varchar("digest_before", { length: 80 }).notNull(),
    digestAfter: varchar("digest_after", { length: 80 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_mpa_protocol_to_version").on(t.protocolId, t.toVersion)],
);

export const MEASUREMENT_PARTICIPANT_STAGES = [
  "eligible",
  "invited",
  "consented",
  "enrolled",
  "activated",
  "assessed",
  "retained",
] as const;
export const MEASUREMENT_PARTICIPANT_EXITS = ["withdrawn", "excluded", "lost_to_follow_up"] as const;

export const measurementParticipants = pgTable(
  "measurement_participants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    protocolId: uuid("protocol_id")
      .notNull()
      .references(() => measurementProtocols.id, { onDelete: "cascade" }),
    tenantId: uuid("tenant_id").notNull(),
    learnerId: uuid("learner_id").notNull(),
    /** Keyed pseudonym for exports (HMAC); never the learner id on the wire outside the service. */
    pseudonym: text("pseudonym").notNull(),
    /** Furthest stage reached. */
    stage: varchar("stage", { length: 16 }).notNull().default("eligible"),
    /** Per-stage timestamps: { eligible, invited, consented, enrolled, activated, assessed, retained } */
    stageTimes: jsonb("stage_times").notNull().default({}),
    /** withdrawn | excluded | lost_to_follow_up | null */
    exit: varchar("exit", { length: 24 }),
    exitReason: text("exit_reason"),
    exitAt: timestamp("exit_at"),
    /** cohort / arm label from the protocol population (never a diagnosis). */
    cohortLabel: text("cohort_label"),
    /** Exposure summary at last computation: { sessions, independentObservations, meetsDefinition } */
    exposure: jsonb("exposure").notNull().default({}),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_mpart_protocol_learner").on(t.protocolId, t.learnerId),
    index("idx_mpart_protocol_stage").on(t.protocolId, t.stage),
  ],
);

export const MEASUREMENT_EVIDENCE_CLASSES = ["independent", "supported", "barrier", "unassessed"] as const;
export const MEASUREMENT_WINDOWS = ["baseline", "follow_up", "delayed"] as const;

export const measurementObservations = pgTable(
  "measurement_observations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    protocolId: uuid("protocol_id")
      .notNull()
      .references(() => measurementProtocols.id, { onDelete: "cascade" }),
    participantId: uuid("participant_id")
      .notNull()
      .references(() => measurementParticipants.id, { onDelete: "cascade" }),
    measureId: text("measure_id").notNull(),
    window: varchar("window", { length: 16 }).notNull(),
    /** Idempotency anchor: `<participant>:<measure>:<window>:<sourceRef>` */
    observationKey: text("observation_key").notNull(),
    evidenceClass: varchar("evidence_class", { length: 16 }).notNull(),
    assessmentVersion: text("assessment_version"),
    /** Null when missing; `missingReason` says why. */
    value: real("value"),
    missingReason: text("missing_reason"),
    /** Accommodations in force (names only); do not invalidate the measure. */
    accommodations: jsonb("accommodations").notNull().default([]),
    /** { kind: 'mastery_observation'|'probe'|'external', ref } */
    source: jsonb("source").notNull().default({}),
    observedAt: timestamp("observed_at").notNull(),
    /** Correction lineage: a corrected observation supersedes this one. */
    supersededById: uuid("superseded_by_id"),
    correctionIncidentKey: text("correction_incident_key"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_mobs_key").on(t.observationKey),
    index("idx_mobs_protocol_measure").on(t.protocolId, t.measureId, t.window),
    index("idx_mobs_participant").on(t.participantId),
  ],
);

export const MEASUREMENT_REVIEWER_ROLES = ["independent_reviewer", "analyst", "data_steward"] as const;

/** Separately permissioned reviewer assignment with an independence attestation. */
export const measurementReviewerAssignments = pgTable(
  "measurement_reviewer_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    protocolId: uuid("protocol_id")
      .notNull()
      .references(() => measurementProtocols.id, { onDelete: "cascade" }),
    reviewerUserId: varchar("reviewer_user_id", { length: 128 }).notNull(),
    reviewerRole: varchar("reviewer_role", { length: 32 }).notNull(),
    /** { affiliation, conflictsDeclared: [], attestedAt } — a model identity is refused. */
    independenceAttestation: jsonb("independence_attestation").notNull().default({}),
    assignedBy: varchar("assigned_by", { length: 128 }).notNull(),
    /** active | ended */
    status: varchar("status", { length: 16 }).notNull().default("active"),
    endedAt: timestamp("ended_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("uq_mra_active")
      .on(t.protocolId, t.reviewerUserId, t.reviewerRole)
      .where(sql`${t.status} = 'active'`),
  ],
);

/** Signed, attributed review of an analysis digest. */
export const measurementReviewRecords = pgTable(
  "measurement_review_records",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    protocolId: uuid("protocol_id")
      .notNull()
      .references(() => measurementProtocols.id, { onDelete: "cascade" }),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => measurementReviewerAssignments.id),
    protocolVersion: integer("protocol_version").notNull(),
    /** The export/analysis digest the reviewer saw. */
    analysisDigest: varchar("analysis_digest", { length: 80 }).notNull(),
    /** reviewed_consistent | reviewed_with_findings | refused */
    verdict: varchar("verdict", { length: 32 }).notNull(),
    findings: jsonb("findings").notNull().default([]),
    /** HMAC over (protocolId, protocolVersion, analysisDigest, verdict, reviewerUserId, signedAt). */
    signature: varchar("signature", { length: 128 }).notNull(),
    signedAt: timestamp("signed_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_mrr_assignment_digest").on(t.assignmentId, t.analysisDigest)],
);

/** Reproducible, minimized analysis input export. */
export const measurementExports = pgTable(
  "measurement_exports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    protocolId: uuid("protocol_id")
      .notNull()
      .references(() => measurementProtocols.id, { onDelete: "cascade" }),
    protocolVersion: integer("protocol_version").notNull(),
    exportVersion: integer("export_version").notNull(),
    /** Format + suppression rules + minimization applied. */
    provenance: jsonb("provenance").notNull().default({}),
    /** Funnel denominators with unknowns preserved. */
    denominators: jsonb("denominators").notNull().default({}),
    /** Aggregated, suppressed results by measure/window/class; never per-learner values. */
    results: jsonb("results").notNull().default({}),
    /** Attrition, insufficient exposure, missingness alongside results. */
    completeness: jsonb("completeness").notNull().default({}),
    correctionHistory: jsonb("correction_history").notNull().default([]),
    /** The public claim gate this export does NOT unlock: always efficacy-metrics withdrawn until external_report. */
    claimEligibility: jsonb("claim_eligibility").notNull().default({}),
    digest: varchar("digest", { length: 80 }).notNull(),
    requestedBy: varchar("requested_by", { length: 128 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("uq_mexp_protocol_export_version").on(t.protocolId, t.exportVersion)],
);
