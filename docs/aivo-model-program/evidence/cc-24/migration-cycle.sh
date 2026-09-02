#!/bin/bash
# CC-24: prove 0255_acquisition_ledger applies, reverses exactly, re-applies,
# and that its guards refuse planted defects — on a THROWAWAY database.
#
# Journal-aware: the drizzle journal is applied in full first. When 0255 is
# already journaled the pre-0255 baseline S0 is taken after applying its
# hand-written DOWN file; otherwise S0 is the journal as-is (0255 has no
# dependency on the unjournaled 0256).
set -e
ROOT=${ROOT:-/home/user/AIVO-LEARNING-ENTERPRISE-READY}
DB=aivo_cc24_acq
# Connection strings come from the environment (never committed):
#   AIVO_PG_ADMIN_URL — superuser URL of the maintenance database (throwaway server)
#   AIVO_PG_BASE_URL  — same server, without a database name (the script appends $DB)
ADMIN=${AIVO_PG_ADMIN_URL:?set AIVO_PG_ADMIN_URL to the throwaway server maintenance URL}
URL=${AIVO_PG_BASE_URL:?set AIVO_PG_BASE_URL to the throwaway server URL (no database)}/$DB
OUT=${OUT:-${TMPDIR:-/tmp}/aivo-cc24-mig}
UP=$ROOT/packages/db/drizzle/0255_acquisition_ledger.sql
DOWN=$ROOT/packages/db/drizzle/down/0255_acquisition_ledger.down.sql
JOURNAL=$ROOT/packages/db/drizzle/meta/_journal.json
PLANTED=$ROOT/docs/aivo-model-program/evidence/cc-24/migration-planted-defects.sql
mkdir -p $OUT
snapshot() { pg_dump --schema-only --no-owner --no-privileges "$1" | grep -v '^--' | grep -v '^$' | grep -Ev '^\\(un)?restrict '; }
psql $ADMIN -q -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
echo "== apply the full drizzle journal ($(grep -c '"tag"' $JOURNAL) entries)"
( cd $ROOT/packages/db && DATABASE_URL=$URL node_modules/.bin/tsx src/migrate.ts ) > $OUT/journal.log 2>&1
if grep -q '"tag": "0255_acquisition_ledger"' $JOURNAL; then
  echo "== 0255 is journaled: take the pre-0255 baseline by applying its DOWN file"
  psql $URL -q -v ON_ERROR_STOP=1 -f $DOWN
fi
snapshot $URL > $OUT/S0.sql
echo "== apply 0255 (up)"
psql $URL -q -v ON_ERROR_STOP=1 -f $UP
snapshot $URL > $OUT/S1.sql
echo "== planted defects (each must be REFUSED)"
psql $URL -q -f $PLANTED > $OUT/planted.log 2>&1 || true
grep -q "planted defects refused: 17 of 17" $OUT/planted.log || { echo "PLANTED DEFECT RUN FAILED"; cat $OUT/planted.log; exit 1; }
grep -E "refused|summary|^ [a-z-]+ +\| [tf]" $OUT/planted.log | tail -22
echo "== apply 0255 down"
psql $URL -q -v ON_ERROR_STOP=1 -f $DOWN
snapshot $URL > $OUT/S2.sql
echo "== re-apply 0255 (up again)"
psql $URL -q -v ON_ERROR_STOP=1 -f $UP
snapshot $URL > $OUT/S3.sql
echo "== compare"
if cmp -s $OUT/S0.sql $OUT/S2.sql; then echo "S0==S2 (down removes exactly what up added): PASS"; else echo "S0!=S2: FAIL"; diff $OUT/S0.sql $OUT/S2.sql | head -40; exit 1; fi
if cmp -s $OUT/S1.sql $OUT/S3.sql; then echo "S1==S3 (up after down repeats): PASS"; else echo "S1!=S3: FAIL"; diff $OUT/S1.sql $OUT/S3.sql | head -40; exit 1; fi
echo "== objects added by 0255:"; diff $OUT/S0.sql $OUT/S1.sql | grep -E "^> (CREATE|ALTER)" | head -40
echo "== objects touched by 0255 down that were not added by 0255 up (must be none):"; diff $OUT/S0.sql $OUT/S1.sql | grep -E "^< " | head -5
sha256sum $OUT/S0.sql $OUT/S1.sql $OUT/S2.sql $OUT/S3.sql
psql $ADMIN -q -c "DROP DATABASE IF EXISTS $DB"
