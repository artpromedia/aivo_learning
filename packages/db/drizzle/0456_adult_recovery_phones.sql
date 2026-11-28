CREATE TABLE IF NOT EXISTS "adult_recovery_phones" (
  "user_id" uuid PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE,
  "encrypted_number" text,
  "last_four" varchar(4),
  "verified_at" timestamptz,
  "challenge_id" uuid,
  "pending_number" text,
  "pending_session" text,
  "provider_reference" text,
  "expires_at" timestamptz,
  CONSTRAINT "recovery_phone_verified_fields" CHECK (
    ("encrypted_number" IS NULL) = ("verified_at" IS NULL)
    AND ("last_four" IS NULL) = ("verified_at" IS NULL)
  )
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "adult_recovery_phones_expiry_idx"
  ON "adult_recovery_phones" ("expires_at") WHERE "expires_at" IS NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE TRIGGER aivo_privacy_erasure_fence
  BEFORE INSERT OR UPDATE ON public.adult_recovery_phones
  FOR EACH ROW EXECUTE FUNCTION public.aivo_check_privacy_fence();
