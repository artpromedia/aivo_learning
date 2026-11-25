-- An independent privacy/records owner attests each exact redacted result. No release is seeded.
CREATE TABLE public.staff_evidence_releases (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 maker_mandate text NOT NULL REFERENCES staff_audit_mandates(mandate_key),
 recipient_mandate text NOT NULL REFERENCES staff_audit_mandates(mandate_key),
 period_start timestamptz NOT NULL, period_end timestamptz NOT NULL CHECK(period_end>period_start),
 filter_spec jsonb NOT NULL CHECK(jsonb_typeof(filter_spec)='object'),
 purpose text NOT NULL CHECK(purpose ~ '^[A-Za-z][A-Za-z0-9.-]{0,63}$'),
 format text NOT NULL CHECK(format IN ('csv','pdf')),
 projection text NOT NULL CHECK(projection='redacted-staff-chain-v1'),
 manifest_hash text NOT NULL CHECK(manifest_hash ~ '^[0-9a-f]{64}$'),
 checkpoint_ref uuid NOT NULL REFERENCES staff_audit_checkpoints(checkpoint_ref),
 policy_ref uuid NOT NULL,
 min_group integer NOT NULL CHECK(min_group>=10),
 complementary_safe boolean NOT NULL CHECK(complementary_safe),
 overlapping_safe boolean NOT NULL CHECK(overlapping_safe),
 retention_until timestamptz NOT NULL, valid_until timestamptz NOT NULL CHECK(valid_until<=retention_until)
);
--> statement-breakpoint
CREATE TABLE public.staff_evidence_withdrawals (
 release_id uuid PRIMARY KEY REFERENCES staff_evidence_releases(id),
 withdrawn_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
-- Never persist the rendered file or copy audit rows into the job. The reference
-- expires even when the retention or delivery worker is unavailable.
CREATE TABLE public.staff_evidence_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), snapshot_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 release_id uuid NOT NULL REFERENCES staff_evidence_releases(id), maker_id uuid NOT NULL,
 maker_assignment uuid NOT NULL, maker_epoch integer NOT NULL, recipient_id uuid NOT NULL,
 recipient_assignment uuid NOT NULL, recipient_epoch integer NOT NULL,
 request_key uuid NOT NULL, intent_hash text NOT NULL CHECK(intent_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL,
 UNIQUE(maker_id,request_key)
);
--> statement-breakpoint
CREATE TRIGGER immutable_staff_evidence_rules BEFORE UPDATE OR DELETE OR TRUNCATE ON staff_evidence_releases
FOR EACH STATEMENT EXECUTE FUNCTION aivo_staff_audit_no_mutation();
--> statement-breakpoint
CREATE TRIGGER immutable_staff_evidence_withdrawals BEFORE UPDATE OR DELETE OR TRUNCATE ON staff_evidence_withdrawals
FOR EACH STATEMENT EXECUTE FUNCTION aivo_staff_audit_no_mutation();
--> statement-breakpoint
CREATE TRIGGER immutable_staff_evidence_jobs BEFORE UPDATE OR DELETE OR TRUNCATE ON staff_evidence_jobs
FOR EACH STATEMENT EXECUTE FUNCTION aivo_staff_audit_no_mutation();
--> statement-breakpoint
-- Withdrawals and issue/download serialize on the release row until commit.
CREATE FUNCTION public.staff_evidence_lock_withdrawal() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN PERFORM id FROM public.staff_evidence_releases WHERE id=NEW.release_id FOR UPDATE; RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER lock_staff_evidence_withdrawal BEFORE INSERT ON staff_evidence_withdrawals
FOR EACH ROW EXECUTE FUNCTION staff_evidence_lock_withdrawal();
--> statement-breakpoint
REVOKE ALL ON public.staff_evidence_releases, public.staff_evidence_withdrawals, public.staff_evidence_jobs FROM PUBLIC;
