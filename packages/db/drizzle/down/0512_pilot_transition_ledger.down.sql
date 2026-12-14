-- Reverse only an unused installation. Never discard operator evidence.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pilot_transition_ledger) THEN
    RAISE EXCEPTION 'Keep pilot_transition_ledger and disable its feature gate to preserve operation evidence';
  END IF;
  DROP TABLE pilot_transition_ledger;
END
$$;
