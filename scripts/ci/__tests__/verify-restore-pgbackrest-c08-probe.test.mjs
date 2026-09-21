// =============================================================================
// verify-restore-pgbackrest-c08-probe.test.mjs  (C08 verifier probe)
// -----------------------------------------------------------------------------
// The production CronJob runs infra/backup/verify-restore.sh with
// RESTORE_SOURCE=pgbackrest. The repository's other real-Postgres test only
// exercises RESTORE_SOURCE=basebackup-archive, and the fake harness accepts
// ANY pgbackrest argv. This probe drives the EXACT script through a REAL
// pgBackRest (posix repository) end to end:
//
//   initdb → stanza-create → seed → `pgbackrest backup --type=full`
//     → more commits (A2), mid timestamp, sentinel B → WAL switch (archive-push)
//     → stop the source; the drill never talks to it again
//   drill "latest" (the CronJob default, no RECOVERY_TARGET_TIME) → must PASS
//   drill PITR @ mid → must PASS with B absent
//   after every drill: no drill dir / postmaster left, AND the repository's
//   archive holds NO timeline-2 segment or history file — the recovered
//   instance must never archive-push back into the production repository.
//
// Prerequisites (otherwise the test skips with the reason): PostgreSQL 16
// binaries, `pgbackrest` on PATH (ubuntu: apt-get install pgbackrest), and,
// when running as root, an OS user `postgres`.
//
// Run: node --test scripts/ci/__tests__/verify-restore-pgbackrest-c08-probe.test.mjs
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
const IMAGE_DIGEST = `sha256:${"c8".repeat(32)}`;
const HMAC_KEY = "pgbackrest-probe-signing-key";
const IS_ROOT = typeof process.getuid === "function" && process.getuid() === 0;

function detectPgBin() {
  const candidates = [];
  if (process.env.AIVO_RESTORE_DRILL_PG_BIN) candidates.push(process.env.AIVO_RESTORE_DRILL_PG_BIN);
  const cfg = spawnSync("pg_config", ["--bindir"], { encoding: "utf8" });
  if (cfg.status === 0 && cfg.stdout.trim()) candidates.push(cfg.stdout.trim());
  candidates.push("/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/17/bin", "/usr/local/bin");
  for (const c of candidates) {
    if (["initdb", "pg_ctl", "psql", "postgres"].every((b) => existsSync(join(c, b)))) return c;
  }
  return null;
}

const PG_BIN = detectPgBin();
let runUser = null;
let skipReason = null;
if (!PG_BIN) skipReason = "PostgreSQL 16 binaries not found (initdb/pg_ctl/psql/postgres)";
else if (spawnSync("bash", ["-c", "command -v pgbackrest"]).status !== 0) skipReason = "pgbackrest not installed (apt-get install pgbackrest)";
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

function uidOf(user) {
  return Number(spawnSync("id", ["-u", user], { encoding: "utf8" }).stdout.trim());
}

class Lab {
  constructor() {
    if (IS_ROOT) {
      mkdirSync("/var/lib/aivo-restore-drill", { recursive: true, mode: 0o755 });
      this.base = mkdtempSync("/var/lib/aivo-restore-drill/p");
      chmodSync(this.base, 0o755);
      chownSync(this.base, uidOf("postgres"), Number(spawnSync("id", ["-g", "postgres"], { encoding: "utf8" }).stdout.trim()));
    } else {
      this.base = mkdtempSync(join(tmpdir(), "aivo-pgb-"));
    }
    this.n = 0;
    this.src = join(this.base, "source");
    this.sock = join(this.base, "src-sock");
    this.repo = join(this.base, "repo");
    this.pgbLog = join(this.base, "pgb-log");
    this.pgbLock = join(this.base, "pgb-lock");
    this.pgbSpool = join(this.base, "pgb-spool");
    this.pgbConf = join(this.base, "pgbackrest.conf");
    this.scratch = join(this.base, "scratch");
    this.receipts = join(this.base, "receipts");
    this.port = 65440;
    this.ids = { t1: randomUUID(), a: randomUUID(), a2: randomUUID(), b: randomUUID(), l1: randomUUID(), l2: randomUUID() };
  }

  // pgBackRest configuration shared by the source (archive-push/backup) and
  // the drill (info/restore/archive-get): env only, like the CronJob.
  pgbEnv(extra = {}) {
    return {
      PGBACKREST_CONFIG: this.pgbConf,
      PGBACKREST_STANZA: "aivo",
      PGBACKREST_REPO1_TYPE: "posix",
      PGBACKREST_REPO1_PATH: this.repo,
      PGBACKREST_LOG_PATH: this.pgbLog,
      PGBACKREST_LOCK_PATH: this.pgbLock,
      PGBACKREST_SPOOL_PATH: this.pgbSpool,
      PGBACKREST_LOG_LEVEL_CONSOLE: "warn",
      PGBACKREST_LOG_LEVEL_FILE: "off",
      ...extra,
    };
  }

  sh(script, env = {}) {
    const file = join(this.base, `step-${(this.n += 1)}.sh`);
    const exports = Object.entries(env)
      .map(([k, v]) => `export ${k}=${shq(v)}`)
      .join("\n");
    writeFileSync(file, `#!/usr/bin/env bash\nset -euo pipefail\nexport PATH=${shq(`${PG_BIN}:/usr/local/bin:/usr/bin:/bin`)}\n${exports}\n${script}\n`);
    chmodSync(file, 0o755);
    if (runUser) {
      chownSync(file, uidOf(runUser), -1);
      return spawnSync("su", [runUser, "-s", "/bin/bash", "-c", `bash ${file}`], { encoding: "utf8", timeout: 300_000 });
    }
    return spawnSync("bash", [file], { encoding: "utf8", timeout: 300_000 });
  }

  setup() {
    for (const d of [this.sock, this.repo, this.pgbLog, this.pgbLock, this.pgbSpool]) mkdirSync(d, { mode: 0o755 });
    writeFileSync(this.pgbConf, "[global]\nrepo1-retention-full=2\n");
    if (runUser) {
      const uid = uidOf(runUser);
      for (const p of [this.sock, this.repo, this.pgbLog, this.pgbLock, this.pgbSpool, this.pgbConf]) chownSync(p, uid, -1);
    }
    const { t1, a, a2, b, l1, l2 } = this.ids;
    const r = this.sh(
      `
initdb -D ${shq(this.src)} -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
cat >> ${shq(this.src)}/postgresql.conf <<EOF
port = ${this.port}
unix_socket_directories = '${this.sock}'
listen_addresses = ''
wal_level = replica
archive_mode = on
archive_command = 'pgbackrest --stanza=aivo archive-push %p'
max_wal_senders = 3
log_min_messages = warning
EOF
pg_ctl -D ${shq(this.src)} -l ${shq(join(this.base, "source.log"))} -w -t 120 start >/dev/null
P() { psql -X -v ON_ERROR_STOP=1 -h ${shq(this.sock)} -p ${this.port} -U postgres -tA "$@"; }
pgbackrest stanza-create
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
pgbackrest --type=full --start-fast backup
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
pg_ctl -D ${shq(this.src)} -m fast -w -t 120 stop >/dev/null
pgbackrest info --output=json > ${shq(join(this.base, "info.json"))}
echo "SOURCE READY; archived through $switched"
`,
      this.pgbEnv({ PGBACKREST_PG1_PATH: this.src, PGBACKREST_PG1_SOCKET_PATH: this.sock, PGBACKREST_PG1_PORT: String(this.port) })
    );
    assert.equal(r.status, 0, `source cluster + pgbackrest backup setup failed:\n${r.stdout}\n${r.stderr}`);
    this.tmid = readFileSync(join(this.base, "tmid.txt"), "utf8").trim();
    const info = JSON.parse(readFileSync(join(this.base, "info.json"), "utf8"));
    this.fullLabel = info[0].backup.at(-1).label;
    assert.match(this.fullLabel, /^\d{8}-\d{6}F$/, "one full backup set in the repository");
  }

  drill(env = {}) {
    // Mirrors the CronJob: pgbackrest configured by env only, NO pg1-path, no
    // source connection variable; the script must derive everything else.
    const r = this.sh(`exec bash ${shq(SCRIPT)}`, {
      PG_BIN,
      ...this.pgbEnv(),
      RESTORE_SOURCE: "pgbackrest",
      RESTORE_SCRATCH_ROOT: this.scratch,
      RESTORE_RECEIPT_DIR: this.receipts,
      RESTORE_SOURCE_PATHS: `${this.src}:${this.repo}`,
      RECOVERY_DB: "aivo",
      RECOVERY_PORT: "65441",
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
    // The recovered (promoted) instance runs on timeline 2. Nothing from that
    // timeline may ever reach the repository: the drill must never
    // archive-push into the production backup archive.
    const archiveDir = join(this.repo, "archive", "aivo");
    const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
    const tl2 = walk(archiveDir).filter((f) => /\/00000002[0-9A-F]{16}|\/00000002\.history/.test(f));
    assert.deepEqual(tl2, [], `${label}: the drill pushed timeline-2 WAL/history into the repository`);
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

test("C08 probe: the CronJob's pgbackrest path (RESTORE_SOURCE=pgbackrest) restores for real — latest (default) and PITR pass, repository never written", { skip: skipReason ?? false, timeout: 900_000 }, () => {
  const lab = new Lab();
  try {
    lab.setup();
    const { a, a2, b } = lab.ids;

    // ── latest = the production CronJob default (no RECOVERY_TARGET_TIME) ──
    let r = lab.drill({ RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2};tenants:id:${b}` });
    lab.assertClean("latest");
    assert.equal(r.status, 0, `latest pgbackrest drill must PASS (the CronJob default path):\n${r.stderr}`);
    assert.match(r.stderr, /RESTORE VERIFICATION PASSED/);
    let rec = r.receipt;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.restoreSource, "pgbackrest");
    assert.equal(rec.backup.label, lab.fullLabel, "the selected pgbackrest set is recorded");
    assert.equal(rec.backup.type, "full");
    assert.match(rec.backup.lsnStart, /^[0-9A-F]+\/[0-9A-F]+$/);
    // pgBackRest writes `LABEL: pgBackRest backup started at <ts>` (not the set name).
    assert.match(rec.backup.backupLabelFile.label, /^pgBackRest backup started at /);
    assert.match(rec.backup.backupLabelFile.startWal, /^[0-9A-F]+\/[0-9A-F]+$/);
    assert.match(rec.recovered.lsn, /^[0-9A-F]+\/[0-9A-F]+$/);
    assert.equal(rec.recovered.inRecovery, false);
    assert.equal(rec.checks.requiredTables.find((t) => t.table === "tenants").rows, 4, "A, A2 and B all replayed from the archive");
    assert.deepEqual(rec.checks.sentinels.map((s) => s.found), [true, true, true]);

    // ── PITR at the mid timestamp: A + A2 present, B absent ────────────────
    r = lab.drill({
      RECOVERY_TARGET_TIME: lab.tmid,
      RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2}`,
      RESTORE_SENTINEL_ABSENT: `tenants:id:${b}`,
    });
    lab.assertClean("pitr");
    assert.equal(r.status, 0, `PITR pgbackrest drill failed (target ${lab.tmid}):\n${r.stderr}`);
    rec = r.receipt;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.requestedTarget.type, "time");
    assert.equal(rec.backup.label, lab.fullLabel, "the newest set preceding the target was selected");
    assert.equal(rec.recovered.targetReached, true);
    assert.equal(rec.checks.requiredTables.find((t) => t.table === "tenants").rows, 3, "B was NOT replayed");
    assert.deepEqual(rec.checks.sentinelsAbsent.map((s) => [s.value, s.found]), [[b, false]]);

    // ── the source cluster and the repository are untouched ─────────────────
    assert.ok(existsSync(join(lab.src, "PG_VERSION")));
    assert.ok(!existsSync(join(lab.src, "recovery.signal")));
  } finally {
    lab.teardown();
  }
});
