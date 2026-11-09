-- P6 (D05 handoff): content workflow state — content-workflow/v1.
--
-- Four operator-facing tables keyed by the CMS pack key (content_packs.
-- pack_key; version snapshots live there as "<id>@<version>"):
--
--   content_pack_tasks         authoring/review work items on a pack;
--   content_pack_reviews       INDEPENDENT review decisions, each binding
--                              the exact content digest + version reviewed
--                              (reviewer is never the author — enforced by
--                              the route, attributed from the signed actor);
--   content_pack_publications  one immutable publication per (pack,
--                              version), binding reviewId + digest +
--                              version to the published snapshot;
--   content_pack_withdrawals   withdraw/quarantine decisions with the
--                              audited actor + reason; serving invalidation
--                              rides the EXISTING content_serving_quarantines
--                              register the tutor catalog already consults.
--
-- No learner data: every id column names an operator. Operator content
-- state, not tenant rows — no RLS (same stance as content_packs).
CREATE TABLE IF NOT EXISTS "content_pack_tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pack_key" varchar(200) NOT NULL,
  "kind" varchar(16) NOT NULL,
  "cell" jsonb,
  "assignee_id" uuid,
  "status" varchar(16) NOT NULL DEFAULT 'open',
  "created_by" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "content_pack_tasks_pack_idx" ON "content_pack_tasks" ("pack_key", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_pack_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pack_key" varchar(200) NOT NULL,
  "reviewer_id" uuid NOT NULL,
  "content_digest" varchar(80) NOT NULL,
  "version" varchar(40) NOT NULL,
  "decision" varchar(24) NOT NULL,
  "note" text,
  "decided_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "content_pack_reviews_pack_idx" ON "content_pack_reviews" ("pack_key", "decided_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_pack_publications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pack_key" varchar(200) NOT NULL,
  "publisher_id" uuid NOT NULL,
  "reviewer_id" uuid NOT NULL,
  "review_id" uuid NOT NULL REFERENCES "content_pack_reviews"("id"),
  "content_digest" varchar(80) NOT NULL,
  "version" varchar(40) NOT NULL,
  "published_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- A published (pack, version) is immutable: one publication, ever.
CREATE UNIQUE INDEX IF NOT EXISTS "content_pack_publications_version_uq" ON "content_pack_publications" ("pack_key", "version");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "content_pack_withdrawals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "pack_key" varchar(200) NOT NULL,
  "actor_id" uuid NOT NULL,
  "version" varchar(40) NOT NULL,
  "content_digest" varchar(80) NOT NULL,
  "mode" varchar(16) NOT NULL,
  "reason" text NOT NULL,
  "incident_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "content_pack_withdrawals_pack_idx" ON "content_pack_withdrawals" ("pack_key", "created_at");
