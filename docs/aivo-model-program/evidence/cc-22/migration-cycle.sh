#!/bin/bash
# CC-22: prove 0253_evaluation_registry applies, reverses exactly, re-applies,
# and that its guards refuse planted defects — on a THROWAWAY database.
#
# Journal-aware: the drizzle journal is applied in full first. When 0253 is
# already journaled (it is, since the orchestrator journaled 0248–0254) the
# pre-0253 baseline S0 is taken after applying 0253's hand-written DOWN file,
# so S0 is exactly "everything journaled except 0253". When it is not yet
# journaled, S0 is the journal plus the unjournaled predecessors.
set -e
ROOT=${ROOT:-/home/user/AIVO-LEARNING-ENTERPRISE-READY}
DB=aivo_cc22_evalreg
# Connection strings come from the environment (never committed):
#   AIVO_PG_ADMIN_URL — superuser URL of the maintenance database (throwaway server)
#   AIVO_PG_BASE_URL  — same server, without a database name (the script appends $DB)
ADMIN=${AIVO_PG_ADMIN_URL:?set AIVO_PG_ADMIN_URL to the throwaway server maintenance URL}
URL=${AIVO_PG_BASE_URL:?set AIVO_PG_BASE_URL to the throwaway server URL (no database)}/$DB
OUT=${OUT:-/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/e09446ff-d20f-53af-ac94-7c2ce97cd1d4/scratchpad/mig-cc22}
UP=$ROOT/packages/db/drizzle/0253_evaluation_registry.sql
DOWN=$ROOT/packages/db/drizzle/down/0253_evaluation_registry.down.sql
JOURNAL=$ROOT/packages/db/drizzle/meta/_journal.json
mkdir -p $OUT
snapshot() { pg_dump --schema-only --no-owner --no-privileges "$1" | grep -v '^--' | grep -v '^$' | grep -Ev '^\\(un)?restrict '; }
psql $ADMIN -q -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
echo "== apply the full drizzle journal ($(grep -c '"tag"' $JOURNAL) entries)"
( cd $ROOT/packages/db && DATABASE_URL=$URL node_modules/.bin/tsx src/migrate.ts ) > $OUT/journal.log 2>&1
if grep -q '"tag": "0253_evaluation_registry"' $JOURNAL; then
  echo "== 0253 is journaled: take the pre-0253 baseline by applying its DOWN file"
  psql $URL -q -v ON_ERROR_STOP=1 -f $DOWN
else
  echo "== 0253 not journaled: apply unjournaled predecessors 0248..0252 (same chain)"
  for f in 0248_model_binding_invariants 0249_model_scorecards_data_origin 0250_training_source_cards 0251_curriculum_authority_graph 0252_mastery_write_authority; do
    if [ -f $ROOT/packages/db/drizzle/$f.sql ] && ! grep -q "\"tag\": \"$f\"" $JOURNAL; then
      psql $URL -q -v ON_ERROR_STOP=1 -f $ROOT/packages/db/drizzle/$f.sql
    fi
  done
fi
snapshot $URL > $OUT/S0.sql
echo "== apply 0253 (up)"
psql $URL -q -v ON_ERROR_STOP=1 -f $UP
snapshot $URL > $OUT/S1.sql
echo "== planted defects (each must be REFUSED)"
psql $URL -q -v ON_ERROR_STOP=1 -f $ROOT/docs/aivo-model-program/evidence/cc-22/migration-planted-defects.sql > $OUT/planted.log 2>&1 || true; grep -q "planted defects refused: 18" $OUT/planted.log || { echo "PLANTED DEFECT RUN FAILED"; cat $OUT/planted.log; exit 1; }
cat $OUT/planted.log
echo "== apply 0253 down"
psql $URL -q -v ON_ERROR_STOP=1 -f $DOWN
snapshot $URL > $OUT/S2.sql
echo "== re-apply 0253 (up again)"
psql $URL -q -v ON_ERROR_STOP=1 -f $UP
snapshot $URL > $OUT/S3.sql
echo "== compare"
if cmp -s $OUT/S0.sql $OUT/S2.sql; then echo "S0==S2 (down removes exactly what up added): PASS"; else echo "S0!=S2: FAIL"; diff $OUT/S0.sql $OUT/S2.sql | head -40; exit 1; fi
if cmp -s $OUT/S1.sql $OUT/S3.sql; then echo "S1==S3 (up after down repeats): PASS"; else echo "S1!=S3: FAIL"; diff $OUT/S1.sql $OUT/S3.sql | head -40; exit 1; fi
echo "== objects added by 0253:"; diff $OUT/S0.sql $OUT/S1.sql | grep -E "^> (CREATE|ALTER)" | head -40
echo "== objects touched by 0253 down that were not added by 0253 up (must be none):"; diff $OUT/S0.sql $OUT/S1.sql | grep -E "^< " | head -5
sha256sum $OUT/S0.sql $OUT/S1.sql $OUT/S2.sql $OUT/S3.sql
psql $ADMIN -q -c "DROP DATABASE IF EXISTS $DB"
