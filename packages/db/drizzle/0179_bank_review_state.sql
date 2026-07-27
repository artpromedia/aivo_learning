-- AIVO-P0-06 follow-through — the bank review gate.
--
-- FROZEN and REVIEWED are deliberately distinct states: freezing pins a bank
-- version's exact contents (immutability — required so the human review queue
-- reviews what will actually serve), while review_state records whether a
-- human curriculum review approved that content. The v2 bank ships 309
-- AI-authored items alongside the 12 v1 anchors; it freezes immediately
-- (pinned for review) but must not SERVE in production until review flips it
-- to approved — assessment-svc's loader enforces that.
--
-- DEFAULT 'approved' grandfathers the pre-existing v1 row, which carries its
-- own review attribution; every new import COMPUTES the value from per-item
-- review status (a bank cannot claim more review than its items carry).

ALTER TABLE "assessment_bank_versions"
  ADD COLUMN IF NOT EXISTS "review_state" varchar(20) NOT NULL DEFAULT 'approved';
