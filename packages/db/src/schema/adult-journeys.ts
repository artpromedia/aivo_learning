import { sql } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  index,
  unique,
  uniqueIndex,
  check,
  foreignKey,
} from 'drizzle-orm/pg-core';
import { schools } from './schools.js';
import { learners } from './learners.js';
import { tenants } from './tenants.js';
import { users } from './users.js';
import { classroomEnrollments } from './district.js';

export const verifiedParentMemberships = pgTable(
  'verified_parent_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    source: varchar('source', { length: 16 }).notNull(),
    authorityBasis: varchar('authority_basis', { length: 32 }).notNull(),
    status: varchar('status', { length: 16 }).notNull().default('active'),
    revision: integer('revision').notNull().default(1),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull().defaultNow(),
    grantedBy: uuid('granted_by').references(() => users.id),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    removedBy: uuid('removed_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('verified_parent_one_active')
      .on(t.tenantId, t.learnerId, t.userId, t.source)
      .where(sql`${t.status} = 'active'`),
    index('verified_parent_user_idx').on(t.tenantId, t.userId, t.status),
    unique('verified_parent_scope').on(t.id, t.tenantId, t.learnerId, t.source),
    check('verified_parent_source_chk', sql`${t.source} IN ('family','district')`),
    check(
      'verified_parent_basis_chk',
      sql`${t.authorityBasis} IN ('family_onboarding','district_roster_confirmation','verified_parent_promotion','legacy_owner_backfill')`,
    ),
    check('verified_parent_status_chk', sql`${t.status} IN ('active','removed')`),
    check('verified_parent_revision_chk', sql`${t.revision} > 0`),
  ],
);

export const districtGuardianRosterContacts = pgTable(
  'district_guardian_roster_contacts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    schoolId: uuid('school_id').notNull(),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'cascade' }),
    guardianEmail: varchar('guardian_email', { length: 320 }).notNull(),
    guardianUserId: uuid('guardian_user_id').references(() => users.id),
    standing: varchar('standing', { length: 20 }).notNull().default('verified'),
    rosterRevision: varchar('roster_revision', { length: 64 }).notNull(),
    sourceSystem: varchar('source_system', { length: 64 }).notNull().default('sis_roster'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
    validUntil: timestamp('valid_until', { withTimezone: true }).notNull(),
    importedBy: uuid('imported_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'district_guardian_roster_school_fk',
      columns: [t.schoolId, t.tenantId],
      foreignColumns: [schools.id, schools.tenantId],
    }),
    index('district_guardian_roster_lookup_idx').on(t.tenantId, t.learnerId, t.guardianEmail),
    check(
      'district_guardian_roster_standing_chk',
      sql`${t.standing} IN ('verified','pending','withdrawn','declined','expired')`,
    ),
    check('district_guardian_roster_window_chk', sql`${t.validUntil} > ${t.issuedAt}`),
  ],
);

export const adultGuardianContactRequests = pgTable(
  'adult_guardian_contact_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    schoolId: uuid('school_id').notNull(),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'cascade' }),
    enrollmentId: uuid('enrollment_id')
      .notNull()
      .references(() => classroomEnrollments.id),
    requestedBy: uuid('requested_by')
      .notNull()
      .references(() => users.id),
    recipientEmail: varchar('recipient_email', { length: 320 }).notNull(),
    recipientLabel: varchar('recipient_label', { length: 160 }).notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    parentDecision: varchar('parent_decision', { length: 32 }),
    decidedBy: uuid('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    revision: integer('revision').notNull().default(1),
    operationId: varchar('operation_id', { length: 96 }).notNull(),
    deliveries: jsonb('deliveries').notNull().default(sql`'[]'::jsonb`),
    replacementRequested: boolean('replacement_requested').notNull().default(false),
    acceptedUserId: uuid('accepted_user_id').references(() => users.id),
    membershipId: uuid('membership_id').references(() => verifiedParentMemberships.id),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'adult_guardian_req_school_fk',
      columns: [t.schoolId, t.tenantId],
      foreignColumns: [schools.id, schools.tenantId],
    }),
    unique('adult_guardian_req_operation_uq').on(t.tenantId, t.learnerId, t.requestedBy, t.operationId),
    index('adult_guardian_req_token_idx').on(t.tokenHash),
    index('adult_guardian_req_learner_idx').on(t.tenantId, t.learnerId, t.status),
    check(
      'adult_guardian_req_status_chk',
      sql`${t.status} IN ('pending','accepted','declined','withdrawn','expired')`,
    ),
    check(
      'adult_guardian_req_parent_decision_chk',
      sql`${t.parentDecision} IS NULL OR ${t.parentDecision} IN ('offered_by_current_parent','declined_by_current_parent')`,
    ),
    check('adult_guardian_req_revision_chk', sql`${t.revision} > 0`),
  ],
);

export const adultJourneyMemberships = pgTable(
  'adult_journey_memberships',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'cascade' }),
    source: varchar('source', { length: 16 }).notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    role: varchar('role', { length: 20 }).notNull(),
    originLabel: varchar('origin_label', { length: 160 }).notNull(),
    scopes: text('scopes').array().notNull().default(sql`ARRAY[]::text[]`),
    durationId: varchar('duration_id', { length: 32 }).notNull().default('ongoing'),
    status: varchar('status', { length: 16 }).notNull().default('active'),
    revision: integer('revision').notNull().default(1),
    grantedBy: uuid('granted_by')
      .notNull()
      .references(() => users.id),
    coParentProof: varchar('co_parent_proof', { length: 32 }),
    stopRequestedAt: timestamp('stop_requested_at', { withTimezone: true }),
    stopRequestedBy: uuid('stop_requested_by').references(() => users.id),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    removedBy: uuid('removed_by').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('adult_journey_member_one_active')
      .on(t.tenantId, t.learnerId, t.source, t.userId, t.role)
      .where(sql`${t.status} = 'active'`),
    index('adult_journey_member_user_idx').on(t.tenantId, t.userId, t.status),
    check('adult_journey_member_source_chk', sql`${t.source} IN ('family','district')`),
    check(
      'adult_journey_member_role_chk',
      sql`${t.role} IN ('second','teacher','caregiver','therapist')`,
    ),
    check('adult_journey_member_status_chk', sql`${t.status} IN ('active','removed')`),
    check('adult_journey_member_revision_chk', sql`${t.revision} > 0`),
    check(
      'adult_journey_member_proof_chk',
      sql`${t.coParentProof} IS NULL OR ${t.coParentProof} IN ('ordinary-offer','proof-requested','independently-verified')`,
    ),
  ],
);

export const adultJourneyInvitations = pgTable(
  'adult_journey_invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'cascade' }),
    source: varchar('source', { length: 16 }).notNull(),
    flow: varchar('flow', { length: 24 }).notNull(),
    issuerUserId: uuid('issuer_user_id')
      .notNull()
      .references(() => users.id),
    recipientEmail: varchar('recipient_email', { length: 320 }).notNull(),
    recipientLabel: varchar('recipient_label', { length: 160 }).notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    scopes: text('scopes').array().notNull().default(sql`ARRAY[]::text[]`),
    durationId: varchar('duration_id', { length: 32 }).notNull().default('ongoing'),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    revision: integer('revision').notNull().default(1),
    operationId: varchar('operation_id', { length: 96 }).notNull(),
    deliveries: jsonb('deliveries').notNull().default(sql`'[]'::jsonb`),
    replacementRequested: boolean('replacement_requested').notNull().default(false),
    acceptedUserId: uuid('accepted_user_id').references(() => users.id),
    membershipId: uuid('membership_id').references(() => adultJourneyMemberships.id),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('adult_journey_inv_operation_uq').on(t.tenantId, t.learnerId, t.source, t.operationId),
    index('adult_journey_inv_token_idx').on(t.tokenHash),
    index('adult_journey_inv_learner_idx').on(t.tenantId, t.learnerId, t.source, t.status),
    check('adult_journey_inv_source_chk', sql`${t.source} IN ('family','district')`),
    check(
      'adult_journey_inv_flow_chk',
      sql`${t.flow} IN ('parent-teacher','parent-second','parent-caregiver','parent-therapist')`,
    ),
    check(
      'adult_journey_inv_status_chk',
      sql`${t.status} IN ('pending','accepted','declined','withdrawn','expired')`,
    ),
    check('adult_journey_inv_revision_chk', sql`${t.revision} > 0`),
  ],
);

export const familyOnboardingRequests = pgTable(
  'family_onboarding_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    learnerName: varchar('learner_name', { length: 120 }).notNull(),
    learnerId: uuid('learner_id').references(() => learners.id, { onDelete: 'set null' }),
    declaredAuthorized: boolean('declared_authorized').notNull().default(false),
    status: varchar('status', { length: 24 }).notNull().default('ready'),
    message: text('message'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('family_onboarding_user_idx').on(t.tenantId, t.userId, t.createdAt),
    check(
      'family_onboarding_status_chk',
      sql`${t.status} IN ('verification-pending','correction-needed','ready')`,
    ),
  ],
);

export const adultPersonalSettings = pgTable(
  'adult_personal_settings',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    emailAlerts: boolean('email_alerts').notNull().default(true),
    pushAlerts: boolean('push_alerts').notNull().default(false),
    revision: integer('revision').notNull().default(1),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check('adult_personal_settings_revision_chk', sql`${t.revision} > 0`)],
);

export const householdOwnershipCases = pgTable(
  'household_ownership_cases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    householdOwnerId: uuid('household_owner_id')
      .notNull()
      .references(() => users.id),
    kind: varchar('kind', { length: 16 }).notNull(),
    proposedSuccessorId: uuid('proposed_successor_id').references(() => users.id),
    // DB column learner_ids (0435): the shared erasure-fence function and
    // 0353's fence loop recognize the roster array by that name.
    affectedLearnerIds: uuid('learner_ids').array().notNull(),
    successorVerifiedAllLearners: boolean('successor_verified_all_learners').notNull().default(false),
    status: varchar('status', { length: 16 }).notNull().default('pending'),
    revision: integer('revision').notNull().default(1),
    reviewerUserId: uuid('reviewer_user_id').references(() => users.id),
    decisionNote: text('decision_note'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('household_ownership_one_pending')
      .on(t.tenantId, t.householdOwnerId)
      .where(sql`${t.status} = 'pending'`),
    index('household_ownership_owner_idx').on(t.tenantId, t.householdOwnerId, t.createdAt),
    check('household_ownership_kind_chk', sql`${t.kind} IN ('transfer','closure')`),
    check(
      'household_ownership_status_chk',
      sql`${t.status} IN ('pending','approved','declined','canceled')`,
    ),
    check(
      'household_ownership_successor_chk',
      sql`(${t.kind} = 'transfer' AND ${t.proposedSuccessorId} IS NOT NULL) OR (${t.kind} = 'closure' AND ${t.proposedSuccessorId} IS NULL)`,
    ),
    check('household_ownership_revision_chk', sql`${t.revision} > 0`),
  ],
);

export const adultJourneyAudit = pgTable(
  'adult_journey_audit',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid('learner_id').references(() => learners.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => users.id),
    targetType: varchar('target_type', { length: 32 }).notNull(),
    targetId: uuid('target_id').notNull(),
    operation: varchar('operation', { length: 48 }).notNull(),
    metadata: jsonb('metadata').notNull().default(sql`'{}'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('adult_journey_audit_target_idx').on(t.tenantId, t.targetType, t.targetId, t.createdAt),
  ],
);
