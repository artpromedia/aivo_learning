-- Only uninstall an unused relation. Existing operation evidence is immutable.
DO $$
BEGIN
  LOCK TABLE support_case_session_receipts IN ACCESS EXCLUSIVE MODE;
  IF EXISTS (SELECT FROM support_case_session_receipts) THEN
    RAISE EXCEPTION 'Disable case support views. Keep existing receipt evidence.';
  END IF;
  DROP TABLE support_case_session_receipts;
  DROP FUNCTION enforce_support_case_session_receipt();
END
$$;
