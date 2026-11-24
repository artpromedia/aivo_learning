import { sql } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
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
import { classroomEnrollments, staffAssignments } from './district.js';

export const schoolSupportMemberships = pgTable(
  'school_support_memberships',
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
    enrollmentEpoch: uuid('enrollment_epoch').notNull().defaultRandom(),
    instruction: varchar('instruction', { length: 500 }),
    staffUserId: uuid('staff_user_id')
      .notNull()
      .references(() => users.id),
    staffAssignmentId: uuid('staff_assignment_id')
      .notNull()
      .references(() => staffAssignments.id),
    staffAssignedAt: timestamp('staff_assigned_at').notNull(),
    role: varchar('role', { length: 20 }).notNull(),
    provisionedBy: uuid('provisioned_by')
      .notNull()
      .references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    revision: integer('revision').notNull().default(1),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    revokedBy: uuid('revoked_by').references(() => users.id),
  },
  (t) => [
    uniqueIndex('school_support_one_active')
      .on(t.tenantId, t.schoolId, t.learnerId, t.staffUserId)
      .where(sql`${t.revokedAt} IS NULL`),
    index('school_support_assignee')
      .on(t.tenantId, t.staffUserId)
      .where(sql`${t.revokedAt} IS NULL`),
    unique('school_support_membership_scope').on(t.id, t.tenantId, t.learnerId),
    foreignKey({
      name: 'school_support_school_tenant',
      columns: [t.schoolId, t.tenantId],
      foreignColumns: [schools.id, schools.tenantId],
    }),
    check('school_support_allowed_role', sql`${t.role} IN ('therapist','aide','intervention')`),
    check('school_support_positive_revision', sql`${t.revision}>0`),
  ],
);
export const schoolSupportNotes = pgTable(
  'school_support_notes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    membershipId: uuid('membership_id').notNull(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => users.id),
    body: text('body').notNull(),
    clientRequestId: varchar('client_request_id', { length: 96 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'school_support_note_scope',
      columns: [t.membershipId, t.tenantId, t.learnerId],
      foreignColumns: [
        schoolSupportMemberships.id,
        schoolSupportMemberships.tenantId,
        schoolSupportMemberships.learnerId,
      ],
    }).onDelete('cascade'),
    unique('school_support_note_operation').on(t.membershipId, t.authorId, t.clientRequestId),
    check('school_support_note_length', sql`length(btrim(${t.body})) BETWEEN 1 AND 2000`),
  ],
);
export const schoolSupportAudit = pgTable(
  'school_support_audit',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id),
    learnerId: uuid('learner_id')
      .notNull()
      .references(() => learners.id, { onDelete: 'cascade' }),
    membershipId: uuid('membership_id').notNull(),
    actorId: uuid('actor_id')
      .notNull()
      .references(() => users.id),
    operation: varchar('operation', { length: 24 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'school_support_audit_scope',
      columns: [t.membershipId, t.tenantId, t.learnerId],
      foreignColumns: [
        schoolSupportMemberships.id,
        schoolSupportMemberships.tenantId,
        schoolSupportMemberships.learnerId,
      ],
    }).onDelete('cascade'),
    check(
      'school_support_audit_operation',
      sql`${t.operation} IN ('provision','revoke','expire','record_note')`,
    ),
  ],
);
