-- Fix to 0481 (DB-03) and 0483 (DB-04): deleting an adult who recorded
-- support evidence or trials failed.
--
-- `learner_support_evidence.recorded_by` and `learner_trial_records.
-- recorded_by` reference users ON DELETE SET NULL, so deleting that user
-- makes Postgres update each row to clear the reference. Both tables' append-
-- only triggers refused every UPDATE, that one included, so the user
-- deletion stopped with `..._append_only`.
--
-- Each trigger now lets through exactly one UPDATE: `recorded_by` goes from a
-- user to NULL and nothing else changes. Every other edit is still refused.
-- `evidence_kind` is left out of the trial comparison because a BEFORE
-- trigger does not see the new value of a generated column; the column is
-- recomputed from source and prompt level, which the comparison covers.
CREATE OR REPLACE FUNCTION public.aivo_learner_trial_record_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."recorded_by" IS NOT NULL AND NEW."recorded_by" IS NULL
     AND (to_jsonb(NEW) - 'recorded_by' - 'evidence_kind') = (to_jsonb(OLD) - 'recorded_by' - 'evidence_kind') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'learner_trial_record_append_only: a trial is not edited; record a correction with corrects_id'
    USING ERRCODE = '23514';
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.aivo_learner_support_evidence_append_only()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."recorded_by" IS NOT NULL AND NEW."recorded_by" IS NULL
     AND (to_jsonb(NEW) - 'recorded_by') = (to_jsonb(OLD) - 'recorded_by') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'learner_support_evidence_append_only: evidence is not edited; record a newer row'
    USING ERRCODE = '23514';
END $$;
