-- Down for 0207_legal_holds: drop the legal-hold entity. Reversal cost:
-- deletion workflows lose the authoritative server-side hold check and
-- fall back to the pre-0207 posture (caller-asserted holds only) — this
-- down migration should not be run while any unreleased hold rows exist.
DROP INDEX IF EXISTS "legal_holds_scope_idx";
--> statement-breakpoint
DROP TABLE IF EXISTS "legal_holds";
