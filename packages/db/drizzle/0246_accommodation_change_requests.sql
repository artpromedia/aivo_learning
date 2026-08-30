-- Learner-initiated accommodation change requests (D4).
--
-- The adult-set support floor lives in learner_settings.accommodations, and a
-- learner may not silently remove anything an adult put there. This table is
-- the honest middle path: the learner (or the owning parent) files a request,
-- the parent approves or declines it, and only an approval flips the stored
-- accommodation. Nothing here mutates a support by itself.
--
-- NO FREE TEXT. `detail_key` is a closed enum key defined in
-- services/family-svc/src/routes/accommodation-requests.ts, never prose typed
-- by a learner: the request has to be renderable in any language and must
-- never carry something a child wrote about themselves into an adult inbox.

CREATE TABLE IF NOT EXISTS "accommodation_change_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  -- users.id of whoever filed it: the learner themself, or the owning parent.
  -- Deliberately FK-free, matching learner_interest_signals.recorded_by.
  "requested_by" uuid,
  -- remove_support | change_method | other
  "kind" varchar(32) NOT NULL,
  -- The support the request is about (a closed field key, see the route).
  "field" varchar(64) NOT NULL,
  -- Closed enum key naming the learner's reason. NULL when none was given.
  "detail_key" varchar(64),
  -- pending | approved | declined | cancelled
  "status" varchar(16) DEFAULT 'pending' NOT NULL,
  "requested_at" timestamp DEFAULT now() NOT NULL,
  "resolved_at" timestamp,
  -- users.id of the adult who approved/declined, or the learner who cancelled.
  "resolved_by" uuid
);
--> statement-breakpoint
-- The two reads this table serves are "everything for this learner" and
-- "what is still pending for this learner", both covered by this index.
CREATE INDEX IF NOT EXISTS "accommodation_change_requests_learner_status_idx"
  ON "accommodation_change_requests" ("learner_id", "status");
