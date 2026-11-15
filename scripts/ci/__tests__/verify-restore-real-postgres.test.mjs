// =============================================================================
// verify-restore-real-postgres.test.mjs
// -----------------------------------------------------------------------------
// ACTUAL isolated, disposable PostgreSQL restore through the EXACT
// infra/backup/verify-restore.sh (RESTORE_SOURCE=basebackup-archive):
//
//   initdb (throwaway source cluster, unix socket only, archive_mode=on)
//     → seed the app schema spine + sentinel rows
//     → pg_basebackup -Fp -X none  (base backup; WAL goes to the archive dir)
//     → more commits (sentinel A2), a mid timestamp, sentinel B, WAL switch
//     → stop the source; the drill never talks to it again
//   drill "latest"        → passes: A, A2 and B present, receipt carries the
//                           backup identity (backup_label), recovered LSN,
//                           last-replay time, timeline, RTO/lag, sentinels
//   drill PITR @ mid      → passes: A + A2 present, B ABSENT (must-be-absent
//                           sentinel), targetReached=true, secondsBeforeTarget>=0
//   drill wrong target    → FAILS (before consistency point / past end of WAL)
//   drill missing sentinel→ FAILS with "REQUIRED sentinel not found"
//   drill SQL error       → FAILS with "(SQL error)" (bad column / bad table)
//   drill waldir-symlink  → refused: a `pg_basebackup --waldir` backup (pg_wal
//                           is a symlink to the backup's own WAL dir); the link
//                           target is byte-for-byte + mtime unchanged
//   drill split-config    → passes: a base backup WITHOUT postgresql.conf
//                           (Debian layout) boots on a drill-owned config
//                           derived from pg_controldata
//   drill WAL-archive gap → FAILS: a copy of the archive with a middle segment
//                           removed makes Postgres promote silently at the
//                           gap; the drill refuses the truncated recovery
//                           (recovered segment < newest archived segment)
//   every run leaves NO drill directory and NO postmaster behind
//
// Audit history (step 5 of the drill; PR #443 review discussion_r4570222292):
// the app database carries the platform services' audit_events shape with a
// REAL hash chain — every hash computed over the row's content, written in
// several writer key sets, with REAL rolled-back inserts leaving seq gaps.
// The second test restores one base backup holding that database plus
// tampered copies of it (the drill validates the database RECOVERY_DB names)
// and requires:
//   intact chain, rollback gaps   → passes, content verified, 0 failures
//   content altered, hash intact  → FAILS (content-hash), redacted
//   hash altered / hash removed   → FAILS
//   row removed / removed+relinked→ FAILS
//   legacy table (no hash columns)→ passes on the sequence check, REPORTED
//                                   as legacy; a sequence gap there FAILS
//   only one hash column          → FAILS closed (never the legacy check)
//   the web BFF's table shape     → REFUSED, not mis-verified
//   (P8) the web BFF database      → with RECOVERY_WEB_DB + a start point, an
//                                   intact chain whose created_at is not
//                                   monotonic in seq at the start point
//                                   passes; altered content after it FAILS
// Chains written by the real appendAudit are covered against PostgreSQL in
// packages/db/src/__tests__/restore-audit-chain-verifier.db.test.ts (this
// suite runs in the release-gate job, which installs no workspace packages).
//
// The SOURCE cluster is deliberately hostile to a naive drill: its pg_hba.conf
// REJECTS every local-socket connection (clients use TCP 127.0.0.1) and its
// postgresql.conf names an external_pid_file OUTSIDE the drill directory. A
// recovery instance that trusted the restored configuration could not be
// queried (peer/reject) and would write a pid file next to the source; the
// drill must start with its own HBA and forced paths (verify-restore.sh
// postmaster_options) — proven by the pass and by that pid path staying absent.
//
// Never touches any other cluster: the shared 127.0.0.1:5432 database is not
// referenced (its data directory is even in the drill's refusal list).
//
// Prerequisites (otherwise the suite skips with the reason):
//   - PostgreSQL binaries (CI uses PostgreSQL 15, matching production;
//     AIVO_RESTORE_DRILL_PG_BIN, pg_config --bindir, or standard install paths)
//   - when running as root: an OS user `postgres` (Postgres refuses to run
//     as root); the suite then runs every step via `su postgres` under
//     /var/lib/aivo-restore-drill
//   With AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 (the CI release-gate) a missing
//   prerequisite is a FAILURE, never a skip — the gate cannot go green without
//   the actual restore.
//
// Run: node --test scripts/ci/__tests__/verify-restore-real-postgres.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, chownSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, lstatSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

import { chainSql, representativeChain } from "./audit-chain-fixture.mjs";
import { computeWebAuditHash } from "../../../infra/backup/verify-audit-chain.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const RECEIPT_VERIFIER = join(ROOT, "scripts", "ci", "verify-restore-receipt.mjs");
const IMAGE_DIGEST = `sha256:${"c3".repeat(32)}`;
const HMAC_KEY = "real-drill-signing-key";
const IS_ROOT = typeof process.getuid === "function" && process.getuid() === 0;
const REQUIRED = process.env.AIVO_REQUIRE_RESTORE_DRILL_TESTS === "1";
// Synthetic payload planted in a tampered audit row: it must never reach the
// drill's output or its receipt.
const AUDIT_SECRET = "SENTINEL-AUDIT-PAYLOAD-NEVER-PRINT";

function detectPgBin() {
  const candidates = [];
  if (process.env.AIVO_RESTORE_DRILL_PG_BIN) candidates.push(process.env.AIVO_RESTORE_DRILL_PG_BIN);
  const cfg = spawnSync("pg_config", ["--bindir"], { encoding: "utf8" });
  if (cfg.status === 0 && cfg.stdout.trim()) candidates.push(cfg.stdout.trim());
  candidates.push("/usr/lib/postgresql/15/bin", "/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/17/bin", "/usr/local/bin");
  for (const c of candidates) {
    if (["initdb", "pg_ctl", "pg_basebackup", "psql", "postgres"].every((b) => existsSync(join(c, b)))) return c;
  }
  return null;
}

const PG_BIN = detectPgBin();
let runUser = null;
let skipReason = null;
if (!PG_BIN) skipReason = "PostgreSQL binaries not found (initdb/pg_ctl/pg_basebackup/psql/postgres)";
else if (IS_ROOT) {
  const id = spawnSync("id", ["-u", "postgres"], { encoding: "utf8" });
  if (id.status !== 0) skipReason = "running as root and no `postgres` OS user to run the disposable cluster as";
  else runUser = "postgres";
}
for (const tool of ["jq", "sha256sum", "openssl", "realpath"]) {
  if (!skipReason && spawnSync("bash", ["-c", `command -v ${tool}`]).status !== 0) skipReason = `${tool} not installed`;
}

function shq(v) {
  return `'${String(v).replace(/'/g, `'\\''`)}'`;
}

class Lab {
  constructor() {
    if (IS_ROOT) {
      mkdirSync("/var/lib/aivo-restore-drill", { recursive: true, mode: 0o755 });
      this.base = mkdtempSync("/var/lib/aivo-restore-drill/t");
      chmodSync(this.base, 0o755);
      chownSync(this.base, Number(spawnSync("id", ["-u", "postgres"], { encoding: "utf8" }).stdout.trim()), Number(spawnSync("id", ["-g", "postgres"], { encoding: "utf8" }).stdout.trim()));
    } else {
      this.base = mkdtempSync(join(tmpdir(), "aivo-rd-"));
    }
    this.n = 0;
    this.src = join(this.base, "source");
    this.sock = join(this.base, "src-sock");
    this.wal = join(this.base, "wal");
    this.backup = join(this.base, "backup");
    // pg_basebackup --waldir layout: pg_wal inside the backup is a SYMLINK to
    // this directory — the backup's own WAL directory, an input of the drill.
    this.backupWaldir = join(this.base, "backup-waldir");
    this.backupWaldirWal = join(this.base, "backup-waldir-wal");
    this.scratch = join(this.base, "scratch");
    this.receipts = join(this.base, "receipts");
    // random ports so concurrent runs (CI shards, a second reviewer) never collide
    this.port = 60000 + Math.floor(Math.random() * 4000);
    this.drillPort = String(this.port + 1);
    this.pidTrap = join(this.base, "source-external.pid");
    this.ids = { t1: randomUUID(), a: randomUUID(), a2: randomUUID(), b: randomUUID(), c: randomUUID(), l1: randomUUID(), l2: randomUUID() };
  }

  sh(script, env = {}) {
    const file = join(this.base, `step-${(this.n += 1)}.sh`);
    const exports = Object.entries(env)
      .map(([k, v]) => `export ${k}=${shq(v)}`)
      .join("\n");
    // node (this process's own) is on the drill's PATH: a hash-chained
    // audit_events is verified by infra/backup/verify-audit-chain.mjs.
    writeFileSync(file, `#!/usr/bin/env bash\nset -euo pipefail\nexport PATH=${shq(`${PG_BIN}:${dirname(process.execPath)}:/usr/local/bin:/usr/bin:/bin`)}\n${exports}\n${script}\n`);
    chmodSync(file, 0o755);
    if (runUser) {
      const uid = Number(spawnSync("id", ["-u", runUser], { encoding: "utf8" }).stdout.trim());
      chownSync(file, uid, -1);
      return spawnSync("su", [runUser, "-s", "/bin/bash", "-c", `bash ${file}`], { encoding: "utf8", timeout: 240_000 });
    }
    return spawnSync("bash", [file], { encoding: "utf8", timeout: 240_000 });
  }

  psqlSrc(sql, db = "aivo") {
    return this.sh(`exec psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p ${this.port} -U postgres -tA -d ${db} -c ${shq(sql)}`);
  }

  setup({ auditVariants = false } = {}) {
    mkdirSync(this.sock, { mode: 0o755 });
    mkdirSync(this.wal, { mode: 0o755 });
    if (runUser) {
      const uid = Number(spawnSync("id", ["-u", runUser], { encoding: "utf8" }).stdout.trim());
      chownSync(this.sock, uid, -1);
      chownSync(this.wal, uid, -1);
    }
    const { t1, a, a2, b, c, l1, l2 } = this.ids;
    // The intact audit history of the app database.
    this.audit = representativeChain().builder;
    this.auditTenant = this.audit.rows.find((x) => x.event_type === "integration.connected").tenant_id;
    const chainFile = join(this.base, "audit-chain.sql");
    writeFileSync(chainFile, chainSql(this.audit.rows));
    // Tampered / differently shaped COPIES of the app database, all inside the
    // one base backup; each drill names the copy it validates with RECOVERY_DB.
    const hashedRows = this.audit.rows.filter((x) => x.hash);
    const removed = hashedRows[3];
    const VARIANTS = {
      // content altered; hash and prev_hash untouched (the #443 review case)
      aivo_altered: `UPDATE audit_events SET details = jsonb_build_object('provider', '${AUDIT_SECRET}') WHERE event_type = 'integration.connected';`,
      // the row's own hash rewritten
      aivo_rehashed: `UPDATE audit_events SET hash = repeat('e', 64) WHERE id = '${hashedRows[1].id}';`,
      // hash and prev_hash stripped from a row inside the chain
      aivo_unhashed: `UPDATE audit_events SET hash = NULL, prev_hash = NULL WHERE id = '${hashedRows[2].id}';`,
      // a committed row removed
      aivo_removed: `DELETE FROM audit_events WHERE id = '${removed.id}';`,
      // …and the successor relinked to hide the removal
      aivo_relinked: `DELETE FROM audit_events WHERE id = '${removed.id}'; UPDATE audit_events SET prev_hash = '${removed.prev_hash}' WHERE id = '${hashedRows[4].id}';`,
      // legacy schema: no hash columns, contiguous seq
      aivo_legacy: `DROP TABLE audit_events; CREATE TABLE audit_events(id serial PRIMARY KEY, tenant_id uuid NOT NULL, seq bigserial NOT NULL); INSERT INTO audit_events(tenant_id) SELECT '${t1}'::uuid FROM generate_series(1, 5);`,
      // legacy schema with a missing sequence value
      aivo_legacy_gap: `DROP TABLE audit_events; CREATE TABLE audit_events(id serial PRIMARY KEY, tenant_id uuid NOT NULL, seq bigserial NOT NULL); INSERT INTO audit_events(tenant_id) SELECT '${t1}'::uuid FROM generate_series(1, 5); DELETE FROM audit_events WHERE seq = 3;`,
      // half hash-chain schema: prev_hash without hash
      aivo_half: `ALTER TABLE audit_events DROP COLUMN hash;`,
      // the web BFF's per-tenant chain ('GENESIS' seed, integer per-tenant seq)
      aivo_webshape: `DROP TABLE audit_events; CREATE TABLE audit_events(id text PRIMARY KEY, tenant_id text NOT NULL, seq integer NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), actor_id text NOT NULL DEFAULT '', actor_role text NOT NULL DEFAULT '', action text NOT NULL, resource text NOT NULL, subject_id text NOT NULL DEFAULT '', outcome text NOT NULL DEFAULT 'OK', details jsonb NOT NULL DEFAULT '{}'::jsonb, ip text NOT NULL DEFAULT '', prev_hash text NOT NULL, hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()); INSERT INTO audit_events(id, tenant_id, seq, action, resource, prev_hash, hash) VALUES ('w1', 'tenant-a', 1, 'read', 'learner', 'GENESIS', repeat('a', 64)), ('w2', 'tenant-b', 1, 'read', 'learner', 'GENESIS', repeat('b', 64));`,
    };
    // The web BFF's own database (P8): two tenant chains written the way
    // apps/web appendAudit writes them. created_at is now() of the appending
    // transaction, so it is not monotonic in seq: tenant-a's seq 3 was
    // appended inside a transaction that began before seq 2's, and carries the
    // EARLIER created_at, just before the start point. The verification must
    // still read it (the start point picks each tenant's first seq after it).
    this.webFrom = "2026-11-20T00:00:00Z";
    const webRows = [];
    for (const [tenant, times] of [
      ["tenant-a", ["2026-11-19T23:00:00Z", "2026-11-20T00:00:05Z", "2026-11-19T23:59:58Z", "2026-11-20T00:01:00Z"]],
      ["tenant-b", ["2026-11-20T02:00:00Z", "2026-11-20T02:00:01Z"]],
    ]) {
      let prev = "GENESIS";
      times.forEach((createdAt, i) => {
        const payload = { tenantId: tenant, seq: i + 1, actorId: `actor-${i}`, actorRole: "PARENT", action: "learner.read", resource: "learner", subjectId: `subject-${i}`, outcome: "OK", details: { step: i, note: "a\u00e9" } };
        const hash = computeWebAuditHash(prev, payload);
        webRows.push({ id: `${tenant}-${i + 1}`, payload, prev, hash, createdAt });
        prev = hash;
      });
    }
    this.webRows = webRows;
    const webTable = `DROP TABLE audit_events; CREATE TABLE audit_events(id text PRIMARY KEY, tenant_id text NOT NULL, seq integer NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now(), actor_id text NOT NULL DEFAULT '', actor_role text NOT NULL DEFAULT '', action text NOT NULL, resource text NOT NULL, subject_id text NOT NULL DEFAULT '', outcome text NOT NULL DEFAULT 'OK', details jsonb NOT NULL DEFAULT '{}'::jsonb, ip text NOT NULL DEFAULT '', prev_hash text NOT NULL, hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()); INSERT INTO audit_events(id, tenant_id, seq, actor_id, actor_role, action, resource, subject_id, outcome, details, ip, prev_hash, hash, created_at) VALUES ${webRows
      .map(({ id, payload: p, prev, hash, createdAt }) => `('${id}', '${p.tenantId}', ${p.seq}, '${p.actorId}', '${p.actorRole}', '${p.action}', '${p.resource}', '${p.subjectId}', '${p.outcome}', '${JSON.stringify(p.details)}'::jsonb, '198.51.100.9', '${prev}', '${hash}', '${createdAt}')`)
      .join(", ")};`;
    VARIANTS.aivo_web = webTable;
    // …and a copy whose post-start row content was altered, hash untouched.
    VARIANTS.aivo_web_altered = `${webTable} UPDATE audit_events SET details = jsonb_build_object('note', '${AUDIT_SECRET}') WHERE id = 'tenant-a-4';`;
    const variantScript = Object.entries(VARIANTS)
      .map(([db, sql]) => {
        const f = join(this.base, `${db}.sql`);
        writeFileSync(f, `${sql}\n`);
        return `P -d postgres -c "CREATE DATABASE ${db} TEMPLATE aivo" >/dev/null\nP -d ${db} -f ${shq(f)} >/dev/null`;
      })
      .join("\n");
    const r = this.sh(`
initdb -D ${shq(this.src)} -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
cat >> ${shq(this.src)}/postgresql.conf <<EOF
port = ${this.port}
unix_socket_directories = '${this.sock}'
listen_addresses = '127.0.0.1'
wal_level = replica
archive_mode = on
archive_command = 'cp "%p" "${this.wal}/%f"'
max_wal_senders = 3
log_min_messages = warning
# a path OUTSIDE any drill directory: a recovery instance that trusted this
# restored file would write its pid file here
external_pid_file = '${this.pidTrap}'
EOF
# hostile-to-the-drill HBA: every local-socket connection is REJECTED; the
# source's own clients use TCP. The drill only has its private socket.
cat > ${shq(this.src)}/pg_hba.conf <<EOF
local all         all reject
host  all         all 127.0.0.1/32 trust
host  replication all 127.0.0.1/32 trust
EOF
pg_ctl -D ${shq(this.src)} -l ${shq(join(this.base, "source.log"))} -w -t 120 start >/dev/null
[ -f ${shq(this.pidTrap)} ] || { echo "source did not honour external_pid_file"; exit 1; }
P() { psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p ${this.port} -U postgres -tA "$@"; }
P -d postgres -c "CREATE DATABASE aivo" >/dev/null
P -d aivo <<'SQL' >/dev/null
CREATE SCHEMA drizzle;
CREATE TABLE drizzle.__drizzle_migrations(id serial PRIMARY KEY, hash text NOT NULL, created_at bigint NOT NULL);
INSERT INTO drizzle.__drizzle_migrations(hash, created_at) VALUES ('0000_init', 1);
CREATE TABLE tenants(id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE learners(id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants(id));
CREATE TABLE iep_profiles(id serial PRIMARY KEY, learner_id uuid NOT NULL REFERENCES learners(id));
-- Legitimately EMPTY spine table (e.g. a young deployment with no IEP
-- profiles yet) — exercised by the backup-time-baseline drill cases.
CREATE TABLE empty_spine(id serial PRIMARY KEY, tenant_id uuid NOT NULL);
SQL
P -d aivo -c "INSERT INTO tenants VALUES ('${t1}','Tenant One'), ('${a}','Sentinel A')" >/dev/null
P -d aivo -c "INSERT INTO learners VALUES ('${l1}','${t1}'), ('${l2}','${t1}')" >/dev/null
P -d aivo -c "INSERT INTO iep_profiles(learner_id) VALUES ('${l1}')" >/dev/null
# audit_events: the platform services' shape with a REAL hash chain. seq is
# assigned by the bigserial; the fixture SQL rolls real inserts back wherever
# the chain's seq jumps, so the numeric gaps are genuine rolled-back inserts.
P -d aivo -f ${shq(chainFile)} >/dev/null
got="$(P -d aivo -c "SELECT string_agg(seq::text, ',' ORDER BY seq) FROM audit_events")"
[ "$got" = ${shq(this.audit.rows.map((x) => x.seq).join(","))} ] || { echo "audit_events seq values are not the chain's ($got)"; exit 1; }
${auditVariants ? variantScript : ""}
pg_basebackup -h 127.0.0.1 -p ${this.port} -U postgres -D ${shq(this.backup)} -Fp -X none -c fast --no-sync >/dev/null
pg_basebackup -h 127.0.0.1 -p ${this.port} -U postgres -D ${shq(this.backupWaldir)} -Fp -X none -c fast --no-sync --waldir=${shq(this.backupWaldirWal)} >/dev/null
[ -L ${shq(join(this.backupWaldir, "pg_wal"))} ] || { echo "pg_basebackup --waldir did not make pg_wal a symlink"; exit 1; }
echo "backup's own WAL directory — the drill must never write here" > ${shq(join(this.backupWaldirWal, "README.keep"))}
# commits AFTER the base backup, each in its OWN archived segment:
#   segA2: A2 (before the PITR target)   segB: B (after it)   segC: C (newest)
# The WAL-gap drill removes segB: recovery replays A2 (a real committed
# transaction), cannot fetch segB and promotes — silently short of segC.
P -d aivo -c "INSERT INTO tenants VALUES ('${a2}','Sentinel A2 (after backup, before target)')" >/dev/null
segA2="$(P -d aivo -c "SELECT pg_walfile_name(pg_switch_wal())")"
sleep 1.5
P -d postgres -c "SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US+00')" > ${shq(join(this.base, "tmid.txt"))}
sleep 1.5
P -d aivo -c "INSERT INTO tenants VALUES ('${b}','Sentinel B (after target)')" >/dev/null
segB="$(P -d aivo -c "SELECT pg_walfile_name(pg_switch_wal())")"
P -d aivo -c "INSERT INTO tenants VALUES ('${c}','Sentinel C (newest archived segment)')" >/dev/null
switched="$(P -d aivo -c "SELECT pg_walfile_name(pg_switch_wal())")"
for i in $(seq 1 120); do
  last="$(P -d postgres -c "SELECT coalesce(last_archived_wal,'') FROM pg_stat_archiver")"
  if [ -n "$last" ] && [ ! "$last" \\< "$switched" ]; then break; fi
  sleep 0.5
done
for seg in "$segA2" "$segB" "$switched"; do
  [ -f "${this.wal}/$seg" ] || { echo "segment $seg was not archived"; exit 1; }
done
{ [ "$segA2" \\< "$segB" ] && [ "$segB" \\< "$switched" ]; } || { echo "expected three distinct archived segments after the backup ($segA2, $segB, $switched)"; exit 1; }
printf '%s\\n%s\\n%s\\n' "$segA2" "$segB" "$switched" > ${shq(join(this.base, "segments.txt"))}
pg_ctl -D ${shq(this.src)} -m fast -w -t 120 stop >/dev/null
[ -f ${shq(this.pidTrap)} ] && { echo "source left its external pid file behind"; exit 1; }
# A target strictly AFTER the last archived commit (second precision, so step
# past the second in which B committed): recovery must exhaust the archive
# before reaching it and refuse to promote.
sleep 1.2
date -u +'%Y-%m-%d %H:%M:%S+00' > ${shq(join(this.base, "tafter.txt"))}
echo "SOURCE READY; archived through $switched"
`);
    assert.equal(r.status, 0, `source cluster setup failed:\n${r.stdout}\n${r.stderr}`);
    this.tmid = readFileSync(join(this.base, "tmid.txt"), "utf8").trim();
    this.tafter = readFileSync(join(this.base, "tafter.txt"), "utf8").trim();
    [this.segA2, this.segB, this.segNewest] = readFileSync(join(this.base, "segments.txt"), "utf8").trim().split("\n");
    for (const seg of [this.segA2, this.segB, this.segNewest]) assert.match(seg, /^[0-9A-F]{24}$/);
  }

  // A copy of the base backup WITHOUT postgresql.conf — the Debian/split-config
  // layout (config lives in /etc, PGDATA carries none): the drill must write
  // its own from pg_controldata instead of failing to start.
  splitConfigBackup() {
    const dir = join(this.base, "backup-split");
    const r = this.sh(`
mkdir -p ${shq(dir)}
cp -a ${shq(this.backup)}/. ${shq(dir)}/
rm -f ${shq(join(dir, "postgresql.conf"))}
`);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    return dir;
  }

  // A copy of the base backup as pg_basebackup -R taken FROM A STANDBY leaves
  // it: standby.signal present (and a primary_conninfo the drill must never
  // use). standby.signal takes precedence over recovery.signal, so a drill
  // that kept it would sit in standby mode waiting for WAL that never comes
  // and time out instead of promoting.
  standbyBackup() {
    const dir = join(this.base, "backup-standby");
    const r = this.sh(`
mkdir -p ${shq(dir)}
cp -a ${shq(this.backup)}/. ${shq(dir)}/
touch ${shq(join(dir, "standby.signal"))}
printf "primary_conninfo = 'host=127.0.0.1 port=${this.port} user=postgres'\\n" >> ${shq(join(dir, "postgresql.auto.conf"))}
`);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    return dir;
  }

  // A copy of the WAL archive with the segment holding B REMOVED: the classic
  // silent DR failure (archive gap between the backup and the newest
  // segment). Recovery reaches consistency, replays A2, cannot fetch B's
  // segment and promotes — with B and C missing while a committed transaction
  // WAS replayed, so only the segment bound can catch it.
  gappedArchive() {
    const gap = join(this.base, "wal-gap");
    const r = this.sh(`
mkdir -p ${shq(gap)}
cp -a ${shq(this.wal)}/. ${shq(gap)}/
rm -f ${shq(join(gap, this.segB))}
[ -f ${shq(join(gap, this.segA2))} ] && [ -f ${shq(join(gap, this.segNewest))} ] || { echo "segments missing from the copy"; exit 1; }
`);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    return gap;
  }

  drill(env = {}) {
    // The whole run is env-driven; nothing here reaches the source cluster.
    const r = this.sh(`exec bash ${shq(SCRIPT)}`, {
      PG_BIN,
      RESTORE_SOURCE: "basebackup-archive",
      RESTORE_BASEBACKUP_DIR: this.backup,
      RESTORE_WAL_ARCHIVE_DIR: this.wal,
      RESTORE_SCRATCH_ROOT: this.scratch,
      RESTORE_RECEIPT_DIR: this.receipts,
      RESTORE_SOURCE_PATHS: `${this.src}:/var/lib/postgresql/16/main`,
      RECOVERY_DB: "aivo",
      RECOVERY_PORT: this.drillPort,
      RECOVERY_START_TIMEOUT: "120",
      RECOVERY_REPLAY_TIMEOUT: "120",
      RECOVERY_IMAGE_DIGEST: IMAGE_DIGEST,
      RECOVERY_IMAGE_REPOSITORY: "ghcr.io/artpromedia/aivo-pgbackrest",
      RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY,
      RESTORE_SENTINEL: `tenants:id:${this.ids.a}`,
      ...env,
    });
    const receiptPath = join(this.receipts, "latest.json");
    const receipt = existsSync(receiptPath) ? JSON.parse(readFileSync(receiptPath, "utf8")) : null;
    return { ...r, receipt, receiptPath };
  }

  // Recursive listing with mtimes: proves a directory was not written into.
  tree(dir) {
    const out = [];
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const p = join(d, e.name);
        const st = lstatSync(p);
        out.push(`${e.isDirectory() ? "D" : e.isSymbolicLink() ? "L" : "F"} ${p} ${st.mtimeMs} ${st.size}`);
        if (e.isDirectory()) walk(p);
      }
    };
    walk(dir);
    return out.join("\n");
  }

  assertClean(label) {
    const left = existsSync(this.scratch) ? readdirSync(this.scratch).filter((e) => e.startsWith("drill-")) : [];
    assert.deepEqual(left, [], `${label}: drill directory left behind`);
    const ps = spawnSync("ps", ["-eo", "args"], { encoding: "utf8" }).stdout ?? "";
    const strays = ps.split("\n").filter((l) => l.includes(`${this.scratch}/drill-`) && /postgres|postmaster/.test(l));
    assert.deepEqual(strays, [], `${label}: recovery postmaster left running`);
    // the restored postgresql.conf names external_pid_file OUTSIDE the drill
    // dir; the drill must have overridden it (a naive instance writes here)
    assert.ok(!existsSync(this.pidTrap), `${label}: the recovery instance honoured the SOURCE cluster's external_pid_file and wrote ${this.pidTrap}`);
  }

  teardown() {
    try {
      this.sh(`pg_ctl -D ${shq(this.src)} -m immediate stop >/dev/null 2>&1 || true`);
    } catch {
      /* best effort */
    }
    rmSync(this.base, { recursive: true, force: true });
  }
}

test("ACTUAL isolated disposable Postgres restore: latest + PITR pass; wrong target / missing sentinel / SQL error / WAL-archive gap / symlinked pg_wal (--waldir) fail; nothing left behind", { skip: !REQUIRED && skipReason ? skipReason : false, timeout: 600_000 }, () => {
  if (skipReason) assert.fail(`AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 but the actual restore drill cannot run here: ${skipReason}`);
  const lab = new Lab();
  try {
    lab.setup();
    const { a, a2, b, c } = lab.ids;

    // ── latest: everything, including B and C, came back ────────────────────
    let r = lab.drill({ RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2};tenants:id:${b};tenants:id:${c}` });
    assert.equal(r.status, 0, `latest drill failed:\n${r.stderr}`);
    assert.match(r.stderr, /RESTORE VERIFICATION PASSED/);
    lab.assertClean("latest");
    let rec = r.receipt;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.restoreSource, "basebackup-archive");
    assert.equal(rec.requestedTarget.type, "latest");
    assert.equal(rec.backup.label, "pg_basebackup base backup", "backup identity from the restored backup_label");
    assert.match(rec.backup.backupLabelFile.startWal, /^[0-9A-F]+\/[0-9A-F]+$/);
    assert.match(rec.backup.manifestSha256, /^[0-9a-f]{64}$/, "backup_manifest hashed");
    assert.match(rec.recovered.lsn, /^[0-9A-F]+\/[0-9A-F]+$/);
    assert.ok(!Number.isNaN(Date.parse(rec.recovered.lastReplayTimestamp)), rec.recovered.lastReplayTimestamp);
    assert.equal(rec.recovered.inRecovery, false);
    // RPO bound evidence: the backup's stop LSN and the newest archived
    // segment were both replayed through
    assert.match(rec.backup.lsnStop, /^[0-9A-F]+\/[0-9A-F]+$/, "backup stop LSN from backup_manifest");
    assert.equal(rec.backup.walArchiveMax, lab.segNewest, "newest archived segment recorded");
    assert.match(rec.recovered.lastReplayedWalSegment, /^[0-9A-F]{24}$/);
    assert.ok(rec.recovered.lastReplayedWalSegment.slice(8) >= lab.segNewest.slice(8), `${rec.recovered.lastReplayedWalSegment} replayed through ${lab.segNewest}`);
    assert.equal(rec.recovered.archiveEndReached, true);
    assert.equal(rec.recovered.backupStopLsnReached, true);
    assert.ok(/^\d+$/.test(String(rec.recovered.timelineId)));
    assert.ok(rec.measured.rtoSeconds > 0 && rec.measured.restoreSeconds >= 0 && rec.measured.bootSeconds > 0 && rec.measured.verifySeconds >= 0, JSON.stringify(rec.measured));
    assert.ok(rec.measured.recoveryLagSeconds >= 0 && rec.measured.recoveryLagSeconds < 3600, "recovery lag measured against the last replayed commit");
    assert.equal(rec.checks.migrationJournal, true);
    assert.deepEqual(
      rec.checks.requiredTables.map((t) => [t.table, t.rows]),
      [
        ["tenants", 5],
        ["learners", 2],
        ["iep_profiles", 1],
        ["audit_events", 10],
      ]
    );
    assert.deepEqual(
      rec.checks.sentinels.map((s) => [s.value, s.found]),
      [
        [a, true],
        [a2, true],
        [b, true],
        [c, true],
      ]
    );
    assert.equal(rec.checks.orphanLearners, 0);
    // audit history: 8 hashed rows (several writer key sets, interleaved
    // tenants) recomputed from their content and linked; the two stretches of
    // rolled-back inserts are lawful seq gaps, not failures
    assert.equal(rec.checks.auditChainGaps, 0, "an intact hash chain with rolled-back seq gaps has no failure");
    assert.equal(rec.checks.auditChain.mode, "hash-chain");
    assert.equal(rec.checks.auditChain.contentVerified, true);
    assert.deepEqual(
      [rec.checks.auditChain.rows, rec.checks.auditChain.hashedRows, rec.checks.auditChain.preChainUnhashedRows, rec.checks.auditChain.seqGaps, rec.checks.auditChain.failures.total],
      [10, 8, 2, 2, 0]
    );
    assert.equal(rec.checks.auditChain.upperCaseUuidRows, 0, "every row verified in the spelling the table holds");
    assert.match(rec.auditChainVerifierSha256, /^[0-9a-f]{64}$/);
    assert.match(r.stderr, /audit_events: hash chain verified — 10 rows, 8 hashed rows recomputed from content and linked, 2 pre-chain rows without a hash, 2 lawful seq gap\(s\)/);
    assert.equal(rec.image.digest, IMAGE_DIGEST);
    assert.equal(rec.credentials.sourceConnectionCredentialsPresent, false);
    assert.ok(existsSync(join(lab.receipts, "latest.hmac")), "signed");
    const verified = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", r.receiptPath, "--require-signature", "--image-digest", IMAGE_DIGEST, "--max-age-hours", "1"], {
      encoding: "utf8",
      env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY },
    });
    assert.equal(verified.status, 0, verified.stderr);
    // a gate that demands audit CONTENT verification accepts this receipt too
    const strict = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", r.receiptPath, "--require-signature", "--image-digest", IMAGE_DIGEST, "--max-age-hours", "1", "--require-audit-content-verification"], {
      encoding: "utf8",
      env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY },
    });
    assert.equal(strict.status, 0, strict.stderr);

    // ── PITR at the mid timestamp: A + A2 present, B absent ────────────────
    r = lab.drill({
      RECOVERY_TARGET_TIME: lab.tmid,
      RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2}`,
      RESTORE_SENTINEL_ABSENT: `tenants:id:${b};tenants:id:${c}`,
    });
    assert.equal(r.status, 0, `PITR drill failed (target ${lab.tmid}):\n${r.stderr}`);
    lab.assertClean("pitr");
    rec = r.receipt;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.requestedTarget.type, "time");
    assert.equal(rec.requestedTarget.time, lab.tmid);
    assert.equal(rec.recovered.targetReached, true);
    assert.ok(rec.recovered.secondsBeforeTarget >= 0, `secondsBeforeTarget=${rec.recovered.secondsBeforeTarget}`);
    const tmidMs = Date.parse(lab.tmid.replace(" ", "T").replace(/\+00$/, "Z"));
    assert.ok(!Number.isNaN(tmidMs), lab.tmid);
    assert.ok(Date.parse(rec.recovered.lastReplayTimestamp) <= tmidMs + 1, `last replayed commit ${rec.recovered.lastReplayTimestamp} is not after the target ${lab.tmid}`);
    assert.equal(rec.checks.requiredTables.find((t) => t.table === "tenants").rows, 3, "B and C were NOT replayed");
    assert.deepEqual(rec.checks.sentinelsAbsent.map((s) => [s.value, s.found, s.rows]), [[b, false, 0], [c, false, 0]]);
    assert.equal(rec.recovered.backupStopLsnReached, true);
    assert.equal(rec.recovered.archiveEndReached, null, "the archive-end bound applies to latest drills only");

    // ── wrong target 1: before the backup's consistency point ──────────────
    const early = new Date(tmidMs - 3_600_000).toISOString().replace("T", " ").replace("Z", "+00");
    r = lab.drill({ RECOVERY_TARGET_TIME: early, RESTORE_SENTINEL: `tenants:id:${a}` });
    assert.equal(r.status, 1, `early target must fail:\n${r.stderr}`);
    assert.match(r.stderr, /FAIL: /);
    // Postgres either refuses to start (stop point before the consistency
    // point / target never reached) or promotes having replayed NO committed
    // transaction — which the drill also refuses as evidence. Either way: FAIL.
    assert.match(r.stderr, /recovery instance failed to start|recovered past the requested target|before consistent recovery point|recovery ended before configured recovery target|pg_last_xact_replay_timestamp\(\) is NULL — no committed transaction was replayed/);
    assert.equal(r.receipt.outcome, "failed");
    lab.assertClean("wrong-target-early");

    // ── wrong target 2: after the end of the archived WAL ──────────────────
    r = lab.drill({ RECOVERY_TARGET_TIME: lab.tafter, RESTORE_SENTINEL: `tenants:id:${a}` });
    assert.equal(r.status, 1, `unreachable target must fail:\n${r.stderr}`);
    // Postgres ends recovery with a FATAL. Depending on timing that happens
    // before pg_ctl -w sees the instance ready (failed to start) or after the
    // hot standby accepted connections (exited before recovery completed); the
    // drill's FAIL line names the FATAL reason either way.
    assert.match(r.stderr, /FAIL: recovery instance (?:failed to start|exited before recovery completed): FATAL: {2}recovery ended before configured recovery target was reached/);
    assert.equal(r.receipt.outcome, "failed");
    lab.assertClean("wrong-target-late");

    // ── missing sentinel ───────────────────────────────────────────────────
    const ghost = randomUUID();
    r = lab.drill({ RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${ghost}` });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /REQUIRED sentinel not found after restore/);
    assert.doesNotMatch(r.stdout + r.stderr, new RegExp(ghost));
    assert.equal(r.receipt.outcome, "failed");
    assert.deepEqual(r.receipt.checks.sentinels.map((s) => s.found), [true, false]);
    lab.assertClean("missing-sentinel");

    // ── SQL errors are failures, never "0" ─────────────────────────────────
    r = lab.drill({ RESTORE_SENTINEL: `tenants:no_such_column:${a}` });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /sentinel query failed \(SQL error; identity suppressed\)/);
    assert.doesNotMatch(r.stdout + r.stderr, /no_such_column/);
    assert.equal(r.receipt.outcome, "failed");
    lab.assertClean("sql-error-column");
    r = lab.drill({ REQUIRED_TABLES: "tenants learners iep_profiles audit_events lesson_runs" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /required table missing: lesson_runs/);
    lab.assertClean("missing-table");

    // ── legitimately EMPTY spine table: trusted backup-time baseline ────────
    // Without a baseline entry, an empty required table is still a FAILURE —
    // the pre-fix behaviour is preserved for every unlisted table.
    r = lab.drill({ REQUIRED_TABLES: "tenants learners iep_profiles audit_events empty_spine" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /required spine table is EMPTY after restore: empty_spine \(no backup-time baseline permits empty for it\)/);
    lab.assertClean("empty-no-baseline");

    // A baseline recording 0 rows at backup time, with an unexpired evidence
    // window, ACCEPTS the empty restore — the correct outcome for a
    // legitimately empty source table; no dummy rows, and the receipt records
    // the acceptance AND the window explicitly.
    r = lab.drill({
      REQUIRED_TABLES: "tenants learners iep_profiles audit_events empty_spine",
      RESTORE_TABLE_BASELINE: "empty_spine:0:2099-01-01T00:00:00Z;iep_profiles:1",
    });
    assert.equal(r.status, 0, `baseline-accepted empty table must pass:\n${r.stderr}`);
    assert.match(r.stderr, /empty ACCEPTED — the trusted backup-time baseline records 0 rows/);
    const emptyRow = r.receipt.checks.requiredTables.find((t) => t.table === "empty_spine");
    assert.deepEqual(emptyRow, { table: "empty_spine", rows: 0, baselineRows: 0, baselineNotAfter: "2099-01-01T00:00:00Z", emptyAccepted: true, baselineDrift: false });
    const iepRow = r.receipt.checks.requiredTables.find((t) => t.table === "iep_profiles");
    assert.deepEqual(iepRow, { table: "iep_profiles", rows: 1, baselineRows: 1, baselineNotAfter: null, emptyAccepted: false, baselineDrift: false });
    lab.assertClean("empty-baseline-zero");

    // A zero baseline whose evidence window has EXPIRED fails closed — the
    // drilled backup is newer than the evidence behind the "0", so a stale
    // baseline can never keep excusing an incorrectly empty restore after
    // the source gains rows.
    r = lab.drill({
      REQUIRED_TABLES: "tenants learners iep_profiles audit_events empty_spine",
      RESTORE_TABLE_BASELINE: "empty_spine:0:2000-01-01T00:00:00Z",
    });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /zero baseline for empty_spine is STALE for this drill: .* outside the baseline's evidence window \(not-after 2000-01-01T00:00:00Z\)/);
    lab.assertClean("empty-baseline-expired");

    // A zero baseline WITHOUT a not-after window is refused before anything
    // restores — the evidence window is what makes a "0" refreshable rather
    // than a standing exemption.
    r = lab.drill({ RESTORE_TABLE_BASELINE: "empty_spine:0" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /zero baseline for table 'empty_spine' carries no valid not-after timestamp/);
    lab.assertClean("empty-baseline-no-window");

    // A not-after on a NON-zero baseline is refused: the window only bounds
    // empty-acceptance, and silently ignoring it would invite misreadings.
    r = lab.drill({ RESTORE_TABLE_BASELINE: "iep_profiles:1:2099-01-01T00:00:00Z" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /baseline for table 'iep_profiles' carries a not-after timestamp, which is only meaningful on a zero baseline/);
    lab.assertClean("baseline-nonzero-window");

    // A baseline that says the table HELD rows at backup time still fails an
    // empty restore — the baseline can accept legitimate emptiness, never
    // excuse lost data.
    r = lab.drill({
      REQUIRED_TABLES: "tenants learners iep_profiles audit_events empty_spine",
      RESTORE_TABLE_BASELINE: "empty_spine:3",
    });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /required spine table is EMPTY after restore: empty_spine \(backup-time baseline records 3 rows\)/);
    lab.assertClean("empty-baseline-nonzero");

    // Malformed baselines are refused before anything restores.
    r = lab.drill({ RESTORE_TABLE_BASELINE: "empty_spine:lots" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /baseline count for table 'empty_spine' is not a whole number/);
    lab.assertClean("baseline-malformed");

    // ── split-config source layout: PGDATA without postgresql.conf ─────────
    r = lab.drill({ RESTORE_BASEBACKUP_DIR: lab.splitConfigBackup(), RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${c}` });
    assert.equal(r.status, 0, `split-config restore must pass with a drill-owned postgresql.conf:\n${r.stderr}`);
    assert.match(r.stderr, /restored PGDATA had no postgresql.conf — wrote a drill-owned one from pg_controldata/);
    assert.equal(r.receipt.outcome, "passed");
    assert.equal(r.receipt.checks.requiredTables.find((t) => t.table === "tenants").rows, 5);
    lab.assertClean("split-config");

    // ── standby-taken base backup (standby.signal present) promotes ────────
    // Without the drill dropping standby.signal, Postgres stays a standby
    // (standby.signal wins over recovery.signal), never promotes and the
    // drill fails on RECOVERY_REPLAY_TIMEOUT. With a short replay timeout the
    // drill must instead recover from the archive and promote like any other.
    r = lab.drill({ RESTORE_BASEBACKUP_DIR: lab.standbyBackup(), RECOVERY_REPLAY_TIMEOUT: "60", RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${c}` });
    assert.equal(r.status, 0, `a standby-taken base backup (standby.signal) must promote and pass:\n${r.stderr}`);
    assert.equal(r.receipt.outcome, "passed");
    assert.equal(r.receipt.recovered.inRecovery, false);
    assert.equal(r.receipt.recovered.archiveEndReached, true, "recovered through the archive end, not stuck as a standby");
    assert.equal(r.receipt.checks.requiredTables.find((t) => t.table === "tenants").rows, 5);
    assert.ok(existsSync(join(lab.base, "backup-standby", "standby.signal")), "the INPUT backup's standby.signal is untouched (only the drill copy dropped it)");
    lab.assertClean("standby-signal");

    // ── --waldir layout: a base backup whose pg_wal is a SYMLINK is refused ─
    // (the link points at the backup's OWN WAL directory; a drill that copied
    // it would boot a recovery instance writing restored segments, the
    // promotion history and new WAL through it — outside the drill dir, into
    // an input that cleanup can never undo). Refused before a byte is copied.
    const waldirBefore = lab.tree(lab.backupWaldirWal);
    assert.ok(/README\.keep/.test(waldirBefore), waldirBefore);
    r = lab.drill({ RESTORE_BASEBACKUP_DIR: lab.backupWaldir, RESTORE_SENTINEL: `tenants:id:${a}` });
    assert.equal(r.status, 1, `a --waldir base backup (symlinked pg_wal) must be refused:\n${r.stderr}`);
    assert.match(r.stderr, new RegExp(`FAIL: the base backup carries a symlink \\(${join(lab.backupWaldir, "pg_wal")}\\) — a restored link would make the recovery instance write outside the drill directory`));
    assert.equal(r.receipt.outcome, "failed");
    assert.equal(lab.tree(lab.backupWaldirWal), waldirBefore, "the drill wrote into the backup's own WAL directory through the restored pg_wal symlink");
    assert.ok(!existsSync(join(lab.backupWaldirWal, "00000002.history")), "a promotion history was written into the backup's WAL directory");
    assert.ok(lstatSync(join(lab.backupWaldir, "pg_wal")).isSymbolicLink(), "the input backup's pg_wal link is untouched");
    lab.assertClean("waldir-symlink");

    // ── WAL-archive gap: silent truncation is refused ──────────────────────
    // Only sentinel A (in the base backup) is required, so a drill without
    // the RPO bound would PASS over a recovery that lost A2, B and C.
    r = lab.drill({ RESTORE_WAL_ARCHIVE_DIR: lab.gappedArchive(), RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2}` });
    assert.equal(r.status, 1, `WAL-archive gap must fail the drill:\n${r.stderr}`);
    assert.match(r.stderr, new RegExp(`WAL-archive gap: recovery stopped in segment [0-9A-F]{8}${lab.segA2.slice(8)} but the archive holds segments up to ${lab.segNewest}`));
    assert.equal(r.receipt.outcome, "failed");
    assert.equal(r.receipt.recovered.archiveEndReached, false);
    assert.equal(r.receipt.recovered.backupStopLsnReached, true, "consistency was reached — the loss is AFTER the backup, which is exactly the silent case");
    assert.ok(!Number.isNaN(Date.parse(r.receipt.recovered.lastReplayTimestamp)), "a committed transaction (A2) WAS replayed — the NULL-replay check alone would not have caught this");
    assert.equal(r.receipt.recovered.lastReplayedWalSegment.slice(8), lab.segA2.slice(8));
    lab.assertClean("wal-gap");

    // ── the source cluster is untouched by every drill ──────────────────────
    assert.ok(existsSync(join(lab.src, "PG_VERSION")));
    assert.ok(!existsSync(join(lab.src, "recovery.signal")), "no recovery artefact was ever written into the source");
  } finally {
    lab.teardown();
  }
});

test("ACTUAL isolated Postgres restore: audit history is verified by CONTENT — altered / re-hashed / unhashed / removed / relinked rows fail, the legacy schema is reported as legacy, a half schema and the web BFF shape are refused", { skip: !REQUIRED && skipReason ? skipReason : false, timeout: 600_000 }, () => {
  if (skipReason) assert.fail(`AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 but the actual restore drill cannot run here: ${skipReason}`);
  const lab = new Lab();
  try {
    lab.setup({ auditVariants: true });
    const hashed = lab.audit.rows.filter((x) => x.hash);
    const drillDb = (db) => lab.drill({ RECOVERY_DB: db });
    const failed = (db, label) => {
      const r = drillDb(db);
      assert.equal(r.status, 1, `${label} must fail the drill:\n${r.stderr}`);
      assert.equal(r.receipt.outcome, "failed", label);
      assert.equal(r.receipt.recoveryDb, db);
      lab.assertClean(label);
      return r;
    };

    // ── content altered, hash + prev_hash untouched: the #443 review case ──
    const altered = hashed.find((x) => x.event_type === "integration.connected");
    let r = failed("aivo_altered", "altered content");
    assert.match(r.stderr, new RegExp(`audit-chain: FAIL check=content-hash seq=${altered.seq} id=${altered.id}`));
    assert.match(r.stderr, new RegExp(`FAIL: audit chain FAILED verification after restore: 1 failed check\\(s\\) on 1 row\\(s\\) — 1 content-hash mismatch\\(es\\), 0 broken hash-chain link\\(s\\), 0 missing or malformed hash\\(es\\), 0 duplicate seq; first at seq ${altered.seq} \\(content-hash\\)`));
    assert.equal(r.receipt.checks.auditChainGaps, 1);
    assert.equal(r.receipt.checks.auditChain.mode, "hash-chain");
    assert.equal(r.receipt.checks.auditChain.contentVerified, false);
    assert.deepEqual(r.receipt.checks.auditChain.firstFailure, { seq: altered.seq, id: altered.id, check: "content-hash" });
    assert.equal(r.receipt.checks.auditChain.rows, 10, "every row was still read");
    // Redaction: the diagnostics and the receipt name the row id, its seq and
    // the failed check — never the payload, the tenant/user or a hash.
    const everything = r.stdout + r.stderr + readFileSync(r.receiptPath, "utf8");
    for (const needle of [AUDIT_SECRET, lab.auditTenant, altered.user_id, altered.hash, altered.prev_hash, "203.0.113.7", "synthetic-agent"]) {
      assert.ok(!everything.includes(needle), `the drill leaked ${String(needle).slice(0, 16)}…`);
    }
    // The gate refuses the failed receipt.
    const gate = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", r.receiptPath, "--require-signature", "--image-digest", IMAGE_DIGEST, "--recovery-db", "aivo_altered", "--max-age-hours", "1"], {
      encoding: "utf8",
      env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY },
    });
    assert.equal(gate.status, 1, gate.stdout + gate.stderr);

    // ── the row's own hash rewritten: it no longer matches its content, and
    //    its successor no longer links to it ─────────────────────────────────
    r = failed("aivo_rehashed", "altered hash");
    assert.match(r.stderr, /2 failed check\(s\) on 2 row\(s\) — 1 content-hash mismatch\(es\), 1 broken hash-chain link\(s\)/);
    assert.equal(r.receipt.checks.auditChainGaps, 2);

    // ── hash stripped from a row inside the chain ──────────────────────────
    r = failed("aivo_unhashed", "unhashed row inside the chain");
    assert.match(r.stderr, new RegExp(`audit-chain: FAIL check=unhashed-after-chain-start seq=${hashed[2].seq} id=${hashed[2].id}`));
    assert.match(r.stderr, /1 missing or malformed hash\(es\)/);

    // ── a committed row removed (a real gap in the CHAIN, unlike a rollback) ─
    r = failed("aivo_removed", "removed row");
    assert.match(r.stderr, new RegExp(`audit-chain: FAIL check=prev-hash-link seq=${hashed[4].seq} id=${hashed[4].id}`));
    assert.match(r.stderr, /1 failed check\(s\) on 1 row\(s\) — 0 content-hash mismatch\(es\), 1 broken hash-chain link\(s\)/);
    assert.equal(r.receipt.checks.auditChainGaps, 1);
    assert.equal(r.receipt.checks.auditChain.rows, 9);

    // ── removed AND relinked: linkage alone would pass this ────────────────
    r = failed("aivo_relinked", "removed + relinked row");
    assert.match(r.stderr, new RegExp(`audit-chain: FAIL check=content-hash seq=${hashed[4].seq} id=${hashed[4].id}`));
    assert.match(r.stderr, /1 content-hash mismatch\(es\), 0 broken hash-chain link\(s\)/);

    // ── legacy schema (no hash columns): supported, and reported as legacy ─
    r = drillDb("aivo_legacy");
    assert.equal(r.status, 0, `the legacy audit_events schema must keep passing:\n${r.stderr}`);
    assert.match(r.stderr, /audit_events: LEGACY schema \(no prev_hash\/hash columns\) — sequence-contiguity check only; row content is NOT verified/);
    assert.equal(r.receipt.outcome, "passed");
    assert.equal(r.receipt.checks.auditChainGaps, 0);
    assert.deepEqual(r.receipt.checks.auditChain, { mode: "legacy-seq", contentVerified: false, sequenceGaps: 0 });
    assert.equal(r.receipt.auditChainVerifierSha256, null, "the verifier did not judge a legacy table");
    lab.assertClean("legacy");

    r = failed("aivo_legacy_gap", "legacy sequence gap");
    assert.match(r.stderr, /audit chain has 1 sequence gaps after restore/);
    assert.equal(r.receipt.checks.auditChainGaps, 1);
    assert.deepEqual(r.receipt.checks.auditChain, { mode: "legacy-seq", contentVerified: false, sequenceGaps: 1 });

    // ── only ONE of the two hash columns: fail closed, never the legacy check
    r = failed("aivo_half", "half hash-chain schema");
    assert.match(r.stderr, /FAIL: audit_events carries the 'prev_hash' column but not both prev_hash and hash — a half hash-chain schema cannot be verified, and the legacy sequence-only check is refused for it/);
    assert.equal(r.receipt.checks.auditChain.mode, "refused-half-schema");
    assert.equal(r.receipt.checks.auditChainGaps, null, "no sequence check ran in its place");

    // ── the web BFF's audit_events (per-tenant chain, 'GENESIS'): refused ──
    r = failed("aivo_webshape", "web BFF shape");
    assert.match(r.stderr, /FAIL: audit_events carries prev_hash\/hash but is not a table shape this drill can verify \(unsupported audit_events shape: missing column\(s\): user_id, on_behalf_of_id, event_type, resource_type, resource_id, ip_address, user_agent; unexpected column\(s\): action, actor_id, actor_role, ip, occurred_at, outcome, resource, subject_id; type mismatch: .*seq is integer \(expected bigint\).*\) — refusing to verify, or to pass, an unknown hash chain/);
    assert.equal(r.receipt.checks.auditChain.mode, "refused-unsupported-shape");
    assert.equal(r.receipt.checks.auditChainGaps, null);

    // ── and the untampered database in the same backup still passes ────────
    r = drillDb("aivo");
    assert.equal(r.status, 0, `the intact chain must pass:\n${r.stderr}`);
    assert.equal(r.receipt.checks.auditChain.contentVerified, true);
    assert.equal(r.receipt.checks.auditChain.failures.total, 0);
    lab.assertClean("intact");

    // ── P8: the web BFF database, verified from the operator's start point ──
    // An intact chain whose created_at is not monotonic in seq at the start
    // point passes: tenant-a seqs 2..4 (seq 3 carries the earlier created_at)
    // and tenant-b seqs 1..2, every row recomputed from content.
    const webDrill = (db) => lab.drill({ RECOVERY_WEB_DB: db, RECOVERY_WEB_AUDIT_VERIFY_FROM: lab.webFrom });
    r = webDrill("aivo_web");
    assert.equal(r.status, 0, `the intact web chain must pass:\n${r.stderr}`);
    assert.match(r.stderr, /aivo_web audit_events: verified — 5 row\(s\) since 2026-11-20T00:00:00Z in 2 tenant chain\(s\)/);
    assert.equal(r.receipt.checks.webAuditChain.contentVerified, true);
    assert.equal(r.receipt.checks.webAuditChain.rows, 5);
    assert.equal(r.receipt.checks.webAuditChain.failures.total, 0);
    lab.assertClean("intact web chain");
    const webGate = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", r.receiptPath, "--require-signature", "--image-digest", IMAGE_DIGEST, "--max-age-hours", "1"], {
      encoding: "utf8",
      env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY },
    });
    assert.equal(webGate.status, 0, webGate.stdout + webGate.stderr);
    // Altered content after the start point fails the drill, redacted.
    r = webDrill("aivo_web_altered");
    assert.equal(r.status, 1, `altered web content must fail the drill:\n${r.stderr}`);
    assert.match(r.stderr, /web BFF audit chain FAILED verification after restore: 1 failed check\(s\) on 1 row\(s\) — 1 content-hash mismatch\(es\)/);
    assert.equal(r.receipt.outcome, "failed");
    const webEverything = r.stdout + r.stderr + readFileSync(r.receiptPath, "utf8");
    for (const needle of [AUDIT_SECRET, "tenant-a", "actor-3", "subject-3", "198.51.100.9", lab.webRows[3].hash]) {
      assert.ok(!webEverything.includes(needle), `the drill leaked ${String(needle).slice(0, 16)}…`);
    }
    lab.assertClean("altered web chain");
  } finally {
    lab.teardown();
  }
});
