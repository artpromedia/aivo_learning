-- Learner-owned controls over their own interest list (D3).
--
-- `learner_interest_signals` records WHO observed an interest and how
-- strongly. It is written by caregivers, the IEP intake and passive
-- engagement, and it has no notion of "the learner asked us to stop showing
-- this". This table adds exactly that: one row per (learner, slug) carrying
-- the learner's own control state, so a pause or a stop survives a page
-- reload, a device change and any later positive signal an adult records.
--
-- state vocabulary:
--   active  - the interest may be used to theme content (the default; a row
--             only exists once the learner has touched the control).
--   paused  - temporarily out of rotation until `paused_until` passes. A
--             pause is NEVER a negative signal about the interest, so no
--             avoid signal is written for it.
--   stopped - out of rotation until the learner themself asks for it back.
--             The route that writes this also records a polarity -1
--             `self_report` row in learner_interest_signals, which is what
--             makes a stop survive re-scoring: the engine short-circuits
--             both scoreInterests and pickTheme on an avoid signal.

CREATE TABLE IF NOT EXISTS "learner_interest_controls" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tenant_id" uuid NOT NULL REFERENCES "tenants"("id"),
  "learner_id" uuid NOT NULL REFERENCES "learners"("id") ON DELETE CASCADE,
  -- Slug from the interest engine catalog (e.g. "minecraft", "dinosaurs").
  "slug" varchar(64) NOT NULL,
  -- active | paused | stopped
  "state" varchar(16) DEFAULT 'active' NOT NULL,
  -- Only meaningful while state = 'paused'; NULL once the pause is lifted.
  "paused_until" timestamp,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- One control row per interest per learner: every action upserts on this key
-- rather than appending, so the current state is never ambiguous.
CREATE UNIQUE INDEX IF NOT EXISTS "learner_interest_controls_learner_slug_uidx"
  ON "learner_interest_controls" ("learner_id", "slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "learner_interest_controls_learner_idx"
  ON "learner_interest_controls" ("learner_id");
