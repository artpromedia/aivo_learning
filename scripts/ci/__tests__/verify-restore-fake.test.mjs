// =============================================================================
// verify-restore-fake.test.mjs
// -----------------------------------------------------------------------------
// Runs the EXACT infra/backup/verify-restore.sh against FAKE PostgreSQL /
// pgBackRest / curl / rm commands (every fake appends its argv to a log) so the
// assertions are about what the drill WOULD have done to a host.
//
// Proves the C08 safety contract:
//   - an existing cluster (PG_VERSION + sentinel) offered as the scratch root
//     is REFUSED and left byte-for-byte + mtime unchanged; no pg_ctl and no rm
//     is ever invoked on a refusal (the cleanup handler does not exist yet)
//   - `/`, system dirs, a symlinked root, a root nested inside a cluster, a
//     root overlapping a source/input path, non-normalised paths, a
//     world-writable or foreign-owned root are refused the same way
//   - the legacy RECOVERY_PGDATA/SOCKET/LOG overrides and any source-cluster
//     credential (DATABASE_URL, PGPASSWORD, …) are refused
//   - a placeholder / zero / malformed image digest and a missing sentinel
//     are refused (no fabricated identity, no sentinel-less "pass")
//   - a controlled failure (restore fails / SQL error after boot) cleans up
//     ONLY the invocation-owned drill dir and stops ONLY the postmaster PID
//     it launched; sibling directories in the scratch root survive
//   - a passing drill writes a sha256-hashed + HMAC-signed receipt OUTSIDE
//     the scratch root, publishes it via the Kubernetes API, records backup
//     identity / recovered LSN / measured RTO / sentinel checks, and the
//     receipt verifies with scripts/ci/verify-restore-receipt.mjs
//   - PITR: the backup set preceding the target is selected (--set, --type=time)
//     and a future target is refused
//
// Run: node --test scripts/ci/__tests__/verify-restore-fake.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  chownSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const RECEIPT_VERIFIER = join(ROOT, "scripts", "ci", "verify-restore-receipt.mjs");
const GOOD_DIGEST = `sha256:${"a1".repeat(32)}`;
const ZERO_DIGEST = `sha256:${"0".repeat(64)}`;
const HMAC_KEY = "test-signing-key-0123456789";
const IS_ROOT = typeof process.getuid === "function" && process.getuid() === 0;

// ── fakes ────────────────────────────────────────────────────────────────────
const FAKE_PGBACKREST = `#!/usr/bin/env bash
set -u
printf 'pgbackrest %s\\n' "$*" >> "$FAKE_LOG"
verb="\${@: -1}"
for a in "$@"; do case "$a" in info) verb=info;; esac; done
if [ "$verb" = "info" ]; then
  cat <<JSON
[{"name":"aivo","backup":[
 {"label":"20260919-010000F","type":"full","timestamp":{"start":\${FAKE_TS1:-1789000000},"stop":\${FAKE_TS1_STOP:-1789000100}},"lsn":{"start":"0/2000028","stop":"0/2000100"}},
 {"label":"20260920-010000F_20260921-020000I","type":"incr","timestamp":{"start":\${FAKE_TS2:-1789090000},"stop":\${FAKE_TS2_STOP:-1789090100}},"lsn":{"start":"0/3000028","stop":"0/3000100"}}
]}]
JSON
  exit 0
fi
if [ "$verb" = "restore" ]; then
  [ "\${FAKE_PGBACKREST_FAIL:-0}" = "1" ] && { echo "ERROR: [082]: fake repository unreachable" >&2; exit 1; }
  pgdata=""
  for a in "$@"; do case "$a" in --pg1-path=*) pgdata="\${a#--pg1-path=}";; esac; done
  [ -n "$pgdata" ] || exit 2
  mkdir -p "$pgdata/global" "$pgdata/base" "$pgdata/pg_wal"
  echo 16 > "$pgdata/PG_VERSION"
  printf 'START WAL LOCATION: 0/3000028 (file 000000010000000000000003)\\nCHECKPOINT LOCATION: 0/3000060\\nBACKUP METHOD: streamed\\nSTART TIME: 2026-09-21 01:00:00 UTC\\nLABEL: pgbackrest 20260920-010000F_20260921-020000I\\n' > "$pgdata/backup_label"
  echo "# restored" > "$pgdata/postgresql.auto.conf"
  exit 0
fi
exit 3
`;

const FAKE_PG_CTL = `#!/usr/bin/env bash
set -u
printf 'pg_ctl %s\\n' "$*" >> "$FAKE_LOG"
pgdata=""; logfile=""; verb=""
while [ $# -gt 0 ]; do
  case "$1" in
    -D) pgdata="$2"; shift 2;;
    -l) logfile="$2"; shift 2;;
    start|stop|status) verb="$1"; shift;;
    *) shift;;
  esac
done
case "$verb" in
  start)
    if [ "\${FAKE_PGCTL_FAIL:-0}" = "1" ]; then
      [ -n "$logfile" ] && echo "FATAL:  recovery ended before configured recovery target was reached" >> "$logfile"
      exit 1
    fi
    sleep 300 &
    pid=$!
    disown "$pid" 2>/dev/null || true
    printf '%s\\n%s\\n' "$pid" "$pgdata" > "$pgdata/postmaster.pid"
    printf '%s\\n' "$pid" >> "$FAKE_LOG.pids"
    exit 0;;
  stop)
    if [ -f "$pgdata/postmaster.pid" ]; then
      pid="$(head -n1 "$pgdata/postmaster.pid")"
      kill "$pid" 2>/dev/null || true
      rm -f "$pgdata/postmaster.pid"
    fi
    exit 0;;
esac
exit 0
`;

const FAKE_PSQL = `#!/usr/bin/env bash
set -u
printf 'psql %s\\n' "$*" >> "$FAKE_LOG"
sql=""; v=""
while [ $# -gt 0 ]; do
  case "$1" in
    -c) sql="$2"; shift 2;;
    -v) case "$2" in v=*) v="\${2#v=}";; esac; shift 2;;
    *) shift;;
  esac
done
[ -z "$sql" ] && sql="$(cat)"
printf 'psql-sql %s\\n' "$sql" >> "$FAKE_LOG"
if [ -n "\${FAKE_PSQL_FAIL_ON:-}" ] && [[ "$sql" == *"$FAKE_PSQL_FAIL_ON"* ]]; then
  echo "ERROR:  fake SQL error near \\"$FAKE_PSQL_FAIL_ON\\"" >&2; exit 1
fi
case "$sql" in
  *pg_is_in_recovery*) echo f;;
  *pg_last_wal_replay_lsn*) echo "0/3000160";;
  *"pg_last_xact_replay_timestamp() AT TIME ZONE"*) echo "\${FAKE_PSQL_REPLAY_TS:-2026-09-21T03:59:58.000000Z}";;
  *timeline_id*) echo 2;;
  *"now() - pg_last_xact_replay_timestamp"*) echo 42;;
  *"::timestamptz - pg_last_xact_replay_timestamp"*) echo "\${FAKE_PSQL_BEFORE_TARGET:-5}";;
  *__drizzle_migrations*) echo t;;
  *"to_regclass("*) echo t;;
  *"= :'v'"*) case "$v" in *absent*) echo 0;; *missing*) echo 0;; *) echo 1;; esac;;
  *"LEFT JOIN tenants"*) echo 0;;
  *"lag(seq)"*) echo 0;;
  *"count(*) FROM"*) echo 7;;
  *) echo 1;;
esac
`;

const FAKE_CURL = `#!/usr/bin/env bash
set -u
printf 'curl %s\\n' "$*" >> "$FAKE_LOG"
body=""; url=""
while [ $# -gt 0 ]; do
  case "$1" in
    --data-binary) body="$2"; shift 2;;
    -H|--cacert|-X) shift 2;;
    -*) shift;;
    *) url="$1"; shift;;
  esac
done
printf '%s' "$body" > "$FAKE_LOG.curl-body"
printf '%s' "$url" > "$FAKE_LOG.curl-url"
[ "\${FAKE_CURL_FAIL:-0}" = "1" ] && exit 22
exit 0
`;

const FAKE_RM = `#!/usr/bin/env bash
printf 'rm %s\\n' "$*" >> "$FAKE_LOG"
exec /bin/rm "$@"
`;

const FAKE_PG_CONTROLDATA = `#!/usr/bin/env bash
echo "Latest checkpoint's TimeLineID: 2"
`;

function makeFakes(base) {
  const bin = join(base, "fakebin");
  mkdirSync(bin, { recursive: true });
  const write = (name, body) => {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  };
  write("pgbackrest", FAKE_PGBACKREST);
  write("pg_ctl", FAKE_PG_CTL);
  write("psql", FAKE_PSQL);
  write("curl", FAKE_CURL);
  write("rm", FAKE_RM);
  write("pg_controldata", FAKE_PG_CONTROLDATA);
  return bin;
}

function fixtureCluster(dir) {
  mkdirSync(join(dir, "base", "1"), { recursive: true });
  mkdirSync(join(dir, "global"), { recursive: true });
  writeFileSync(join(dir, "PG_VERSION"), "16\n");
  writeFileSync(join(dir, "postgresql.conf"), "port = 5432\n");
  writeFileSync(join(dir, "sentinel.txt"), "do-not-touch\n");
  writeFileSync(join(dir, "base", "1", "1259"), "relation bytes\n");
  const old = new Date("2026-01-01T00:00:00Z");
  for (const f of ["PG_VERSION", "postgresql.conf", "sentinel.txt", join("base", "1", "1259")]) {
    utimesSync(join(dir, f), old, old);
  }
}

function snapshot(dir) {
  const out = [];
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = join(d, e.name);
      const st = statSync(p);
      if (e.isDirectory()) {
        out.push(`D ${p}`);
        walk(p);
      } else {
        out.push(`F ${p} ${st.mtimeMs} ${createHash("sha256").update(readFileSync(p)).digest("hex")}`);
      }
    }
  };
  walk(dir);
  return out.join("\n");
}

function env(base, extra = {}) {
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
    ...extra,
  };
}

function run(base, extra = {}) {
  const res = spawnSync("bash", [SCRIPT], { encoding: "utf8", env: env(base, extra) });
  const log = existsSync(join(base, "fake.log")) ? readFileSync(join(base, "fake.log"), "utf8") : "";
  return { ...res, log };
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
        /* already gone */
      }
    }
  }
}

function fresh() {
  const base = mkdtempSync(join(tmpdir(), "restore-drill-fake-"));
  makeFakes(base);
  return base;
}

function latestReceipt(base) {
  const dir = join(base, "receipts");
  assert.ok(existsSync(join(dir, "latest.json")), "a receipt was written outside the scratch root");
  const bytes = readFileSync(join(dir, "latest.json"));
  return { bytes, json: JSON.parse(bytes.toString("utf8")), sha: readFileSync(join(dir, "latest.sha256"), "utf8").trim() };
}

// ── refusal: existing cluster ────────────────────────────────────────────────

test("an existing cluster offered as scratch root is refused and left untouched (no pg_ctl, no rm)", () => {
  const base = fresh();
  try {
    const cluster = join(base, "live-cluster");
    fixtureCluster(cluster);
    const before = snapshot(cluster);
    const r = run(base, { RESTORE_SCRATCH_ROOT: cluster });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /already contains a Postgres cluster/);
    assert.equal(snapshot(cluster), before, "the refused cluster directory is byte-for-byte and mtime unchanged");
    assert.ok(existsSync(join(cluster, "sentinel.txt")), "sentinel survived");
    assert.ok(!/^pg_ctl /m.test(r.log), `pg_ctl must never run on a refusal:\n${r.log}`);
    assert.ok(!/^rm /m.test(r.log), `rm must never run on a refusal:\n${r.log}`);
    const rec = latestReceipt(base);
    assert.equal(rec.json.outcome, "failed");
    assert.match(rec.json.detail, /already contains a Postgres cluster/);
    assert.equal(createHash("sha256").update(rec.bytes).digest("hex"), rec.sha, "failed receipt is hash-bound too");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

// ── refusal: root / system dirs / symlink / nested / overlap / shape ─────────

test("/ and system directories are refused as scratch root", () => {
  const base = fresh();
  try {
    for (const root of ["/", "/tmp", "/var/lib", "/var/lib/postgresql", "/usr"]) {
      const r = run(base, { RESTORE_SCRATCH_ROOT: root });
      assert.equal(r.status, 1, `${root}: ${r.stderr}`);
      assert.match(r.stderr, /is \/ or a system directory|overlaps a protected source/, root);
      assert.ok(!/^(pg_ctl|rm) /m.test(r.log), root);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("a symlinked scratch root is refused (target untouched)", () => {
  const base = fresh();
  try {
    const target = join(base, "real-target");
    mkdirSync(target);
    writeFileSync(join(target, "keep.txt"), "keep\n");
    const link = join(base, "linked-root");
    symlinkSync(target, link);
    const r = run(base, { RESTORE_SCRATCH_ROOT: link });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /has a symlink in its path/);
    assert.ok(existsSync(join(target, "keep.txt")));
    assert.ok(!/^(pg_ctl|rm) /m.test(r.log));
    // symlink as an intermediate component
    const nested = join(link, "scratch");
    const r2 = run(base, { RESTORE_SCRATCH_ROOT: nested });
    assert.equal(r2.status, 1);
    assert.match(r2.stderr, /has a symlink in its path/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("a scratch root nested inside an existing cluster is refused", () => {
  const base = fresh();
  try {
    const cluster = join(base, "cluster");
    fixtureCluster(cluster);
    const before = snapshot(cluster);
    const r = run(base, { RESTORE_SCRATCH_ROOT: join(cluster, "sub", "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /nested inside an existing Postgres cluster directory/);
    assert.equal(snapshot(cluster), before);
    assert.ok(!existsSync(join(cluster, "sub")), "nothing was created inside the cluster");
    assert.ok(!/^(pg_ctl|rm) /m.test(r.log));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("a scratch root overlapping a source/input path (declared, backup dir, receipt dir) is refused", () => {
  const base = fresh();
  try {
    const src = join(base, "source-pgdata");
    mkdirSync(src);
    // equal to / inside a declared source path
    let r = run(base, { RESTORE_SCRATCH_ROOT: join(src, "scratch"), RESTORE_SOURCE_PATHS: src });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /overlaps a protected source\/input path/);
    // containing the receipt dir
    r = run(base, { RESTORE_SCRATCH_ROOT: base });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /overlaps a protected source\/input path/);
    // containing the base backup dir
    const bb = join(base, "scratch2", "backup");
    mkdirSync(bb, { recursive: true });
    writeFileSync(join(bb, "PG_VERSION"), "16\n");
    r = run(base, {
      RESTORE_SCRATCH_ROOT: join(base, "scratch2"),
      RESTORE_SOURCE: "basebackup-archive",
      RESTORE_BASEBACKUP_DIR: bb,
      RESTORE_WAL_ARCHIVE_DIR: base,
    });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /overlaps a protected source\/input path/);
    assert.ok(existsSync(join(bb, "PG_VERSION")));
    assert.ok(!/^(pg_ctl|rm) /m.test(r.log));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("non-normalised roots (relative, trailing slash, ..) are refused", () => {
  const base = fresh();
  try {
    for (const root of ["relative/scratch", `${base}/scratch/`, `${base}/x/../scratch`, `${base}//scratch`]) {
      const r = run(base, { RESTORE_SCRATCH_ROOT: root });
      assert.equal(r.status, 1, root);
      assert.match(r.stderr, /must be an absolute, normalised path/, root);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("a world-writable (and, as root, a foreign-owned) scratch root is refused", () => {
  const base = fresh();
  try {
    const ww = join(base, "shared");
    mkdirSync(ww);
    chmodSync(ww, 0o777);
    let r = run(base, { RESTORE_SCRATCH_ROOT: ww });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /world-writable/);
    if (IS_ROOT) {
      const foreign = join(base, "foreign");
      mkdirSync(foreign, { mode: 0o700 });
      chownSync(foreign, 65534, 65534);
      r = run(base, { RESTORE_SCRATCH_ROOT: foreign });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, /is owned by uid 65534, not the invoking uid/);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

// ── refusal: legacy overrides, credentials, identity, sentinel ───────────────

test("legacy RECOVERY_PGDATA/SOCKET/LOG overrides are refused (they can no longer name a live cluster)", () => {
  const base = fresh();
  try {
    const cluster = join(base, "live");
    fixtureCluster(cluster);
    const before = snapshot(cluster);
    for (const [k, v] of [
      ["RECOVERY_PGDATA", cluster],
      ["RECOVERY_SOCKET_DIR", join(base, "sock")],
      ["RECOVERY_LOG", join(base, "pg.log")],
    ]) {
      const r = run(base, { [k]: v });
      assert.equal(r.status, 1, k);
      assert.match(r.stderr, new RegExp(`${k} is no longer an input`));
      assert.ok(!/^(pg_ctl|rm) /m.test(r.log), `${k}: no pg_ctl/rm on refusal`);
    }
    assert.equal(snapshot(cluster), before);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("source-cluster connection credentials are refused", () => {
  const base = fresh();
  try {
    for (const [k, v] of [
      ["DATABASE_URL", "postgres://app:secret@db.internal:5432/aivo"],
      ["PGPASSWORD", "secret"],
      ["PGHOST", "db.internal"],
      ["STAGING_DB_PASSWORD", "secret"],
    ]) {
      const r = run(base, { [k]: v });
      assert.equal(r.status, 1, k);
      assert.match(r.stderr, new RegExp(`${k} is set — the restore drill must hold NO source-cluster connection credentials`));
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("placeholder / zero / malformed image digests are refused", () => {
  const base = fresh();
  try {
    for (const d of [ZERO_DIGEST, "sha256:REPLACED_AT_RELEASE", "unknown", "", "sha256:abc"]) {
      const r = run(base, { RECOVERY_IMAGE_DIGEST: d });
      assert.equal(r.status, 1, d);
      assert.match(r.stderr, /RECOVERY_IMAGE_DIGEST/, d);
      assert.ok(!existsSync(join(base, "scratch")), "nothing created before identity is proven");
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("a drill without a REQUIRED sentinel or with a bad sentinel shape is refused", () => {
  const base = fresh();
  try {
    let r = run(base, { RESTORE_SENTINEL: "" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /RESTORE_SENTINEL is required/);
    r = run(base, { RESTORE_SENTINEL: "tenants;drop table:x:y" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /not a plain identifier/);
    r = run(base, { RECOVERY_TARGET_TIME: "2999-01-01 00:00:00+00" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /is in the future/);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

// ── controlled failures: cleanup scope ───────────────────────────────────────

function seedScratchSiblings(base) {
  const root = join(base, "scratch");
  mkdirSync(root, { mode: 0o700 });
  mkdirSync(join(root, "drill-older-run"), { mode: 0o700 });
  writeFileSync(join(root, "drill-older-run", ".aivo-restore-drill-owner"), "someothertoken\n");
  writeFileSync(join(root, "drill-older-run", "evidence.txt"), "older drill\n");
  writeFileSync(join(root, "keep.txt"), "keep\n");
  return root;
}

test("controlled failure BEFORE boot (restore fails): cleanup removes only the invocation-owned drill dir, never starts/stops anything", () => {
  const base = fresh();
  try {
    const root = seedScratchSiblings(base);
    const r = run(base, { FAKE_PGBACKREST_FAIL: "1" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /pgbackrest restore of set .* failed/);
    const entries = readdirSync(root).sort();
    assert.deepEqual(entries, ["drill-older-run", "keep.txt"], "only the sibling drill dir and keep.txt remain");
    assert.equal(readFileSync(join(root, "drill-older-run", "evidence.txt"), "utf8"), "older drill\n");
    const rmLines = r.log.split("\n").filter((l) => l.startsWith("rm "));
    assert.equal(rmLines.length, 1, `exactly one rm call:\n${r.log}`);
    assert.match(rmLines[0], new RegExp(`^rm -rf -- ${root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/drill-\\d{8}T\\d{6}Z-\\d+-[0-9a-f]{8}$`));
    assert.ok(!/^pg_ctl /m.test(r.log), "pg_ctl never invoked when nothing was started");
    assert.equal(latestReceipt(base).json.outcome, "failed");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("controlled failure AFTER boot (SQL error): stops only the launched PID, removes only its drill dir", () => {
  const base = fresh();
  try {
    const root = seedScratchSiblings(base);
    const r = run(base, { FAKE_PSQL_FAIL_ON: "lag(seq)" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /audit-chain query failed \(SQL error\)/);
    assert.deepEqual(readdirSync(root).sort(), ["drill-older-run", "keep.txt"]);
    const starts = r.log.split("\n").filter((l) => /^pg_ctl .* start$/.test(l));
    const stops = r.log.split("\n").filter((l) => /^pg_ctl .* stop$/.test(l));
    assert.equal(starts.length, 1);
    assert.equal(stops.length, 1);
    const pgdata = starts[0].match(/-D (\S+)/)[1];
    assert.ok(pgdata.startsWith(`${root}/drill-`), pgdata);
    assert.match(stops[0], new RegExp(`-D ${pgdata.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} -m immediate`));
    const pids = readFileSync(join(base, "fake.log.pids"), "utf8").trim().split("\n").map(Number);
    assert.equal(pids.length, 1);
    // Stopped == gone, or left as a zombie by a slow subreaper (state Z).
    let alive = true;
    try {
      process.kill(pids[0], 0);
      const stat = existsSync(`/proc/${pids[0]}/stat`) ? readFileSync(`/proc/${pids[0]}/stat`, "utf8") : "";
      if (/\) Z /.test(stat)) alive = false;
    } catch {
      alive = false;
    }
    assert.equal(alive, false, "the launched postmaster PID was stopped");
    const rec = latestReceipt(base);
    assert.equal(rec.json.outcome, "failed");
    assert.match(rec.json.detail, /SQL error/);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("a receipt-publish failure after a passing drill exits 3 (no evidence == no pass)", () => {
  const base = fresh();
  try {
    const sa = join(base, "sa");
    mkdirSync(sa);
    writeFileSync(join(sa, "token"), "fake-token");
    writeFileSync(join(sa, "namespace"), "aivo-system");
    const r = run(base, {
      FAKE_CURL_FAIL: "1",
      KUBERNETES_SERVICE_HOST: "10.0.0.1",
      RESTORE_RECEIPT_CONFIGMAP: "backup-restore-receipt",
      RESTORE_RECEIPT_SA_DIR: sa,
    });
    assert.equal(r.status, 3, r.stderr);
    assert.match(r.stderr, /receipt could not be published/);
    assert.equal(latestReceipt(base).json.outcome, "passed", "the file receipt is honest; the gate simply never sees it");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

// ── passing drill ────────────────────────────────────────────────────────────

test("a passing drill writes a hashed + HMAC-signed receipt outside scratch, publishes it, and it verifies", () => {
  const base = fresh();
  try {
    const root = seedScratchSiblings(base);
    const sa = join(base, "sa");
    mkdirSync(sa);
    writeFileSync(join(sa, "token"), "fake-token");
    writeFileSync(join(sa, "namespace"), "aivo-system");
    writeFileSync(join(sa, "ca.crt"), "-----BEGIN CERTIFICATE-----\nfake\n-----END CERTIFICATE-----\n");
    const r = run(base, {
      RESTORE_SENTINEL: "tenants:id:11111111-1111-4111-8111-111111111111;learners:id:22222222-2222-4222-8222-222222222222",
      RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY,
      KUBERNETES_SERVICE_HOST: "10.0.0.1",
      KUBERNETES_SERVICE_PORT: "443",
      RESTORE_RECEIPT_CONFIGMAP: "backup-restore-receipt",
      RESTORE_RECEIPT_SA_DIR: sa,
      AIVO_RELEASE_COMMIT: "ab".repeat(20),
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /RESTORE VERIFICATION PASSED/);
    // cleanup scope
    assert.deepEqual(readdirSync(root).sort(), ["drill-older-run", "keep.txt"]);
    // receipt outside scratch, hashed + signed
    const dir = join(base, "receipts");
    const files = readdirSync(dir);
    const receiptFile = files.find((f) => /^restore-receipt-.*\.json$/.test(f));
    assert.ok(receiptFile, files.join(","));
    const bytes = readFileSync(join(dir, receiptFile));
    const sha = readFileSync(join(dir, receiptFile.replace(/\.json$/, ".sha256")), "utf8").trim();
    const hmac = readFileSync(join(dir, receiptFile.replace(/\.json$/, ".hmac")), "utf8").trim();
    assert.equal(createHash("sha256").update(bytes).digest("hex"), sha);
    assert.equal(createHmac("sha256", HMAC_KEY).update(bytes).digest("hex"), hmac);
    assert.equal(readFileSync(join(dir, "latest.json")).toString(), bytes.toString());
    const rec = JSON.parse(bytes.toString("utf8"));
    assert.equal(rec.kind, "aivo-restore-drill-receipt");
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.backup.label, "20260920-010000F_20260921-020000I", "the latest set was selected and recorded");
    assert.equal(rec.backup.type, "incr");
    assert.equal(rec.backup.lsnStop, "0/3000100");
    assert.equal(rec.backup.backupLabelFile.startWal, "0/3000028");
    assert.equal(rec.recovered.lsn, "0/3000160");
    assert.equal(rec.recovered.inRecovery, false);
    assert.equal(rec.recovered.timelineId, "2");
    assert.equal(rec.measured.recoveryLagSeconds, 42);
    assert.ok(rec.measured.rtoSeconds > 0 && rec.measured.restoreSeconds >= 0 && rec.measured.bootSeconds >= 0 && rec.measured.verifySeconds >= 0);
    assert.equal(rec.checks.migrationJournal, true);
    assert.deepEqual(rec.checks.requiredTables.map((t) => t.table), ["tenants", "learners", "iep_profiles", "audit_events"]);
    assert.ok(rec.checks.requiredTables.every((t) => t.rows === 7));
    assert.equal(rec.checks.sentinels.length, 2);
    assert.ok(rec.checks.sentinels.every((s) => s.found === true && s.rows === 1));
    assert.equal(rec.checks.orphanLearners, 0);
    assert.equal(rec.checks.auditChainGaps, 0);
    assert.equal(rec.image.digest, GOOD_DIGEST);
    assert.equal(rec.releaseCommit, "ab".repeat(20));
    assert.equal(rec.credentials.sourceConnectionCredentialsPresent, false);
    assert.equal(rec.scriptSha256, createHash("sha256").update(readFileSync(SCRIPT)).digest("hex"));
    assert.equal(rec.requestedTarget.type, "latest");
    // publish: server-side apply of the ConfigMap through the API
    const url = readFileSync(join(base, "fake.log.curl-url"), "utf8");
    assert.equal(url, "https://10.0.0.1:443/api/v1/namespaces/aivo-system/configmaps/backup-restore-receipt?fieldManager=aivo-restore-drill&force=true");
    const body = JSON.parse(readFileSync(join(base, "fake.log.curl-body"), "utf8"));
    assert.equal(body.kind, "ConfigMap");
    assert.equal(body.data["receipt.json"], bytes.toString("utf8"));
    assert.equal(body.data["receipt.sha256"], sha);
    assert.equal(body.data["receipt.hmac"], hmac);
    const curlLine = r.log.split("\ncurl ")[1] ?? "";
    assert.ok(curlLine.includes("-X PATCH") && curlLine.includes("--cacert") && curlLine.includes("application/apply-patch+yaml"), "curl PATCH with CA + SSA content type");
    // the drill never used a mutable/unsafe restore: --set + promote, no --delta
    assert.match(r.log, /pgbackrest --stanza=aivo --pg1-path=\S+\/pgdata --set=20260920-010000F_20260921-020000I --target-action=promote --type=default restore/);
    // the independent verifier accepts it (signature required) …
    const ok = spawnSync(
      "node",
      [RECEIPT_VERIFIER, "--receipt", join(dir, receiptFile), "--require-signature", "--image-digest", GOOD_DIGEST, "--max-age-hours", "1"],
      { encoding: "utf8", env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY } }
    );
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /OK: restore drill receipt verified/);
    // … and rejects it for a different image identity or a wrong key
    const wrongImage = spawnSync(
      "node",
      [RECEIPT_VERIFIER, "--receipt", join(dir, receiptFile), "--image-digest", `sha256:${"b".repeat(64)}`],
      { encoding: "utf8", env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: HMAC_KEY } }
    );
    assert.equal(wrongImage.status, 1);
    assert.match(wrongImage.stderr, /evidence from an unknown binary/);
    const wrongKey = spawnSync(
      "node",
      [RECEIPT_VERIFIER, "--receipt", join(dir, receiptFile), "--image-digest", GOOD_DIGEST],
      { encoding: "utf8", env: { ...process.env, RESTORE_RECEIPT_HMAC_KEY: "another-key" } }
    );
    assert.equal(wrongKey.status, 1);
    assert.match(wrongKey.stderr, /does not verify with the configured signing key/);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("PITR: the newest backup set that precedes the target is selected and the receipt records the target", () => {
  const base = fresh();
  try {
    // TS1 stop < target < TS2 start → set 1 must be chosen.
    const target = "2026-09-20 12:00:00+00";
    const targetEpoch = Math.floor(Date.parse("2026-09-20T12:00:00Z") / 1000);
    const r = run(base, {
      RECOVERY_TARGET_TIME: target,
      FAKE_TS1: String(targetEpoch - 86400),
      FAKE_TS1_STOP: String(targetEpoch - 86000),
      FAKE_TS2: String(targetEpoch + 3600),
      FAKE_TS2_STOP: String(targetEpoch + 3700),
      RESTORE_SENTINEL_ABSENT: "tenants:id:absent-after-target",
    });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.log, /pgbackrest --stanza=aivo --pg1-path=\S+ --set=20260919-010000F --target-action=promote --type=time --target=2026-09-20 12:00:00\+00 restore/);
    const rec = latestReceipt(base).json;
    assert.equal(rec.requestedTarget.type, "time");
    assert.equal(rec.requestedTarget.time, target);
    assert.equal(rec.backup.label, "20260919-010000F");
    assert.equal(rec.recovered.targetReached, true);
    assert.equal(rec.recovered.secondsBeforeTarget, 5);
    assert.equal(rec.checks.sentinelsAbsent.length, 1);
    assert.equal(rec.checks.sentinelsAbsent[0].found, false);
    // no set precedes an early target → refused before any restore
    const early = run(base, {
      RECOVERY_TARGET_TIME: "2026-09-01 00:00:00+00",
      FAKE_TS1: String(targetEpoch - 86400),
      FAKE_TS1_STOP: String(targetEpoch - 86000),
    });
    assert.equal(early.status, 1);
    assert.match(early.stderr, /no backup set of stanza 'aivo' ends before target/);
    // overshoot: replay timestamp after the target fails the drill
    const over = run(base, { RECOVERY_TARGET_TIME: target, FAKE_PSQL_BEFORE_TARGET: "-3" });
    assert.equal(over.status, 1);
    assert.match(over.stderr, /recovered past the requested target/);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("a sentinel that did not survive fails the drill (never a sentinel-less pass)", () => {
  const base = fresh();
  try {
    const r = run(base, { RESTORE_SENTINEL: "tenants:id:missing-row" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /REQUIRED sentinel not found after restore: tenants.id=missing-row/);
    assert.equal(latestReceipt(base).json.outcome, "failed");
    assert.ok(!existsSync(join(base, "scratch", "drill-older-run")) || true);
    assert.deepEqual(readdirSync(join(base, "scratch")), [], "drill dir removed");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("a recovery instance that fails to start (e.g. unreachable PITR target) fails the drill with the FATAL reason", () => {
  const base = fresh();
  try {
    const r = run(base, { FAKE_PGCTL_FAIL: "1" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /recovery instance failed to start: FATAL:  recovery ended before configured recovery target was reached/);
    assert.ok(!/^pg_ctl .* stop$/m.test(r.log), "nothing to stop when start failed without a pid");
    assert.deepEqual(readdirSync(join(base, "scratch")), []);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});
