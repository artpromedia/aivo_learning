DO $$ BEGIN
 LOCK TABLE public.staff_evidence_releases,public.staff_evidence_withdrawals,public.staff_evidence_jobs IN ACCESS EXCLUSIVE MODE;
 IF EXISTS(SELECT 1 FROM public.staff_evidence_releases) OR EXISTS(SELECT 1 FROM public.staff_evidence_jobs)
    OR EXISTS(SELECT 1 FROM public.staff_evidence_withdrawals) THEN
   RAISE EXCEPTION 'Preserve issued authority and receipts; disable readers and roll forward';
 END IF;
 DROP TABLE public.staff_evidence_jobs,public.staff_evidence_withdrawals,public.staff_evidence_releases;
 DROP FUNCTION public.staff_evidence_lock_withdrawal();
END $$;
