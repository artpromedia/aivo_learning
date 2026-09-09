-- Down migration for 0059_focus_pairing_trust.
--
-- Restores the prior schema (drops the provenance/installation columns and
-- index). The up migration's demotion of BYOD-minted managed modes is a DATA
-- REPAIR and is deliberately NOT reversed: re-minting unverified 'aivo_pad'/
-- device-owner claims would reopen the F07 entitlement hole this migration
-- closes. Rolling back the code without these columns returns the predicate
-- to its previous managementMode-only behavior.
DROP INDEX IF EXISTS "device_installation_idx";
--> statement-breakpoint
ALTER TABLE "devices" DROP COLUMN IF EXISTS "enrollment_provenance";
--> statement-breakpoint
ALTER TABLE "devices" DROP COLUMN IF EXISTS "installation_id";
