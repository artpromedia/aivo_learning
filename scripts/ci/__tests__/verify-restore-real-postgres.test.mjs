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
//   every run leaves NO drill directory and NO postmaster behind
//
// Never touches any other cluster: the shared 127.0.0.1:5432 database is not
// referenced (its data directory is even in the drill's refusal list).
//
// Prerequisites (otherwise the suite skips with the reason):
//   - PostgreSQL 16 binaries (AIVO_RESTORE_DRILL_PG_BIN, pg_config --bindir,
//     or /usr/lib/postgresql/16/bin — present on ubuntu-latest runners)
//   - when running as root: an OS user `postgres` (Postgres refuses to run
//     as root); the suite then runs every step via `su postgres` under
//     /var/lib/aivo-restore-drill
//
// Run: node --test scripts/ci/__tests__/verify-restore-real-postgres.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, chownSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const RECEIPT_VERIFIER = join(ROOT, "scripts", "ci", "verify-restore-receipt.mjs");
const IMAGE_DIGEST = `sha256:${"c3".repeat(32)}`;
const HMAC_KEY = "real-drill-signing-key";
const IS_ROOT = typeof process.getuid === "function" && process.getuid() === 0;

function detectPgBin() {
  const candidates = [];
  if (process.env.AIVO_RESTORE_DRILL_PG_BIN) candidates.push(process.env.AIVO_RESTORE_DRILL_PG_BIN);
  const cfg = spawnSync("pg_config", ["--bindir"], { encoding: "utf8" });
  if (cfg.status === 0 && cfg.stdout.trim()) candidates.push(cfg.stdout.trim());
  candidates.push("/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/17/bin", "/usr/local/bin");
  for (const c of candidates) {
    if (["initdb", "pg_ctl", "pg_basebackup", "psql", "postgres"].every((b) => existsSync(join(c, b)))) return c;
  }
  return null;
}

const PG_BIN = detectPgBin();
let runUser = null;
let skipReason = null;
if (!PG_BIN) skipReason = "PostgreSQL 16 binaries not found (initdb/pg_ctl/pg_basebackup/psql/postgres)";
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
    this.scratch = join(this.base, "scratch");
    this.receipts = join(this.base, "receipts");
    this.port = 65430;
    this.ids = { t1: randomUUID(), a: randomUUID(), a2: randomUUID(), b: randomUUID(), l1: randomUUID(), l2: randomUUID() };
  }

  sh(script, env = {}) {
    const file = join(this.base, `step-${(this.n += 1)}.sh`);
    const exports = Object.entries(env)
      .map(([k, v]) => `export ${k}=${shq(v)}`)
      .join("\n");
    writeFileSync(file, `#!/usr/bin/env bash\nset -euo pipefail\nexport PATH=${shq(`${PG_BIN}:/usr/local/bin:/usr/bin:/bin`)}\n${exports}\n${script}\n`);
    chmodSync(file, 0o755);
    if (runUser) {
      const uid = Number(spawnSync("id", ["-u", runUser], { encoding: "utf8" }).stdout.trim());
      chownSync(file, uid, -1);
      return spawnSync("su", [runUser, "-s", "/bin/bash", "-c", `bash ${file}`], { encoding: "utf8", timeout: 240_000 });
    }
    return spawnSync("bash", [file], { encoding: "utf8", timeout: 240_000 });
  }

  psqlSrc(sql, db = "aivo") {
    return this.sh(`exec psql -X -v ON_ERROR_STOP=1 -h ${shq(this.sock)} -p ${this.port} -U postgres -tA -d ${db} -c ${shq(sql)}`);
  }

  setup() {
    mkdirSync(this.sock, { mode: 0o755 });
    mkdirSync(this.wal, { mode: 0o755 });
    if (runUser) {
      const uid = Number(spawnSync("id", ["-u", runUser], { encoding: "utf8" }).stdout.trim());
      chownSync(this.sock, uid, -1);
      chownSync(this.wal, uid, -1);
    }
    const { t1, a, a2, b, l1, l2 } = this.ids;
    const r = this.sh(`
initdb -D ${shq(this.src)} -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
cat >> ${shq(this.src)}/postgresql.conf <<EOF
port = ${this.port}
unix_socket_directories = '${this.sock}'
listen_addresses = ''
wal_level = replica
archive_mode = on
archive_command = 'cp "%p" "${this.wal}/%f"'
max_wal_senders = 3
log_min_messages = warning
EOF
pg_ctl -D ${shq(this.src)} -l ${shq(join(this.base, "source.log"))} -w -t 120 start >/dev/null
P() { psql -X -v ON_ERROR_STOP=1 -h ${shq(this.sock)} -p ${this.port} -U postgres -tA "$@"; }
P -d postgres -c "CREATE DATABASE aivo" >/dev/null
P -d aivo <<'SQL' >/dev/null
CREATE TABLE __drizzle_migrations(id serial PRIMARY KEY, hash text NOT NULL, created_at bigint NOT NULL);
INSERT INTO __drizzle_migrations(hash, created_at) VALUES ('0000_init', 1);
CREATE TABLE tenants(id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE learners(id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants(id));
CREATE TABLE iep_profiles(id serial PRIMARY KEY, learner_id uuid NOT NULL REFERENCES learners(id));
CREATE TABLE audit_events(id serial PRIMARY KEY, tenant_id uuid NOT NULL, seq int NOT NULL);
SQL
P -d aivo -c "INSERT INTO tenants VALUES ('${t1}','Tenant One'), ('${a}','Sentinel A')" >/dev/null
P -d aivo -c "INSERT INTO learners VALUES ('${l1}','${t1}'), ('${l2}','${t1}')" >/dev/null
P -d aivo -c "INSERT INTO iep_profiles(learner_id) VALUES ('${l1}')" >/dev/null
P -d aivo -c "INSERT INTO audit_events(tenant_id, seq) SELECT '${t1}', g FROM generate_series(1,5) g" >/dev/null
pg_basebackup -h ${shq(this.sock)} -p ${this.port} -U postgres -D ${shq(this.backup)} -Fp -X none -c fast --no-sync >/dev/null 2>&1
# commits AFTER the base backup: A2 (before the PITR target) and B (after it)
P -d aivo -c "INSERT INTO tenants VALUES ('${a2}','Sentinel A2 (after backup, before target)')" >/dev/null
sleep 1.5
P -d postgres -c "SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US+00')" > ${shq(join(this.base, "tmid.txt"))}
sleep 1.5
P -d aivo -c "INSERT INTO tenants VALUES ('${b}','Sentinel B (after target)')" >/dev/null
switched="$(P -d aivo -c "SELECT pg_walfile_name(pg_switch_wal())")"
for i in $(seq 1 120); do
  last="$(P -d postgres -c "SELECT coalesce(last_archived_wal,'') FROM pg_stat_archiver")"
  if [ -n "$last" ] && [ ! "$last" \\< "$switched" ]; then break; fi
  sleep 0.5
done
[ -f "${this.wal}/$switched" ] || { echo "segment $switched was not archived"; exit 1; }
pg_ctl -D ${shq(this.src)} -m fast -w -t 120 stop >/dev/null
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
      RECOVERY_PORT: "65431",
      RECOVERY_START_TIMEOUT: "120",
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

  assertClean(label) {
    const left = existsSync(this.scratch) ? readdirSync(this.scratch).filter((e) => e.startsWith("drill-")) : [];
    assert.deepEqual(left, [], `${label}: drill directory left behind`);
    const ps = spawnSync("ps", ["-eo", "args"], { encoding: "utf8" }).stdout ?? "";
    const strays = ps.split("\n").filter((l) => l.includes(`${this.scratch}/drill-`) && /postgres|postmaster/.test(l));
    assert.deepEqual(strays, [], `${label}: recovery postmaster left running`);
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

test("ACTUAL isolated disposable Postgres restore: latest + PITR pass; wrong target / missing sentinel / SQL error fail; nothing left behind", { skip: skipReason ?? false, timeout: 600_000 }, () => {
  const lab = new Lab();
  try {
    lab.setup();
    const { a, a2, b } = lab.ids;

    // ── latest: everything, including B, came back ──────────────────────────
    let r = lab.drill({ RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2};tenants:id:${b}` });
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
    assert.ok(/^\d+$/.test(String(rec.recovered.timelineId)));
    assert.ok(rec.measured.rtoSeconds > 0 && rec.measured.restoreSeconds >= 0 && rec.measured.bootSeconds > 0 && rec.measured.verifySeconds >= 0, JSON.stringify(rec.measured));
    assert.ok(rec.measured.recoveryLagSeconds >= 0 && rec.measured.recoveryLagSeconds < 3600, "recovery lag measured against the last replayed commit");
    assert.equal(rec.checks.migrationJournal, true);
    assert.deepEqual(
      rec.checks.requiredTables.map((t) => [t.table, t.rows]),
      [
        ["tenants", 4],
        ["learners", 2],
        ["iep_profiles", 1],
        ["audit_events", 5],
      ]
    );
    assert.deepEqual(
      rec.checks.sentinels.map((s) => [s.value, s.found]),
      [
        [a, true],
        [a2, true],
        [b, true],
      ]
    );
    assert.equal(rec.checks.orphanLearners, 0);
    assert.equal(rec.checks.auditChainGaps, 0);
    assert.equal(rec.image.digest, IMAGE_DIGEST);
    assert.equal(rec.credentials.sourceConnectionCredentialsPresent, false);
    assert.ok(existsSync(join(lab.receipts, "latest.hmac")), "signed");
    const verified = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", r.receiptPath, "--require-signature", "--image-digest", IMAGE_DIGEST, "--max-age-hours", "1"], {
      encoding: "utf8",
      env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY },
    });
    assert.equal(verified.status, 0, verified.stderr);

    // ── PITR at the mid timestamp: A + A2 present, B absent ────────────────
    r = lab.drill({
      RECOVERY_TARGET_TIME: lab.tmid,
      RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2}`,
      RESTORE_SENTINEL_ABSENT: `tenants:id:${b}`,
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
    assert.equal(rec.checks.requiredTables.find((t) => t.table === "tenants").rows, 3, "B was NOT replayed");
    assert.deepEqual(rec.checks.sentinelsAbsent.map((s) => [s.value, s.found, s.rows]), [[b, false, 0]]);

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
    assert.match(r.stderr, /recovery instance failed to start.*recovery ended before configured recovery target was reached|recovery instance failed to start/);
    assert.equal(r.receipt.outcome, "failed");
    lab.assertClean("wrong-target-late");

    // ── missing sentinel ───────────────────────────────────────────────────
    const ghost = randomUUID();
    r = lab.drill({ RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${ghost}` });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`REQUIRED sentinel not found after restore: tenants.id=${ghost}`));
    assert.equal(r.receipt.outcome, "failed");
    assert.deepEqual(r.receipt.checks.sentinels.map((s) => s.found), [true, false]);
    lab.assertClean("missing-sentinel");

    // ── SQL errors are failures, never "0" ─────────────────────────────────
    r = lab.drill({ RESTORE_SENTINEL: `tenants:no_such_column:${a}` });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /sentinel query failed for tenants.no_such_column \(SQL error\)/);
    assert.equal(r.receipt.outcome, "failed");
    lab.assertClean("sql-error-column");
    r = lab.drill({ REQUIRED_TABLES: "tenants learners iep_profiles audit_events lesson_runs" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /required table missing: lesson_runs/);
    lab.assertClean("missing-table");

    // ── the source cluster is untouched by every drill ──────────────────────
    assert.ok(existsSync(join(lab.src, "PG_VERSION")));
    assert.ok(!existsSync(join(lab.src, "recovery.signal")), "no recovery artefact was ever written into the source");
  } finally {
    lab.teardown();
  }
});
