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
--   access_ended_reason   access_revoked | access_expired — PROVED by the
--                         member's own tombstone row. An absence (no
--                         relationship row at all) is refused by the service
--                         on every request but never recorded: it cannot be
--                         told from rows the connection may not see, and no
--                         ledger timestamp exists to bound it
--   visibility_cutoff_at  the relationship ledger's OWN end timestamp
--                         (revoked_at / expires_at / ended_at), never later
--                         than the observation. NULL while ended means no
--                         trustworthy cutoff could be derived: the history is
--                         WITHHELD until an operator reconciles it (the
--                         trigger lets the cutoff be set exactly once).
--
-- Backfill policy (conservative, fail-closed — mirrors
-- services/comms-svc/src/lib/messaging-authority.ts and the canonical
-- family-svc lib/policy.ts precedence):
--   * a seat is live when the member is the learner's primary parent or the
--     learner themself, holds an ACCEPTED not-yet-expired learner_access_grants
--     row, an ACCEPTED/ACTIVE legacy link whose relationship kind the grants
--     ledger does not COVER, or an active caseload. For the teacher /
--     caregiver / therapist kinds a kind is covered by a live-status ledger
--     row (PENDING / ACCEPTED / SUSPENDED, not past expires_at) or a
--     tombstone (REVOKED / EXPIRED / time-expired) — never by a DRAFT /
--     DECLINED / CANCELLED row, which "neither grants nor tombstones" (an
--     invitation that never became a relationship);
--   * the GUARDIAN kind follows family-svc `resolveGuardianSeat` instead: the
--     ledger's guardian grants and the learner_parents seats must AGREE. A
--     REVOKED grant or a REVOKED / REMOVED seat ends it; else an EXPIRED /
--     time-expired grant or an EXPIRED seat ends it; else a SUSPENDED grant
--     or seat pauses it; else an ACCEPTED grant or an ACCEPTED / ACTIVE seat
--     is live; else a PENDING grant is pending. (The team page removes a
--     co-parent by revoking the seat alone; the ledger grant beside it is
--     not touched — the seat's tombstone must veto that grant.) An ended
--     guardian kind ended at the EARLIEST veto in either store;
--   * a seat with a SUSPENDED relationship or a PENDING (unanswered)
--     invitation is left for the service to bound dynamically — a pause and
--     an open invitation are transient, not ends;
--   * a legacy teacher / caregiver / therapist row is a TOMBSTONE only when
--     it was once accepted (accepted_at set): an invitation the parent
--     withdrew (CANCELLED), revoked before acceptance (REVOKED, no
--     revoked_at) or let lapse (EXPIRED) never became a relationship and is
--     neither grant nor tombstone — it must not invent a revocation beside
--     the member's real authority of another kind;
--   * an ended row's END is the last instant of LIVE authority. A legacy row
--     or guardian seat that still carries suspended_at ended while paused
--     (the team page's remove and the ledger's legacy cascade leave the pause
--     stamp; a restore clears it): end = LEAST(suspended_at, revoked_at |
--     expires_at). A ledger grant's revoke CLEARS suspended_at but every
--     transition is in relationship_status_history: the pause start is the
--     latest SUSPENDED transition with no ACCEPTED / PENDING transition after
--     it (a row whose statuses are equal is a permissions update, not a
--     transition); end = LEAST(that, suspended_at, revoked_at | expires_at).
--     A tombstone transition FROM a pause with no pause start on record is
--     UNTIMED — withheld, never guessed. relationship_status_history.
--     occurred_at is a `timestamp` WITHOUT time zone filled by DEFAULT
--     now() — the WRITER SESSION's local wall time — so a history-derived
--     pause start is an instant only when the session clock is UTC
--     (messaging-authority.ts step 3c): under any other TimeZone the pause
--     the grant ended in has an unknown start unless the row's own
--     suspended_at (app-written, a UTC wall time) gives it — withheld. This
--     backfill runs in the migrator's session, which shares the database's
--     default TimeZone with the writers; it assumes UTC like every other
--     reader of these columns and withholds the history-derived bound when
--     that is not so;
--   * a seat is ENDED only on PROOF: at least one tombstone row and nothing
--     live, suspended or pending. The reason is revoked > expired; the cutoff
--     is the LATEST proven end among the ended outcomes (one per kind — the
--     instant the last live relationship ended; an older tombstone of another
--     kind does not bound a seat granted later), never later than now, and
--     NULL — withheld — when any ended outcome carries no timestamp;
--   * a seat with NO relationship row of any status, or on a thread whose
--     learner row is gone, is NOT touched: the service refuses it on every
--     request (access_absent, history withheld) until the ledger says more.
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
          AND "access_ended_reason" IN ('access_revoked', 'access_expired')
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
-- shows as ended. Idempotent (only unmarked seats are touched), and safe
-- beside a concurrent freeze: the final UPDATE re-checks access_ended_at IS
-- NULL on the row it is about to write, so a seat another transaction froze
-- after this statement's snapshot is skipped (the first writer wins) instead
-- of tripping the immutability trigger and aborting the whole statement.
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
-- Is this session's clock UTC? Only then is a DEFAULT-now() stamp in a
-- timezone-less column an instant (no UTC offset at any monthly sample over
-- the last two years, nor now — UTC and its fixed aliases).
session_clock AS (
  SELECT bool_and(extract(timezone FROM t) = 0) AS utc
    FROM (
      SELECT now() AS t
      UNION ALL
      SELECT generate_series(date_trunc('month', now()) - interval '24 months', now(), interval '1 month')
    ) samples
),
-- The pause a ledger grant was in when it ended, from its status history:
-- the latest SUSPENDED transition with no ACCEPTED / PENDING transition after
-- it. pause_at_end = the grant was paused when it ended (the tombstone
-- transition came from SUSPENDED, or a pause with no restore is on record
-- whose start this session cannot read as an instant); paused_since = that
-- pause's start, NULL when it is not known or not trustworthy.
ledger_pause AS (
  SELECT lp.gid,
         CASE WHEN c.utc THEN lp.paused_since_raw END AS paused_since,
         (lp.ended_from_pause OR (lp.paused_since_raw IS NOT NULL AND NOT c.utc)) AS pause_at_end
  FROM (
    SELECT g.id AS gid,
           (SELECT h.occurred_at
              FROM "relationship_status_history" h
             WHERE h.grant_id = g.id
               AND h.to_status = 'SUSPENDED'
               AND h.from_status IS DISTINCT FROM 'SUSPENDED'
               AND NOT EXISTS (
                 SELECT 1 FROM "relationship_status_history" r
                  WHERE r.grant_id = g.id
                    AND r.to_status IN ('ACCEPTED', 'PENDING')
                    AND r.from_status IS DISTINCT FROM r.to_status
                    AND r.occurred_at > h.occurred_at)
             ORDER BY h.occurred_at DESC, h.id DESC
             LIMIT 1) AS paused_since_raw,
           EXISTS (
             SELECT 1 FROM "relationship_status_history" h
              WHERE h.grant_id = g.id AND h.to_status IN ('REVOKED', 'EXPIRED') AND h.from_status = 'SUSPENDED') AS ended_from_pause
    FROM "learner_access_grants" g
    JOIN seat s ON g.learner_id = s.lid AND g.user_id = s.uid
  ) lp
  CROSS JOIN session_clock c
),
ledger AS (
  -- outcome 'none' = DRAFT / DECLINED / CANCELLED: no coverage of the kind.
  -- The ledger's own stamps (expires_at, revoked_at, suspended_at) are
  -- timezone-less UTC wall times written by the application, so they are
  -- compared with now() AT TIME ZONE 'UTC' (a UTC wall time) and, below,
  -- cast back with AT TIME ZONE 'UTC' — never through the session's
  -- TimeZone, which would shift every app-written instant by its offset.
  SELECT s.pid,
         g.relationship AS kind,
         CASE
           WHEN g.status = 'ACCEPTED' AND (g.expires_at IS NULL OR g.expires_at > (now() AT TIME ZONE 'UTC')) THEN 'live'
           WHEN g.status = 'SUSPENDED' AND (g.expires_at IS NULL OR g.expires_at > (now() AT TIME ZONE 'UTC')) THEN 'suspended'
           WHEN g.status = 'PENDING' AND (g.expires_at IS NULL OR g.expires_at > (now() AT TIME ZONE 'UTC')) THEN 'pending'
           WHEN g.status = 'REVOKED' THEN 'revoked'
           WHEN g.status = 'EXPIRED'
             OR (g.status IN ('PENDING', 'ACCEPTED', 'SUSPENDED') AND g.expires_at <= (now() AT TIME ZONE 'UTC')) THEN 'expired'
           ELSE 'none'
         END AS outcome,
         -- The last instant of LIVE authority: the pause it ended in bounds
         -- the tombstone's own stamp; a pause with no start on record is untimed.
         CASE
           WHEN g.status = 'REVOKED'
             OR g.status = 'EXPIRED'
             OR (g.status IN ('PENDING', 'ACCEPTED', 'SUSPENDED') AND g.expires_at <= (now() AT TIME ZONE 'UTC')) THEN
             CASE
               WHEN lp.pause_at_end AND lp.paused_since IS NULL AND g.suspended_at IS NULL THEN NULL
               ELSE LEAST(lp.paused_since, g.suspended_at,
                          CASE WHEN g.status = 'REVOKED' THEN g.revoked_at ELSE g.expires_at END)
             END
         END AS ended_at
  FROM seat s
  JOIN "learner_access_grants" g ON g.learner_id = s.lid AND g.user_id = s.uid
  JOIN ledger_pause lp ON lp.gid = g.id
),
legacy AS (
  SELECT s.pid, 'guardian'::text AS kind, r.status, r.accepted_at, r.suspended_at, r.revoked_at, r.expires_at
    FROM seat s JOIN "learner_parents" r ON r.learner_id = s.lid AND r.user_id = s.uid
  UNION ALL
  SELECT s.pid,
         CASE WHEN r.source IN ('district', 'school') THEN 'district_teacher' ELSE 'parent_invited_teacher' END,
         r.status, r.accepted_at, r.suspended_at, r.revoked_at, r.expires_at
    FROM seat s JOIN "learner_teachers" r ON r.learner_id = s.lid AND r.teacher_user_id = s.uid
  UNION ALL
  SELECT s.pid, 'caregiver'::text, r.status, r.accepted_at, r.suspended_at, r.revoked_at, r.expires_at
    FROM seat s JOIN "learner_caregivers" r ON r.learner_id = s.lid AND r.caregiver_user_id = s.uid
  UNION ALL
  SELECT s.pid,
         CASE WHEN r.source IN ('district', 'school') THEN 'district_therapist' ELSE 'parent_invited_therapist' END,
         r.status, r.accepted_at, r.suspended_at, r.revoked_at, r.expires_at
    FROM seat s JOIN "learner_therapists" r ON r.learner_id = s.lid AND r.therapist_user_id = s.uid
),
legacy_eff AS (
  SELECT lg.pid, lg.kind,
         CASE
           WHEN lg.status IN ('ACCEPTED', 'ACTIVE') THEN 'live'
           WHEN lg.status = 'SUSPENDED' THEN 'suspended'
           -- A guardian seat follows resolveGuardianSeat: any REVOKED / REMOVED
           -- / EXPIRED seat vetoes; a CANCELLED seat is an invitation that never
           -- became a relationship (family-svc cancels PENDING seats), not an
           -- end. A teacher / caregiver / therapist row is a tombstone only
           -- when it was once accepted (canonical loads ACCEPTED / SUSPENDED
           -- rows alone): a never-accepted CANCELLED / REVOKED / EXPIRED
           -- invitation is nothing.
           WHEN lg.kind = 'guardian' AND lg.status IN ('REVOKED', 'REMOVED') THEN 'revoked'
           WHEN lg.kind = 'guardian' AND lg.status = 'EXPIRED' THEN 'expired'
           WHEN lg.kind <> 'guardian' AND lg.accepted_at IS NOT NULL
             AND lg.status IN ('REVOKED', 'REMOVED', 'CANCELLED') THEN 'revoked'
           WHEN lg.kind <> 'guardian' AND lg.accepted_at IS NOT NULL AND lg.status = 'EXPIRED' THEN 'expired'
           ELSE 'none'
         END AS outcome,
         -- The last instant of LIVE authority: a row that still carries
         -- suspended_at ended while paused, so the pause start bounds the end.
         CASE
           WHEN lg.status IN ('REVOKED', 'REMOVED')
             OR (lg.kind <> 'guardian' AND lg.status = 'CANCELLED') THEN LEAST(lg.suspended_at, lg.revoked_at)
           WHEN lg.status = 'EXPIRED' THEN LEAST(lg.suspended_at, lg.expires_at)
         END AS ended_at
  FROM legacy lg
  -- Teacher / caregiver / therapist kinds: only a live-status or tombstone
  -- ledger row covers the kind. The guardian kind is never filtered here —
  -- both stores meet in `guardian` below.
  WHERE lg.kind = 'guardian'
     OR NOT EXISTS (SELECT 1 FROM ledger d WHERE d.pid = lg.pid AND d.kind = lg.kind AND d.outcome <> 'none')
),
guardian_rows AS (
  SELECT pid, outcome, ended_at FROM ledger WHERE kind = 'guardian'
  UNION ALL
  SELECT pid, outcome, ended_at FROM legacy_eff WHERE kind = 'guardian'
),
-- The two-store guardian rule, reduced to ONE outcome per seat in the
-- canonical order (revoked > expired > suspended > live > pending). An ended
-- guardian kind ended at the earliest veto; untimed if any veto is untimed.
guardian AS (
  SELECT g.pid,
         CASE
           WHEN bool_or(g.outcome = 'revoked') THEN 'revoked'
           WHEN bool_or(g.outcome = 'expired') THEN 'expired'
           WHEN bool_or(g.outcome = 'suspended') THEN 'suspended'
           WHEN bool_or(g.outcome = 'live') THEN 'live'
           WHEN bool_or(g.outcome = 'pending') THEN 'pending'
           ELSE 'none'
         END AS outcome,
         CASE
           WHEN bool_or(g.outcome IN ('revoked', 'expired') AND g.ended_at IS NULL) THEN NULL
           ELSE MIN(g.ended_at) FILTER (WHERE g.outcome IN ('revoked', 'expired'))
         END AS ended_at
  FROM guardian_rows g
  GROUP BY g.pid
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
  SELECT pid, outcome, ended_at FROM ledger WHERE kind <> 'guardian'
  UNION ALL SELECT pid, outcome, ended_at FROM legacy_eff WHERE kind <> 'guardian'
  UNION ALL SELECT pid, outcome, ended_at FROM guardian
  UNION ALL SELECT pid, outcome, ended_at FROM caseload
),
verdict AS (
  SELECT s.pid,
         s.learner_exists,
         (s.inherent OR EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'live')) AS live,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'suspended') AS suspended,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'pending') AS pending,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'revoked') AS revoked,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome = 'expired') AS expired,
         EXISTS (SELECT 1 FROM evidence e WHERE e.pid = s.pid AND e.outcome IN ('revoked', 'expired') AND e.ended_at IS NULL) AS untimed,
         (SELECT MAX(e.ended_at) FROM evidence e WHERE e.pid = s.pid AND e.outcome IN ('revoked', 'expired')) AS latest_end
  FROM seat s
)
UPDATE "message_thread_participants" p
SET access_ended_at = now(),
    access_ended_reason = CASE
      WHEN v.revoked THEN 'access_revoked'
      ELSE 'access_expired'
    END,
    visibility_cutoff_at = CASE
      WHEN NOT v.untimed THEN LEAST(now(), (v.latest_end AT TIME ZONE 'UTC'))
      ELSE NULL
    END
FROM verdict v
WHERE v.pid = p.id
  AND p.access_ended_at IS NULL
  AND v.learner_exists
  AND (v.revoked OR v.expired)
  AND NOT v.live
  AND NOT v.suspended
  AND NOT v.pending;
