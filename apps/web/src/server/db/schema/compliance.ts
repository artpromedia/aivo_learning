/**
 * Compliance (Phase 3, PROMPT 3) — COPPA verifiable parental consent + FERPA data-subject requests.
 *
 * `consents` is the COPPA record: a guardian's verifiable consent for a learner, scoped, auditable,
 * and revocable. No child-facing AI may run without an active consent (enforced in the brain teach
 * gate). `data_subject_requests` logs FERPA data-rights actions (export/correction/erasure) for the
 * SOC 2 evidence trail.
 */
import { pgTable, text, timestamp, index, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

/**
 * Data Processing Agreement (DPA) sign-off per district/tenant (PRD gap H — enterprise compliance).
 * Each row is a tenant's acceptance of a DPA template version: pending → signed (by a named admin,
 * timestamped) → revoked. `evidence_ref` points to the stored counter-signed PDF / DocuSign envelope
 * for the SOC 2 evidence trail. Every transition is appended to the audit chain.
 */
export const dpaAgreements = pgTable(
  "dpa_agreements",
  {
    id: pk(),
    tenantId: tenantCol(),
    districtName: text("district_name").notNull(),
    version: text("version").notNull(), // DPA template version (e.g. "2026-v1")
    status: text("status").notNull().default("pending"), // pending | signed | revoked
    signedByUserId: text("signed_by_user_id").notNull().default(""),
    signedByName: text("signed_by_name").notNull().default(""),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    evidenceRef: text("evidence_ref").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("dpa_tenant_status_idx").on(t.tenantId, t.status)],
);

export const consents = pgTable(
  "consents",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    guardianId: text("guardian_id").notNull(),
    scope: text("scope").notNull().default("ai_tutoring,data_processing"),
    // verifiable method (COPPA §312.5(b)): signed_form | credit_card | gov_id | district_authority
    method: text("method").notNull().default("district_authority"),
    // active | revoked | superseded (replaced by a newer decision of the same
    // authority — not active; migration 0073).
    status: text("status").notNull().default("active"),
    evidenceRef: text("evidence_ref").notNull().default(""),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    /**
     * WHO DECIDED (migration 0073): `guardian` — a guardian of the learner — or
     * `district` — the organisation's permission (method district_authority).
     * Two different facts, kept apart: a district's permission is never
     * recorded as a guardian's consent, and neither is the learner's assent.
     */
    decisionAuthority: text("decision_authority").notNull().default("guardian"),
    /** The consent policy the decision was recorded under. NULL = recorded
     *  before 0073 (not known, never guessed). */
    policyVersion: text("policy_version"),
    /** The decision that replaced this one (status = 'superseded'). */
    supersededBy: text("superseded_by"),
    createdAt: createdAt(),
  },
  (t) => [
    index("consent_learner_idx").on(t.tenantId, t.learnerId),
    // One ACTIVE decision per authority per learner: a withdrawal can never
    // miss a duplicate active row (migration 0073).
    uniqueIndex("consent_one_active_per_authority_uq")
      .on(t.tenantId, t.learnerId, t.decisionAuthority)
      .where(sql`"status" = 'active'`),
  ],
);

export const dataSubjectRequests = pgTable(
  "data_subject_requests",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    kind: text("kind").notNull(), // export | correction | deletion
    requestedBy: text("requested_by").notNull().default(""),
    status: text("status").notNull().default("completed"), // pending | completed
    detail: text("detail").notNull().default(""),
    createdAt: createdAt(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("dsr_learner_idx").on(t.tenantId, t.learnerId)],
);

/**
 * Append-only consent ledger — an immutable history of every grant/revoke (the `consents` table holds
 * current status; this holds the verifiable timeline for audits + DSAR export). Ported from the legacy
 * consent-ledger-svc.
 */
export const consentEvents = pgTable(
  "consent_events",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    guardianId: text("guardian_id").notNull().default(""),
    event: text("event").notNull(), // granted | revoked | superseded
    method: text("method").notNull().default(""),
    scope: text("scope").notNull().default(""),
    actorId: text("actor_id").notNull().default(""),
    /** The authority of the decision the event is about ('' = before 0073). */
    decisionAuthority: text("decision_authority").notNull().default(""),
    /** The consent policy in force for the event ('' = before 0073). */
    policyVersion: text("policy_version").notNull().default(""),
    /** The `consents` row the event is about ('' = before 0073). */
    consentId: text("consent_id").notNull().default(""),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("consent_event_idx").on(t.tenantId, t.learnerId)],
);

/**
 * Self-serve account deletion REQUEST queue (migration 0047; store compliance —
 * Apple App Review 5.1.1(v) + Google Play account-deletion policy). An account
 * OWNER (parent / teacher / therapist / caregiver; never a learner session)
 * queues, reads, and cancels a deletion request for their OWN account via
 * `/api/account/deletion-request`. Inserting a row deletes NOTHING — execution
 * stays with the admin-gated erasure workflow (FERPA/tenant governance), with
 * a published 30-day completion SLA (content/legal/delete-account.md §4).
 * Lifecycle: pending → processing → completed, or pending → cancelled. The
 * partial unique index keeps at most ONE open (pending|processing) request per
 * user — the idempotency anchor for the create call.
 */
export const accountDeletionRequests = pgTable(
  "account_deletion_requests",
  {
    id: pk(),
    tenantId: tenantCol(),
    /** Account owner (session userId) the request covers. */
    userId: text("user_id").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    status: text("status").notNull().default("pending"), // pending | processing | completed | cancelled
    scope: text("scope").notNull().default("account"),
    reason: text("reason"),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    processedAt: timestamp("processed_at", { withTimezone: true }),
    processedBy: text("processed_by"),
    /** Operator context captured at request time (learner enumeration, notes). */
    notes: text("notes"),
  },
  (t) => [
    index("account_deletion_tenant_status_idx").on(t.tenantId, t.status),
    uniqueIndex("account_deletion_open_per_user_uq")
      .on(t.userId)
      .where(sql`status in ('pending', 'processing')`),
  ],
);

export type DpaAgreementRow = typeof dpaAgreements.$inferSelect;
export type ConsentRow = typeof consents.$inferSelect;
export type DataSubjectRequestRow = typeof dataSubjectRequests.$inferSelect;
export type ConsentEventRow = typeof consentEvents.$inferSelect;
export type AccountDeletionRequestRow = typeof accountDeletionRequests.$inferSelect;
