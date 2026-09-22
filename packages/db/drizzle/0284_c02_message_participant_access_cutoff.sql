-- C02 — stop private messaging access when authority ends.
--
-- A thread member whose relationship with the thread's learner has ended
-- keeps the history they were part of, and NOTHING created after that end:
-- no body, no preview, no unread count, no live event, no replay. This
-- migration gives `message_thread_participants` the frozen-history columns
-- the service writes ONCE when it observes the end, makes them immutable at
-- the database, indexes the cutoff-bound reads, and backfills seats whose
-- relationship the ledger already shows as ended.
--
--   access_ended_at       when the service recorded the end (null = live)
--   access_ended_reason   access_revoked | access_expired | access_absent —
--                         proved from the member's own relationship rows;
--                         an absence is recorded as an absence
--   visibility_cutoff_at  the relationship ledger's OWN end timestamp
--                         (revoked_at / expires_at / ended_at), never later
--                         than the observation. NULL while ended means no
--                         trustworthy cutoff could be derived: the history is
--                         WITHHELD until an operator reconciles it (the
--                         trigger lets the cutoff be set exactly once).
--
-- Backfill policy (conservative, fail-closed — mirrors
-- services/comms-svc/src/lib/messaging-authority.ts):
--   * a seat is live when the member is the learner's primary parent or the
--     learner themself, holds an ACCEPTED not-yet-expired learner_access_grants
--     row, an ACCEPTED/ACTIVE legacy link whose relationship kind the grants
--     ledger does not cover (tombstone precedence, B11), or an active caseload;
--   * a seat with a PENDING or SUSPENDED (not ended) relationship is left for the
--     service to bound dynamically — suspension is a pause, not an end;
--   * every other seat on a learner-scoped thread is ended. The reason is
--     revoked > expired > absent; the cutoff is the EARLIEST proven end among
--     the ended rows (never later than now), and NULL — withheld — when any
--     ended row carries no timestamp or the learner row is gone.
-- Legacy `expires_at` on learner_parents/teachers/caregivers/therapists is an
-- INVITE TTL that survives acceptance, so it is never read as an access expiry.
ALTER TABLE "message_thread_participants" ADD COLUMN IF NOT EXISTS "access_ended_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "message_thread_participants" ADD COLUMN IF NOT EXISTS "access_ended_reason" varchar(24);--> statement-breakpoint
ALTER TABLE "message_thread_participants" ADD COLUMN IF NOT EXISTS "visibility_cutoff_at" timestamp with time zone;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'message_thread_participants_access_end_ck'
  ) THEN
    ALTER TABLE "message_thread_participants"
      ADD CONSTRAINT "message_thread_participants_access_end_ck" CHECK (
        (
          "access_ended_at" IS NULL
          AND "access_ended_reason" IS NULL
          AND "visibility_cutoff_at" IS NULL
        ) OR (
          "access_ended_at" IS NOT NULL
          -- IN () over a NULL reason would make the CHECK NULL (= pass);
          -- the explicit IS NOT NULL keeps a half-written end unrepresentable.
          AND "access_ended_reason" IS NOT NULL
          AND "access_ended_reason" IN ('access_revoked', 'access_expired', 'access_absent')
          AND ("visibility_cutoff_at" IS NULL OR "visibility_cutoff_at" <= "access_ended_at")
        )
      );
  END IF;
END
$$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "messages_thread_created_idx" ON "messages" ("thread_id", "created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "message_thread_participants_ended_idx"
  ON "message_thread_participants" ("thread_id", "user_id")
  WHERE "access_ended_at" IS NOT NULL;--> statement-breakpoint
CREATE OR REPLACE FUNCTION message_participant_access_immutable() RETURNS trigger AS $$
BEGIN
  IF OLD.access_ended_at IS NOT NULL THEN
    IF NEW.access_ended_at IS DISTINCT FROM OLD.access_ended_at
       OR NEW.access_ended_reason IS DISTINCT FROM OLD.access_ended_reason THEN
      RAISE EXCEPTION 'message_thread_participants: access end is immutable once recorded (participant %)', OLD.id
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF OLD.visibility_cutoff_at IS NOT NULL
       AND NEW.visibility_cutoff_at IS DISTINCT FROM OLD.visibility_cutoff_at THEN
      RAISE EXCEPTION 'message_thread_participants: visibility cutoff is immutable once set (participant %)', OLD.id
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
DROP TRIGGER IF EXISTS message_thread_participants_access_immutable ON "message_thread_participants";--> statement-breakpoint
CREATE TRIGGER message_thread_participants_access_immutable
  BEFORE UPDATE ON "message_thread_participants"
  FOR EACH ROW EXECUTE FUNCTION message_participant_access_immutable();--> statement-breakpoint
-- Backfill: seats on learner-scoped threads whose authority the ledger already
-- shows as ended. Idempotent (only unmarked seats are touched).
WITH seat AS (
  SELECT p.id AS pid,
         p.user_id AS uid,
         t.learner_id AS lid,
         (l.id IS NOT NULL) AS learner_exists,
         COALESCE(l.parent_id = p.user_id OR l.user_id = p.user_id, false) AS inherent
  FROM "message_thread_participants" p
  JOIN "message_threads" t ON t.id = p.thread_id
  LEFT JOIN "learners" l ON l.id = t.learner_id
  WHERE t.learner_id IS NOT NULL AND p.access_ended_at IS NULL
),
ledger AS (
  SELECT s.pid,
         g.relationship AS kind,
         CASE
           WHEN g.status = 'ACCEPTED' AND (g.expires_at IS NULL OR g.expires_at > now()) THEN 'live'
           WHEN g.status IN ('PENDING', 'SUSPENDED') AND (g.expires_at IS NULL OR g.expires_at > now()) THEN 'suspended'
           WHEN g.status = 'REVOKED' THEN 'revoked'
           WHEN g.status = 'EXPIRED'
             OR (g.status IN ('PENDING', 'ACCEPTED', 'SUSPENDED') AND g.expires_at <= now()) THEN 'expired'
           ELSE 'none'
         END AS outcome,
         CASE
           WHEN g.status = 'REVOKED' THEN g.revoked_at
           WHEN g.status = 'EXPIRED'
             OR (g.status IN ('PENDING', 'ACCEPTED', 'SUSPENDED') AND g.expires_at <= now()) THEN g.expires_at
         END AS ended_at
  FROM seat s
  JOIN "learner_access_grants" g ON g.learner_id = s.lid AND g.user_id = s.uid
  WHERE g.status IN ('PENDING', 'ACCEPTED', 'SUSPENDED', 'REVOKED', 'EXPIRED')
),
legacy AS (
  SELECT s.pid, 'guardian'::text AS kind, r.status, r.revoked_at, r.expires_at
    FROM seat s JOIN "learner_parents" r ON r.learner_id = s.lid AND r.user_id = s.uid
  UNION ALL
  SELECT s.pid,
         CASE WHEN r.source IN ('district', 'school') THEN 'district_teacher' ELSE 'parent_invited_teacher' END,
         r.status, r.revoked_at, r.expires_at
    FROM seat s JOIN "learner_teachers" r ON r.learner_id = s.lid AND r.teacher_user_id = s.uid
  UNION ALL
  SELECT s.pid, 'caregiver'::text, r.status, r.revoked_at, r.expires_at
    FROM seat s JOIN "learner_caregivers" r ON r.learner_id = s.lid AND r.caregiver_user_id = s.uid
  UNION ALL
  SELECT s.pid,
         CASE WHEN r.source IN ('district', 'school') THEN 'district_therapist' ELSE 'parent_invited_therapist' END,
         r.status, r.revoked_at, r.expires_at
    FROM seat s JOIN "learner_therapists" r ON r.learner_id = s.lid AND r.therapist_user_id = s.uid
),
legacy_eff AS (
  SELECT lg.pid, lg.kind,
         CASE
           WHEN lg.status IN ('ACCEPTED', 'ACTIVE') THEN 'live'
           WHEN lg.status = 'SUSPENDED' THEN 'suspended'
           WHEN lg.status IN ('REVOKED', 'REMOVED', 'CANCELLED') THEN 'revoked'
           WHEN lg.status = 'EXPIRED' THEN 'expired'
           ELSE 'none'
         END AS outcome,
         CASE
           WHEN lg.status IN ('REVOKED', 'REMOVED', 'CANCELLED') THEN lg.revoked_at
           WHEN lg.status = 'EXPIRED' THEN lg.expires_at
         END AS ended_at
  FROM legacy lg
  WHERE NOT EXISTS (SELECT 1 FROM ledger d WHERE d.pid = lg.pid AND d.kind = lg.kind)
),
caseload AS (
  SELECT s.pid, 'district_therapist'::text AS kind,
         CASE WHEN c.status = 'active' THEN 'live'
              WHEN c.status = 'paused' THEN 'suspended'
              WHEN c.status = 'ended' THEN 'revoked'
              ELSE 'none' END AS outcome,
         CASE WHEN c.status = 'ended' THEN c.ended_at END AS ended_at
  FROM seat s
  JOIN "caseload_assignments" c ON c.learner_id = s.lid AND c.therapist_user_id = s.uid
),
evidence AS (
  SELECT pid, outcome, ended_at FROM ledger
  UNION ALL SELECT pid, outcome, ended_at FROM legacy_eff
  UNION ALL SELECT pid, outcome, ended_at FROM caseload
),
verdict AS (
  SELECT s.pid,
         s.learner_exists,
         (s.inherent OR EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'live')) AS live,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'suspended') AS suspended,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'revoked') AS revoked,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'expired') AS expired,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome IN ('revoked', 'expired') AND e.ended_at IS NULL) AS untimed,
         (SELECT MIN(e.ended_at) FROM evidence e WHERE e.pid = s.pid AND e.outcome IN ('revoked', 'expired')) AS earliest_end
  FROM seat s
)
UPDATE "message_thread_participants" p
SET access_ended_at = now(),
    access_ended_reason = CASE
      WHEN NOT v.learner_exists THEN 'access_absent'
      WHEN v.revoked THEN 'access_revoked'
      WHEN v.expired THEN 'access_expired'
      ELSE 'access_absent'
    END,
    visibility_cutoff_at = CASE
      WHEN v.learner_exists AND (v.revoked OR v.expired) AND NOT v.untimed THEN LEAST(now(), v.earliest_end)
      ELSE NULL
    END
FROM verdict v
WHERE v.pid = p.id
  AND NOT (v.learner_exists AND v.live)
  AND NOT (v.learner_exists AND v.suspended);
