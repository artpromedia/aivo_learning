-- ============================================================================
-- GL-F06 — one canonical therapy session note.
-- ============================================================================
-- Four disconnected note paths existed, with no common completion operation:
--
--   * the web therapist Notes page POSTed a COLLABORATION INSIGHT, carrying no
--     sessionId at all;
--   * the mobile therapist Notes screen POSTed a CAREGIVER OBSERVATION,
--     likewise sessionless;
--   * the notes-due badge counted `therapy_sessions.notes` being blank;
--   * and a fourth route (apps/web /api/therapist/session-notes) wrote to a
--     table of the same name in the web BFF's OWN, SEPARATE database — which
--     by construction can never clear that badge or appear in the other
--     client's history.
--
-- So a therapist could save a note successfully and still be told the
-- session's note was outstanding, and a note written on one client was
-- invisible on the other.
--
-- This table is the single session-note domain. `therapy_sessions.notes`
-- remains as a MIRROR of the current final note, written in the same
-- transaction, so the badge query and the existing note-form writer in
-- services/family-svc/src/routes/family-goals.ts stay correct without a
-- second source of truth.
--
-- Amendments are append-only: finalizing again inserts a row that SUPERSEDES
-- the prior final one (version + 1, supersedes_id set) rather than
-- overwriting it, because a clinical record keeps its history.
--
-- Two partial unique indexes carry real rules:
--   * one DRAFT per (session, author) — a draft is a working copy, not a log;
--   * (session, author, client_request_id) — a retried submit is the SAME
--     note, so a double-tap or a network retry cannot create a duplicate
--     clinical record.
--
-- Additive: no existing table or column changes.

CREATE TABLE IF NOT EXISTS "therapy_session_note_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL,
  "learner_id" uuid NOT NULL,
  "session_id" uuid NOT NULL,
  "author_user_id" uuid NOT NULL,
  "author_link_id" uuid,
  "state" varchar(16) DEFAULT 'draft' NOT NULL,
  "visibility" varchar(24) DEFAULT 'care_team' NOT NULL,
  "body" text NOT NULL,
  "structured" jsonb DEFAULT '{}'::jsonb,
  "version" integer DEFAULT 1 NOT NULL,
  "supersedes_id" uuid,
  "client_request_id" varchar(64),
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

DO $$ BEGIN
  ALTER TABLE "therapy_session_note_entries"
    ADD CONSTRAINT "therapy_session_note_entries_tenant_id_tenants_id_fk"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "therapy_session_note_entries"
    ADD CONSTRAINT "therapy_session_note_entries_session_id_therapy_sessions_id_fk"
    FOREIGN KEY ("session_id") REFERENCES "therapy_sessions"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "therapy_session_note_entries"
    ADD CONSTRAINT "therapy_session_note_entries_author_link_id_learner_therapists_id_fk"
    FOREIGN KEY ("author_link_id") REFERENCES "learner_therapists"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "therapy_session_note_entries"
    ADD CONSTRAINT "therapy_session_note_entries_state_check"
    CHECK ("state" IN ('draft', 'final', 'amended'));
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "therapy_session_note_entries"
    ADD CONSTRAINT "therapy_session_note_entries_visibility_check"
    CHECK ("visibility" IN ('care_team', 'parent_visible'));
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE INDEX IF NOT EXISTS "therapy_session_note_entries_session_idx"
  ON "therapy_session_note_entries" ("session_id", "state");
CREATE INDEX IF NOT EXISTS "therapy_session_note_entries_learner_idx"
  ON "therapy_session_note_entries" ("tenant_id", "learner_id");
CREATE INDEX IF NOT EXISTS "therapy_session_note_entries_author_idx"
  ON "therapy_session_note_entries" ("author_user_id");

-- One DRAFT per (session, author).
CREATE UNIQUE INDEX IF NOT EXISTS "therapy_session_note_entries_draft_uidx"
  ON "therapy_session_note_entries" ("session_id", "author_user_id")
  WHERE "state" = 'draft';

-- Idempotency for a retried submit.
CREATE UNIQUE INDEX IF NOT EXISTS "therapy_session_note_entries_request_uidx"
  ON "therapy_session_note_entries" ("session_id", "author_user_id", "client_request_id")
  WHERE "client_request_id" IS NOT NULL;

-- Backfill: every session that ALREADY has a note in `therapy_sessions.notes`
-- gets a corresponding final entry, so existing clinical notes appear in the
-- unified history instead of only in the mirror column. The author is taken
-- from the session's own care-team link where one is recorded; a session with
-- no link recorded is left for an operator rather than attributed to a
-- clinician who may not have written it.
INSERT INTO "therapy_session_note_entries"
  ("tenant_id", "learner_id", "session_id", "author_user_id", "author_link_id",
   "state", "visibility", "body", "version", "created_at", "updated_at")
SELECT s."tenant_id",
       s."learner_id",
       s."id",
       lt."therapist_user_id",
       s."therapist_id",
       'final',
       'care_team',
       s."notes",
       1,
       s."created_at",
       s."created_at"
FROM "therapy_sessions" s
JOIN "learner_therapists" lt ON lt."id" = s."therapist_id"
WHERE s."notes" IS NOT NULL
  AND btrim(s."notes") <> ''
  AND lt."therapist_user_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "therapy_session_note_entries" e WHERE e."session_id" = s."id"
  );
