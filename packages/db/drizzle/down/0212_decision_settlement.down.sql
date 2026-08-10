-- Down for 0212_decision_settlement (hand-written, reviewed).
--
-- Settlement receipts are the durable proof clients rely on for settled
-- state; dropping the table removes that proof, so this down is for
-- rollback of an unreleased migration only. Indexes fall with the table.
DROP TABLE IF EXISTS "decision_settlement_receipts";
