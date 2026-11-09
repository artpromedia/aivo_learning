-- F05-B/F06c hardening — one tutor_outcome_records row per session, enforced
-- by the DATABASE, not by check-then-insert.
--
-- Both writers (the agent close handler's minimal record and
-- POST /api/tutor/agent/session/:sessionId/outcome's receipt-backed record)
-- guarded the one-record-per-session invariant with an unconstrained read
-- followed by an insert; a concurrent close + outcome POST committed TWO
-- rows, after which every unordered .limit(1) read by session_id resolved
-- nondeterministically. The plain session index becomes a UNIQUE partial
-- index and both writers now insert with ON CONFLICT DO NOTHING and defer
-- to the surviving row.
--
-- Preflight: refuse to apply over existing duplicates — raising names the
-- offending session so operators resolve which record is authoritative;
-- a migration must never silently delete evidence rows.
DO $$
DECLARE dup RECORD;
BEGIN
  SELECT session_id, count(*) AS n
    INTO dup
    FROM tutor_outcome_records
    WHERE session_id IS NOT NULL
    GROUP BY session_id
    HAVING count(*) > 1
    LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION
      'tutor_outcome_records holds % rows for session % — one outcome record per session is the invariant. Resolve the duplicates by hand (keep the authoritative record) before applying 0280.',
      dup.n, dup.session_id;
  END IF;
END $$;--> statement-breakpoint
DROP INDEX IF EXISTS "tutor_outcome_records_session_idx";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "tutor_outcome_records_session_uq"
  ON "tutor_outcome_records" ("session_id")
  WHERE "session_id" IS NOT NULL;
