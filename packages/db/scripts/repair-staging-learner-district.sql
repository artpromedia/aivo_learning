-- Restore the 0001 district_id contract on the legacy staging schema.
-- This does not apply migrations, change journal rows, or map district data.
BEGIN;
SET LOCAL lock_timeout = '15s';
SET LOCAL statement_timeout = '60s';

DO $repair$
DECLARE
  district_type text;
  district_attnum smallint;
  expected_fk_count integer;
  district_fk_count integer;
  learners_before bigint;
BEGIN
  IF current_database() <> 'aivo_staging' THEN
    RAISE EXCEPTION 'district compatibility repair is restricted to aivo_staging';
  END IF;
  IF NOT pg_try_advisory_xact_lock(4242042042::bigint) THEN
    RAISE EXCEPTION 'another migration or schema repair holds the advisory lock';
  END IF;

  LOCK TABLE public.learners IN ACCESS EXCLUSIVE MODE;
  SELECT format_type(atttypid, atttypmod), attnum
    INTO district_type, district_attnum
    FROM pg_attribute
   WHERE attrelid = 'public.learners'::regclass
     AND attname = 'district_id' AND NOT attisdropped;

  IF district_type = 'character varying(100)' AND NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.learners'::regclass
       AND contype = 'f' AND district_attnum = ANY(conkey)
  ) THEN
    RAISE NOTICE 'district_id already matches the canonical varchar(100) contract';
    RETURN;
  END IF;
  IF district_type IS DISTINCT FROM 'uuid' THEN
    RAISE EXCEPTION 'unexpected learners.district_id type: %', district_type;
  END IF;
  IF EXISTS (SELECT 1 FROM public.learners WHERE district_id IS NOT NULL) THEN
    RAISE EXCEPTION 'district associations exist; explicit data mapping is required';
  END IF;

  SELECT count(*) INTO district_fk_count FROM pg_constraint
   WHERE conrelid = 'public.learners'::regclass
     AND contype = 'f' AND district_attnum = ANY(conkey);
  SELECT count(*) INTO expected_fk_count FROM pg_constraint c
   WHERE c.conrelid = 'public.learners'::regclass
     AND c.conname = 'learners_district_id_fkey'
     AND c.contype = 'f' AND c.conkey = ARRAY[district_attnum]
     AND c.confrelid = to_regclass('public.school_districts')
     AND c.confkey = ARRAY[
       (SELECT attnum FROM pg_attribute
         WHERE attrelid = c.confrelid AND attname = 'id' AND NOT attisdropped)
     ]
     AND c.confdeltype = 'n' AND c.confupdtype = 'a'
     AND c.convalidated AND NOT c.condeferrable;
  IF district_fk_count <> 1 OR expected_fk_count <> 1 THEN
    RAISE EXCEPTION 'legacy district foreign key does not match the reviewed staging shape';
  END IF;

  SELECT count(*) INTO learners_before FROM public.learners;
  ALTER TABLE public.learners DROP CONSTRAINT learners_district_id_fkey;
  ALTER TABLE public.learners ALTER COLUMN district_id TYPE varchar(100)
    USING district_id::text;
  IF (SELECT count(*) FROM public.learners) <> learners_before
     OR EXISTS (SELECT 1 FROM public.learners WHERE district_id IS NOT NULL) THEN
    RAISE EXCEPTION 'learner preservation check failed';
  END IF;
  RAISE NOTICE 'district compatibility restored; % learners preserved; journal unchanged', learners_before;
END
$repair$;
COMMIT;
