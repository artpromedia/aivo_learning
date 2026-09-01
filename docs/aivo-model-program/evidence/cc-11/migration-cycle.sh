#!/bin/bash
set -e
ROOT=/home/user/AIVO-LEARNING-ENTERPRISE-READY
DB=aivo_cc11_mig
ADMIN=postgres://postgres:postgres@127.0.0.1:5432/postgres
URL=postgres://postgres:postgres@127.0.0.1:5432/$DB
OUT=${OUT:-/tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/e09446ff-d20f-53af-ac94-7c2ce97cd1d4/scratchpad/mig}
mkdir -p $OUT
# Schema-only snapshot with the noise removed: SQL comments, blank lines and
# pg_dump 16's per-run RANDOM `\restrict <token>` / `\unrestrict <token>`
# guard lines (they differ on every invocation and would make identical
# schemas compare unequal).
snapshot() { pg_dump --schema-only --no-owner --no-privileges "$1" | grep -v '^--' | grep -v '^$' | grep -Ev '^\\(un)?restrict '; }
psql $ADMIN -q -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
echo "== apply full journal (0000..0247, includes 0214)"
( cd $ROOT/packages/db && DATABASE_URL=$URL node_modules/.bin/tsx src/migrate.ts )
snapshot $URL > $OUT/S0.sql
echo "== apply 0250 (up)"
psql $URL -q -v ON_ERROR_STOP=1 -f $ROOT/packages/db/drizzle/0250_training_source_cards.sql
snapshot $URL > $OUT/S1.sql
echo "== apply 0250 down"
psql $URL -q -v ON_ERROR_STOP=1 -f $ROOT/packages/db/drizzle/down/0250_training_source_cards.down.sql
snapshot $URL > $OUT/S2.sql
echo "== re-apply 0250 (up again)"
psql $URL -q -v ON_ERROR_STOP=1 -f $ROOT/packages/db/drizzle/0250_training_source_cards.sql
snapshot $URL > $OUT/S3.sql
echo "== compare"
if cmp -s $OUT/S0.sql $OUT/S2.sql; then echo "S0==S2 (down removes exactly what up added): PASS"; else echo "S0!=S2: FAIL"; diff $OUT/S0.sql $OUT/S2.sql | head -40; fi
if cmp -s $OUT/S1.sql $OUT/S3.sql; then echo "S1==S3 (up after down repeats): PASS"; else echo "S1!=S3: FAIL"; diff $OUT/S1.sql $OUT/S3.sql | head -40; fi
echo "== objects added by 0250:"; diff $OUT/S0.sql $OUT/S1.sql | grep -E "^> (CREATE|ALTER)" | head -20
sha256sum $OUT/S0.sql $OUT/S1.sql $OUT/S2.sql $OUT/S3.sql
