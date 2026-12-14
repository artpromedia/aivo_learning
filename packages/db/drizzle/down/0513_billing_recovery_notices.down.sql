-- Reverse only an unused installation. Never discard operator evidence.
DO $$
BEGIN
  IF EXISTS (SELECT FROM billing_recovery_notices) THEN
    RAISE EXCEPTION 'Keep billing_recovery_notices and disable its feature gate to preserve operation evidence';
  END IF;
  DROP TABLE billing_recovery_notices;
END
$$;
