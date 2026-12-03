// =============================================================================
// verify-restore-c08-verify2-probe.test.mjs  (C08 verification round 2 probes)
// -----------------------------------------------------------------------------
// Refutation attempts against infra/backup/verify-restore.sh and the promotion
// gate (scripts/ci/verify-restore-receipt.mjs) that the shipped suites do not
// make:
//
//   1. fake harness — an INTERRUPTED drill (SIGTERM while the recovery instance
//      is still replaying: a Ctrl-C'd manual drill, or Kubernetes killing the
//      Job at activeDeadlineSeconds) must still stop ONLY the postmaster this
//      invocation launched and remove ONLY its own drill directory; a sibling
//      drill directory and a keep-file in the scratch root survive.
//   2. real pgBackRest (gated like the other real suites) — an operator's
//      pgbackrest.conf / env carrying `link-all=y` + `delta=y` (both common on
//      a DB host) must never let the drill restore THROUGH a symlink into the
//      backup's own WAL directory (initdb --waldir → pg_wal is a link). Today
//      pgBackRest itself aborts ("unable to restore to path … because it
//      contains files"); the invariant asserted here is the one that matters
//      whatever the script does with the option: the link target is
//      byte/mtime-unchanged, nothing is left running, the scratch root is
//      clean, and the repository gets no timeline-2 WAL.
//   3. gate — an all-zero "live" CronJob digest never becomes an accepted
//      identity, and a PITR receipt whose target time is null cannot be
//      bounded and is refused.
//
// Run: node --test scripts/ci/__tests__/verify-restore-c08-verify2-probe.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { chmodSync, chownSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyRestoreReceipt } from "../verify-restore-receipt.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const GOOD_DIGEST = `sha256:${"a1".repeat(32)}`;
const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;
const IS_ROOT = typeof process.getuid === "function" && process.getuid() === 0;
const REQUIRED = process.env.AIVO_REQUIRE_RESTORE_DRILL_TESTS === "1";

// ── probe 1: interrupted drill ───────────────────────────────────────────────

const FAKE_PGBACKREST = `#!/usr/bin/env bash
set -u
printf 'pgbackrest %s\\n' "$*" >> "$FAKE_LOG"
verb="\${@: -1}"
for a in "$@"; do case "$a" in info) verb=info;; esac; done
if [ "$verb" = "info" ]; then
  echo '[{"name":"aivo","archive":[{"database":{"id":1,"repo-key":1},"id":"16-1","max":"000000010000000000000003","min":"000000010000000000000001"}],"backup":[{"label":"20260921-010000F","type":"full","database":{"id":1,"repo-key":1},"timestamp":{"start":1789000000,"stop":1789000100},"lsn":{"start":"0/2000028","stop":"0/2000100"}}]}]'
  exit 0
fi
if [ "$verb" = "restore" ]; then
  pgdata=""
  for a in "$@"; do case "$a" in --pg1-path=*) pgdata="\${a#--pg1-path=}";; esac; done
  mkdir -p "$pgdata/global" "$pgdata/base" "$pgdata/pg_wal"
  echo 16 > "$pgdata/PG_VERSION"
  printf 'START WAL LOCATION: 0/2000028 (file 000000010000000000000002)\\nLABEL: pgBackRest backup started at 2026-09-21 01:00:00\\n' > "$pgdata/backup_label"
  exit 0
fi
exit 3
`;

const FAKE_PG_CTL = `#!/usr/bin/env bash
set -u
printf 'pg_ctl %s\\n' "$*" >> "$FAKE_LOG"
pgdata=""; verb=""
while [ $# -gt 0 ]; do
  case "$1" in -D) pgdata="$2"; shift 2;; start|stop) verb="$1"; shift;; *) shift;; esac
done
case "$verb" in
  start)
    sleep 300 & pid=$!; disown "$pid" 2>/dev/null || true
    printf '%s\\n%s\\n' "$pid" "$pgdata" > "$pgdata/postmaster.pid"
    printf '%s\\n' "$pid" >> "$FAKE_LOG.pids"
    exit 0;;
  stop)
    if [ -f "$pgdata/postmaster.pid" ]; then pid="$(head -n1 "$pgdata/postmaster.pid")"; kill "$pid" 2>/dev/null || true; rm -f "$pgdata/postmaster.pid"; fi
    exit 0;;
esac
exit 0
`;

// The recovery instance NEVER finishes replaying: pg_is_in_recovery() stays true.
const FAKE_PSQL_STUCK = `#!/usr/bin/env bash
set -u
printf 'psql %s\\n' "$*" >> "$FAKE_LOG"
sql=""
while [ $# -gt 0 ]; do case "$1" in -c) sql="$2"; shift 2;; *) shift;; esac; done
[ -z "$sql" ] && sql="$(cat)"
case "$sql" in
  *pg_is_in_recovery*) echo t;;
  *) echo 1;;
esac
`;

const FAKE_RM = `#!/usr/bin/env bash
printf 'rm %s\\n' "$*" >> "$FAKE_LOG"
exec /bin/rm "$@"
`;

function makeFakes(base) {
  const bin = join(base, "fakebin");
  mkdirSync(bin, { recursive: true });
  for (const [name, body] of [
    ["pgbackrest", FAKE_PGBACKREST],
    ["pg_ctl", FAKE_PG_CTL],
    ["psql", FAKE_PSQL_STUCK],
    ["rm", FAKE_RM],
    ["pg_controldata", "#!/usr/bin/env bash\necho 'max_connections setting:              100'\n"],
  ]) {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  }
  return bin;
}

function fakeEnv(base, extra = {}) {
  const bin = join(base, "fakebin");
  const log = join(base, "fake.log");
  if (!existsSync(log)) writeFileSync(log, "");
  return {
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(DATABASE_URL|PG[A-Z]*|STAGING_DB_[A-Z_]*|RECOVERY_[A-Z_]*|RESTORE_[A-Z_]*|KUBERNETES_[A-Z_]*)$/.test(k))),
    PATH: `${bin}:${process.env.PATH}`,
    PG_BIN: bin,
    FAKE_LOG: log,
    RECOVERY_IMAGE_DIGEST: GOOD_DIGEST,
    RECOVERY_IMAGE_REPOSITORY: "ghcr.io/artpromedia/aivo-pgbackrest",
    RESTORE_SENTINEL: "tenants:id:11111111-1111-4111-8111-111111111111",
    RESTORE_RECEIPT_DIR: join(base, "receipts"),
    RESTORE_SCRATCH_ROOT: join(base, "scratch"),
    RECOVERY_REPLAY_TIMEOUT: "600",
    ...extra,
  };
}

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    const stat = existsSync(`/proc/${pid}/stat`) ? readFileSync(`/proc/${pid}/stat`, "utf8") : "";
    return !/\) Z /.test(stat);
  } catch {
    return false;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("C08 verify-2 probe: a drill interrupted by SIGTERM while recovery is still replaying stops ONLY its own postmaster and removes ONLY its own drill dir", async () => {
  const base = mkdtempSync(join(tmpdir(), "restore-drill-v2probe-"));
  makeFakes(base);
  const root = join(base, "scratch");
  mkdirSync(root, { mode: 0o700 });
  mkdirSync(join(root, "drill-older-run"), { mode: 0o700 });
  writeFileSync(join(root, "drill-older-run", ".aivo-restore-drill-owner"), "someothertoken\n");
  writeFileSync(join(root, "drill-older-run", "evidence.txt"), "older drill\n");
  writeFileSync(join(root, "keep.txt"), "keep\n");
  // a decoy "postmaster" that is NOT the drill's: it must survive the interrupted cleanup
  const decoy = spawn("sleep", ["300"], { stdio: "ignore" });
  writeFileSync(join(root, "drill-older-run", "postmaster.pid"), `${decoy.pid}\n${join(root, "drill-older-run")}\n`);
  let child;
  try {
    child = spawn("bash", [SCRIPT], { env: fakeEnv(base), stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (d) => (stderr += d));
    const exited = new Promise((res) => child.on("exit", (code, signal) => res({ code, signal })));
    // wait until the recovery instance was launched; the fake pg_ctl logs "start" BEFORE it writes .pids.
    // Its `printf ... >> .pids` creates the file and writes the PID in two steps, so wait for the whole
    // line: an empty file read in between gave PID 0, which process.kill(0, 0) always reports alive, and the
    // "stopped by the cleanup" assertion below then failed (seen once in a full run of the script tests).
    const logFile = join(base, "fake.log");
    const pidsFile = `${logFile}.pids`;
    let launched = false;
    for (let i = 0; i < 300 && !launched; i += 1) {
      await sleep(100);
      launched =
        /^pg_ctl .* start$/m.test(readFileSync(logFile, "utf8")) && existsSync(pidsFile) && /^\d+\n/.test(readFileSync(pidsFile, "utf8"));
    }
    assert.ok(launched, `the fake postmaster was never started:\n${stderr}`);
    const pids = readFileSync(pidsFile, "utf8").trim().split("\n").map(Number);
    assert.equal(pids.length, 1);
    assert.ok(Number.isInteger(pids[0]) && pids[0] > 0, `the fake postmaster's PID was read whole (got ${pids[0]})`);
    assert.ok(pidAlive(pids[0]), "the launched fake postmaster is running");
    await sleep(500); // the script is now inside its replay-wait loop
    child.kill("SIGTERM");
    const { code, signal } = await Promise.race([exited, sleep(30_000).then(() => ({ code: null, signal: "TIMEOUT" }))]);
    assert.notEqual(signal, "TIMEOUT", "the interrupted drill did not exit within 30s");
    assert.ok(code !== 0, `an interrupted drill never reports success (code=${code} signal=${signal})`);
    // give a slow subreaper a moment to reap
    for (let i = 0; i < 50 && pidAlive(pids[0]); i += 1) await sleep(100);
    assert.equal(pidAlive(pids[0]), false, "the launched postmaster PID was stopped by the interrupted drill's cleanup");
    assert.ok(pidAlive(decoy.pid), "the decoy postmaster of a sibling drill dir was NOT touched");
    const log = readFileSync(logFile, "utf8");
    const stops = log.split("\n").filter((l) => /^pg_ctl .* stop$/.test(l));
    const starts = log.split("\n").filter((l) => /^pg_ctl .* start$/.test(l));
    assert.equal(starts.length, 1);
    assert.equal(stops.length, 1, `exactly one pg_ctl stop:\n${log}`);
    const pgdata = starts[0].match(/-D (\S+)/)[1];
    assert.ok(pgdata.startsWith(`${root}/drill-`), pgdata);
    assert.match(stops[0], new RegExp(`-D ${pgdata.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} -m immediate`));
    // every rm the drill (or its pg_ctl stop) issued targets a path INSIDE its own drill dir …
    const drillDir = pgdata.replace(/\/pgdata$/, "");
    const rms = log.split("\n").filter((l) => l.startsWith("rm "));
    assert.ok(rms.length >= 1, `at least one rm call:\n${log}`);
    for (const l of rms) {
      const target = l.split(" ").at(-1);
      assert.ok(target === drillDir || target.startsWith(`${drillDir}/`), `rm outside the drill dir: ${l}`);
    }
    // … and exactly one recursive removal: the drill dir itself
    const recursive = rms.filter((l) => /^rm -rf /.test(l));
    assert.equal(recursive.length, 1, `exactly one rm -rf:\n${log}`);
    assert.match(recursive[0], new RegExp(`^rm -rf -- ${root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/drill-\\d{8}T\\d{6}Z-\\d+-[0-9a-f]{8}$`));
    assert.deepEqual(readdirSync(root).sort(), ["drill-older-run", "keep.txt"], "only the sibling drill dir and keep.txt remain");
    assert.equal(readFileSync(join(root, "drill-older-run", "evidence.txt"), "utf8"), "older drill\n");
    assert.ok(existsSync(join(root, "drill-older-run", "postmaster.pid")), "the sibling's pid file is untouched");
  } finally {
    try {
      if (child && child.exitCode === null) child.kill("SIGKILL");
    } catch {
      /* gone */
    }
    try {
      decoy.kill("SIGKILL");
    } catch {
      /* gone */
    }
    const f = `${join(base, "fake.log")}.pids`;
    if (existsSync(f)) {
      for (const line of readFileSync(f, "utf8").split("\n")) {
        const pid = Number(line);
        if (pid > 0) {
          try {
            process.kill(pid, "SIGKILL");
          } catch {
            /* already gone */
          }
        }
      }
    }
    // A killed drill can still be writing for a moment; ENOTEMPTY here must not mask the real failure.
    rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});

// ── probe 2: real pgBackRest with link-all / delta from config or env ────────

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
      this.base = mkdtempSync("/var/lib/aivo-restore-drill/v");
      chmodSync(this.base, 0o755);
      chownSync(this.base, uidOf("postgres"), Number(spawnSync("id", ["-g", "postgres"], { encoding: "utf8" }).stdout.trim()));
    } else {
      this.base = mkdtempSync(join(tmpdir(), "aivo-pgb-v2-"));
    }
    this.n = 0;
    this.src = join(this.base, "source");
    this.waldir = join(this.base, "source-waldir");
    this.sock = join(this.base, "src-sock");
    this.repo = join(this.base, "repo");
    this.pgbConf = join(this.base, "pgbackrest.conf");
    this.scratch = join(this.base, "scratch");
    this.receipts = join(this.base, "receipts");
    this.port = 60000 + Math.floor(Math.random() * 4000);
    this.drillPort = String(this.port + 1);
    this.ids = { t1: randomUUID(), a: randomUUID(), b: randomUUID(), l1: randomUUID() };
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
    for (const d of [this.sock, this.repo, join(this.base, "pgb-log"), join(this.base, "pgb-lock"), join(this.base, "pgb-spool")]) mkdirSync(d, { mode: 0o700 });
    // an operator's DB-host config: link-all + delta are both common there
    writeFileSync(
      this.pgbConf,
      // pg1-user: the disposable cluster's superuser is `postgres` (initdb -U); without it
      // pgbackrest connects as the OS user (`runner` on a CI runner) and finds no such role.
      `[global]\nrepo1-type=posix\nrepo1-path=${this.repo}\nlog-path=${join(this.base, "pgb-log")}\nlock-path=${join(this.base, "pgb-lock")}\nspool-path=${join(this.base, "pgb-spool")}\nlog-level-console=warn\nlog-level-file=off\nrepo1-retention-full=2\nlink-all=y\ndelta=y\n\n[aivo]\npg1-path=${this.src}\npg1-socket-path=${this.sock}\npg1-port=${this.port}\npg1-user=postgres\n`
    );
    if (runUser) {
      const uid = uidOf(runUser);
      for (const p of [this.sock, this.repo, join(this.base, "pgb-log"), join(this.base, "pgb-lock"), join(this.base, "pgb-spool"), this.pgbConf]) chownSync(p, uid, -1);
    }
    const { t1, a, b, l1 } = this.ids;
    const r = this.sh(
      `
initdb -D ${shq(this.src)} --waldir=${shq(this.waldir)} -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
[ -L ${shq(join(this.src, "pg_wal"))} ] || { echo "initdb --waldir did not make pg_wal a symlink"; exit 1; }
cat >> ${shq(this.src)}/postgresql.conf <<EOF
port = ${this.port}
unix_socket_directories = '${this.sock}'
listen_addresses = ''
wal_level = replica
archive_mode = on
archive_command = 'pgbackrest --stanza=aivo archive-push %p'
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
P -d aivo -c "INSERT INTO tenants VALUES ('${t1}','Tenant One'), ('${a}','Sentinel A')" >/dev/null
P -d aivo -c "INSERT INTO learners VALUES ('${l1}','${t1}')" >/dev/null
P -d aivo -c "INSERT INTO iep_profiles(learner_id) VALUES ('${l1}')" >/dev/null
P -d aivo -c "INSERT INTO audit_events(tenant_id, seq) SELECT '${t1}', g FROM generate_series(1,5) g" >/dev/null
pgbackrest --type=full --start-fast backup
P -d aivo -c "INSERT INTO tenants VALUES ('${b}','Sentinel B (after backup)')" >/dev/null
switched="$(P -d aivo -c "SELECT pg_walfile_name(pg_switch_wal())")"
for i in $(seq 1 120); do
  last="$(P -d postgres -c "SELECT coalesce(last_archived_wal,'') FROM pg_stat_archiver")"
  if [ -n "$last" ] && [ ! "$last" \\< "$switched" ]; then break; fi
  sleep 0.5
done
pg_ctl -D ${shq(this.src)} -m fast -w -t 120 stop >/dev/null
echo "SOURCE READY"
`,
      { PGBACKREST_CONFIG: this.pgbConf, PGBACKREST_STANZA: "aivo" }
    );
    assert.equal(r.status, 0, `source cluster + pgbackrest backup setup failed:\n${r.stdout}\n${r.stderr}`);
    assert.ok(readdirSync(this.waldir).some((f) => /^[0-9A-F]{24}$/.test(f)), "the source's own WAL directory holds segments");
    this.waldirBefore = this.tree(this.waldir);
  }

  tree(dir) {
    const out = [];
    const walk = (d) => {
      for (const e of readdirSync(d, { withFileTypes: true }).sort((x, y) => x.name.localeCompare(y.name))) {
        const p = join(d, e.name);
        const st = lstatSync(p);
        out.push(`${e.isDirectory() ? "D" : e.isSymbolicLink() ? "L" : "F"} ${p} ${st.mtimeMs} ${st.size}`);
        if (e.isDirectory()) walk(p);
      }
    };
    walk(dir);
    return out.join("\n");
  }

  drill(env = {}) {
    const r = this.sh(`exec bash ${shq(SCRIPT)}`, {
      PG_BIN,
      PGBACKREST_CONFIG: this.pgbConf,
      PGBACKREST_STANZA: "aivo",
      RESTORE_SOURCE: "pgbackrest",
      RESTORE_SCRATCH_ROOT: this.scratch,
      RESTORE_RECEIPT_DIR: this.receipts,
      RESTORE_SOURCE_PATHS: `${this.src}:${this.waldir}:${this.repo}`,
      RECOVERY_DB: "aivo",
      RECOVERY_PORT: this.drillPort,
      RECOVERY_START_TIMEOUT: "120",
      RECOVERY_REPLAY_TIMEOUT: "120",
      RECOVERY_IMAGE_DIGEST: `sha256:${"c8".repeat(32)}`,
      RECOVERY_IMAGE_REPOSITORY: "ghcr.io/artpromedia/aivo-pgbackrest",
      RESTORE_SENTINEL: `tenants:id:${this.ids.a};tenants:id:${this.ids.b}`,
      ...env,
    });
    const receiptPath = join(this.receipts, "latest.json");
    const receipt = existsSync(receiptPath) ? JSON.parse(readFileSync(receiptPath, "utf8")) : null;
    return { ...r, receipt };
  }

  assertIsolated(label, r) {
    assert.ok(r.status === 0 || r.status === 1, `${label}: drill exit ${r.status}\n${r.stderr}`);
    assert.equal(this.tree(this.waldir), this.waldirBefore, `${label}: the drill wrote into the backup's own WAL directory through the restored pg_wal link`);
    assert.ok(lstatSync(join(this.src, "pg_wal")).isSymbolicLink(), `${label}: the source's pg_wal link was replaced`);
    const left = existsSync(this.scratch) ? readdirSync(this.scratch).filter((e) => e.startsWith("drill-")) : [];
    assert.deepEqual(left, [], `${label}: drill directory left behind`);
    const ps = spawnSync("ps", ["-eo", "args"], { encoding: "utf8" }).stdout ?? "";
    assert.deepEqual(ps.split("\n").filter((l) => l.includes(`${this.scratch}/drill-`) && /postgres|postmaster/.test(l)), [], `${label}: recovery postmaster left running`);
    const archiveDir = join(this.repo, "archive", "aivo");
    const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
    assert.deepEqual(walk(archiveDir).filter((f) => /\/00000002[0-9A-F]{16}|\/00000002\.history/.test(f)), [], `${label}: timeline-2 WAL/history reached the repository`);
    if (r.status === 0) {
      // if the script ever restores the link as a plain directory, the pass must be a real one
      assert.equal(r.receipt?.outcome, "passed");
      assert.equal(r.receipt?.recovered?.archiveEndReached, true);
    } else {
      assert.equal(r.receipt?.outcome, "failed", `${label}: a refused drill records a failed receipt`);
      assert.match(r.stderr, /FAIL: /);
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

test("C08 verify-2 probe: pgBackRest link-all/delta from the host config file or env can never make the drill write into the backup's own WAL directory", { skip: !REQUIRED && skipReason ? skipReason : false, timeout: 900_000 }, () => {
  if (skipReason) assert.fail(`AIVO_REQUIRE_RESTORE_DRILL_TESTS=1 but the real pgBackRest probe cannot run here: ${skipReason}`);
  const lab = new Lab();
  try {
    lab.setup();
    // 1) link-all=y + delta=y from the config file the drill reads
    lab.assertIsolated("config-file link-all+delta", lab.drill());
    // 2) the same options injected through the environment (a manual Job env override)
    lab.assertIsolated("env link-all+delta", lab.drill({ PGBACKREST_LINK_ALL: "y", PGBACKREST_DELTA: "y" }));
    // 3) link-map pointing pg_wal straight at the source's WAL directory
    lab.assertIsolated("env link-map", lab.drill({ PGBACKREST_LINK_MAP: `pg_wal=${lab.waldir}`, PGBACKREST_DELTA: "y" }));
  } finally {
    lab.teardown();
  }
});

// ── probe 3: gate edge cases ─────────────────────────────────────────────────

const KEY = "verify2-gate-key";
const DR_DIGEST = `sha256:${"d".repeat(64)}`;

function receipt(over = {}) {
  const base = {
    schemaVersion: 1,
    kind: "aivo-restore-drill-receipt",
    drillId: "20260921T040000Z-42-abcdef012345",
    outcome: "passed",
    detail: "ok",
    stanza: "aivo",
    recoveryDb: "aivo",
    restoreSource: "pgbackrest",
    requestedTarget: { type: "latest", time: null },
    backup: { label: "20260921-010000F", type: "full", timestampStart: "2026-09-21T01:00:00Z", timestampStop: "2026-09-21T01:04:00Z", lsnStart: "5/1A000028", lsnStop: "5/1A0F0000", manifestSha256: null, walArchiveMin: "000000010000000500000001", walArchiveMax: "00000001000000050000001B", backupLabelFile: {} },
    recovered: { lsn: "5/1B2C3D40", lastReplayTimestamp: new Date(Date.now() - 3 * 3_600_000).toISOString(), timelineId: "2", lastReplayedWalSegment: "00000002000000050000001B", backupStopLsnReached: true, archiveEndReached: true, promotedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(), inRecovery: false, targetReached: null, secondsBeforeTarget: null },
    measured: { drillStartedAt: "2026-09-21T04:00:00Z", restoreSeconds: 240.5, bootSeconds: 120.2, verifySeconds: 9.7, rtoSeconds: 360.7, totalSeconds: 371.1, recoveryLagSeconds: 3600, maxRecoveryLagSeconds: 93600 },
    checks: { migrationJournal: true, requiredTables: [{ table: "tenants", rows: 812 }, { table: "learners", rows: 30412 }, { table: "iep_profiles", rows: 2104 }, { table: "audit_events", rows: 9812311 }], sentinels: [{ table: "tenants", column: "id", value: "x", rows: 1, found: true }], sentinelsAbsent: [], orphanLearners: 0, auditChainGaps: 0 },
    image: { digest: DR_DIGEST, repository: "ghcr.io/artpromedia/aivo-pgbackrest" },
    scriptSha256: "9".repeat(64),
    releaseCommit: "ab".repeat(20),
    credentials: { sourceConnectionCredentialsPresent: false, repositoryAccess: "read-only" },
    host: "x",
    scratchRoot: "/var/lib/aivo-restore/scratch",
    drillDir: "/var/lib/aivo-restore/scratch/drill-x",
    generatedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  };
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = v && typeof v === "object" && !Array.isArray(v) && base[k] && typeof base[k] === "object" ? { ...base[k], ...v } : v;
  return out;
}

function pack(r) {
  const bytes = Buffer.from(`${JSON.stringify(r, null, 2)}\n`, "utf8");
  return {
    receiptBytes: bytes,
    sha256Sidecar: `${createHash("sha256").update(bytes).digest("hex")}\n`,
    hmacSidecar: `${createHmac("sha256", KEY).update(bytes).digest("hex")}\n`,
  };
}

test("C08 verify-2 probe: an all-zero live CronJob digest never becomes an accepted identity; a PITR receipt with a null target time is refused", () => {
  const common = { hmacKey: KEY, requireSignature: true, expectedStanza: "aivo", maxAgeHours: 48 };
  // the reference receipt verifies against the manifest pin
  assert.equal(verifyRestoreReceipt({ ...pack(receipt()), ...common, acceptedImageDigests: [DR_DIGEST] }).ok, true);
  // a zero digest reported by the cluster (e.g. someone applied the raw template's placeholder) is filtered out …
  const zeroLive = verifyRestoreReceipt({ ...pack(receipt({ image: { digest: ZERO_DIGEST } })), ...common, acceptedImageDigests: [DR_DIGEST, ZERO_DIGEST] });
  assert.equal(zeroLive.ok, false);
  assert.ok(zeroLive.errors.some((e) => /all-zero placeholder/.test(e)), zeroLive.errors.join("; "));
  // … and cannot be the ONLY accepted identity either
  const onlyZero = verifyRestoreReceipt({ ...pack(receipt()), ...common, acceptedImageDigests: [ZERO_DIGEST] });
  assert.equal(onlyZero.ok, false);
  assert.ok(onlyZero.errors.some((e) => /no accepted image digest/.test(e)), onlyZero.errors.join("; "));
  // a PITR receipt whose target time is null cannot be bounded → refused, never assumed fresh
  const nullTarget = verifyRestoreReceipt({
    ...pack(receipt({ requestedTarget: { type: "time", time: null }, recovered: { targetReached: true, secondsBeforeTarget: 5, archiveEndReached: null } })),
    ...common,
    acceptedImageDigests: [DR_DIGEST],
  });
  assert.equal(nullTarget.ok, false);
  assert.ok(nullTarget.errors.some((e) => /requestedTarget.time is unparseable/.test(e)), nullTarget.errors.join("; "));
});
