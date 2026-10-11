// =============================================================================
// verify-restore-pgbackrest-c08-probe.test.mjs  (C08 — the CronJob's real path)
// -----------------------------------------------------------------------------
// The production CronJob runs infra/backup/verify-restore.sh with
// RESTORE_SOURCE=pgbackrest. The repository's other real-Postgres test only
// exercises RESTORE_SOURCE=basebackup-archive, and the fake harness accepts
// ANY pgbackrest argv. This suite drives the EXACT script through a REAL
// pgBackRest (posix repository) end to end — it is the regression test for
// the "latest" argv pgBackRest 2.x rejected (ERROR [031]: --target-action
// without a recovery target), i.e. the CronJob default that could never pass:
//
//   initdb (+ a TABLESPACE outside PGDATA) → stanza-create → seed
//     → `pgbackrest backup --type=full`
//     → A2 (own segment), mid timestamp, B (own segment), C (own segment)
//     → stop the source; the drill never talks to it again
//   drill "latest" (the CronJob default, no RECOVERY_TARGET_TIME) → must PASS
//   drill PITR @ mid → must PASS with B + C absent
//   drill "latest" with recovery-option=restore_command=/bin/false forced
//     from the env and from the config file → must still PASS with A2/B/C
//     replayed (--reset-recovery-option keeps pgBackRest's own archive-get)
//   drill "latest" after B's segment is REMOVED from the repository archive
//     → must FAIL (WAL-archive gap: recovery promoted silently short of C)
//   after every drill: no drill dir / postmaster left, the repository's
//   archive holds NO timeline-2 segment or history file (the recovered
//   instance must never archive-push back into the production repository)
//   AND the source's tablespace directory is byte-for-byte untouched (the
//   drill maps tablespaces INTO its own directory; a restore to the original
//   absolute path would have overwritten it).
//
// Prerequisites (otherwise the test skips with the reason): PostgreSQL (15 in CI)
// binaries, `pgbackrest` on PATH (ubuntu: apt-get install pgbackrest), and,
// when running as root, an OS user `postgres`. With
// AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 (the CI release-gate) a missing
// prerequisite is a FAILURE, never a skip.
//
// Run: node --test scripts/ci/__tests__/verify-restore-pgbackrest-c08-probe.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, chownSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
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
const REQUIRED = process.env.AIVO_REQUIRE_RESTORE_DRILL_TESTS === "1";

function detectPgBin() {
  const candidates = [];
  if (process.env.AIVO_RESTORE_DRILL_PG_BIN) candidates.push(process.env.AIVO_RESTORE_DRILL_PG_BIN);
  const cfg = spawnSync("pg_config", ["--bindir"], { encoding: "utf8" });
  if (cfg.status === 0 && cfg.stdout.trim()) candidates.push(cfg.stdout.trim());
  candidates.push("/usr/lib/postgresql/15/bin", "/usr/lib/postgresql/16/bin", "/usr/lib/postgresql/17/bin", "/usr/local/bin");
  for (const c of candidates) {
    if (["initdb", "pg_ctl", "psql", "postgres"].every((b) => existsSync(join(c, b)))) return c;
  }
  return null;
}

const PG_BIN = detectPgBin();
let runUser = null;
let skipReason = null;
if (!PG_BIN) skipReason = "PostgreSQL binaries not found (initdb/pg_ctl/psql/postgres)";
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
    this.ts = join(this.base, "tablespace");
    // random ports so concurrent runs never collide
    this.port = 60000 + Math.floor(Math.random() * 4000);
    this.drillPort = String(this.port + 1);
    this.ids = { t1: randomUUID(), a: randomUUID(), a2: randomUUID(), b: randomUUID(), c: randomUUID(), l1: randomUUID(), l2: randomUUID() };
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
    for (const d of [this.sock, this.repo, this.pgbLog, this.pgbLock, this.pgbSpool, this.ts]) mkdirSync(d, { mode: 0o700 });
    writeFileSync(this.pgbConf, "[global]\nrepo1-retention-full=2\n");
    if (runUser) {
      const uid = uidOf(runUser);
      for (const p of [this.sock, this.repo, this.pgbLog, this.pgbLock, this.pgbSpool, this.pgbConf, this.ts]) chownSync(p, uid, -1);
    }
    const { t1, a, a2, b, c, l1, l2 } = this.ids;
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
CREATE SCHEMA drizzle;
CREATE TABLE drizzle.__drizzle_migrations(id serial PRIMARY KEY, hash text NOT NULL, created_at bigint NOT NULL);
INSERT INTO drizzle.__drizzle_migrations(hash, created_at) VALUES ('0000_init', 1);
CREATE TABLE tenants(id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE learners(id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants(id));
CREATE TABLE iep_profiles(id serial PRIMARY KEY, learner_id uuid NOT NULL REFERENCES learners(id));
CREATE TABLE audit_events(id serial PRIMARY KEY, tenant_id uuid NOT NULL, seq int NOT NULL);
SQL
# a tablespace OUTSIDE PGDATA: a restore that did not map it would write the
# recovered relation files straight into this (source) directory
P -d aivo -c "CREATE TABLESPACE drill_ts LOCATION '${this.ts}'" >/dev/null
P -d aivo -c "ALTER TABLE audit_events SET TABLESPACE drill_ts" >/dev/null
P -d aivo -c "INSERT INTO tenants VALUES ('${t1}','Tenant One'), ('${a}','Sentinel A')" >/dev/null
P -d aivo -c "INSERT INTO learners VALUES ('${l1}','${t1}'), ('${l2}','${t1}')" >/dev/null
P -d aivo -c "INSERT INTO iep_profiles(learner_id) VALUES ('${l1}')" >/dev/null
P -d aivo -c "INSERT INTO audit_events(tenant_id, seq) SELECT '${t1}', g FROM generate_series(1,5) g" >/dev/null
pgbackrest --type=full --start-fast backup
# commits AFTER the backup, each in its OWN archived segment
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
{ [ "$segA2" \\< "$segB" ] && [ "$segB" \\< "$switched" ]; } || { echo "expected three distinct archived segments after the backup ($segA2, $segB, $switched)"; exit 1; }
printf '%s\\n%s\\n%s\\n' "$segA2" "$segB" "$switched" > ${shq(join(this.base, "segments.txt"))}
pg_ctl -D ${shq(this.src)} -m fast -w -t 120 stop >/dev/null
pgbackrest info --output=json > ${shq(join(this.base, "info.json"))}
echo "SOURCE READY; archived through $switched"
`,
      // The disposable source cluster's superuser is always `postgres` (initdb -U); pgbackrest
      // would otherwise connect as the OS user (root→su postgres here, `runner` on a CI
      // runner), and a runner-named role does not exist in that cluster.
      this.pgbEnv({ PGBACKREST_PG1_PATH: this.src, PGBACKREST_PG1_SOCKET_PATH: this.sock, PGBACKREST_PG1_PORT: String(this.port), PGBACKREST_PG1_USER: "postgres" })
    );
    assert.equal(r.status, 0, `source cluster + pgbackrest backup setup failed:\n${r.stdout}\n${r.stderr}`);
    this.tmid = readFileSync(join(this.base, "tmid.txt"), "utf8").trim();
    const info = JSON.parse(readFileSync(join(this.base, "info.json"), "utf8"));
    this.fullLabel = info[0].backup.at(-1).label;
    assert.match(this.fullLabel, /^\d{8}-\d{6}F$/, "one full backup set in the repository");
    [this.segA2, this.segB, this.segNewest] = readFileSync(join(this.base, "segments.txt"), "utf8").trim().split("\n");
    for (const seg of [this.segA2, this.segB, this.segNewest]) assert.match(seg, /^[0-9A-F]{24}$/);
    const archiveMax = info[0].archive.at(-1).max;
    assert.match(archiveMax, /^[0-9A-F]{24}$/);
    assert.equal(archiveMax.slice(0, 8), this.segNewest.slice(0, 8), "the archive remains on the source timeline");
    assert.ok(archiveMax >= this.segNewest, "the archive includes the segment containing the final sentinel");
    this.segNewest = archiveMax;
    this.tsBefore = this.snapshot(this.ts);
  }

  snapshot(dir) {
    const out = [];
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
        const p = join(d, e.name);
        if (e.isDirectory()) { out.push(`D ${p}`); walk(p); }
        else out.push(`F ${p} ${statSync(p).mtimeMs} ${createHash("sha256").update(readFileSync(p)).digest("hex")}`);
      }
    };
    walk(dir);
    return out.join("\n");
  }

  // Remove B's segment from the repository archive (posix repo:
  // archive/<stanza>/<archive-id>/<16-hex prefix>/<segment>-<checksum>[.gz]).
  removeArchivedSegment(seg) {
    const archiveDir = join(this.repo, "archive", "aivo");
    const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
    const hits = walk(archiveDir).filter((f) => f.split("/").at(-1).startsWith(`${seg}-`));
    assert.equal(hits.length, 1, `exactly one archived copy of ${seg}: ${hits.join(", ")}`);
    rmSync(hits[0]);
    return hits[0];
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
    // Tablespaces were mapped INTO the drill directory: the source's
    // tablespace directory is byte-for-byte and mtime unchanged.
    assert.equal(this.snapshot(this.ts), this.tsBefore, `${label}: the drill wrote into the SOURCE tablespace directory ${this.ts}`);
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

test("C08: the CronJob's pgbackrest path (RESTORE_SOURCE=pgbackrest) restores for real — latest (default) and PITR pass, a repository WAL gap fails, repository + tablespace never written", { skip: !REQUIRED && skipReason ? skipReason : false, timeout: 900_000 }, () => {
  if (skipReason) assert.fail(`AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 but the real pgBackRest restore drill cannot run here: ${skipReason}`);
  const lab = new Lab();
  try {
    lab.setup();
    const { a, a2, b, c } = lab.ids;

    // ── latest = the production CronJob default (no RECOVERY_TARGET_TIME) ──
    let r = lab.drill({ RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2};tenants:id:${b};tenants:id:${c}` });
    lab.assertClean("latest");
    assert.equal(r.status, 0, `latest pgbackrest drill must PASS (the CronJob default path):\n${r.stderr}`);
    assert.match(r.stderr, /RESTORE VERIFICATION PASSED/);
    let rec = r.receipt;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.restoreSource, "pgbackrest");
    assert.equal(rec.backup.label, lab.fullLabel, "the selected pgbackrest set is recorded");
    assert.equal(rec.backup.type, "full");
    assert.match(rec.backup.lsnStart, /^[0-9A-F]+\/[0-9A-F]+$/);
    assert.match(rec.backup.lsnStop, /^[0-9A-F]+\/[0-9A-F]+$/);
    // pgBackRest writes `LABEL: pgBackRest backup started at <ts>` (not the set name).
    assert.match(rec.backup.backupLabelFile.label, /^pgBackRest backup started at /);
    assert.match(rec.backup.backupLabelFile.startWal, /^[0-9A-F]+\/[0-9A-F]+$/);
    assert.match(rec.recovered.lsn, /^[0-9A-F]+\/[0-9A-F]+$/);
    assert.equal(rec.recovered.inRecovery, false);
    // RPO bound evidence from `pgbackrest info` + the recovered instance
    assert.equal(rec.backup.walArchiveMax, lab.segNewest);
    assert.match(rec.backup.walArchiveMin, /^[0-9A-F]{24}$/);
    assert.ok(rec.recovered.lastReplayedWalSegment.slice(8) >= lab.segNewest.slice(8), rec.recovered.lastReplayedWalSegment);
    assert.equal(rec.recovered.archiveEndReached, true);
    assert.equal(rec.recovered.backupStopLsnReached, true);
    assert.equal(rec.checks.requiredTables.find((t) => t.table === "tenants").rows, 5, "A, A2, B and C all replayed from the archive");
    assert.equal(rec.checks.requiredTables.find((t) => t.table === "audit_events").rows, 5, "the tablespace relation was restored (mapped into the drill dir) and is readable");
    assert.deepEqual(rec.checks.sentinels.map((s) => s.found), [true, true, true, true]);

    // ── PITR at the mid timestamp: A + A2 present, B + C absent ────────────
    r = lab.drill({
      RECOVERY_TARGET_TIME: lab.tmid,
      RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2}`,
      RESTORE_SENTINEL_ABSENT: `tenants:id:${b};tenants:id:${c}`,
    });
    lab.assertClean("pitr");
    assert.equal(r.status, 0, `PITR pgbackrest drill failed (target ${lab.tmid}):\n${r.stderr}`);
    rec = r.receipt;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.requestedTarget.type, "time");
    assert.equal(rec.backup.label, lab.fullLabel, "the newest set preceding the target was selected");
    assert.equal(rec.recovered.targetReached, true);
    assert.equal(rec.recovered.backupStopLsnReached, true);
    assert.equal(rec.recovered.archiveEndReached, null, "the archive-end bound applies to latest drills only");
    assert.equal(rec.checks.requiredTables.find((t) => t.table === "tenants").rows, 3, "B and C were NOT replayed");
    assert.deepEqual(rec.checks.sentinelsAbsent.map((s) => [s.value, s.found]), [[b, false], [c, false]]);

    // ── a host recovery-option can never replace pgBackRest's restore_command ──
    // pgBackRest honours `recovery-option=<name>=<value>` from a host
    // pgbackrest.conf ([global:restore]) or PGBACKREST_RECOVERY_OPTION; a
    // `restore_command` set there would replace pgBackRest's own archive-get
    // command inside the drill. The drill passes --reset-recovery-option, so
    // with restore_command=/bin/false forced from BOTH places the drill must
    // still replay A2, B and C from the archive (archive-get kept) — without
    // the reset, recovery could fetch no WAL past the backup end and the
    // drill would fail the archive-end bound.
    for (const [label, env, conf] of [
      ["env recovery-option", { PGBACKREST_RECOVERY_OPTION: "restore_command=/bin/false" }, null],
      ["config-file recovery-option", {}, "[global]\nrepo1-retention-full=2\n[global:restore]\nrecovery-option=restore_command=/bin/false\n"],
    ]) {
      if (conf) {
        writeFileSync(lab.pgbConf, conf);
        if (runUser) chownSync(lab.pgbConf, uidOf(runUser), -1);
      }
      r = lab.drill({ RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2};tenants:id:${b};tenants:id:${c}`, ...env });
      lab.assertClean(label);
      assert.equal(r.status, 0, `${label}: the latest drill must still PASS with pgBackRest's own restore_command (--reset-recovery-option):\n${r.stderr}`);
      rec = r.receipt;
      assert.equal(rec.outcome, "passed", label);
      assert.equal(rec.recovered.archiveEndReached, true, `${label}: WAL past the backup end was fetched through pgBackRest's archive-get`);
      assert.equal(rec.checks.requiredTables.find((t) => t.table === "tenants").rows, 5, `${label}: A, A2, B and C all replayed from the archive`);
      assert.deepEqual(rec.checks.sentinels.map((s) => s.found), [true, true, true, true], label);
    }
    writeFileSync(lab.pgbConf, "[global]\nrepo1-retention-full=2\n");
    if (runUser) chownSync(lab.pgbConf, uidOf(runUser), -1);

    // ── WAL-archive gap in the REPOSITORY: silent truncation is refused ────
    // B's segment vanishes from the archive (the classic silent DR failure).
    // Recovery replays A2, archive-get fails for B's segment, Postgres
    // promotes — and only sentinels A/A2 are required, so a drill without
    // the RPO bound would PASS over the loss of B and C.
    const removed = lab.removeArchivedSegment(lab.segB);
    r = lab.drill({ RESTORE_SENTINEL: `tenants:id:${a};tenants:id:${a2}` });
    lab.assertClean("wal-gap");
    assert.equal(r.status, 1, `a repository WAL gap must FAIL the latest drill (removed ${removed}):\n${r.stderr}`);
    assert.match(r.stderr, new RegExp(`WAL-archive gap: recovery stopped in segment [0-9A-F]{8}${lab.segA2.slice(8)} but the archive holds segments up to ${lab.segNewest}`));
    rec = r.receipt;
    assert.equal(rec.outcome, "failed");
    assert.equal(rec.recovered.archiveEndReached, false);
    assert.equal(rec.recovered.backupStopLsnReached, true);
    assert.ok(!Number.isNaN(Date.parse(rec.recovered.lastReplayTimestamp)), "A2 WAS replayed — the NULL-replay check alone would not have caught this");
    assert.deepEqual(rec.checks.sentinels, [], "verification never ran on the truncated instance");

    // ── the source cluster and the repository are untouched ─────────────────
    assert.ok(existsSync(join(lab.src, "PG_VERSION")));
    assert.ok(!existsSync(join(lab.src, "recovery.signal")));
  } finally {
    lab.teardown();
  }
});
