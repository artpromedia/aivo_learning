import {
  date,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";
import { curriculumDocuments, curriculumVersions } from "./curriculum-alignment.js";

/**
 * Direct weekly lesson plans (CC-14 / D07, 2026-09-17) — the teacher's
 * "this week we're working on…" layer for homeschool, out-of-school and
 * no-LMS classes. A complete operating mode: no LMS connection, provider
 * grant, external course id or fictitious enrollment is ever required.
 *
 * Lifecycle (`state`):
 *   PROCESSING       — document received, durable extraction pending
 *   NEEDS_CORRECTION — validation found EXACTLY the fields named in
 *                      `needs_correction` missing/unreadable (never
 *                      invented dates or objectives)
 *   READY            — validated; ACTIVE/SCHEDULED/EXPIRED are computed
 *                      from the week window at read time, so future plans
 *                      activate at their effective boundary with no job,
 *                      and expired plans can never render as current
 *   CONFLICT         — overlaps another live plan for the same scope +
 *                      subject; an EXPLICIT pick resolves it (newest never
 *                      silently wins)
 *   SUPERSEDED       — lost an explicit conflict pick or was replaced
 *   WITHDRAWN        — teacher withdrew it
 * Ordinary save + successful validation activates the applicable revision
 * WITHOUT a teacher approval step. Corrections bump `revision` in place
 * (targets re-resolve from live rows); a SUPERSEDED/WITHDRAWN plan is
 * terminal — delayed jobs and late corrections cannot reactivate it.
 *
 * Authority is the actor→scope relationship at request time (classroom
 * ownership or an ACCEPTED learner-teacher grant) — never a role claim or
 * a name inside an uploaded document. `source_fingerprint` pins the exact
 * content a revision was validated from.
 */
export const weeklyPlans = pgTable(
  "weekly_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    /** LEARNER | CLASSROOM */
    scopeType: varchar("scope_type", { length: 16 }).notNull(),
    scopeId: uuid("scope_id").notNull(),
    subject: varchar("subject", { length: 64 }).notNull(),
    /** Linked syllabus (PUBLISHED curriculum version), when one exists. */
    curriculumVersionId: uuid("curriculum_version_id").references(() => curriculumVersions.id),
    /** Uploaded source document, when the plan came from a file. */
    documentId: uuid("document_id").references(() => curriculumDocuments.id),
    /** sha256 of the exact content this revision validated from. */
    sourceFingerprint: varchar("source_fingerprint", { length: 80 }),
    timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
    weekStart: date("week_start"),
    weekEnd: date("week_end"),
    /** [{ orderIndex, text, syllabusUnitId?, syllabusObjectiveId?, sourceAnchor? }] */
    objectives: jsonb("objectives").notNull().default([]),
    /** [{ title, url }] */
    resourceLinks: jsonb("resource_links").notNull().default([]),
    /** PROCESSING | NEEDS_CORRECTION | READY | CONFLICT | SUPERSEDED | WITHDRAWN */
    state: varchar("state", { length: 24 }).notNull().default("PROCESSING"),
    /** { missing: ["weekOf"|"objectives"], reason? } — asks ONLY what's missing. */
    needsCorrection: jsonb("needs_correction").notNull().default({}),
    /** The live plan this one collided with while in CONFLICT. */
    conflictWithId: uuid("conflict_with_id"),
    revision: integer("revision").notNull().default(1),
    /** Append-only: [{ at, from, to, actorId?, reason?, fields? }]. */
    statusEvents: jsonb("status_events").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("weekly_plans_scope_idx").on(t.tenantId, t.scopeType, t.scopeId, t.subject, t.weekStart),
    index("weekly_plans_state_idx").on(t.tenantId, t.state),
    index("weekly_plans_document_idx").on(t.documentId),
  ],
);
