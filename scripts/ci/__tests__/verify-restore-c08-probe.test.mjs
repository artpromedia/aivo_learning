// =============================================================================
// verify-restore-c08-probe.test.mjs  (C08 verifier probes, fake-command style)
// -----------------------------------------------------------------------------
// Sharper refutation attempts against the cleanup contract of
// infra/backup/verify-restore.sh than the main harness makes:
//
//   1. a LIVE cluster directory sitting BESIDE the drill dir under the same
//      scratch root (root "contains" a cluster that is not a declared source
//      path): a controlled failure must remove only drill-<id>; the cluster,
//      its sentinel and its postmaster.pid stay byte-for-byte intact.
//   2. after boot, postmaster.pid inside the drill PGDATA is swapped to a
//      DECOY pid (another live process): cleanup must NOT stop it — no
//      `pg_ctl stop` at all — because it is not the PID this invocation
//      launched; the drill dir is still removed.
//   3. a scratch root with a space and glob metacharacters in its name is
//      handled without word-splitting/globbing: exactly one `rm -rf -- <dir>`.
//
// Run: node --test scripts/ci/__tests__/verify-restore-c08-probe.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const GOOD_DIGEST = `sha256:${"a1".repeat(32)}`;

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
  [ "\${FAKE_PGBACKREST_FAIL:-0}" = "1" ] && { echo "ERROR: fake repository unreachable" >&2; exit 1; }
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

// psql fake: answers the drill's queries; when FAKE_SWAP_PID is set, the
// first query after boot rewrites <pgdata>/postmaster.pid to that decoy pid
// (simulating a foreign postmaster now owning the pid file).
const FAKE_PSQL = `#!/usr/bin/env bash
set -u
printf 'psql %s\\n' "$*" >> "$FAKE_LOG"
sql=""; v=""; sockdir=""
while [ $# -gt 0 ]; do
  case "$1" in
    -c) sql="$2"; shift 2;;
    -v) case "$2" in v=*) v="\${2#v=}";; esac; shift 2;;
    -h) sockdir="$2"; shift 2;;
    *) shift;;
  esac
done
[ -z "$sql" ] && sql="$(cat)"
if [ -n "\${FAKE_SWAP_PID:-}" ] && [ -n "$sockdir" ]; then
  pgdata="$(dirname "$sockdir")/pgdata"
  [ -f "$pgdata/postmaster.pid" ] && printf '%s\\n%s\\n' "$FAKE_SWAP_PID" "$pgdata" > "$pgdata/postmaster.pid"
fi
if [ -n "\${FAKE_PSQL_FAIL_ON:-}" ] && [[ "$sql" == *"$FAKE_PSQL_FAIL_ON"* ]]; then
  echo "ERROR:  fake SQL error" >&2; exit 1
fi
case "$sql" in
  *pg_is_in_recovery*) echo f;;
  *pg_walfile_name*) echo "000000020000000000000003";;
  *"::pg_lsn >= "*) echo t;;
  *pg_last_wal_replay_lsn*) echo "0/3000160";;
  *"pg_last_xact_replay_timestamp() AT TIME ZONE"*) echo "2026-09-21T03:59:58.000000Z";;
  *timeline_id*) echo 2;;
  *"now() - pg_last_xact_replay_timestamp"*) echo 42;;
  *__drizzle_migrations*) echo t;;
  *"to_regclass("*) echo t;;
  *"= :'v'"*) echo 1;;
  *"LEFT JOIN tenants"*) echo 0;;
  # the drill's audit-chain schema probe: this fake database is the LEGACY
  # audit_events shape (no prev_hash/hash), so step 5 takes the lag(seq) path
  *"information_schema.columns"*) echo none;;
  *"lag(seq)"*) echo 0;;
  *"count(*) FROM"*) echo 7;;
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
    ["psql", FAKE_PSQL],
    ["rm", FAKE_RM],
    ["pg_controldata", "#!/usr/bin/env bash\necho 'Latest checkpoint TimeLineID: 2'\n"],
  ]) {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  }
  return bin;
}

function fixtureCluster(dir) {
  mkdirSync(join(dir, "base", "1"), { recursive: true });
  mkdirSync(join(dir, "global"), { recursive: true });
  writeFileSync(join(dir, "PG_VERSION"), "16\n");
  writeFileSync(join(dir, "postgresql.conf"), "port = 5432\n");
  writeFileSync(join(dir, "postmaster.pid"), `${process.pid}\n${dir}\n`);
  writeFileSync(join(dir, "sentinel.txt"), "do-not-touch\n");
  writeFileSync(join(dir, "base", "1", "1259"), "relation bytes\n");
}

function snapshot(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, e.name);
      if (e.isDirectory()) {
        out.push(`D ${p}`);
        walk(p);
      } else out.push(`F ${p} ${statSync(p).mtimeMs} ${createHash("sha256").update(readFileSync(p)).digest("hex")}`);
    }
  };
  walk(dir);
  return out.join("\n");
}

function run(base, scratchRoot, extra = {}) {
  const bin = join(base, "fakebin");
  const log = join(base, "fake.log");
  if (!existsSync(log)) writeFileSync(log, "");
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(DATABASE_URL|PG[A-Z]*|STAGING_DB_[A-Z_]*|RECOVERY_[A-Z_]*|RESTORE_[A-Z_]*|KUBERNETES_[A-Z_]*)$/.test(k))),
    PATH: `${bin}:${process.env.PATH}`,
    PG_BIN: bin,
    FAKE_LOG: log,
    RECOVERY_IMAGE_DIGEST: GOOD_DIGEST,
    RESTORE_SENTINEL: "tenants:id:11111111-1111-4111-8111-111111111111",
    RESTORE_RECEIPT_DIR: join(base, "receipts"),
    RESTORE_SCRATCH_ROOT: scratchRoot,
    ...extra,
  };
  const res = spawnSync("bash", [SCRIPT], { encoding: "utf8", env });
  return { ...res, log: readFileSync(log, "utf8") };
}

function killLeftoverPids(base) {
  const f = join(base, "fake.log.pids");
  if (!existsSync(f)) return;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const pid = Number(line);
    if (pid > 0) {
      try {
        process.kill(pid, "SIGKILL");
      } catch {
        /* gone */
      }
    }
  }
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test("C08 probe: a live cluster BESIDE the drill dir under the scratch root survives a controlled failure byte-for-byte", () => {
  const base = mkdtempSync(join(tmpdir(), "c08-probe-"));
  makeFakes(base);
  try {
    const root = join(base, "scratch");
    mkdirSync(root, { mode: 0o700 });
    const cluster = join(root, "main");
    fixtureCluster(cluster);
    const before = snapshot(cluster);
    const r = run(base, root, { FAKE_PGBACKREST_FAIL: "1" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /pgbackrest restore of set .* failed/);
    assert.equal(snapshot(cluster), before, "the neighbouring cluster is untouched");
    assert.deepEqual(readdirSync(root).sort(), ["main"], "only the invocation's drill dir was removed");
    const rmLines = r.log.split("\n").filter((l) => l.startsWith("rm "));
    assert.equal(rmLines.length, 1, r.log);
    assert.match(rmLines[0], new RegExp(`^rm -rf -- ${esc(root)}/drill-\\d{8}T\\d{6}Z-\\d+-[0-9a-f]{8}$`));
    assert.ok(!/^pg_ctl /m.test(r.log), "no postmaster was ever started or stopped");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("C08 probe: a decoy pid in postmaster.pid is NOT stopped by cleanup (only the launched PID may be)", async () => {
  const base = mkdtempSync(join(tmpdir(), "c08-probe-"));
  makeFakes(base);
  const decoy = spawn("sleep", ["300"], { stdio: "ignore" });
  try {
    const root = join(base, "scratch");
    mkdirSync(root, { mode: 0o700 });
    const r = run(base, root, { FAKE_SWAP_PID: String(decoy.pid), FAKE_PSQL_FAIL_ON: "lag(seq)" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /audit-chain query failed \(SQL error\)/);
    assert.ok(!/^pg_ctl .* stop$/m.test(r.log), `cleanup must not run pg_ctl stop against a pid it did not launch:\n${r.log}`);
    let decoyAlive = true;
    try {
      process.kill(decoy.pid, 0);
    } catch {
      decoyAlive = false;
    }
    assert.equal(decoyAlive, true, "the decoy process must survive cleanup");
    assert.deepEqual(readdirSync(root), [], "the drill dir itself is still removed");
  } finally {
    try {
      decoy.kill("SIGKILL");
    } catch {
      /* gone */
    }
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("C08 probe: a scratch root with a space and glob metacharacters is never word-split or globbed", () => {
  const base = mkdtempSync(join(tmpdir(), "c08-probe-"));
  makeFakes(base);
  try {
    const root = join(base, "scr atch [x]*");
    mkdirSync(root, { mode: 0o700 });
    mkdirSync(join(base, "scr"), { mode: 0o700 });
    writeFileSync(join(base, "scr", "keep.txt"), "keep\n");
    const r = run(base, root, { FAKE_PGBACKREST_FAIL: "1" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /pgbackrest restore of set .* failed/);
    assert.deepEqual(readdirSync(root), [], "drill dir removed from the odd-named root");
    assert.ok(existsSync(join(base, "scr", "keep.txt")), "the 'scr' prefix directory was not touched by word-splitting");
    const rmLines = r.log.split("\n").filter((l) => l.startsWith("rm "));
    assert.equal(rmLines.length, 1, r.log);
    assert.match(rmLines[0], new RegExp(`^rm -rf -- ${esc(root)}/drill-`));
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});
