-- ============================================================================
-- 0183_normalize_user_emails
--
-- Registration historically stored the email address VERBATIM while login,
-- resend-verification, and forgot-password all lowercase their input before
-- matching — so any account created with a capital letter in its address was
-- permanently unreachable ("Invalid credentials", with every recovery path
-- silently no-oping). identity-svc now normalizes at write time and matches
-- on lower(email); this backfill brings pre-existing rows in line.
--
-- Collision-safe: a row is only lowercased when no OTHER row already
-- occupies the same case-insensitive address. Colliding duplicates (two
-- accounts differing only by case) are left untouched for manual
-- reconciliation — the case-insensitive lookups in identity-svc still find
-- them deterministically (first match), and lowering one over the other
-- here would silently merge identities.
-- ============================================================================

UPDATE "users" u
SET "email" = lower(u."email")
WHERE u."email" IS NOT NULL
  AND u."email" <> lower(u."email")
  AND NOT EXISTS (
    SELECT 1
    FROM "users" other
    WHERE other."id" <> u."id"
      AND other."email" IS NOT NULL
      AND lower(other."email") = lower(u."email")
  );

-- Speeds up the lower(email) lookups identity-svc now issues on every
-- login / recovery request. NOT unique: pre-existing case-insensitive
-- duplicates (excluded above) must not fail the migration; app-level
-- registration/update checks enforce uniqueness case-insensitively.
CREATE INDEX IF NOT EXISTS "users_email_lower_idx" ON "users" (lower("email"));
