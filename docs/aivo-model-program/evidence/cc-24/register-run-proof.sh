#!/bin/bash
# CC-24: prove `register-run` is a real ingestion path into the 0255 acquisition
# ledger — on a THROWAWAY database:
#   1. synthetic runs (loopback fixtures, test key) rendered by the CLI;
#   2. `psql -f` applies run-completed (with both approvals → approved) and
#      run-partial: rows in all six tables, the outcome columns honest;
#   3. re-applying both scripts inserts NOTHING (idempotent);
#   4. a receipt forged to `completed` is refused by the CLI (never rendered);
#   5. a SCRIPT forged to `completed` over partial rows (bypassing the CLI) is
#      refused by `acquisition_run_outcome_honest`, and nothing of it lands.
set -e
ROOT=${ROOT:-/home/user/AIVO-LEARNING-ENTERPRISE-READY}
DB=aivo_cc24_register
# Connection strings come from the environment (never committed):
#   AIVO_PG_ADMIN_URL — superuser URL of the maintenance database (throwaway server)
#   AIVO_PG_BASE_URL  — same server, without a database name (the script appends $DB)
ADMIN=${AIVO_PG_ADMIN_URL:?set AIVO_PG_ADMIN_URL to the throwaway server maintenance URL}
URL=${AIVO_PG_BASE_URL:?set AIVO_PG_BASE_URL to the throwaway server URL (no database)}/$DB
OUT=${OUT:-${TMPDIR:-/tmp}/aivo-cc24-register}
UP=$ROOT/packages/db/drizzle/0255_acquisition_ledger.sql
JOURNAL=$ROOT/packages/db/drizzle/meta/_journal.json
HELPER=$ROOT/docs/aivo-model-program/evidence/cc-24/register-run-proof.py
rm -rf "$OUT" && mkdir -p "$OUT"
WORK=$OUT/work
psql "$ADMIN" -q -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
echo "== apply the full drizzle journal, then 0255 when it is not journaled yet"
( cd "$ROOT/packages/db" && DATABASE_URL=$URL node_modules/.bin/tsx src/migrate.ts ) > "$OUT/journal.log" 2>&1
if ! grep -q '"tag": "0255_acquisition_ledger"' "$JOURNAL"; then
  psql "$URL" -q -v ON_ERROR_STOP=1 -f "$UP"
fi
echo "== 1. synthetic runs + register-run.sql rendered by the CLI"
# (the helper exports the harness TEST signing key to the CLI subprocesses itself)
( cd "$ROOT/ml" && PYTHONPATH=src:tests/fixtures/downloader python "$HELPER" "$WORK" ) | tee "$OUT/helper.log"
grep -q '"run-completed": 0' "$OUT/helper.log" && grep -q '"run-partial": 0' "$OUT/helper.log" \
  || { echo "CLI did not render both scripts: FAIL"; exit 1; }
grep -q '"run-forged": 1' "$OUT/helper.log" \
  && echo "forged receipt (outcome completed over partial rows, re-signed) refused by the CLI: PASS" \
  || { echo "forged receipt accepted by the CLI: FAIL"; exit 1; }
counts() {
  psql "$URL" -At -c "SELECT (SELECT count(*) FROM acquisition_plans)||' plans, '
    ||(SELECT count(*) FROM acquisition_runs)||' runs, '
    ||(SELECT count(*) FROM raw_snapshots)||' snapshots ('
    ||(SELECT count(*) FROM raw_snapshots WHERE review_state='approved')||' approved), '
    ||(SELECT count(*) FROM raw_objects)||' objects, '
    ||(SELECT count(*) FROM raw_snapshot_approvals)||' approvals, '
    ||(SELECT count(*) FROM acquisition_exclusions)||' exclusions'"
}
echo "== 2. apply both scripts (each is one transaction)"
psql "$URL" -q -v ON_ERROR_STOP=1 -f "$WORK/run-completed/register-run.sql"
psql "$URL" -q -v ON_ERROR_STOP=1 -f "$WORK/run-partial/register-run.sql"
C1=$(counts); echo "after first apply: $C1"
[ "$C1" = "2 plans, 2 runs, 2 snapshots (1 approved), 3 objects, 2 approvals, 1 exclusions" ] \
  && echo "rows present in all six tables, completed snapshot approved through the review guard: PASS" \
  || { echo "unexpected row counts: FAIL"; exit 1; }
psql "$URL" -At -c "SELECT run_id||' attempt '||attempt||' '||outcome||' fixture_mode='||fixture_mode||' signed='||(signature IS NOT NULL) FROM acquisition_runs ORDER BY started_at" | tee "$OUT/runs.txt"
psql "$URL" -At -c "SELECT snapshot_id||' '||review_state||' objects='||object_count||' bytes='||total_bytes FROM raw_snapshots ORDER BY created_at" | tee "$OUT/snapshots.txt"
echo "== 3. re-apply both scripts: idempotent"
psql "$URL" -q -v ON_ERROR_STOP=1 -f "$WORK/run-completed/register-run.sql"
psql "$URL" -q -v ON_ERROR_STOP=1 -f "$WORK/run-partial/register-run.sql"
C2=$(counts); echo "after re-apply: $C2"
[ "$C1" = "$C2" ] && echo "re-apply inserted nothing: PASS" || { echo "re-apply changed rows: FAIL"; exit 1; }
echo "== 5. a forged SCRIPT (outcome + embedded receipt say completed over partial rows)"
if psql "$URL" -q -v ON_ERROR_STOP=1 -f "$WORK/run-overstated/register-run.sql" > "$OUT/overstated.log" 2>&1; then
  echo "forged script accepted: FAIL"; exit 1
fi
grep -q "overstates the receipt rows" "$OUT/overstated.log" \
  && echo "forged script refused by acquisition_run_outcome_honest: PASS" \
  || { echo "forged script refused for another reason: FAIL"; cat "$OUT/overstated.log"; exit 1; }
C3=$(counts); echo "after the refused script: $C3"
[ "$C1" = "$C3" ] && echo "nothing of the refused transaction landed: PASS" || { echo "partial landing: FAIL"; exit 1; }
sha256sum "$WORK/run-completed/register-run.sql" "$WORK/run-partial/register-run.sql" | sed "s|$WORK/||"
psql "$ADMIN" -q -c "DROP DATABASE IF EXISTS $DB"
echo "RESULT: PASS"
