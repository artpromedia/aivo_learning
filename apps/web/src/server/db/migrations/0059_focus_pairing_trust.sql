-- AIVO Focus pairing trust boundary (audit F02/F07).
--
-- Before this migration the BYOD pairing route persisted a CLIENT-SUPPLIED
-- managementMode (including 'aivo_pad'), and the Pad-inclusion entitlement
-- predicate keyed on that column alone — so generic pairing could assert Pad
-- identity and receive bundled hardware entitlement. This migration adds the
-- durable provenance that authority decisions key on, plus the privacy-safe
-- installation identity BYOD rows use instead of a hardware serial.
--
-- enrollment_provenance backfill logic:
--   * admin_enrollment — the row was created by the server-controlled
--     provisioning chain (an admin-minted code redeemed at
--     POST /api/devices/enroll); device_enrollments.redeemed_device_id is the
--     auditable link.
--   * byod_pairing — the row was created by a focus pairing-code redemption;
--     focus_pairing_codes.device_id is the link.
--   * unknown — neither chain claims the row (seeded/dev/pre-provenance).
--     Unknown NEVER grants authority.
--
-- The demotion UPDATEs strip managed authority that BYOD pairing minted
-- without provenance. They deliberately do NOT touch enrollment tokens,
-- learner links or sessions: an active learner keeps working and every
-- release/recovery rail stays open — only the unverified authority claim
-- (and the entitlement it would mint) is corrected. This data repair is
-- intentionally NOT reversed by the down migration.
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "installation_id" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "enrollment_provenance" text DEFAULT 'unknown' NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "device_installation_idx" ON "devices" USING btree ("tenant_id","installation_id");
--> statement-breakpoint
UPDATE "devices" SET "enrollment_provenance" = 'admin_enrollment'
  WHERE "id" IN (SELECT "redeemed_device_id" FROM "device_enrollments" WHERE "redeemed_device_id" IS NOT NULL);
--> statement-breakpoint
UPDATE "devices" SET "enrollment_provenance" = 'byod_pairing'
  WHERE "enrollment_provenance" = 'unknown'
    AND "id" IN (SELECT "device_id" FROM "focus_pairing_codes" WHERE "device_id" IS NOT NULL);
--> statement-breakpoint
UPDATE "devices" SET
    "management_mode" = 'android_unmanaged',
    "platform" = CASE WHEN "platform" = 'aivoos' THEN 'android' ELSE "platform" END,
    "device_class" = CASE WHEN "device_class" = 'aivo_pad' THEN 'tablet' ELSE "device_class" END
  WHERE "enrollment_provenance" = 'byod_pairing'
    AND "management_mode" IN ('aivo_pad', 'android_device_owner');
--> statement-breakpoint
UPDATE "devices" SET "management_mode" = 'ios_unsupervised'
  WHERE "enrollment_provenance" = 'byod_pairing'
    AND "management_mode" = 'ios_supervised';
