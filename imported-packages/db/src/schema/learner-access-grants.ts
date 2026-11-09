/**
 * Learner-scoped access grants and supporting tables.
 *
 * See docs/caregiver-therapist/06-database-schema.md. These tables are the
 * authoritative record of "who can do what on which learner under which
 * relationship". The legacy `learner_caregivers`/`learner_therapists` tables
 * (collaboration.ts) remain — they hold the per-learner invite shell. The
 * new tables sit beside them and carry the permission set, status history,
 * suspension, and revocation. A migration backfills one access-grant row
 * per accepted collaboration link.
 */
import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  jsonb,
  text,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { learners } from "./learners.js";
import { users } from "./users.js";
import { tenants } from "./tenants.js";

/**
 * One row per (granting_parent, receiving_user, learner, relationship,
 * invitation_source). A user can hold multiple grants for the same learner
 * if (and only if) they cover different relationships — e.g. a co-parent
 * who is ALSO a parent-invited therapist for the same child.
 */
export const learnerAccessGrants = pgTable(
  "learner_access_grants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** The parent or district admin who issued this grant. */
    grantedBy: uuid("granted_by")
      .references(() => users.id)
      .notNull(),
    /** The user the grant authorizes. */
    userId: uuid("user_id")
      .references(() => users.id)
      .notNull(),
    /**
     * `caregiver` | `district_therapist` | `parent_invited_therapist`
     * | `district_teacher` | `parent_invited_teacher` | `guardian`
     * (mirrors `RelationshipKind` in @aivo/security).
     */
    relationship: varchar("relationship", { length: 32 }).notNull(),
    /**
     * `parent_invited` | `district` | `sso_rostered` | `platform_seeded`.
     * Mirrors the `source` discriminator on `learner_teachers` and is the
     * single thing that decides whether parent-controlled permission
     * editing applies.
     */
    invitationSource: varchar("invitation_source", { length: 24 }).notNull(),
    /**
     * `DRAFT` | `PENDING` | `ACCEPTED` | `DECLINED` | `EXPIRED`
     * | `CANCELLED` | `SUSPENDED` | `REVOKED`.
     */
    status: varchar("status", { length: 16 }).default("PENDING").notNull(),
    /** Which preset (if any) seeded the permission set. */
    preset: varchar("preset", { length: 64 }),
    /** Optional district/school the grant is anchored to. */
    organizationId: uuid("organization_id"),
    schoolId: uuid("school_id"),
    /** Free-text reason field on revoke/suspend (audit-friendly). */
    statusReason: text("status_reason"),
    effectiveAt: timestamp("effective_at").defaultNow().notNull(),
    expiresAt: timestamp("expires_at"),
    suspendedAt: timestamp("suspended_at"),
    revokedAt: timestamp("revoked_at"),
    revokedBy: uuid("revoked_by").references(() => users.id),
    /** FK to the legacy collaboration row when backfilled. */
    legacyInviteId: uuid("legacy_invite_id"),
    /** Optional consent record id, when consent is part of the grant. */
    consentRecordId: uuid("consent_record_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_lag_user_learner").on(table.userId, table.learnerId),
    index("idx_lag_tenant_status").on(table.tenantId, table.status),
    index("idx_lag_learner_relationship").on(table.learnerId, table.relationship),
    // A user may hold multiple grants for one learner only when relationships
    // differ. This index makes "active grant lookups" O(1) and stops a buggy
    // mutation from inserting two ACCEPTED grants of the same relationship.
    uniqueIndex("uniq_lag_active_relationship")
      .on(table.userId, table.learnerId, table.relationship, table.invitationSource)
      .where(sql`status IN ('PENDING','ACCEPTED','SUSPENDED')`),
  ],
);

/**
 * Permission rows per grant. Storing one row per permission instead of a
 * jsonb array makes server-side filtering ("which learners can this user
 * see assignments for?") a join, not a per-row jsonb scan.
 */
export const accessGrantPermissions = pgTable(
  "access_grant_permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    grantId: uuid("grant_id")
      .references(() => learnerAccessGrants.id, { onDelete: "cascade" })
      .notNull(),
    /** Catalogue key, e.g. `caregiver.message.teacher`. */
    permissionKey: varchar("permission_key", { length: 96 }).notNull(),
    /**
     * `clinical` | `health` | `iep_record` | `education_record` |
     * `legal_consent`. Null when the permission is not sensitive.
     */
    sensitiveCategory: varchar("sensitive_category", { length: 32 }),
    grantedBy: uuid("granted_by")
      .references(() => users.id)
      .notNull(),
    grantedAt: timestamp("granted_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uniq_grant_perm_key").on(table.grantId, table.permissionKey),
    index("idx_grant_perm_grant").on(table.grantId),
  ],
);

/**
 * Outbound invitation envelopes for caregivers and therapists. One
 * invitation can produce zero or one `learner_access_grants` row when
 * accepted. Holds the recipient identity, single-use token, expiry, and
 * its mapping to the grant on acceptance.
 */
export const accessInvitations = pgTable(
  "access_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    /** `caregiver` | `parent_invited_therapist` | `district_therapist`. */
    relationship: varchar("relationship", { length: 32 }).notNull(),
    invitationSource: varchar("invitation_source", { length: 24 }).notNull(),
    invitedBy: uuid("invited_by")
      .references(() => users.id)
      .notNull(),
    /** Recipient email (normalized lowercase) or phone (E.164). */
    recipientEmail: varchar("recipient_email", { length: 255 }),
    recipientPhone: varchar("recipient_phone", { length: 32 }),
    /** Existing user the invite was matched to, when present. */
    recipientUserId: uuid("recipient_user_id").references(() => users.id),
    /** Optional preset seeded into the resulting grant on accept. */
    preset: varchar("preset", { length: 64 }),
    /** Pre-staged permission set (subset of catalogue keys). */
    permissions: jsonb("permissions").default([]),
    /**
     * `DRAFT` | `PENDING` | `ACCEPTED` | `DECLINED` | `EXPIRED`
     * | `CANCELLED`.
     */
    status: varchar("status", { length: 16 }).default("PENDING").notNull(),
    /** SHA-256 hex of the single-use invitation token. */
    tokenHash: varchar("token_hash", { length: 128 }),
    /**
     * SHA-256 hex of the token this invitation was CONSUMED with (accepted /
     * declined / cancelled). `token_hash` is cleared at consumption so the
     * token can never accept again; this column keeps the link recognisable
     * afterwards so the intended recipient can resolve the exact invitation's
     * terminal state (a lost 201, a revoked link) without re-accepting. It is
     * never consulted by any acceptance path — status is the single-use gate —
     * and it holds a hash, never a raw token.
     */
    consumedTokenHash: varchar("consumed_token_hash", { length: 128 }),
    /** Public-facing short reference id (used in audit/UX). */
    publicRef: varchar("public_ref", { length: 16 }),
    expiresAt: timestamp("expires_at"),
    acceptedAt: timestamp("accepted_at"),
    declinedAt: timestamp("declined_at"),
    cancelledAt: timestamp("cancelled_at"),
    /** When acceptance produced a grant, the grant id. */
    grantId: uuid("grant_id").references(() => learnerAccessGrants.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_inv_tenant_status").on(table.tenantId, table.status),
    index("idx_inv_recipient_email").on(table.recipientEmail),
    index("idx_inv_learner").on(table.learnerId),
    uniqueIndex("uniq_inv_token_hash").on(table.tokenHash),
    index("idx_inv_consumed_token_hash").on(table.consumedTokenHash),
  ],
);

/**
 * Caseload assignment for district therapists. One row per
 * (therapist_user_id, organization_id, learner_id). The policy resolver
 * uses presence of an active row, not the therapist's general role.
 */
export const caseloadAssignments = pgTable(
  "caseload_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    therapistUserId: uuid("therapist_user_id")
      .references(() => users.id)
      .notNull(),
    learnerId: uuid("learner_id")
      .references(() => learners.id)
      .notNull(),
    organizationId: uuid("organization_id"),
    schoolId: uuid("school_id"),
    /** `active` | `paused` | `ended`. */
    status: varchar("status", { length: 16 }).default("active").notNull(),
    assignedBy: uuid("assigned_by")
      .references(() => users.id)
      .notNull(),
    assignedAt: timestamp("assigned_at").defaultNow().notNull(),
    endedAt: timestamp("ended_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uniq_caseload_active")
      .on(table.therapistUserId, table.learnerId, table.organizationId)
      .where(sql`status = 'active'`),
    index("idx_caseload_therapist").on(table.therapistUserId, table.status),
    index("idx_caseload_learner").on(table.learnerId, table.status),
  ],
);

/**
 * Append-only history of grant status changes. Every `INSERT`/`UPDATE` on
 * `learner_access_grants.status` writes one row here so the parent UI can
 * render an activity feed.
 */
export const relationshipStatusHistory = pgTable(
  "relationship_status_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    grantId: uuid("grant_id")
      .references(() => learnerAccessGrants.id, { onDelete: "cascade" })
      .notNull(),
    fromStatus: varchar("from_status", { length: 16 }),
    toStatus: varchar("to_status", { length: 16 }).notNull(),
    actorUserId: uuid("actor_user_id").references(() => users.id),
    reason: text("reason"),
    occurredAt: timestamp("occurred_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_rsh_grant").on(table.grantId, table.occurredAt),
  ],
);

/**
 * Suspend/restore/revoke audit. Subset of relationship_status_history that
 * focuses on revocations and carries the explicit acting user + reason.
 */
export const accessRevocations = pgTable(
  "access_revocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .references(() => tenants.id)
      .notNull(),
    grantId: uuid("grant_id")
      .references(() => learnerAccessGrants.id, { onDelete: "cascade" })
      .notNull(),
    /** `suspend` | `restore` | `revoke`. */
    kind: varchar("kind", { length: 16 }).notNull(),
    actorUserId: uuid("actor_user_id")
      .references(() => users.id)
      .notNull(),
    reason: text("reason"),
    occurredAt: timestamp("occurred_at").defaultNow().notNull(),
  },
  (table) => [
    index("idx_ar_grant").on(table.grantId),
  ],
);

export type LearnerAccessGrant = typeof learnerAccessGrants.$inferSelect;
export type LearnerAccessGrantInsert = typeof learnerAccessGrants.$inferInsert;
export type AccessGrantPermission = typeof accessGrantPermissions.$inferSelect;
export type AccessInvitation = typeof accessInvitations.$inferSelect;
export type AccessInvitationInsert = typeof accessInvitations.$inferInsert;
export type CaseloadAssignment = typeof caseloadAssignments.$inferSelect;
