#!/usr/bin/env bash
# =============================================================================
# staging-reconcile-rehearsal.sh — prove on a real PostgreSQL that the
# integrated migration journal reconciles with STAGING's schema history (and
# with PRODUCTION's) without data loss, through the same commands the
# Database Migrations workflow runs (reusable-db-migrate.yml ->
# migration-preflight.sh / backfill-drizzle-journal.mjs).
#
# Staging history being reproduced (from GitHub Actions evidence):
#   1. main's journal applied through 0387_bank_graph_skill_evidence;
#   2. migrations.yml action=migrate from twf6vb-integration @ c5287fc3
#      applied the seven Claude migrations under their OLD tags
#      0388_quiz_submission_integrity .. 0395_k_lesson_sessions
#      (`when` 1792526404499..506), shadowing main's 0388..0391;
#   3. main's tree then dry-run / backfill-journal-heal / migrate brought the
#      database to 0394_baseline_finalization_state (head 1794499200000).
#   No Devin (syllabus-classroom-alignment) migration was ever applied.
#
# The rehearsal then deploys the INTEGRATED tree (this checkout) the way the
# staging operator will: dry-run -> backfill-journal-heal -> migrate, checks
# the observed plan against the expected one, verifies every seeded row
# survived, that the data-only weekly-plan objective-id migration really ran,
# that the schema equals an empty database migrated straight to the
# integrated head, and that a second deploy is a no-op. Finally it runs the
# production-like case (origin/main head, no branch objects).
#
# Usage:
#   scripts/migrations/staging-reconcile-rehearsal.sh
# Env (all optional):
#   PG_ADMIN_URL   admin connection (default postgres://postgres:postgres@127.0.0.1:5432/postgres)
#   CLAUDE_REF     tree staging migrated the old tags from (default c5287fc3…)
#   MAIN_REF       main tree staging was healed/migrated with (default dda9a65b…)
#   WORK_DIR       scratch directory (default: mktemp -d); exported trees,
#                  logs, audit JSON and schema dumps land here
#   KEEP_DBS=1     keep the throwaway databases for inspection
# Exit 0 iff every expectation holds. Never touches anything but the
# throwaway databases it creates (names contain "_throwaway_").
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd -- "${SCRIPT_DIR}/../.." && pwd)"
PG_ADMIN_URL="${PG_ADMIN_URL:-postgres://postgres:postgres@127.0.0.1:5432/postgres}"
CLAUDE_REF="${CLAUDE_REF:-c5287fc3}"
MAIN_REF="${MAIN_REF:-dda9a65be8272056d264552b81fb0a70b50d6080}"
WORK_DIR="${WORK_DIR:-$(mktemp -d -t staging-recon-XXXXXX)}"
mkdir -p "${WORK_DIR}/logs" "${WORK_DIR}/audit" "${WORK_DIR}/dumps"

# --- expectations ------------------------------------------------------------
# The seven Claude migrations as numbered in the integrated tree (bodies are
# byte-identical to c5287fc3, so staging holds their objects already).
CLAUDE_TAGS=(0395_quiz_submission_integrity 0396_prek_observation_evidence 0397_speech_educational_probes
  0398_math_surface_attempts 0399_baseline_access_preferences_version 0400_k_facilitator_observations
  0401_k_lesson_sessions)
# Exactly the two Claude entries that DROP and re-ADD CHECK constraints.
EXPECT_HEAL="0399_baseline_access_preferences_version, 0400_k_facilitator_observations"
# Devin's five, then the integration's own follow-ups: 0407 (erasure fence
# on the math surface tables), 0408 (re-asserts main's shadowed
# chk_mbf_finding_type / content_kind CHECKs; without it step (d) shows the
# staging-shaped schema keeping the pre-0388 finding_type list), 0409
# (additive learner/actor indexes), 0410 (session-paging and grace-expiry
# indexes; both index migrations are built by the migrator here, since the
# rehearsal does not pre-create them), 0411 (the safety hard-flag queue
# table, X13), 0412 (data only: the seven-day tutor add-on grace
# provision, P14/O21), 0413 (catalog only: the mastery tables' column
# defaults stated again) and 0414 (the team-seat unique indexes, live seats
# only; it must be in the migrator tail, never a heal: see
# TEAM_SEAT_OUT_OF_BAND below).
EXPECT_TAIL="0402_curriculum_version_revision, 0403_curriculum_ingestion_fidelity, 0404_curriculum_link_intents, 0405_weekly_plan_objective_ids, 0406_pacing_application_receipts, 0407_math_surface_erasure_fence, 0408_shadowed_constraint_reassert, 0409_hot_table_learner_indexes, 0410_session_paging_grace_expiry_indexes, 0411_safety_hard_flag_queue, 0412_tutor_addon_grace_provision, 0413_mastery_tables_restore_defaults, 0414_team_seat_unique_live_only"
EXPECT_TAIL_N="$(awk -F', ' '{print NF}' <<<"${EXPECT_TAIL}")"
MAIN_HEAD_WHEN=1794499200000

SUFFIX="$$_$(date +%s)"
DB_STAGING="aivo_staging_recon_throwaway_${SUFFIX}"
DB_FRESH="aivo_fresh_recon_throwaway_${SUFFIX}"
DB_PROD="aivo_prod_recon_throwaway_${SUFFIX}"
url_for() { printf '%s' "${PG_ADMIN_URL%/*}/$1"; }

FAILURES=()
log() { printf '\n=== %s ===\n' "$*"; }
ok() { printf 'PASS: %s\n' "$*"; }
bad() { printf 'FAIL: %s\n' "$*"; FAILURES+=("$*"); }
die() { bad "$*"; printf 'FATAL: cannot continue without this step\n'; exit 1; }
expect_eq() { # description, expected, actual
  if [ "$2" = "$3" ]; then ok "$1 (= $3)"; else bad "$1: expected [$2], got [$3]"; fi
}
q() { psql "$(url_for "$1")" -v ON_ERROR_STOP=1 --no-psqlrc -Atq -c "$2"; }

cleanup() {
  if [ "${KEEP_DBS:-0}" != "1" ]; then
    for d in "${DB_STAGING}" "${DB_FRESH}" "${DB_PROD}"; do
      psql "${PG_ADMIN_URL}" --no-psqlrc -q -c "DROP DATABASE IF EXISTS \"${d}\" WITH (FORCE);" >/dev/null 2>&1 || true
    done
  else
    echo "kept databases: ${DB_STAGING} ${DB_FRESH} ${DB_PROD}"
  fi
}
trap cleanup EXIT

createdb_() { psql "${PG_ADMIN_URL}" -v ON_ERROR_STOP=1 --no-psqlrc -q -c "CREATE DATABASE \"$1\";"; }

# --- trees -------------------------------------------------------------------
# An exported tree carries only what the migration workflow executes:
# packages/db (journal, SQL, migrator, backfill tool) and the preflight.
export_tree() { # ref, dir
  rm -rf "$2"; mkdir -p "$2"
  git -C "${REPO}" archive "$1" packages/db/drizzle packages/db/src/migrate.ts \
    packages/db/scripts/backfill-drizzle-journal.mjs packages/db/package.json \
    scripts/migrations/migration-preflight.sh | tar -x -C "$2"
  if git -C "${REPO}" cat-file -e "$1:scripts/migrations/run-command.sh" 2>/dev/null; then
    git -C "${REPO}" archive "$1" scripts/migrations/run-command.sh | tar -x -C "$2"
  fi
  ln -s "${REPO}/packages/db/node_modules" "$2/packages/db/node_modules"
}
TREE_CLAUDE="${WORK_DIR}/tree-claude"
TREE_MAIN="${WORK_DIR}/tree-main"
TREE_INT="${REPO}"

# Run one workflow action against <db> from <tree>, exactly as
# reusable-db-migrate.yml wires it (preflight for status/dry-run/migrate; the
# backfill step for backfill-journal[-heal]). Output -> logs/<label>.log.
# Returns the command's exit code.
wf() { # tree, action, db, label
  local tree="$1" action="$2" db="$3" label="$4" logf="${WORK_DIR}/logs/$4.log" rc=0
  local migcmd="pnpm --filter @aivo/db run db:migrate"
  # Exported trees are not pnpm workspaces; run the same db:migrate script.
  [ "${tree}" != "${REPO}" ] && migcmd="node packages/db/node_modules/tsx/dist/cli.mjs packages/db/src/migrate.ts"
  echo ">>> [${label}] ${action} from ${tree#"${WORK_DIR}/"} on ${db}"
  case "${action}" in
    backfill-journal|backfill-journal-heal)
      local heal=""; [ "${action}" = "backfill-journal-heal" ] && heal="--heal-gaps"
      ( cd "${tree}" && DATABASE_URL="$(url_for "${db}")" node packages/db/scripts/backfill-drizzle-journal.mjs \
          --apply ${heal} --report "${WORK_DIR}/audit/${label}.json" ) >"${logf}" 2>&1 || rc=$?
      ;;
    *)
      ( cd "${tree}" && DATABASE_URL="$(url_for "${db}")" MIGRATION_AUDIT_DIR="${WORK_DIR}/audit" \
          MIGRATION_CMD="${migcmd}" \
          DRIFT_CMD="node packages/db/scripts/backfill-drizzle-journal.mjs --gate" \
          DRYRUN_CMD="node packages/db/scripts/backfill-drizzle-journal.mjs --report ${WORK_DIR}/audit/${label}.json" \
          POSTMIGRATE_VERIFY_CMD="node packages/db/scripts/backfill-drizzle-journal.mjs --expect-clean" \
          bash scripts/migrations/migration-preflight.sh --env staging --action "${action}" ) >"${logf}" 2>&1 || rc=$?
      ;;
  esac
  grep -E '^(classification|plan|NOTE|DRIFT GATE|AMBIGUOUS|applied|healed|WARNING|journal|clean|NOT CLEAN|nothing to do|OK:|ERROR)' "${logf}" | sed 's/^/    /' || true
  echo "    (exit ${rc}; full log ${logf})"
  return "${rc}"
}
# A whole-journal migrate of an EMPTY database runs ~400 files in one
# transaction and needs a few thousand lock slots; on a shared server whose
# other sessions hold many locks it can fail with "out of shared memory"
# (max_locks_per_transaction). The transaction rolls back completely, so a
# retry is safe; any other failure is returned at once.
wf_retry() {
  local n
  for n in 1 2 3 4 5; do
    wf "$@" && return 0
    grep -q 'out of shared memory' "${WORK_DIR}/logs/$4.log" || return 1
    echo "    lock table exhausted by other sessions; retry ${n}/5 in 20s"; sleep 20
  done
  return 1
}
plan_line() { grep -E '^plan: ' "${WORK_DIR}/logs/$1.log" | tail -1; }
heal_of() { sed -nE 's/.*heal=[0-9]+ \[([^]]*)\].*/\1/p' <<<"$1"; }
tail_of() { sed -nE 's/.*migrator tail=[0-9]+ \[([^]]*)\].*/\1/p' <<<"$1"; }
rows_of() { sed -nE 's/^plan: ([0-9]+) bookkeeping.*/\1/p' <<<"$1"; }
journal_rows() { q "$1" "SELECT count(*)||' rows, head '||max(created_at) FROM drizzle.__drizzle_migrations"; }

# Exact row count of every table outside pg_catalog/information_schema.
table_counts() { # db, outfile
  q "$1" "SELECT n.nspname||'.'||c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
          WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema') ORDER BY 1" |
    while read -r t; do printf '%s %s\n' "$t" "$(q "$1" "SELECT count(*) FROM ${t}")"; done >"$2"
}

# Schema-only dump normalized so that statement order and column order inside
# CREATE TABLE do not matter (a database that received the Claude columns
# before main's 0388..0394 orders them differently from a fresh one).
schema_norm() { # db, outfile
  pg_dump --schema-only --no-owner --no-privileges "$(url_for "$1")" >"$2.raw"
  python3 -I - "$2.raw" "$2" <<'PY'
import re, sys
src, dst = sys.argv[1], sys.argv[2]
lines = []
for l in open(src, encoding="utf8"):
    s = l.rstrip("\n")
    if not s.strip() or s.startswith("--") or s.startswith("\\restrict") or s.startswith("\\unrestrict"):
        continue
    if re.match(r"^(SET |SELECT pg_catalog\.set_config)", s):
        continue
    lines.append(s)
stmts, cur = [], []
for s in lines:
    cur.append(s)
    if s.endswith(";"):
        stmts.append(cur); cur = []
if cur: stmts.append(cur)
out = []
for st in stmts:
    if st[0].startswith("CREATE TABLE") and len(st) > 2:
        body = sorted(x.strip().rstrip(",") for x in st[1:-1])
        out.append("\n".join([st[0]] + body + [st[-1]]))
    else:
        out.append("\n".join(st))
open(dst, "w", encoding="utf8").write("\n".join(sorted(out)) + "\n")
PY
}

# --- seeds -------------------------------------------------------------------
# Representative synthetic rows (no real data). Seed A goes in BEFORE the old
# Claude tags run, so their data statements (quiz dedupe) act on it; seed B
# fills the tables those tags created.
SEED_A="$(cat <<'SQL'
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO tenants (id,name,type) VALUES ('10000000-0000-0000-0000-000000000001','Synthetic Tenant','B2C_FAMILY');
INSERT INTO users (id,tenant_id,name,role,email) VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Synthetic Parent','PARENT','parent@example.invalid'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','Synthetic Learner','LEARNER','learner@example.invalid'),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','Synthetic Teacher','TEACHER','teacher@example.invalid');
INSERT INTO learners (id,tenant_id,user_id,parent_id,name) VALUES
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','Synthetic Learner');
INSERT INTO learner_accessibility_prefs (learner_id,prefs) VALUES
 ('30000000-0000-0000-0000-000000000001','{"fontScale":1.25,"highContrast":true}');
INSERT INTO teacher_quizzes (id,tenant_id,teacher_user_id,title) VALUES
 ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','Synthetic Quiz');
INSERT INTO quiz_questions (id,tenant_id,quiz_id,type,prompt) VALUES
 ('41000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','mcq','Q1'),
 ('41000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','mcq','Q2');
INSERT INTO quiz_submissions (id,tenant_id,quiz_id,learner_id,score,max_score,pct_correct) VALUES
 ('42000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',3,2,150),
 ('42000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001',1,2,50);
-- submission 1: Q1 answered twice (duplicate pair, inflated score 3/2), Q2 once
INSERT INTO quiz_responses (id,tenant_id,submission_id,question_id,response,is_correct,points_earned,created_at) VALUES
 ('43000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000001','{"choice":"a"}',true,1,'2026-01-01 10:00'),
 ('43000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000001','{"choice":"a"}',true,1,'2026-01-01 10:01'),
 ('43000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000002','{"choice":"b"}',true,1,'2026-01-01 10:02'),
 ('43000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000002','41000000-0000-0000-0000-000000000001','{"choice":"c"}',true,1,'2026-01-01 11:00');
INSERT INTO curriculum_sources (id,tenant_id,created_by,authority_type,authority_name,source_type) VALUES
 ('50000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','SCHOOL','Synthetic School','UPLOAD');
INSERT INTO curriculum_documents (id,tenant_id,source_id,storage_key,original_file_name,mime_type,sha256,uploaded_by) VALUES
 ('51000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','k/1','syllabus.pdf','application/pdf',repeat('a',64),'20000000-0000-0000-0000-000000000003');
-- two parse jobs sharing an idempotency key: Devin's ingestion-fidelity
-- migration rewrites the later duplicate before adding its unique index.
INSERT INTO curriculum_parse_jobs (id,tenant_id,document_id,idempotency_key,requested_by,status,created_at) VALUES
 ('52000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000001','idem-1','20000000-0000-0000-0000-000000000003','failed','2026-01-01 09:00'),
 ('52000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000001','idem-1','20000000-0000-0000-0000-000000000003','succeeded','2026-01-01 09:05');
INSERT INTO curriculum_versions (id,tenant_id,source_id,document_id,title,subject,created_by) VALUES
 ('53000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','51000000-0000-0000-0000-000000000001','Grade 3 Math','math','20000000-0000-0000-0000-000000000003');
-- objectives without ids (two objects lack one, one keeps its id, one legacy string)
INSERT INTO weekly_plans (id,tenant_id,created_by,scope_type,scope_id,subject,curriculum_version_id,objectives) VALUES
 ('54000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000003','LEARNER','30000000-0000-0000-0000-000000000001','math','53000000-0000-0000-0000-000000000001',
  '[{"title":"Add fractions"},{"id":"keep-me","title":"Compare fractions"},"legacy string objective",{"title":"Order fractions"}]');
-- entitlement: family subscription + per-learner plan seat
INSERT INTO subscriptions (id,tenant_id,user_id,plan) VALUES
 ('55000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','family_plus');
INSERT INTO household_billing_accounts (id,tenant_id,account_owner_id) VALUES
 ('56000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001');
INSERT INTO learner_subscriptions (id,household_billing_account_id,learner_id,plan_id,plan_version,list_amount_cents,net_amount_cents) VALUES
 ('57000000-0000-0000-0000-000000000001','56000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','learner_core','v1',1999,1799);
COMMIT;
SQL
)"
SEED_B="$(cat <<'SQL'
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO prek_observation_evidence (id,tenant_id,learner_id,graph_id,skill_id,subject,level,observer_role,observer_user_id,source,idempotency_key,observed_at,grade_band) VALUES
 ('60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','k12w5-prek-math','count-to-5','math','prompted','parent','20000000-0000-0000-0000-000000000001','adult_observation','obs-1','2026-02-01 10:00+00','PRE_K'),
 ('60000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','ccss-math-k','k-cc-1','math','independent','teacher','20000000-0000-0000-0000-000000000003','facilitator_observation','obs-2','2026-02-02 10:00+00','K');
UPDATE learner_accessibility_prefs SET baseline_response_mode='speech', baseline_read_aloud='always', version=2
 WHERE learner_id='30000000-0000-0000-0000-000000000001';
UPDATE quiz_submissions SET submission_key='idem-quiz-2' WHERE id='42000000-0000-0000-0000-000000000002';
COMMIT;
SQL
)"
seed() { psql "$(url_for "$1")" --no-psqlrc -q -v ON_ERROR_STOP=1 -f - <<<"$2"; }

# --- team-seat indexes no migration creates ----------------------------------
# Staging and production carry these nine indexes on the team tables (read
# from both catalogs on 2026-11-16; the definitions are identical). No
# migration in any tree creates them, so the rehearsal adds them to its
# staging-shaped and production-like databases before the integrated tree is
# deployed. The four UNIQUE ones count removed seats, which is the failure
# 0414 repairs; 0414 drops them, builds the live-seat ones and re-creates the
# idx_* pair. The other three (the *_learner_id_idx twins and the therapists
# index) are left alone by every migration. One removed teacher invitation is
# seeded with them: the row that blocked a second invitation on staging.
TEAM_SEAT_OUT_OF_BAND="$(cat <<'SQL'
\set ON_ERROR_STOP on
BEGIN;
CREATE UNIQUE INDEX learner_teachers_pending_email_uq ON public.learner_teachers USING btree (learner_id, lower((teacher_email)::text)) WHERE (teacher_user_id IS NULL);
CREATE UNIQUE INDEX learner_teachers_compound_idx ON public.learner_teachers USING btree (learner_id, teacher_user_id);
CREATE INDEX idx_learner_teachers_learner ON public.learner_teachers USING btree (learner_id);
CREATE INDEX learner_teachers_learner_id_idx ON public.learner_teachers USING btree (learner_id);
CREATE UNIQUE INDEX learner_caregivers_pending_email_uq ON public.learner_caregivers USING btree (learner_id, lower((caregiver_email)::text)) WHERE (caregiver_user_id IS NULL);
CREATE UNIQUE INDEX learner_caregivers_compound_idx ON public.learner_caregivers USING btree (learner_id, caregiver_user_id);
CREATE INDEX idx_learner_caregivers_learner ON public.learner_caregivers USING btree (learner_id);
CREATE INDEX learner_caregivers_learner_id_idx ON public.learner_caregivers USING btree (learner_id);
CREATE INDEX idx_learner_therapists_learner ON public.learner_therapists USING btree (learner_id);
INSERT INTO learner_teachers (id,tenant_id,learner_id,teacher_email,invited_by,status,revoked_at) VALUES
 ('70000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','removed-teacher@example.invalid','20000000-0000-0000-0000-000000000001','REVOKED',now());
COMMIT;
SQL
)"
TEAM_SEAT_OLD_UNIQUE="'learner_teachers_pending_email_uq','learner_teachers_compound_idx','learner_caregivers_pending_email_uq','learner_caregivers_compound_idx'"
TEAM_SEAT_LIVE_UNIQUE="'learner_teachers_live_pending_email_uq','learner_teachers_live_account_uq','learner_caregivers_live_pending_email_uq','learner_caregivers_live_account_uq'"
TEAM_SEAT_PLAIN="'idx_learner_teachers_learner','idx_learner_caregivers_learner'"
TEAM_SEAT_LEFT_ALONE="'learner_teachers_learner_id_idx','learner_caregivers_learner_id_idx','idx_learner_therapists_learner'"
index_count() { q "$1" "SELECT count(*) FROM pg_indexes WHERE schemaname='public' AND indexname IN ($2)"; }
# A second invitation to the removed teacher's address, as family-svc inserts
# it. Prints "ok" or the name of the unique index that refused it.
reinvite_removed_teacher() { # db, id
  psql "$(url_for "$1")" --no-psqlrc -Atq -c "INSERT INTO learner_teachers (id,tenant_id,learner_id,teacher_email,invited_by,status)
      VALUES ('$2','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','Removed-Teacher@example.invalid','20000000-0000-0000-0000-000000000001','PENDING')
      RETURNING 'ok'" 2>&1 |
    sed -nE 's/.*violates unique constraint "([^"]+)".*/\1/p; /^ok$/p' | head -1
}
# Before 0414: the production shape refuses the second invitation.
team_seat_shape() { # label, db
  seed "$2" "${TEAM_SEAT_OUT_OF_BAND}" && ok "$1 team-seat indexes created out of band, one removed invitation seeded"
  expect_eq "$1 second invitation to a removed address is refused, as on staging" "learner_teachers_pending_email_uq" \
    "$(reinvite_removed_teacher "$2" 70000000-0000-0000-0000-000000000002)"
}
# After 0414: old unique indexes gone, live-seat ones built, the second
# invitation inserts and a third live one is refused. The three indexes no
# migration owns are then dropped from the throwaway database, so the
# whole-schema comparison with a fresh chain stays exact.
team_seat_after() { # label, db
  expect_eq "$1 old unique / live unique / idx_* pair / left alone" "0/4/2/3" \
    "$(index_count "$2" "${TEAM_SEAT_OLD_UNIQUE}")/$(index_count "$2" "${TEAM_SEAT_LIVE_UNIQUE}")/$(index_count "$2" "${TEAM_SEAT_PLAIN}")/$(index_count "$2" "${TEAM_SEAT_LEFT_ALONE}")"
  expect_eq "$1 second invitation to a removed address inserts" "ok" "$(reinvite_removed_teacher "$2" 70000000-0000-0000-0000-000000000002)"
  expect_eq "$1 a second live invitation is still refused" "learner_teachers_live_pending_email_uq" \
    "$(reinvite_removed_teacher "$2" 70000000-0000-0000-0000-000000000003)"
  q "$2" "DROP INDEX learner_teachers_learner_id_idx, learner_caregivers_learner_id_idx, idx_learner_therapists_learner" \
    && ok "$1 the three indexes no migration owns dropped from the throwaway before the schema comparison"
}

# =============================================================================
log "work dir ${WORK_DIR}; integrated tree ${REPO} @ $(git -C "${REPO}" rev-parse --short HEAD)"
export_tree "${CLAUDE_REF}" "${TREE_CLAUDE}"
export_tree "${MAIN_REF}" "${TREE_MAIN}"
echo "claude tree ${CLAUDE_REF} ($(git -C "${REPO}" rev-parse --short "${CLAUDE_REF}")), main tree ${MAIN_REF:0:12}"

# --- (a) staging history up to the old Claude tags ---------------------------
log "(a) staging: main's journal through 0387, seed, then the 7 Claude tags from ${CLAUDE_REF}"
createdb_ "${DB_STAGING}"
J="${TREE_CLAUDE}/packages/db/drizzle/meta/_journal.json"
cp "${J}" "${J}.full"
node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1]));
  const k=j.entries.findIndex(e=>e.tag==="0388_quiz_submission_integrity"); if(k<0) process.exit(2);
  j.entries=j.entries.slice(0,k); fs.writeFileSync(process.argv[1],JSON.stringify(j,null,2));' "${J}"
wf_retry "${TREE_CLAUDE}" migrate "${DB_STAGING}" a1-claude-tree-through-0387 || die "(a1) migrate through 0387"
echo "    journal after a1: $(journal_rows "${DB_STAGING}")"
seed "${DB_STAGING}" "${SEED_A}" && ok "(a) seed A inserted"
mv "${J}.full" "${J}"
wf "${TREE_CLAUDE}" dry-run "${DB_STAGING}" a2-claude-tree-dry-run || bad "(a2) dry-run"
wf "${TREE_CLAUDE}" migrate "${DB_STAGING}" a3-claude-tree-migrate || die "(a3) migrate old Claude tags"
expect_eq "(a) old Claude tags recorded at 1792526404499..506" "7" \
  "$(q "${DB_STAGING}" "SELECT count(*) FROM drizzle.__drizzle_migrations WHERE created_at BETWEEN 1792526404499 AND 1792526404506")"
seed "${DB_STAGING}" "${SEED_B}" && ok "(a) seed B inserted"
echo "    journal after a3: $(journal_rows "${DB_STAGING}")"

# --- (b) main's tree, the way the staging runs did ---------------------------
log "(b) staging: main ${MAIN_REF:0:12} dry-run -> backfill-journal-heal -> migrate until --expect-clean"
clean=0
for round in 1 2 3; do
  wf "${TREE_MAIN}" dry-run "${DB_STAGING}" "b${round}-main-dry-run" || bad "(b${round}) dry-run"
  if ( cd "${TREE_MAIN}" && DATABASE_URL="$(url_for "${DB_STAGING}")" node packages/db/scripts/backfill-drizzle-journal.mjs --gate ) \
      >"${WORK_DIR}/logs/b${round}-main-gate.log" 2>&1; then
    echo "    gate: passes"
  else
    echo "    gate: DRIFT — healing"
    wf "${TREE_MAIN}" backfill-journal-heal "${DB_STAGING}" "b${round}-main-heal" || bad "(b${round}) heal"
  fi
  wf "${TREE_MAIN}" migrate "${DB_STAGING}" "b${round}-main-migrate" || { echo "    migrate refused/failed; next round"; continue; }
  if ( cd "${TREE_MAIN}" && DATABASE_URL="$(url_for "${DB_STAGING}")" node packages/db/scripts/backfill-drizzle-journal.mjs --expect-clean ) \
      >"${WORK_DIR}/logs/b${round}-main-expect-clean.log" 2>&1; then clean=1; break; fi
done
[ "${clean}" = 1 ] && ok "(b) main tree --expect-clean passes" || die "(b) main tree never reached clean"
expect_eq "(b) staging head at 0394_baseline_finalization_state" "${MAIN_HEAD_WHEN}" \
  "$(q "${DB_STAGING}" "SELECT max(created_at) FROM drizzle.__drizzle_migrations")"
echo "    journal after b: $(journal_rows "${DB_STAGING}")"
team_seat_shape "(b)" "${DB_STAGING}"
table_counts "${DB_STAGING}" "${WORK_DIR}/dumps/counts-before-integrated.txt"
q "${DB_STAGING}" "SELECT jsonb_agg(to_jsonb(t) ORDER BY learner_id) FROM (SELECT learner_id, prefs, version, baseline_response_mode, baseline_read_aloud FROM learner_accessibility_prefs) t" \
  >"${WORK_DIR}/dumps/prefs-before.json"

# --- (c) integrated tree -----------------------------------------------------
log "(c) staging: integrated tree dry-run / gate"
wf "${TREE_INT}" dry-run "${DB_STAGING}" c1-int-dry-run || bad "(c1) dry-run"
P="$(plan_line c1-int-dry-run)"
echo "    OBSERVED ${P}"
expect_eq "(c) bookkeeping rows" "7" "$(rows_of "${P}")"
expect_eq "(c) heal set" "${EXPECT_HEAL}" "$(heal_of "${P}")"
expect_eq "(c) migrator tail" "${EXPECT_TAIL}" "$(tail_of "${P}")"
if grep -q '^NOTE: .*assumed applied' "${WORK_DIR}/logs/c1-int-dry-run.log"; then bad "(c) dry-run assumes a data-only migration applied"; else ok "(c) no data-only migration assumed applied"; fi
if grep -q 'AMBIGUOUS' "${WORK_DIR}/logs/c1-int-dry-run.log"; then bad "(c) AMBIGUOUS STATE"; fi
wf "${TREE_INT}" migrate "${DB_STAGING}" c2-int-migrate-before-heal && bad "(c) migrate before heal was NOT blocked" \
  || { grep -q 'DRIFT GATE' "${WORK_DIR}/logs/c2-int-migrate-before-heal.log" && ok "(c) migrate before heal blocked by the drift gate" || bad "(c) migrate before heal failed for another reason"; }
expect_eq "(c) blocked migrate changed nothing" "$(grep -c . "${WORK_DIR}/dumps/counts-before-integrated.txt")" \
  "$(q "${DB_STAGING}" "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind IN ('r','p') AND n.nspname NOT IN ('pg_catalog','information_schema')")"

log "(c) staging: backfill-journal-heal -> migrate -> --expect-clean"
wf "${TREE_INT}" backfill-journal-heal "${DB_STAGING}" c3-int-heal || bad "(c3) heal"
grep -qE "^applied: 2 healed, 7 bookkeeping row\\(s\\) inserted; ${EXPECT_TAIL_N} migration\\(s\\) left for the migrator\\." "${WORK_DIR}/logs/c3-int-heal.log" \
  && ok "(c) heal: 2 healed, 7 rows, ${EXPECT_TAIL_N} left" || bad "(c) heal summary differs"
wf "${TREE_INT}" migrate "${DB_STAGING}" c4-int-migrate || bad "(c4) migrate"
expect_eq "(c) migrate drift line" "0 bookkeeping row(s); heal=0 [-]; migrator tail=${EXPECT_TAIL_N} [${EXPECT_TAIL}]" \
  "$(plan_line c4-int-migrate | sed 's/^plan: //')"
( cd "${REPO}" && DATABASE_URL="$(url_for "${DB_STAGING}")" node packages/db/scripts/backfill-drizzle-journal.mjs --expect-clean ) \
  >"${WORK_DIR}/logs/c5-int-expect-clean.log" 2>&1 && ok "(c) --expect-clean" || bad "(c) --expect-clean"
echo "    journal after c: $(journal_rows "${DB_STAGING}")"
team_seat_after "(c)" "${DB_STAGING}"

# --- (d) verification --------------------------------------------------------
log "(d) data survival"
table_counts "${DB_STAGING}" "${WORK_DIR}/dumps/counts-after-integrated.txt"
lost="$(join "${WORK_DIR}/dumps/counts-before-integrated.txt" "${WORK_DIR}/dumps/counts-after-integrated.txt" -a1 -e MISSING -o 0,1.2,2.2 |
  awk '$3=="MISSING" || $3+0 < $2+0')"
[ -z "${lost}" ] && ok "(d) no table lost rows or disappeared ($(awk '{s+=$2} END{print s}' "${WORK_DIR}/dumps/counts-after-integrated.txt") rows total)" \
  || bad "(d) tables lost rows: ${lost}"
S="${DB_STAGING}"
expect_eq "(d) tenant/users/learner" "1/3/1" "$(q "$S" "SELECT (SELECT count(*) FROM tenants WHERE id='10000000-0000-0000-0000-000000000001')||'/'||(SELECT count(*) FROM users WHERE tenant_id='10000000-0000-0000-0000-000000000001')||'/'||(SELECT count(*) FROM learners WHERE id='30000000-0000-0000-0000-000000000001')")"
expect_eq "(d) accessibility prefs unchanged" "$(cat "${WORK_DIR}/dumps/prefs-before.json")" \
  "$(q "$S" "SELECT jsonb_agg(to_jsonb(t) ORDER BY learner_id) FROM (SELECT learner_id, prefs, version, baseline_response_mode, baseline_read_aloud FROM learner_accessibility_prefs) t")"
expect_eq "(d) accessibility prefs values" "1.25|speech|always|2" "$(q "$S" "SELECT prefs->>'fontScale', baseline_response_mode, baseline_read_aloud, version FROM learner_accessibility_prefs WHERE learner_id='30000000-0000-0000-0000-000000000001'")"
expect_eq "(d) quiz responses kept / parked" "3/1:43000000-0000-0000-0000-000000000002" \
  "$(q "$S" "SELECT (SELECT count(*) FROM quiz_responses WHERE tenant_id='10000000-0000-0000-0000-000000000001')||'/'||(SELECT count(*)||':'||min(id::text) FROM quiz_responses_dedup_backfill)")"
expect_eq "(d) quiz scores recomputed once, key kept" "42000000-0000-0000-0000-000000000001|2|100|;42000000-0000-0000-0000-000000000002|1|50|idem-quiz-2" \
  "$(q "$S" "SELECT string_agg(id||'|'||score||'|'||pct_correct||'|'||coalesce(submission_key,''),';' ORDER BY id) FROM quiz_submissions")"
expect_eq "(d) curriculum source/document/version" "1/1/1" "$(q "$S" "SELECT (SELECT count(*) FROM curriculum_sources)||'/'||(SELECT count(*) FROM curriculum_documents)||'/'||(SELECT count(*) FROM curriculum_versions WHERE id='53000000-0000-0000-0000-000000000001')")"
expect_eq "(d) parse jobs both kept, succeeded one keeps the key, the other is re-keyed" "52000000-0000-0000-0000-000000000001=dup;52000000-0000-0000-0000-000000000002=idem-1" \
  "$(q "$S" "SELECT string_agg(id||'='||split_part(idempotency_key,'|',1),';' ORDER BY id) FROM curriculum_parse_jobs")"
expect_eq "(d) weekly plan objectives gained ids (0405 ran)" "4|3|keep-me|legacy string objective" \
  "$(q "$S" "SELECT jsonb_array_length(objectives), (SELECT count(*) FROM jsonb_array_elements(objectives) e WHERE jsonb_typeof(e)='object' AND e ? 'id'), objectives->1->>'id', objectives->>2 FROM weekly_plans WHERE id='54000000-0000-0000-0000-000000000001'")"
expect_eq "(d) prek observation evidence" "2" "$(q "$S" "SELECT count(*) FROM prek_observation_evidence WHERE learner_id='30000000-0000-0000-0000-000000000001'")"
expect_eq "(d) entitlement rows" "1/1/1" "$(q "$S" "SELECT (SELECT count(*) FROM subscriptions WHERE id='55000000-0000-0000-0000-000000000001')||'/'||(SELECT count(*) FROM household_billing_accounts)||'/'||(SELECT count(*) FROM learner_subscriptions WHERE id='57000000-0000-0000-0000-000000000001')")"
expect_eq "(d) curriculum_versions_revision_ck exists once" "1" "$(q "$S" "SELECT count(*) FROM pg_constraint WHERE conname='curriculum_versions_revision_ck'")"
expect_eq "(d) main's shadowed 0388 finding type admitted" "1" "$(q "$S" "SELECT count(*) FROM pg_constraint WHERE conname='chk_mbf_finding_type' AND pg_get_constraintdef(oid) LIKE '%transfer_hypothesis%'")"
expect_eq "(d) staging-shape journal keeps the 7 old-tag rows" "7" \
  "$(q "$S" "SELECT count(*) FROM drizzle.__drizzle_migrations WHERE created_at BETWEEN 1792526404499 AND 1792526404506")"

log "(d) schema equals an empty database migrated straight to the integrated head"
createdb_ "${DB_FRESH}"
wf_retry "${TREE_INT}" migrate "${DB_FRESH}" d1-fresh-int-migrate || die "(d1) fresh migrate"
schema_norm "${DB_STAGING}" "${WORK_DIR}/dumps/schema-staging.sql"
schema_norm "${DB_FRESH}" "${WORK_DIR}/dumps/schema-fresh.sql"
if diff -u "${WORK_DIR}/dumps/schema-fresh.sql" "${WORK_DIR}/dumps/schema-staging.sql" >"${WORK_DIR}/dumps/schema.diff"; then
  ok "(d) normalized pg_dump --schema-only identical ($(wc -l <"${WORK_DIR}/dumps/schema-fresh.sql") lines)"
else
  bad "(d) schema differs from fresh integrated head — see ${WORK_DIR}/dumps/schema.diff"; head -60 "${WORK_DIR}/dumps/schema.diff"
fi

log "(d) second deploy is a no-op"
before="$(journal_rows "${S}")"
wf "${TREE_INT}" dry-run "${S}" d2-int-dry-run-again || bad "(d2) dry-run"
expect_eq "(d) second dry-run plan" "0 bookkeeping row(s); heal=0 [-]; migrator tail=0 [-]" "$(plan_line d2-int-dry-run-again | sed 's/^plan: //')"
wf "${TREE_INT}" migrate "${S}" d3-int-migrate-again || bad "(d3) second migrate"
expect_eq "(d) journal unchanged by second deploy" "${before}" "$(journal_rows "${S}")"
schema_norm "${S}" "${WORK_DIR}/dumps/schema-staging-2.sql"
cmp -s "${WORK_DIR}/dumps/schema-staging.sql" "${WORK_DIR}/dumps/schema-staging-2.sql" && ok "(d) schema unchanged by second deploy" || bad "(d) schema changed on second deploy"

# --- production-like ---------------------------------------------------------
log "(e) production-like: main ${MAIN_REF:0:12} head, no branch objects"
createdb_ "${DB_PROD}"
wf_retry "${TREE_MAIN}" migrate "${DB_PROD}" e1-prod-main-migrate || die "(e1) main migrate"
seed "${DB_PROD}" "${SEED_A}" && ok "(e) seed A inserted"
team_seat_shape "(e)" "${DB_PROD}"
wf "${TREE_INT}" dry-run "${DB_PROD}" e2-prod-int-dry-run || bad "(e2) dry-run"
P="$(plan_line e2-prod-int-dry-run)"
echo "    OBSERVED ${P}"
expect_eq "(e) rows/heal" "0/" "$(rows_of "${P}")/$(heal_of "${P}" | sed 's/^-$//')"
expect_eq "(e) migrator tail = 7 Claude + Devin five + 0407 + 0408 + 0409 + 0410 + 0411 + 0412 + 0413 + 0414" "$(IFS=,; echo "${CLAUDE_TAGS[*]}" | sed 's/,/, /g'), ${EXPECT_TAIL}" "$(tail_of "${P}")"
wf "${TREE_INT}" migrate "${DB_PROD}" e3-prod-int-migrate || bad "(e3) migrate"
( cd "${REPO}" && DATABASE_URL="$(url_for "${DB_PROD}")" node packages/db/scripts/backfill-drizzle-journal.mjs --expect-clean ) \
  >"${WORK_DIR}/logs/e4-prod-expect-clean.log" 2>&1 && ok "(e) --expect-clean" || bad "(e) --expect-clean"
team_seat_after "(e)" "${DB_PROD}"
expect_eq "(e) weekly plan objectives gained ids" "3" "$(q "${DB_PROD}" "SELECT count(*) FROM weekly_plans, jsonb_array_elements(objectives) e WHERE jsonb_typeof(e)='object' AND e ? 'id'")"
expect_eq "(e) quiz duplicate parked" "1" "$(q "${DB_PROD}" "SELECT count(*) FROM quiz_responses_dedup_backfill")"
schema_norm "${DB_PROD}" "${WORK_DIR}/dumps/schema-prod.sql"
cmp -s "${WORK_DIR}/dumps/schema-fresh.sql" "${WORK_DIR}/dumps/schema-prod.sql" && ok "(e) production-like schema equals fresh integrated head" \
  || { bad "(e) production-like schema differs"; diff -u "${WORK_DIR}/dumps/schema-fresh.sql" "${WORK_DIR}/dumps/schema-prod.sql" | head -40; }

# =============================================================================
log "summary"
if [ "${#FAILURES[@]}" -eq 0 ]; then
  echo "ALL EXPECTATIONS HOLD. Logs and audit JSON: ${WORK_DIR}"
  exit 0
fi
printf 'FAILED (%d):\n' "${#FAILURES[@]}"; printf '  - %s\n' "${FAILURES[@]}"
exit 1
