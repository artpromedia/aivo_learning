-- The lock, emptiness check and DDL are one statement even when a migration
-- runner executes breakpoints separately. Never discard committed staff history.
DO $$ BEGIN
 LOCK TABLE public.staff_audit_ledger, public.staff_audit_mandates, public.staff_audit_checkpoints IN ACCESS EXCLUSIVE MODE;
 IF EXISTS (SELECT 1 FROM public.staff_audit_ledger) OR EXISTS (SELECT 1 FROM public.staff_audit_mandates)
    OR EXISTS (SELECT 1 FROM public.staff_audit_checkpoints) THEN
  RAISE EXCEPTION 'Cannot remove a populated staff audit ledger' USING ERRCODE = '55000';
 END IF;
 DROP FUNCTION public.aivo_verify_staff_audit();
 DROP FUNCTION public.aivo_append_staff_audit(jsonb);
 DROP TABLE public.staff_audit_checkpoints;
 DROP TABLE public.staff_audit_mandates;
 DROP TABLE public.staff_audit_ledger;
 DROP FUNCTION public.aivo_staff_audit_no_mutation();
 DROP FUNCTION public.aivo_staff_audit_hash(bigint,uuid,jsonb,text,text);
END $$;
