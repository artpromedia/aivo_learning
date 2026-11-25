DO $$ BEGIN
  IF EXISTS(SELECT 1 FROM billing_staff_refunds) OR EXISTS(SELECT 1 FROM billing_staff_refund_events)
    OR EXISTS(SELECT 1 FROM billing_refund_books) OR EXISTS(SELECT 1 FROM billing_refund_quotes)
    OR EXISTS(SELECT 1 FROM billing_refund_payers) THEN
    RAISE EXCEPTION 'Retain Finance mappings and refund history. Disable new admission and roll forward.';
  END IF;
END $$;
--> statement-breakpoint
DROP TABLE billing_staff_refund_events, billing_staff_refunds, billing_refund_quotes, billing_refund_payers, billing_refund_books;
