#!/usr/bin/env bash
set -u
ROOT=<redacted-path>
OUT=<redacted-path>
DB=aivo_cc33_policy
URL="postgres://postgres:postgres@127.0.0.1:5432/$DB"
ADMIN="postgres://postgres:postgres@127.0.0.1:5432/postgres"
UP=$ROOT/packages/db/drizzle/0257_shadow_model_estimates.sql
DOWN=$ROOT/packages/db/drizzle/down/0257_shadow_model_estimates.down.sql
step() { echo "== $1"; }
step "recreate $DB"
psql "$ADMIN" -v ON_ERROR_STOP=1 -q -c "DROP DATABASE IF EXISTS $DB;" -c "CREATE DATABASE $DB;" || exit 10
step "journaled chain"
( cd $ROOT && DATABASE_URL="$URL" timeout 900 pnpm --filter @aivo/db run db:migrate > $OUT/chain.log 2>&1 ); echo "chain exit=$?"
tail -3 $OUT/chain.log
psql "$URL" -Atc "select count(*) from drizzle.__drizzle_migrations" > $OUT/chain-count.txt 2>&1; echo "journaled migrations applied: $(cat $OUT/chain-count.txt)"
snap() { pg_dump -s "$URL" | grep -v -E "^--|^$" | grep -v -F "restrict " > $OUT/dump-$1.sql; sha256sum $OUT/dump-$1.sql | cut -c1-64; }
S0=$(snap S0); echo "S0=$S0"
step "apply 0257 (up)"; psql "$URL" -v ON_ERROR_STOP=1 -q -f "$UP" > $OUT/up1.log 2>&1; echo "up1 exit=$?"; grep -i "error" $OUT/up1.log | head -3
S1=$(snap S1); echo "S1=$S1"
step "idempotent re-apply"; psql "$URL" -v ON_ERROR_STOP=1 -q -f "$UP" > $OUT/up1b.log 2>&1; echo "up1b exit=$?"; grep -i "error" $OUT/up1b.log | head -3
S1b=$(snap S1b); echo "S1b=$S1b (== S1: $([ "$S1" = "$S1b" ] && echo yes || echo NO))"
step "planted defects"
psql "$URL" -v ON_ERROR_STOP=0 -f $OUT/planted.sql > $OUT/planted.log 2>&1
grep -E "^(CONTROL|DEFECT)|ERROR" $OUT/planted.log
step "apply down"; psql "$URL" -v ON_ERROR_STOP=1 -q -f "$DOWN" > $OUT/down1.log 2>&1; echo "down1 exit=$?"; grep -i "error" $OUT/down1.log | head -3
S2=$(snap S2); echo "S2=$S2 (== S0: $([ "$S0" = "$S2" ] && echo yes || echo NO))"
step "re-apply up"; psql "$URL" -v ON_ERROR_STOP=1 -q -f "$UP" > $OUT/up2.log 2>&1; echo "up2 exit=$?"
S3=$(snap S3); echo "S3=$S3 (== S1: $([ "$S1" = "$S3" ] && echo yes || echo NO))"
step "final down + drop db"; psql "$URL" -v ON_ERROR_STOP=1 -q -f "$DOWN" > $OUT/down2.log 2>&1; echo "down2 exit=$?"
psql "$ADMIN" -q -c "DROP DATABASE IF EXISTS $DB;" ; psql "$ADMIN" -q -c "DROP ROLE IF EXISTS aivo_policy_shadow_writer;" -c "DROP ROLE IF EXISTS aivo_kt_shadow_writer;" 2>/dev/null
echo "S0=$S0 S1=$S1 S1b=$S1b S2=$S2 S3=$S3" > $OUT/snapshots.txt
echo DONE
echo "== filtered comparison (lines naming CC-32's cluster-wide role aivo_kt_shadow_writer excluded)"
for s in S0 S1 S1b S2 S3; do grep -v "aivo_kt_shadow_writer" $OUT/dump-$s.sql > $OUT/dump-$s.filtered.sql; done
F0=$(sha256sum $OUT/dump-S0.filtered.sql | cut -c1-64); F1=$(sha256sum $OUT/dump-S1.filtered.sql | cut -c1-64); F1b=$(sha256sum $OUT/dump-S1b.filtered.sql | cut -c1-64); F2=$(sha256sum $OUT/dump-S2.filtered.sql | cut -c1-64); F3=$(sha256sum $OUT/dump-S3.filtered.sql | cut -c1-64)
echo "F0=$F0"; echo "F1=$F1"; echo "F1b=$F1b (== F1: $([ "$F1" = "$F1b" ] && echo yes || echo NO))"; echo "F2=$F2 (== F0: $([ "$F0" = "$F2" ] && echo yes || echo NO))"; echo "F3=$F3 (== F1: $([ "$F1" = "$F3" ] && echo yes || echo NO))"
echo "raw S0 vs S2 diff:"; diff $OUT/dump-S0.sql $OUT/dump-S2.sql
echo "raw S1 vs S3 diff:"; diff $OUT/dump-S1.sql $OUT/dump-S3.sql
echo "raw S1 vs S1b diff:"; diff $OUT/dump-S1.sql $OUT/dump-S1b.sql
echo "policy objects present after up (S1) / absent after down (S2):"
grep -c "adaptive_decision_shadow_only_guard\|shadow_model_estimates_policy_kind_ck\|shadow_model_estimates_policy_idx\|aivo_policy_shadow_writer" $OUT/dump-S1.sql $OUT/dump-S2.sql
