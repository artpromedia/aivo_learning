CREATE TABLE sped_notice_family_receipts (
  notice_id uuid NOT NULL REFERENCES sped_notices(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  acknowledged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notice_id, recipient_id)
);
--> statement-breakpoint
ALTER TABLE sped_notice_family_receipts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE sped_notice_family_receipts FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY family_receipt_read ON sped_notice_family_receipts FOR SELECT
  USING (tenant_id::text = current_setting('app.tenant_id', true)
    AND recipient_id::text = current_setting('app.user_id', true));
--> statement-breakpoint
CREATE POLICY family_receipt_record ON sped_notice_family_receipts FOR INSERT
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true)
    AND recipient_id::text = current_setting('app.user_id', true));
