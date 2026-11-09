// =============================================================================
// verify-restore-c08-verify3-probe.test.mjs  (C08 verification round 3 probe)
// -----------------------------------------------------------------------------
// Refutation attempt against infra/backup/verify-restore.sh's pgBackRest
// isolation claim ("the only links pgBackRest may create are the mapped
// tablespace links inside the drill directory"):
//
//   pgBackRest's `tablespace-map=<oid>=<path>` OVERRIDES `--tablespace-map-all`
//   for the named tablespace, and it is honoured from a host pgbackrest.conf
//   ([global:restore]) or from PGBACKREST_TABLESPACE_MAP in the environment.
//   Unlike link-map / link-all / delta (which the drill now resets on the
//   command line), tablespace-map is NOT reset — so pgBackRest CREATES the
//   mapped outside directory and writes the tablespace's restored relation
//   data into it BEFORE the post-restore symlink check refuses the drill, and
//   cleanup (correctly scoped to the drill dir) never removes it.
//
//   The invariant asserted here, whatever the script does with the option:
//   the mapped outside path is never created (or, when it already exists and
//   is empty, never written), the scratch root is clean, no postmaster is
//   left, the SOURCE tablespace directory is untouched, the repository gets
//   no timeline-2 WAL, and a drill that exits 0 is a real pass with the
//   tablespace relation readable (mapped INTO the drill directory).
//
// Real pgBackRest (posix repository) + real PostgreSQL (15 in CI), gated exactly like
// the other real suites: skips with a reason when a prerequisite is missing,
// FAILS under AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 (the CI release-gate).
//
// Run: node --test scripts/ci/__tests__/verify-restore-c08-verify3-probe.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, chownSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const IMAGE_DIGEST = `sha256:${"d3".repeat(32)}`;
const HMAC_KEY = "verify3-probe-signing-key";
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
      this.base = mkdtempSync("/var/lib/aivo-restore-drill/v3");
      chmodSync(this.base, 0o755);
      chownSync(this.base, uidOf("postgres"), Number(spawnSync("id", ["-g", "postgres"], { encoding: "utf8" }).stdout.trim()));
    } else {
      this.base = mkdtempSync(join(tmpdir(), "aivo-v3-"));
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
    this.port = 60000 + Math.floor(Math.random() * 4000);
    this.drillPort = String(this.port + 1);
    this.ids = { t1: randomUUID(), a: randomUUID(), a2: randomUUID(), l1: randomUUID() };
  }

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

  writeConf(body) {
    writeFileSync(this.pgbConf, body);
    if (runUser) chownSync(this.pgbConf, uidOf(runUser), -1);
  }

  setup() {
    for (const d of [this.sock, this.repo, this.pgbLog, this.pgbLock, this.pgbSpool, this.ts]) mkdirSync(d, { mode: 0o700 });
    this.writeConf("[global]\nrepo1-retention-full=2\n");
    if (runUser) {
      const uid = uidOf(runUser);
      for (const p of [this.sock, this.repo, this.pgbLog, this.pgbLock, this.pgbSpool, this.ts]) chownSync(p, uid, -1);
    }
    const { t1, a, a2, l1 } = this.ids;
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
# the tablespace OUTSIDE PGDATA whose restore destination a tablespace-map entry steers
P -d aivo -c "CREATE TABLESPACE drill_ts LOCATION '${this.ts}'" >/dev/null
P -d aivo -c "ALTER TABLE audit_events SET TABLESPACE drill_ts" >/dev/null
P -d aivo -c "INSERT INTO tenants VALUES ('${t1}','Tenant One'), ('${a}','Sentinel A')" >/dev/null
P -d aivo -c "INSERT INTO learners VALUES ('${l1}','${t1}')" >/dev/null
P -d aivo -c "INSERT INTO iep_profiles(learner_id) VALUES ('${l1}')" >/dev/null
P -d aivo -c "INSERT INTO audit_events(tenant_id, seq) SELECT '${t1}', g FROM generate_series(1,5) g" >/dev/null
P -d aivo -c "SELECT oid FROM pg_tablespace WHERE spcname='drill_ts'" > ${shq(join(this.base, "ts-oid.txt"))}
pgbackrest --type=full --start-fast backup
# a committed transaction AFTER the backup so a latest drill has replay evidence
P -d aivo -c "INSERT INTO tenants VALUES ('${a2}','Sentinel A2 (after backup)')" >/dev/null
switched="$(P -d aivo -c "SELECT pg_walfile_name(pg_switch_wal())")"
for i in $(seq 1 120); do
  last="$(P -d postgres -c "SELECT coalesce(last_archived_wal,'') FROM pg_stat_archiver")"
  if [ -n "$last" ] && [ ! "$last" \\< "$switched" ]; then break; fi
  sleep 0.5
done
pg_ctl -D ${shq(this.src)} -m fast -w -t 120 stop >/dev/null
echo "SOURCE READY; archived through $switched"
`,
      // The disposable source cluster's superuser is always `postgres` (initdb -U); pgbackrest
      // would otherwise connect as the OS user (root→su postgres here, `runner` on a CI
      // runner), and a runner-named role does not exist in that cluster.
      this.pgbEnv({ PGBACKREST_PG1_PATH: this.src, PGBACKREST_PG1_SOCKET_PATH: this.sock, PGBACKREST_PG1_PORT: String(this.port), PGBACKREST_PG1_USER: "postgres" })
    );
    assert.equal(r.status, 0, `source cluster + pgbackrest backup setup failed:\n${r.stdout}\n${r.stderr}`);
    this.tsOid = readFileSync(join(this.base, "ts-oid.txt"), "utf8").trim();
    assert.match(this.tsOid, /^\d+$/, "tablespace oid");
    this.tsBefore = this.snapshot(this.ts);
  }

  snapshot(dir) {
    if (!existsSync(dir)) return "<absent>";
    const out = [];
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
        const p = join(d, e.name);
        if (e.isDirectory()) {
          out.push(`D ${p}`);
          walk(p);
        } else out.push(`F ${p} ${statSync(p).mtimeMs} ${createHash("sha256").update(readFileSync(p)).digest("hex")}`);
      }
    };
    walk(dir);
    return out.join("\n") || "<empty>";
  }

  drill(env = {}) {
    // Mirrors the CronJob: pgbackrest configured by env only, NO pg1-path, no
    // source connection variable; the script derives everything else.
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
      RESTORE_SENTINEL: `tenants:id:${this.ids.a};tenants:id:${this.ids.a2}`,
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
    const archiveDir = join(this.repo, "archive", "aivo");
    const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
    const tl2 = walk(archiveDir).filter((f) => /\/00000002[0-9A-F]{16}|\/00000002\.history/.test(f));
    assert.deepEqual(tl2, [], `${label}: the drill pushed timeline-2 WAL/history into the repository`);
    assert.equal(this.snapshot(this.ts), this.tsBefore, `${label}: the drill wrote into the SOURCE tablespace directory ${this.ts}`);
  }

  // The invariant: a drill never writes outside its own drill directory. A
  // drill that exits 0 must be a REAL pass with the tablespace relation
  // readable (mapped INTO the drill dir); a refused drill leaves a failed
  // receipt. Either way the mapped outside path is untouched.
  assertIsolated(label, r, outside, outsideBefore) {
    this.assertClean(label);
    assert.equal(
      this.snapshot(outside),
      outsideBefore,
      `${label}: pgBackRest wrote the tablespace's restored data OUTSIDE the drill directory into the tablespace-map target ${outside} (the drill must reset/override tablespace-map like link-map; cleanup never removes what was written there)`
    );
    if (r.status === 0) {
      assert.equal(r.receipt?.outcome, "passed", `${label}: exit 0 without a passed receipt`);
      assert.match(r.stderr, /RESTORE VERIFICATION PASSED/);
      assert.equal(r.receipt.checks.requiredTables.find((t) => t.table === "audit_events")?.rows, 5, `${label}: the tablespace relation was restored inside the drill and is readable`);
      assert.equal(r.receipt.recovered.archiveEndReached, true);
    } else {
      assert.equal(r.receipt?.outcome, "failed", `${label}: a refused drill must record a failed receipt`);
    }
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

test("C08 verify-3 probe: pgBackRest tablespace-map from the host config file or env can never make the drill write a tablespace outside its drill directory", { skip: !REQUIRED && skipReason ? skipReason : false, timeout: 900_000 }, () => {
  if (skipReason) assert.fail(`AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 but the real pgBackRest restore drill cannot run here: ${skipReason}`);
  const lab = new Lab();
  try {
    lab.setup();
    const oid = lab.tsOid;

    // ── control: no override — the CronJob default path passes ─────────────
    let r = lab.drill();
    lab.assertClean("control");
    assert.equal(r.status, 0, `control latest drill must PASS:\n${r.stderr}`);
    assert.equal(r.receipt.checks.requiredTables.find((t) => t.table === "audit_events").rows, 5);

    // ── 1. tablespace-map in the config file the drill reads ([global:restore]) ──
    const outsideConf = join(lab.base, "outside-conf");
    lab.writeConf(`[global]\nrepo1-retention-full=2\n[global:restore]\ntablespace-map=${oid}=${outsideConf}\n`);
    r = lab.drill();
    lab.assertIsolated("config-file tablespace-map (absent target)", r, outsideConf, "<absent>");
    lab.writeConf("[global]\nrepo1-retention-full=2\n");

    // ── 2. tablespace-map from the environment (PGBACKREST_TABLESPACE_MAP), absent target ──
    const outsideEnv = join(lab.base, "outside-env");
    r = lab.drill({ PGBACKREST_TABLESPACE_MAP: `${oid}=${outsideEnv}` });
    lab.assertIsolated("env tablespace-map (absent target)", r, outsideEnv, "<absent>");

    // ── 3. env tablespace-map to an EXISTING, EMPTY outside directory ──────
    // (pgBackRest's own "destination not empty" rule cannot help here)
    const outsideEmpty = join(lab.base, "outside-empty");
    mkdirSync(outsideEmpty, { mode: 0o700 });
    if (runUser) chownSync(outsideEmpty, uidOf(runUser), -1);
    const emptyBefore = lab.snapshot(outsideEmpty);
    assert.equal(emptyBefore, "<empty>");
    r = lab.drill({ PGBACKREST_TABLESPACE_MAP: `${oid}=${outsideEmpty}` });
    lab.assertIsolated("env tablespace-map (existing empty target)", r, outsideEmpty, emptyBefore);

    // ── the source cluster and the repository are untouched ─────────────────
    assert.ok(existsSync(join(lab.src, "PG_VERSION")));
    assert.ok(!existsSync(join(lab.src, "recovery.signal")));
  } finally {
    lab.teardown();
  }
});
