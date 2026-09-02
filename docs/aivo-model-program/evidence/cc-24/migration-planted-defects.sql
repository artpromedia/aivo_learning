-- CC-24 planted defects against 0255_acquisition_ledger. Every block must be
-- REFUSED by a constraint or trigger; the final line counts the refusals.
-- Runs inside one transaction on a THROWAWAY database and rolls back.
\set ON_ERROR_STOP off
BEGIN;
CREATE TEMP TABLE planted (name text, refused boolean);

-- Fixture rows (accepted).
INSERT INTO acquisition_plans (plan_id, plan_digest, plan_version, issued_at, valid_until, issued_by,
  source_decision_ledger_digest, entries_digest, entry_count, budgets, approvals, signature, registered_by)
VALUES ('acq-plan-fixture', 'sha256:' || repeat('a', 64), '1.0.0', now() - interval '1 day', now() + interval '30 days',
  'cc-23-consolidation', 'sha256:' || repeat('b', 64), 'sha256:' || repeat('c', 64), 1,
  '{"maxTotalBytes": 1024, "maxTotalDocuments": 10, "maxTotalRequests": 20}',
  '[{"approver": "u-legal-a", "role": "legal-compliance"}, {"approver": "u-admin-c", "role": "platform-admin"}]',
  '{"alg": "hmac-sha256", "keyVersion": 1, "signer": "cc-23", "signedAt": "2026-09-01T20:00:00Z", "payloadSha256": "sha256:aa", "signature": "aa"}',
  'cli:acquire_licensed_corpus');

INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, cancelled, fixture_mode,
  started_at, finished_at, landing_zone, budgets_planned, budgets_consumed, exclusion_count, receipt, signature, registered_by)
VALUES ('acqrun-0123456789abcdef', 1, 'sha256:' || repeat('a', 64), 'sha256:' || repeat('d', 64), 'completed', false, true,
  now() - interval '1 hour', now(), '{"kind": "local", "authoritative": false, "encryptionAtRest": "none"}',
  '{"maxTotalBytes": 1024}', '{"bytes": 10}', 0,
  '{"outcome": "completed", "entries": [{"entryId": "e-1", "outcome": "landed", "counts": {"planned": 1, "landed": 1}, "exclusions": []}]}',
  '{"alg": "hmac-sha256", "keyVersion": 1, "signer": "tool", "signedAt": "2026-09-01T20:00:00Z", "payloadSha256": "sha256:aa", "signature": "aa"}',
  'cli:acquire_licensed_corpus');

INSERT INTO raw_snapshots (snapshot_id, run_id, source_card_id, source_card_version, source_card_digest, terms_snapshot_sha256,
  purpose, authority_id, authority_version, snapshot_digest, acquisition_plan_digest, object_count, total_bytes, manifest)
SELECT 'raw-' || repeat('e', 32), r.id, 'gb-dfe-nc-2014', '2014-09-01', 'sha256:' || repeat('f', 64), repeat('1', 64),
  'model_training', 'gb-dfe-nc-2014', '2014-09-01', 'sha256:' || repeat('2', 64), 'sha256:' || repeat('a', 64), 1, 10,
  '{"snapshotId": "raw-eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", "objects": [{"sha256": "3333333333333333333333333333333333333333333333333333333333333333"}]}'
FROM acquisition_runs r WHERE r.run_id = 'acqrun-0123456789abcdef';

-- 1. A receipt claiming `completed` while an entry failed.
SAVEPOINT s1;
INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, fixture_mode, started_at, finished_at,
  landing_zone, budgets_planned, budgets_consumed, receipt, signature, registered_by)
VALUES ('acqrun-0123456789abcdef', 2, 'sha256:' || repeat('a', 64), 'sha256:' || repeat('5', 64), 'completed', true, now(), now(),
  '{"kind": "local", "authoritative": false, "encryptionAtRest": "none"}', '{}', '{}',
  '{"outcome": "completed", "entries": [{"entryId": "e-1", "outcome": "partial", "counts": {"planned": 2, "landed": 1}, "exclusions": [{"kind": "failed"}]}]}',
  '{"alg": "hmac-sha256"}', 'tool');
INSERT INTO planted VALUES ('overstated-completed', false);
ROLLBACK TO SAVEPOINT s1;
INSERT INTO planted SELECT 'overstated-completed', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'overstated-completed');

-- 2. `partial` with nothing landed.
SAVEPOINT s2;
INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, fixture_mode, started_at, finished_at,
  landing_zone, budgets_planned, budgets_consumed, receipt, signature, registered_by)
VALUES ('acqrun-0123456789abcdef', 3, 'sha256:' || repeat('a', 64), 'sha256:' || repeat('6', 64), 'partial', true, now(), now(),
  '{"kind": "local", "authoritative": false, "encryptionAtRest": "none"}', '{}', '{}',
  '{"outcome": "partial", "entries": [{"entryId": "e-1", "outcome": "refused", "counts": {"planned": 0, "landed": 0}, "exclusions": [{"kind": "refused"}]}]}',
  '{"alg": "hmac-sha256"}', 'tool');
INSERT INTO planted VALUES ('overstated-partial', false);
ROLLBACK TO SAVEPOINT s2;
INSERT INTO planted SELECT 'overstated-partial', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'overstated-partial');

-- 3. Completed but unsigned and unsigned output not allowed.
SAVEPOINT s3;
INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, fixture_mode, started_at, finished_at,
  landing_zone, budgets_planned, budgets_consumed, receipt, signature, registered_by)
VALUES ('acqrun-0123456789abcdef', 4, 'sha256:' || repeat('a', 64), 'sha256:' || repeat('7', 64), 'completed', true, now(), now(),
  '{"kind": "local", "authoritative": false, "encryptionAtRest": "none"}', '{}', '{}',
  '{"outcome": "completed", "entries": [{"entryId": "e-1", "outcome": "landed", "counts": {"planned": 1, "landed": 1}, "exclusions": []}]}',
  NULL, 'tool');
INSERT INTO planted VALUES ('completed-unsigned', false);
ROLLBACK TO SAVEPOINT s3;
INSERT INTO planted SELECT 'completed-unsigned', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'completed-unsigned');

-- 4. Non-authoritative landing zone without fixture mode.
SAVEPOINT s4;
INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, fixture_mode, started_at, finished_at,
  landing_zone, budgets_planned, budgets_consumed, receipt, signature, registered_by)
VALUES ('acqrun-0123456789abcdef', 5, 'sha256:' || repeat('a', 64), 'sha256:' || repeat('8', 64), 'completed', false, now(), now(),
  '{"kind": "local", "authoritative": false, "encryptionAtRest": "none"}', '{}', '{}',
  '{"outcome": "completed", "entries": [{"entryId": "e-1", "outcome": "landed", "counts": {"planned": 1, "landed": 1}, "exclusions": []}]}',
  '{"alg": "hmac-sha256"}', 'tool');
INSERT INTO planted VALUES ('non-authoritative-without-fixture-mode', false);
ROLLBACK TO SAVEPOINT s4;
INSERT INTO planted SELECT 'non-authoritative-without-fixture-mode', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'non-authoritative-without-fixture-mode');

-- 5. Authoritative zone that is not SSE-KMS encrypted.
SAVEPOINT s5;
INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, fixture_mode, started_at, finished_at,
  landing_zone, budgets_planned, budgets_consumed, receipt, signature, registered_by)
VALUES ('acqrun-0123456789abcdef', 6, 'sha256:' || repeat('a', 64), 'sha256:' || repeat('9', 64), 'completed', false, now(), now(),
  '{"kind": "s3", "authoritative": true, "encryptionAtRest": "none"}', '{}', '{}',
  '{"outcome": "completed", "entries": [{"entryId": "e-1", "outcome": "landed", "counts": {"planned": 1, "landed": 1}, "exclusions": []}]}',
  '{"alg": "hmac-sha256"}', 'tool');
INSERT INTO planted VALUES ('authoritative-unencrypted', false);
ROLLBACK TO SAVEPOINT s5;
INSERT INTO planted SELECT 'authoritative-unencrypted', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'authoritative-unencrypted');

-- 6. Content-shaped key inside a receipt.
SAVEPOINT s6;
INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, fixture_mode, started_at, finished_at,
  landing_zone, budgets_planned, budgets_consumed, receipt, signature, registered_by)
VALUES ('acqrun-0123456789abcdef', 7, 'sha256:' || repeat('a', 64), 'sha256:' || repeat('0', 64), 'failed', true, now(), now(),
  '{"kind": "local", "authoritative": false, "encryptionAtRest": "none"}', '{}', '{}',
  '{"outcome": "failed", "entries": [], "issues": ["x"], "objects": [{"text": "the full document payload"}]}',
  NULL, 'tool');
INSERT INTO planted VALUES ('content-key-in-receipt', false);
ROLLBACK TO SAVEPOINT s6;
INSERT INTO planted SELECT 'content-key-in-receipt', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'content-key-in-receipt');

-- 7. Editing a run receipt after the fact (append-only).
SAVEPOINT s7;
UPDATE acquisition_runs SET outcome = 'failed' WHERE run_id = 'acqrun-0123456789abcdef';
INSERT INTO planted VALUES ('run-update', false);
ROLLBACK TO SAVEPOINT s7;
INSERT INTO planted SELECT 'run-update', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'run-update');

-- 8. Editing a plan (append-only).
SAVEPOINT s8;
UPDATE acquisition_plans SET entry_count = 2;
INSERT INTO planted VALUES ('plan-update', false);
ROLLBACK TO SAVEPOINT s8;
INSERT INTO planted SELECT 'plan-update', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'plan-update');

-- 9. Changing snapshot FACTS in place.
SAVEPOINT s9;
UPDATE raw_snapshots SET terms_snapshot_sha256 = repeat('4', 64);
INSERT INTO planted VALUES ('snapshot-facts-update', false);
ROLLBACK TO SAVEPOINT s9;
INSERT INTO planted SELECT 'snapshot-facts-update', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'snapshot-facts-update');

-- 10. Approving without two kinds from two people.
SAVEPOINT s10;
INSERT INTO raw_snapshot_approvals (snapshot_id, kind, approver, rationale, snapshot_digest, approved_at, signature)
SELECT id, 'legal_rights', 'u-legal-a', 'ok', snapshot_digest, now(), '{"alg": "hmac-sha256", "keyVersion": 1, "signature": "aa", "payloadSha256": "sha256:aa"}' FROM raw_snapshots;
INSERT INTO raw_snapshot_approvals (snapshot_id, kind, approver, rationale, snapshot_digest, approved_at, signature)
SELECT id, 'educational_data', 'u-legal-a', 'ok', snapshot_digest, now(), '{"alg": "hmac-sha256", "keyVersion": 1, "signature": "aa", "payloadSha256": "sha256:aa"}' FROM raw_snapshots;
UPDATE raw_snapshots SET review_state = 'approved';
INSERT INTO planted VALUES ('approval-same-person-both-kinds', false);
ROLLBACK TO SAVEPOINT s10;
INSERT INTO planted SELECT 'approval-same-person-both-kinds', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'approval-same-person-both-kinds');

-- 11. Approval naming the wrong snapshot digest.
SAVEPOINT s11;
INSERT INTO raw_snapshot_approvals (snapshot_id, kind, approver, rationale, snapshot_digest, approved_at, signature)
SELECT id, 'legal_rights', 'u-legal-a', 'ok', 'sha256:' || repeat('9', 64), now(), '{"alg": "hmac-sha256", "keyVersion": 1, "signature": "aa", "payloadSha256": "sha256:aa"}' FROM raw_snapshots;
INSERT INTO planted VALUES ('approval-wrong-digest', false);
ROLLBACK TO SAVEPOINT s11;
INSERT INTO planted SELECT 'approval-wrong-digest', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'approval-wrong-digest');

-- 12. Approver identified by email.
SAVEPOINT s12;
INSERT INTO raw_snapshot_approvals (snapshot_id, kind, approver, rationale, snapshot_digest, approved_at, signature)
SELECT id, 'legal_rights', 'legal@example.com', 'ok', snapshot_digest, now(), '{"alg": "hmac-sha256", "keyVersion": 1, "signature": "aa", "payloadSha256": "sha256:aa"}' FROM raw_snapshots;
INSERT INTO planted VALUES ('approver-email', false);
ROLLBACK TO SAVEPOINT s12;
INSERT INTO planted SELECT 'approver-email', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'approver-email');

-- 13. A properly approved snapshot cannot be demoted back to awaiting_review.
SAVEPOINT s13;
INSERT INTO raw_snapshot_approvals (snapshot_id, kind, approver, rationale, snapshot_digest, approved_at, signature)
SELECT id, 'legal_rights', 'u-legal-a', 'ok', snapshot_digest, now(), '{"alg": "hmac-sha256", "keyVersion": 1, "signature": "aa", "payloadSha256": "sha256:aa"}' FROM raw_snapshots;
INSERT INTO raw_snapshot_approvals (snapshot_id, kind, approver, rationale, snapshot_digest, approved_at, signature)
SELECT id, 'educational_data', 'u-admin-c', 'ok', snapshot_digest, now(), '{"alg": "hmac-sha256", "keyVersion": 1, "signature": "aa", "payloadSha256": "sha256:aa"}' FROM raw_snapshots;
UPDATE raw_snapshots SET review_state = 'approved';
INSERT INTO planted VALUES ('approved-then-demoted', (SELECT count(*) = 1 FROM raw_snapshots WHERE review_state = 'approved'));
UPDATE raw_snapshots SET review_state = 'awaiting_review';
UPDATE planted SET refused = false WHERE name = 'approved-then-demoted';
ROLLBACK TO SAVEPOINT s13;
INSERT INTO planted SELECT 'approved-then-demoted', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'approved-then-demoted');

-- 14. Object key that is not the content address under its own snapshot.
SAVEPOINT s14;
INSERT INTO raw_objects (snapshot_id, object_ref, object_key, sha256, byte_size, media_type, http_status, final_url_host, retrieved_at, connector_version)
SELECT id, 'a', 'raw/other-source/2014-09-01/' || repeat('3', 64), repeat('3', 64), 10, 'text/plain', 200, 'fixture.test', now(), '1.0.0' FROM raw_snapshots;
INSERT INTO planted VALUES ('object-key-mismatch', false);
ROLLBACK TO SAVEPOINT s14;
INSERT INTO planted SELECT 'object-key-mismatch', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'object-key-mismatch');

-- 15. Deleting a ledger row (append-only).
SAVEPOINT s15;
INSERT INTO acquisition_exclusions (run_id, entry_id, source_card_id, source_card_version, kind, reason, excluded_at)
SELECT id, 'e-1', 'gb-dfe-nc-2014', '2014-09-01', 'refused', 'budget-exceeded:bytes', now() FROM acquisition_runs;
DELETE FROM acquisition_exclusions;
INSERT INTO planted VALUES ('exclusion-delete', false);
ROLLBACK TO SAVEPOINT s15;
INSERT INTO planted SELECT 'exclusion-delete', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'exclusion-delete');

-- 16. Tombstone hook is edition-exact and sticky.
SAVEPOINT s16;
SELECT raw_snapshot_tombstone('gb-dfe-nc-2014', '2014-09-01', 'rights withdrawn') AS tombstoned;
INSERT INTO planted VALUES ('tombstone-hook',
  (SELECT count(*) = 1 FROM raw_snapshots WHERE review_state = 'tombstoned' AND tombstoned_at IS NOT NULL));
UPDATE raw_snapshots SET review_state = 'awaiting_review', tombstoned_at = NULL;
UPDATE planted SET refused = false WHERE name = 'tombstone-hook';
ROLLBACK TO SAVEPOINT s16;
INSERT INTO planted SELECT 'tombstone-hook', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'tombstone-hook');

-- 17. Run outcome column disagreeing with the signed receipt.
SAVEPOINT s17;
INSERT INTO acquisition_runs (run_id, attempt, plan_digest, receipt_digest, outcome, fixture_mode, started_at, finished_at,
  landing_zone, budgets_planned, budgets_consumed, receipt, signature, registered_by)
VALUES ('acqrun-0123456789abcdef', 8, 'sha256:' || repeat('a', 64), 'sha256:' || repeat('1', 64), 'failed', true, now(), now(),
  '{"kind": "local", "authoritative": false, "encryptionAtRest": "none"}', '{}', '{}',
  '{"outcome": "completed", "entries": [{"entryId": "e-1", "outcome": "landed", "counts": {"planned": 1, "landed": 1}, "exclusions": []}]}',
  '{"alg": "hmac-sha256"}', 'tool');
INSERT INTO planted VALUES ('outcome-column-disagrees', false);
ROLLBACK TO SAVEPOINT s17;
INSERT INTO planted SELECT 'outcome-column-disagrees', true WHERE NOT EXISTS (SELECT 1 FROM planted WHERE name = 'outcome-column-disagrees');

SELECT name, refused FROM planted ORDER BY name;
SELECT 'planted defects refused: ' || count(*) FILTER (WHERE refused) || ' of ' || count(*) AS summary FROM planted;
ROLLBACK;
