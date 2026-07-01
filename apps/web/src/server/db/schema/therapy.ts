/**
 * Therapy session notes — the persisted record behind the therapist Sessions
 * surface (F-37b). Each row is a note a therapist wrote against a scheduled/past
 * therapy session for one of their assigned learners.
 *
 * Access is relationship-scoped server-side (server/core/scope.ts): a therapist
 * may only read/write notes for learners on their caseload. Tenant-scoped like
 * every domain table so notes never leak across tenants.
 */
import { pgTable, text, index } from "drizzle-orm/pg-core";
import { pk, tenantCol, createdAt, updatedAt } from "./_shared";

/** A therapist's note for a specific therapy session + learner. */
export const therapySessionNotes = pgTable(
  "therapy_session_notes",
  {
    id: pk(),
    tenantId: tenantCol(),
    learnerId: text("learner_id").notNull(),
    sessionId: text("session_id").notNull(), // the therapy session this note belongs to
    therapistId: text("therapist_id").notNull(), // authoring therapist (people.id / identity user id)
    kind: text("kind").notNull().default("note"), // note | prep
    body: text("body").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("therapy_session_notes_session_idx").on(t.tenantId, t.sessionId),
    index("therapy_session_notes_learner_idx").on(t.tenantId, t.learnerId),
    index("therapy_session_notes_therapist_idx").on(t.tenantId, t.therapistId),
  ],
);

export type TherapySessionNote = typeof therapySessionNotes.$inferSelect;
