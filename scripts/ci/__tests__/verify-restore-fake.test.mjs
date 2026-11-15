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
//   - the pgbackrest "latest" argv carries NO --target-action (pgBackRest
//     rejects it without a recovery target — the CronJob default would never
//     have restored); PITR carries --type=time --target --target-action
//   - RPO is bounded: a recovery that stops before the newest archived WAL
//     segment (WAL-archive gap), before the backup's stop LSN, or whose last
//     replayed commit is older than RESTORE_MAX_RECOVERY_LAG_SECONDS FAILS
//   - the receipt store is validated FIRST: a cluster directory / a symlink /
//     a Postgres data location offered as RESTORE_RECEIPT_DIR is refused with
//     NOTHING written anywhere
//   - the recovery postmaster is started with drill-owned pg_hba/pg_ident and
//     forced data_directory/config_file/socket/port options (never the
//     restored cluster's); archive_cleanup_command / recovery_end_command
//     are forced empty
//   - a PITR drill is bounded too: RECOVERY_TARGET_TIME older than
//     RESTORE_MAX_RECOVERY_LAG_SECONDS is refused in preflight and the lag
//     bound applies to every drill
//   - a POSIX/CIFS pgBackRest repository (env or config file) is a protected
//     source path
//   - a base backup carrying a symlink (pg_basebackup --waldir pg_wal link)
//     is refused before a byte is copied; a restored symlink (pgbackrest)
//     resolving outside the drill directory fails before boot, one mapped
//     into it (tablespace-map-all) is allowed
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

import { CANONICAL_SHAPE_LINES, WEB_BFF_SHAPE_LINES, cloneRows, ndjson, representativeChain, webTenantRows } from "./audit-chain-fixture.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const AUDIT_VERIFIER = join(ROOT, "infra", "backup", "verify-audit-chain.mjs");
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
[{"name":"aivo","archive":[
 {"database":{"id":1,"repo-key":1},"id":"16-1","max":"\${FAKE_ARCHIVE_MAX:-000000010000000000000003}","min":"000000010000000000000001"}
],"backup":[
 {"label":"20260919-010000F","type":"full","database":{"id":1,"repo-key":1},"timestamp":{"start":\${FAKE_TS1:-1789000000},"stop":\${FAKE_TS1_STOP:-1789000100}},"lsn":{"start":"0/2000028","stop":"0/2000100"}},
 {"label":"20260920-010000F_20260921-020000I","type":"incr","database":{"id":1,"repo-key":1},"timestamp":{"start":\${FAKE_TS2:-1789090000},"stop":\${FAKE_TS2_STOP:-1789090100}},"lsn":{"start":"0/3000028","stop":"0/3000100"}}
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
  printf 'START WAL LOCATION: 0/3000028 (file 000000010000000000000003)\\nCHECKPOINT LOCATION: 0/3000060\\nBACKUP METHOD: streamed\\nSTART TIME: 2026-09-21 01:00:00 UTC\\nLABEL: pgBackRest backup started at 2026-09-21 01:00:00\\n' > "$pgdata/backup_label"
  echo "# restored" > "$pgdata/postgresql.auto.conf"
  if [ -n "\${FAKE_PGBACKREST_LINK:-}" ]; then
    # a restored pg_tblspc link: "mapped" = where --tablespace-map-all points
    # (inside the drill dir, as real pgBackRest does); anything else = that path
    mkdir -p "$pgdata/pg_tblspc"
    map=""
    for a in "$@"; do case "$a" in --tablespace-map-all=*) map="\${a#--tablespace-map-all=}";; esac; done
    if [ "$FAKE_PGBACKREST_LINK" = "mapped" ]; then
      mkdir -p "$map/16385"; ln -s "$map/16385" "$pgdata/pg_tblspc/16385"
    else
      ln -s "$FAKE_PGBACKREST_LINK" "$pgdata/pg_tblspc/16385"
    fi
  fi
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
    if [ "\${FAKE_PGCTL_EXIT_AFTER_START:-0}" = "1" ]; then
      # Hot standby: pg_ctl -w succeeds once the instance is consistent, then the
      # startup process hits a FATAL and the postmaster exits (a pid that is gone).
      true & pid=$!
      wait "$pid" 2>/dev/null || true
      printf '%s\\n%s\\n' "$pid" "$pgdata" > "$pgdata/postmaster.pid"
      if [ -n "$logfile" ]; then
        echo "FATAL:  recovery ended before configured recovery target was reached" >> "$logfile"
        echo "FATAL:  the database system is shutting down" >> "$logfile"
      fi
      exit 0
    fi
    sleep 300 &
    pid=$!
    disown "$pid" 2>/dev/null || true
    printf '%s\\n%s\\n' "$pid" "$pgdata" > "$pgdata/postmaster.pid"
    printf '%s\\n' "$pid" >> "$FAKE_LOG.pids"
    [ -f "$pgdata/../pg_hba.conf" ] && cp "$pgdata/../pg_hba.conf" "$FAKE_LOG.hba"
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
sql=""; v=""; db=""
while [ $# -gt 0 ]; do
  case "$1" in
    -c) sql="$2"; shift 2;;
    -d) db="$2"; shift 2;;
    -v) case "$2" in v=*) v="\${2#v=}";; esac; shift 2;;
    *) shift;;
  esac
done
[ -z "$sql" ] && sql="$(cat)"
printf 'psql-sql %s\\n' "$sql" >> "$FAKE_LOG"
# ── the web BFF database (P8): its own audit_events, answered only for -d $FAKE_WEB_DB
if [ -n "\${FAKE_WEB_DB:-}" ] && [ "$db" = "$FAKE_WEB_DB" ]; then
  [ "\${FAKE_WEB_DB_MISSING:-0}" = "1" ] && { echo "psql: error: FATAL:  database \\"$db\\" does not exist" >&2; exit 2; }
  case "$sql" in
    *"data_type"*) cat "$FAKE_WEB_SHAPE_FILE";;
    *"audit_chain_rows"*) echo "\${FAKE_WEB_ROW_COUNT:-0}";;
    *"json_build_object"*) cat "$FAKE_WEB_ROWS_FILE";;
    *) echo 1;;
  esac
  exit 0
fi
if [ -n "\${FAKE_PSQL_FAIL_ON:-}" ] && [[ "$sql" == *"$FAKE_PSQL_FAIL_ON"* ]]; then
  echo "ERROR:  fake SQL error near \\"$FAKE_PSQL_FAIL_ON\\"" >&2; exit 1
fi
case "$sql" in
  *pg_is_in_recovery*) echo f;;
  *pg_walfile_name*) echo "\${FAKE_PSQL_WAL_SEGMENT:-000000020000000000000003}";;
  *"::pg_lsn >= "*) echo "\${FAKE_PSQL_LSN_STOP_REACHED:-t}";;
  *pg_last_wal_replay_lsn*) echo "0/3000160";;
  # Default replay stamp: 42 s before now (the fake lag below), never a fixed
  # date — a constant ages past the receipt's RPO bound (26 h) within a day.
  *"pg_last_xact_replay_timestamp() AT TIME ZONE"*) echo "\${FAKE_PSQL_REPLAY_TS:-$(date -u -d '-42 seconds' +%Y-%m-%dT%H:%M:%S.000000Z)}";;
  *timeline_id*) echo 2;;
  *"now() - pg_last_xact_replay_timestamp"*) echo 42;;
  *"::timestamptz - pg_last_xact_replay_timestamp"*) echo "\${FAKE_PSQL_BEFORE_TARGET:-5}";;
  *"drizzle.__drizzle_migrations"*) echo "\${FAKE_MIGRATION_JOURNAL:-t}";;
  *__drizzle_migrations*) echo f;;
  *"to_regclass("*) echo t;;
  *"= :'v'"*) case "$v" in *absent*) echo 0;; *missing*) echo 0;; *) echo 1;; esac;;
  *"LEFT JOIN tenants"*) echo 0;;
  # ── audit chain (step 5) ──────────────────────────────────────────────────
  # shape query (column:data_type lines) — only asked on the hash-chain path
  *"data_type"*) if [ -n "\${FAKE_AUDIT_SHAPE_FILE:-}" ]; then cat "$FAKE_AUDIT_SHAPE_FILE"; fi;;
  # schema probe: which of prev_hash/hash exist ("none" = the legacy shape)
  *"information_schema.columns"*) echo "\${FAKE_AUDIT_HASH_COLUMNS:-none}";;
  *"audit_chain_rows"*) echo "\${FAKE_AUDIT_ROW_COUNT:-0}";;
  # the verifier's row export: one JSON row per line, optionally dying
  # mid-stream like a lost connection
  *"json_build_object"*)
    if [ -n "\${FAKE_AUDIT_ROWS_FILE:-}" ]; then cat "$FAKE_AUDIT_ROWS_FILE"; fi
    if [ "\${FAKE_AUDIT_EXPORT_DIES:-0}" = "1" ]; then echo "psql: error: connection to server was lost" >&2; exit 2; fi;;
  *"lag(seq)"*) echo "\${FAKE_AUDIT_SEQ_GAPS:-0}";;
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
    // a POSIX pgBackRest repository IS the backup input: inside it (env)
    const repo = join(base, "repo");
    mkdirSync(join(repo, "backup", "aivo"), { recursive: true });
    r = run(base, { PGBACKREST_REPO1_TYPE: "posix", PGBACKREST_REPO1_PATH: repo, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${repo}'`));
    assert.ok(!existsSync(join(repo, "scratch")), "nothing created inside the repository");
    // … the default repo type is posix (PGBACKREST_REPO1_TYPE unset) …
    r = run(base, { PGBACKREST_REPO1_PATH: repo, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /overlaps a protected source\/input path/);
    // … containing it …
    r = run(base, { PGBACKREST_REPO1_TYPE: "cifs", PGBACKREST_REPO1_PATH: join(base, "scratch3", "repo"), RESTORE_SCRATCH_ROOT: join(base, "scratch3") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /overlaps a protected source\/input path/);
    assert.ok(!existsSync(join(base, "scratch3")));
    // … and from the pgBackRest config file (repo1-path / pg1-path), located by PGBACKREST_CONFIG
    const conf = join(base, "pgbackrest.conf");
    writeFileSync(conf, `[global]\nrepo1-path=${repo}\n\n[aivo]\npg1-path=${join(base, "pg1")}\n`);
    r = run(base, { PGBACKREST_CONFIG: conf, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${repo}'`));
    r = run(base, { PGBACKREST_CONFIG: conf, RESTORE_SCRATCH_ROOT: join(base, "pg1", "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${join(base, "pg1")}'`));
    // … from EVERY file pgBackRest itself reads, not only PGBACKREST_CONFIG (C08 verify-4 F1;
    // resolution verified on pgBackRest 2.50). Distinct keys/sections per file — pgBackRest
    // refuses the same key set twice in one section, so a real layout never repeats one.
    //   PGBACKREST_CONFIG_PATH=<dir> → <dir>/pgbackrest.conf …
    const cfgDir = join(base, "cfgpath");
    mkdirSync(join(cfgDir, "conf.d"), { recursive: true });
    writeFileSync(join(cfgDir, "pgbackrest.conf"), `[global]\nrepo1-path=${repo}\n`);
    r = run(base, { PGBACKREST_CONFIG_PATH: cfgDir, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${repo}'`));
    assert.ok(!existsSync(join(repo, "scratch")), "config-path: nothing created inside the repository");
    //   … plus <dir>/conf.d/*.conf merged on top: a pg1-path only there, and a SECOND local
    //   repository (repo2) only there — pgBackRest restores from whichever repoN is configured
    const pg1FromConfd = join(base, "pg1-from-confd");
    const repo2 = join(base, "repo2");
    mkdirSync(join(repo2, "backup", "aivo"), { recursive: true });
    writeFileSync(join(cfgDir, "conf.d", "20-stanza.conf"), `[aivo]\npg1-path=${pg1FromConfd}\n\n[global]\nrepo2-type=posix\nrepo2-path=${repo2}\n`);
    r = run(base, { PGBACKREST_CONFIG_PATH: cfgDir, RESTORE_SCRATCH_ROOT: join(pg1FromConfd, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${pg1FromConfd}'`));
    r = run(base, { PGBACKREST_CONFIG_PATH: cfgDir, RESTORE_SCRATCH_ROOT: join(repo2, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${repo2}'`));
    assert.ok(!existsSync(join(repo2, "scratch")), "conf.d repo2: nothing created inside the repository");
    //   PGBACKREST_CONFIG_INCLUDE_PATH=<dir>/*.conf with an explicit base file that names no repository
    const baseOnly = join(base, "base-only.conf");
    writeFileSync(baseOnly, "[global]\nrepo1-retention-full=2\n");
    const inc = join(base, "include.d");
    mkdirSync(inc, { recursive: true });
    writeFileSync(join(inc, "10-repo.conf"), `[global]\nrepo1-path=${repo}\n`);
    r = run(base, { PGBACKREST_CONFIG: baseOnly, PGBACKREST_CONFIG_INCLUDE_PATH: inc, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${repo}'`));
    assert.ok(!existsSync(join(repo, "scratch")), "include path: nothing created inside the repository");
    assert.ok(!/^(pg_ctl|rm) /m.test(r.log), "no pg_ctl/rm on any of the config-layout refusals");
    // … and compared as spelled AND canonicalised (C08 verify-5 F1): pgBackRest / Postgres accept a
    // symlinked or `/./`-spelled repository / WAL archive verbatim and work on the REAL directory
    // (the ordinary mounted-backup-disk layout, /var/lib/pgbackrest -> /mnt/backup/pgbackrest), so a
    // root inside (or containing) the canonical location must be refused like the spelled one.
    const linkRepo = join(base, "link-repo");
    symlinkSync(repo, linkRepo);
    r = run(base, { PGBACKREST_REPO1_TYPE: "posix", PGBACKREST_REPO1_PATH: linkRepo, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${linkRepo}' \\(canonical '${repo}'\\)`));
    assert.ok(!existsSync(join(repo, "scratch")), "symlinked env repo path: nothing created inside the REAL repository");
    const dotRepo = `${base}/./repo`; // "<base>/./repo" spelled literally (path.join would normalise it) — accepted verbatim by pgBackRest 2.50
    r = run(base, { PGBACKREST_REPO1_TYPE: "posix", PGBACKREST_REPO1_PATH: dotRepo, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${dotRepo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}' \\(canonical '${repo}'\\)`));
    writeFileSync(join(cfgDir, "conf.d", "25-link.conf"), `[global]\nrepo4-type=posix\nrepo4-path=${linkRepo}\n`);
    r = run(base, { PGBACKREST_CONFIG_PATH: cfgDir, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /overlaps a protected source\/input path/);
    rmSync(join(cfgDir, "conf.d", "25-link.conf"));
    const realWal = join(base, "real-wal");
    mkdirSync(realWal, { recursive: true });
    const linkWal = join(base, "link-wal");
    symlinkSync(realWal, linkWal);
    r = run(base, { RESTORE_SOURCE: "basebackup-archive", RESTORE_BASEBACKUP_DIR: bb, RESTORE_WAL_ARCHIVE_DIR: linkWal, RESTORE_SCRATCH_ROOT: join(realWal, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${linkWal}' \\(canonical '${realWal}'\\)`));
    assert.ok(!existsSync(join(realWal, "scratch")), "symlinked WAL archive: nothing created inside the REAL archive");
    r = run(base, { RESTORE_SOURCE_PATHS: linkRepo, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${linkRepo}' \\(canonical '${repo}'\\)`));
    // reverse direction: a root CONTAINING the real repository reached via a link
    const holder = join(base, "holder");
    mkdirSync(join(holder, "repo", "backup", "aivo"), { recursive: true });
    const linkHolderRepo = join(base, "link-holder-repo");
    symlinkSync(join(holder, "repo"), linkHolderRepo);
    r = run(base, { PGBACKREST_REPO1_TYPE: "posix", PGBACKREST_REPO1_PATH: linkHolderRepo, RESTORE_SCRATCH_ROOT: holder });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`overlaps a protected source/input path '${linkHolderRepo}' \\(canonical '${join(holder, "repo")}'\\)`));
    assert.ok(!existsSync(join(holder, "drill-")) && readdirSync(holder).join() === "repo", "reverse direction: nothing created in the holder");
    assert.ok(!/^(pg_ctl|rm) /m.test(r.log), "no pg_ctl/rm on any of the symlink / non-normalised refusals");
    // an object-store repository has no local path to protect: the same root is accepted past that check
    r = run(base, { PGBACKREST_REPO1_TYPE: "s3", PGBACKREST_REPO1_PATH: repo, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!/^(pg_ctl|rm) /m.test(r.log.split("\n").filter((l) => !l.includes(join(repo, "scratch"))).join("\n")), "no pg_ctl/rm outside the accepted drill");
    // … and an object-store repository declared ONLY in an include file (repo3-type=s3) has no local
    // path to protect either (its repo-path is a key prefix): a root under that prefix is accepted past
    // the check while repo1/repo2/pg1-path from the same config-path layout stay protected (above)
    const s3Prefix = join(base, "s3-prefix");
    mkdirSync(s3Prefix, { recursive: true });
    writeFileSync(join(cfgDir, "conf.d", "30-s3.conf"), `[global]\nrepo3-type=s3\nrepo3-path=${s3Prefix}\n`);
    r = run(base, { PGBACKREST_CONFIG_PATH: cfgDir, RESTORE_SCRATCH_ROOT: join(s3Prefix, "scratch") });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(
      !/^(pg_ctl|rm) /m.test(r.log.split("\n").filter((l) => !l.includes(join(repo, "scratch")) && !l.includes(join(s3Prefix, "scratch"))).join("\n")),
      "no pg_ctl/rm outside the two accepted drills"
    );
  } finally {
    killLeftoverPids(base);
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
    // F3: the backup_label identity is the real pgBackRest shape, and the set
    // label still comes from `pgbackrest info` (never from backup_label)
    assert.equal(rec.backup.backupLabelFile.label, "pgBackRest backup started at 2026-09-21 01:00:00");
    // RPO evidence: archive extent + recovered segment + bounds reached
    assert.equal(rec.backup.walArchiveMax, "000000010000000000000003");
    assert.equal(rec.backup.walArchiveMin, "000000010000000000000001");
    assert.equal(rec.recovered.lastReplayedWalSegment, "000000020000000000000003");
    assert.equal(rec.recovered.archiveEndReached, true);
    assert.equal(rec.recovered.backupStopLsnReached, true);
    assert.equal(rec.measured.maxRecoveryLagSeconds, null);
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
    // the drill never used a mutable/unsafe restore: --set, tablespaces mapped
    // into the drill dir, delta / link-all / every link-map / every
    // per-tablespace tablespace-map / every recovery-option EXPLICITLY
    // disabled on the command line (a host pgbackrest.conf or PGBACKREST_*
    // env carrying delta=y, link-all=y, link-map=pg_wal=…,
    // tablespace-map=<oid>=… — which beats tablespace-map-all for that
    // tablespace — or recovery-option=restore_command=… must never reach
    // the restore) — and NO --target-action without a target (pgBackRest
    // ERROR [031] otherwise: the CronJob default could never pass)
    const restoreLine = r.log.split("\n").find((l) => /^pgbackrest .* restore$/.test(l));
    assert.match(restoreLine, /^pgbackrest --stanza=aivo --pg1-path=\S+\/drill-[^ ]+\/pgdata --set=20260920-010000F_20260921-020000I --tablespace-map-all=\S+\/drill-[^ ]+\/tblspc --no-delta --no-link-all --reset-link-map --reset-tablespace-map --reset-recovery-option --type=default restore$/);
    assert.ok(!restoreLine.includes("--target-action"), restoreLine);
    // the recovery postmaster is started with drill-owned auth + forced paths
    const startLine = r.log.split("\n").find((l) => /^pg_ctl .* start$/.test(l));
    const drillDir = startLine.match(/-D (\S+)\/pgdata/)[1];
    for (const opt of [`config_file=${drillDir}/pgdata/postgresql.conf`, `data_directory=${drillDir}/pgdata`, `hba_file=${drillDir}/pg_hba.conf`, `ident_file=${drillDir}/pg_ident.conf`, "external_pid_file=", "listen_addresses=", "archive_mode=off", "primary_conninfo=", "archive_cleanup_command=", "recovery_end_command=", `unix_socket_directories=${drillDir}/sock`, "logging_collector=off", "ssl=off"]) {
      assert.ok(startLine.includes(`-c '${opt}'`), `${opt} forced on the postmaster command line:\n${startLine}`);
    }
    const hba = readFileSync(`${join(base, "fake.log")}.hba`, "utf8");
    assert.match(hba, /^local all postgres trust$/m);
    assert.match(hba, /^local all all reject$/m);
    assert.match(hba, /^host all all 0\.0\.0\.0\/0 reject$/m);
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
    assert.match(r.log, /pgbackrest --stanza=aivo --pg1-path=\S+ --set=20260919-010000F --tablespace-map-all=\S+\/tblspc --no-delta --no-link-all --reset-link-map --reset-tablespace-map --reset-recovery-option --type=time --target=2026-09-20 12:00:00\+00 --target-action=promote restore/);
    assert.equal(latestReceipt(base).json.recovered.archiveEndReached, null, "the archive-end bound applies to latest drills only");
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

test("a missing drizzle migration journal fails even if public tables exist", () => {
  const base = fresh();
  try {
    const r = run(base, { FAKE_MIGRATION_JOURNAL: "f" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /migration journal \(drizzle\.__drizzle_migrations\) missing in restored DB/);
    const receipt = latestReceipt(base).json;
    assert.equal(receipt.outcome, "failed");
    assert.equal(receipt.checks.migrationJournal, false);
    assert.deepEqual(readdirSync(join(base, "scratch")), []);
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
    assert.match(r.stderr, /REQUIRED sentinel not found after restore/);
    assert.doesNotMatch(r.stdout + r.stderr, /missing-row/);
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

test("a recovery instance that exits AFTER pg_ctl reported it started (hot standby) fails the drill with the same FATAL reason", () => {
  const base = fresh();
  try {
    // The instance is gone before recovery completes; the drill's probes are refused.
    const r = run(base, { FAKE_PGCTL_EXIT_AFTER_START: "1", FAKE_PSQL_FAIL_ON: "pg_is_in_recovery" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /FAIL: recovery instance exited before recovery completed: FATAL:  recovery ended before configured recovery target was reached/);
    assert.doesNotMatch(r.stderr, /FAIL: .*the database system is shutting down/, "a probe's connection refusal is never the reason");
    assert.equal(latestReceipt(base).json.outcome, "failed");
    assert.deepEqual(readdirSync(join(base, "scratch")), []);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

// ── RPO bound ────────────────────────────────────────────────────────────────

test("a WAL-archive gap (recovery stopped before the newest archived segment) fails a latest drill", () => {
  const base = fresh();
  try {
    // archive holds …0003, recovery stopped in …0002 (restore_command failed
    // mid-chain; Postgres promoted silently)
    const r = run(base, { FAKE_PSQL_WAL_SEGMENT: "000000020000000000000002" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /WAL-archive gap: recovery stopped in segment 000000020000000000000002 but the archive holds segments up to 000000010000000000000003/);
    const rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "failed");
    assert.equal(rec.recovered.archiveEndReached, false);
    assert.equal(rec.recovered.lastReplayedWalSegment, "000000020000000000000002");
    assert.deepEqual(readdirSync(join(base, "scratch")), [], "drill dir removed");
    // a higher archive max than the recovered segment is the same gap
    const r2 = run(base, { FAKE_ARCHIVE_MAX: "000000010000000000000009" });
    assert.equal(r2.status, 1);
    assert.match(r2.stderr, /WAL-archive gap/);
    // recovered beyond the archive max known at start (segments archived
    // during the drill) is fine
    const r3 = run(base, { FAKE_ARCHIVE_MAX: "000000010000000000000002" });
    assert.equal(r3.status, 0, r3.stderr);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("a recovered LSN before the backup's stop LSN (consistency point not reached) fails the drill", () => {
  const base = fresh();
  try {
    const r = run(base, { FAKE_PSQL_LSN_STOP_REACHED: "f" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /recovered LSN 0\/3000160 is before the backup's stop LSN 0\/3000100 — the restored cluster never reached the backup's consistency point/);
    assert.equal(latestReceipt(base).json.recovered.backupStopLsnReached, false);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("a recovery lag above RESTORE_MAX_RECOVERY_LAG_SECONDS fails a latest drill (RPO time bound); a PITR drill is bounded too (target inside the window, lag bound applies)", () => {
  const base = fresh();
  try {
    // measured lag is 42s (fake); bound 10s → fail
    let r = run(base, { RESTORE_MAX_RECOVERY_LAG_SECONDS: "10" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /recovery lag 42s exceeds RESTORE_MAX_RECOVERY_LAG_SECONDS=10: .* RPO bound violated/);
    const rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "failed");
    assert.equal(rec.measured.recoveryLagSeconds, 42);
    assert.equal(rec.measured.maxRecoveryLagSeconds, 10);
    // bound 60s → pass, bound recorded in the receipt
    r = run(base, { RESTORE_MAX_RECOVERY_LAG_SECONDS: "60" });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(latestReceipt(base).json.measured.maxRecoveryLagSeconds, 60);
    // a malformed bound is refused, never silently ignored
    r = run(base, { RESTORE_MAX_RECOVERY_LAG_SECONDS: "26h" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /RESTORE_MAX_RECOVERY_LAG_SECONDS '26h' is not a whole number of seconds/);
    // PITR is NOT exempt. A target inside the window with an in-bound lag passes …
    const pgTs = (ms) => `${new Date(ms).toISOString().slice(0, 10)} ${new Date(ms).toISOString().slice(11, 19)}+00`;
    r = run(base, { RESTORE_MAX_RECOVERY_LAG_SECONDS: "3600", RECOVERY_TARGET_TIME: pgTs(Date.now() - 600_000) });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(latestReceipt(base).json.recovered.targetReached, true);
    assert.equal(latestReceipt(base).json.requestedTarget.type, "time");
    // … a target OLDER than the bound is refused in preflight (no restore, no pg_ctl, nothing created) …
    writeFileSync(join(base, "fake.log"), "");
    r = run(base, { RESTORE_MAX_RECOVERY_LAG_SECONDS: "3600", RECOVERY_TARGET_TIME: pgTs(Date.now() - 2 * 86_400_000) });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /RECOVERY_TARGET_TIME '.*' is \d+s old, older than RESTORE_MAX_RECOVERY_LAG_SECONDS=3600: .* RPO bound violated/);
    assert.equal(latestReceipt(base).json.outcome, "failed");
    assert.ok(!/^(pgbackrest .* restore|pg_ctl|rm) /m.test(r.log), `refused before any restore:\n${r.log}`);
    assert.deepEqual(existsSync(join(base, "scratch")) ? readdirSync(join(base, "scratch")) : [], []);
    // … and a target inside the window does not lift the lag bound (measured lag 42s > 10s)
    r = run(base, { RESTORE_MAX_RECOVERY_LAG_SECONDS: "10", RECOVERY_TARGET_TIME: pgTs(Date.now() - 5_000) });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /recovery lag 42s exceeds RESTORE_MAX_RECOVERY_LAG_SECONDS=10: .* RPO bound violated/);
    assert.equal(latestReceipt(base).json.requestedTarget.type, "time");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

// ── restored symlinks never point outside the drill directory ───────────────

function baseBackupFixture(dir) {
  mkdirSync(join(dir, "global"), { recursive: true });
  mkdirSync(join(dir, "base"), { recursive: true });
  mkdirSync(join(dir, "pg_tblspc"), { recursive: true });
  writeFileSync(join(dir, "PG_VERSION"), "16\n");
  writeFileSync(join(dir, "postgresql.conf"), "max_connections = 100\n");
  writeFileSync(join(dir, "backup_label"), "START WAL LOCATION: 0/2000028 (file 000000010000000000000002)\nCHECKPOINT LOCATION: 0/2000060\nSTART TIME: 2026-09-21 01:00:00 UTC\nLABEL: pg_basebackup base backup\n");
  writeFileSync(join(dir, "backup_manifest"), JSON.stringify({ "WAL-Ranges": [{ Timeline: 1, "Start-LSN": "0/2000028", "End-LSN": "0/3000100" }] }));
}

test("basebackup-archive: a base backup carrying a symlink (pg_basebackup --waldir pg_wal link, or any nested link) is refused before a byte is copied; the link target is never written", () => {
  const base = fresh();
  try {
    const archive = join(base, "wal-archive");
    mkdirSync(archive);
    writeFileSync(join(archive, "000000010000000000000003"), "wal bytes\n");
    // 1) pg_wal -> the backup's own WAL directory (an input)
    const waldir = join(base, "backup-waldir");
    mkdirSync(waldir, { mode: 0o700 });
    writeFileSync(join(waldir, "keep"), "must stay untouched\n");
    const backup = join(base, "backup");
    baseBackupFixture(backup);
    symlinkSync(waldir, join(backup, "pg_wal"));
    const before = snapshot(waldir);
    let r = run(base, { RESTORE_SOURCE: "basebackup-archive", RESTORE_BASEBACKUP_DIR: backup, RESTORE_WAL_ARCHIVE_DIR: archive });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`the base backup carries a symlink \\(${join(backup, "pg_wal")}\\) — a restored link would make the recovery instance write outside the drill directory`));
    assert.equal(snapshot(waldir), before, "the symlink target was written");
    assert.ok(!existsSync(join(waldir, "archive_status")));
    assert.ok(!/^pg_ctl /m.test(r.log), "nothing was booted");
    assert.equal(latestReceipt(base).json.outcome, "failed");
    // only the invocation-owned drill dir was removed (the link itself was never copied)
    assert.deepEqual(readdirSync(join(base, "scratch")), []);
    // 2) a nested link deeper in the tree (pg_stat -> a live directory)
    const backup2 = join(base, "backup2");
    baseBackupFixture(backup2);
    mkdirSync(join(backup2, "pg_wal"));
    const live = join(base, "live-dir");
    mkdirSync(live);
    symlinkSync(live, join(backup2, "base", "pg_stat_link"));
    r = run(base, { RESTORE_SOURCE: "basebackup-archive", RESTORE_BASEBACKUP_DIR: backup2, RESTORE_WAL_ARCHIVE_DIR: archive });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /the base backup carries a symlink \(.*pg_stat_link\)/);
    assert.deepEqual(readdirSync(live), []);
    // 3) the same backup without any link restores (control: the refusal is the link, not the layout)
    rmSync(join(backup2, "base", "pg_stat_link"));
    r = run(base, { RESTORE_SOURCE: "basebackup-archive", RESTORE_BASEBACKUP_DIR: backup2, RESTORE_WAL_ARCHIVE_DIR: archive });
    assert.equal(r.status, 0, r.stderr);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("pgbackrest: a restored symlink resolving outside the drill directory fails the drill before boot; a tablespace link mapped INTO the drill directory is allowed", () => {
  const base = fresh();
  try {
    const outside = join(base, "live-tablespace");
    mkdirSync(outside);
    let r = run(base, { FAKE_PGBACKREST_LINK: outside });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`restored PGDATA carries a symlink \\(\\S+/pg_tblspc/16385 -> ${outside}\\) that resolves outside the drill directory`));
    assert.ok(!/^pg_ctl /m.test(r.log), "the instance was never booted on a PGDATA that points outside the drill dir");
    assert.deepEqual(readdirSync(outside), [], "the link target was never written");
    assert.equal(latestReceipt(base).json.outcome, "failed");
    assert.deepEqual(readdirSync(join(base, "scratch")), [], "only the invocation-owned drill dir was removed");
    // mapped into the drill dir (what --tablespace-map-all makes real pgBackRest do): allowed
    r = run(base, { FAKE_PGBACKREST_LINK: "mapped" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /RESTORE VERIFICATION PASSED/);
    assert.deepEqual(readdirSync(join(base, "scratch")), []);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

// ── receipt store validation (before anything is written) ────────────────────

test("an unsafe RESTORE_RECEIPT_DIR (cluster dir, inside a cluster, symlink, Postgres data location) is refused with NOTHING written", () => {
  const base = fresh();
  try {
    const cluster = join(base, "live-cluster");
    fixtureCluster(cluster);
    const before = snapshot(cluster);
    const target = join(base, "real-receipts");
    mkdirSync(target);
    const link = join(base, "linked-receipts");
    symlinkSync(target, link);
    for (const [dir, re] of [
      [cluster, /RESTORE_RECEIPT_DIR .* is \(or is inside\) a Postgres cluster directory/],
      [join(cluster, "receipts"), /RESTORE_RECEIPT_DIR .* is \(or is inside\) a Postgres cluster directory/],
      [link, /RESTORE_RECEIPT_DIR .* has a symlink in its path/],
      ["/var/lib/postgresql/16/main/receipts", /is inside the Postgres data location '\/var\/lib\/postgresql'/],
      ["/var/lib", /is \/ or a system directory/],
      ["relative/receipts", /must be an absolute, normalised path/],
    ]) {
      const r = run(base, { RESTORE_RECEIPT_DIR: dir });
      assert.equal(r.status, 1, dir);
      assert.match(r.stderr, /REFUSED \(nothing written\)/, dir);
      assert.match(r.stderr, re, dir);
      assert.ok(!/^(pg_ctl|rm) /m.test(r.log), dir);
      assert.ok(!existsSync(join(base, "scratch")), `${dir}: no scratch root created`);
    }
    assert.equal(snapshot(cluster), before, "the cluster offered as receipt dir is byte-for-byte and mtime unchanged");
    assert.ok(!existsSync(join(cluster, "receipts")), "nothing created inside the cluster");
    assert.deepEqual(readdirSync(target), [], "the symlink target received no receipt");
    assert.ok(!existsSync(join(base, "receipts")), "not even the default receipt dir was touched");
    // and the PGDATA / pgBackRest pg-path of THIS host are protected too
    const r = run(base, { RESTORE_RECEIPT_DIR: join(base, "pgdata-host", "receipts"), PGDATA: join(base, "pgdata-host") });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /is inside the Postgres data location/);
    assert.ok(!existsSync(join(base, "pgdata-host")));
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

// ── audit chain (step 5): content verification, legacy path, refusals ────────
// PR #443 review (discussion_r4570222292): linkage alone passes a row whose
// content was altered while hash/prev_hash were left alone. The drill now
// pipes every row to infra/backup/verify-audit-chain.mjs (real node, real
// verifier here; only psql is faked) and fails closed on everything it cannot
// positively verify.
function auditFixture(base, rows, { shape = CANONICAL_SHAPE_LINES, count = rows.length } = {}) {
  const rowsFile = join(base, "audit-rows.ndjson");
  const shapeFile = join(base, "audit-shape.txt");
  writeFileSync(rowsFile, ndjson(rows));
  writeFileSync(shapeFile, `${shape.join("\n")}\n`);
  return { FAKE_AUDIT_HASH_COLUMNS: "hash,prev_hash", FAKE_AUDIT_SHAPE_FILE: shapeFile, FAKE_AUDIT_ROWS_FILE: rowsFile, FAKE_AUDIT_ROW_COUNT: String(count) };
}

test("hash-chained audit_events: every row is recomputed from its content; an intact chain with rolled-back seq gaps passes and the receipt says how it was judged", () => {
  const base = fresh();
  try {
    const { builder } = representativeChain();
    const r = run(base, auditFixture(base, builder.rows));
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /audit_events: hash chain verified — 10 rows, 8 hashed rows recomputed from content and linked, 2 pre-chain rows without a hash, 2 lawful seq gap\(s\)/);
    const rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.checks.auditChainGaps, 0);
    assert.equal(rec.checks.auditChain.mode, "hash-chain");
    assert.equal(rec.checks.auditChain.contentVerified, true);
    assert.equal(rec.checks.auditChain.rows, 10);
    assert.equal(rec.checks.auditChain.hashedRows, 8);
    assert.equal(rec.checks.auditChain.preChainUnhashedRows, 2);
    assert.equal(rec.checks.auditChain.seqGaps, 2);
    assert.equal(rec.checks.auditChain.upperCaseUuidRows, 0, "every row verified in the spelling the table holds");
    assert.equal(rec.checks.auditChain.failures.total, 0);
    assert.equal(rec.checks.auditChain.firstFailure, null);
    assert.equal(rec.checks.auditChain.cannotVerify, null);
    assert.equal(rec.auditChainVerifierSha256, createHash("sha256").update(readFileSync(AUDIT_VERIFIER)).digest("hex"), "the receipt names the verifier that judged the rows");
    // rows were streamed (cursor), in the verifier's own export query, never buffered
    assert.match(r.log, /^psql .*-v FETCH_COUNT=2000/m);
    assert.match(r.log, /^psql-sql SELECT json_build_object\(.* FROM audit_events e ORDER BY e\.seq, e\.id;$/m);
    // the hash-chain path never runs the weaker sequence-only query
    assert.ok(!/lag\(seq\)/.test(r.log), "no lag(seq) fallback on a hash-chained table");
    // the receipt still verifies at the promotion gate
    const dir = join(base, "receipts");
    const v = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", join(dir, "latest.json"), "--image-digest", GOOD_DIGEST, "--max-age-hours", "1"], { encoding: "utf8" });
    assert.equal(v.status, 0, v.stderr);
    // …including a gate that demands audit CONTENT verification
    const strict = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", join(dir, "latest.json"), "--image-digest", GOOD_DIGEST, "--max-age-hours", "1", "--require-audit-content-verification"], { encoding: "utf8" });
    assert.equal(strict.status, 0, strict.stderr);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("hash-chained audit_events: a row whose writer spelled a uuid in upper case passes and is counted in the receipt; a changed uuid on that row still fails", () => {
  const base = fresh();
  try {
    // The append hashes the value it was given; the uuid column holds
    // PostgreSQL's lower-case form of it.
    const tenant = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
    const { builder } = representativeChain();
    builder.append({ tenantId: tenant.toUpperCase(), userId: null, eventType: "tenant.viewed", resourceType: "tenant", resourceId: tenant.toUpperCase(), details: {}, ipAddress: null, userAgent: null });
    const spelled = builder.rows[builder.rows.length - 1];
    spelled.tenant_id = tenant;
    let r = run(base, auditFixture(base, builder.rows));
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /audit_events: hash chain verified — 11 rows, 9 hashed rows recomputed from content and linked, 2 pre-chain rows without a hash, 2 lawful seq gap\(s\), 1 row\(s\) whose writer spelled a uuid in upper case/);
    let rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.checks.auditChain.contentVerified, true);
    assert.equal(rec.checks.auditChain.upperCaseUuidRows, 1);
    assert.equal(rec.checks.auditChain.failures.total, 0);

    // the same row with another tenant written over it
    const rows = cloneRows(builder.rows);
    rows[rows.length - 1].tenant_id = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4e";
    r = run(base, auditFixture(base, rows));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`audit-chain: FAIL check=content-hash seq=${spelled.seq} id=${spelled.id}`));
    rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "failed");
    assert.equal(rec.checks.auditChain.contentVerified, false);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("hash-chained audit_events: altered content with hash/prev_hash untouched FAILS the drill (the #443 review case), redacted", () => {
  const base = fresh();
  try {
    const SECRET = "SENTINEL-AUDIT-PAYLOAD";
    const { builder, tenantA, user } = representativeChain();
    const rows = cloneRows(builder.rows);
    const victim = rows.find((x) => x.event_type === "integration.connected");
    victim.details = { provider: SECRET };
    const r = run(base, auditFixture(base, rows));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`audit-chain: FAIL check=content-hash seq=${victim.seq} id=${victim.id}`));
    assert.match(r.stderr, new RegExp(`FAIL: audit chain FAILED verification after restore: 1 failed check\\(s\\) on 1 row\\(s\\) — 1 content-hash mismatch\\(es\\), 0 broken hash-chain link\\(s\\), 0 missing or malformed hash\\(es\\), 0 duplicate seq; first at seq ${victim.seq} \\(content-hash\\)`));
    const { bytes, json: rec } = latestReceipt(base);
    assert.equal(rec.outcome, "failed");
    assert.equal(rec.checks.auditChainGaps, 1);
    assert.equal(rec.checks.auditChain.contentVerified, false);
    assert.deepEqual(rec.checks.auditChain.firstFailure, { seq: victim.seq, id: victim.id, check: "content-hash" });
    assert.equal(rec.checks.auditChain.failures["content-hash"], 1);
    // diagnostics and receipt: ids, seq and the failed check — never payload, tenant/user ids or hashes
    const everything = r.stdout + r.stderr + bytes.toString("utf8");
    for (const needle of [SECRET, tenantA, user, victim.hash, victim.prev_hash, "203.0.113.7", "synthetic-agent"]) {
      assert.ok(!everything.includes(needle), `leaked ${needle.slice(0, 16)}`);
    }
    // a failed receipt is refused by the promotion gate
    const v = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", join(base, "receipts", "latest.json"), "--image-digest", GOOD_DIGEST, "--max-age-hours", "1"], { encoding: "utf8" });
    assert.equal(v.status, 1);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("hash-chained audit_events: a removed row, a relinked row and an altered hash each fail the drill", () => {
  const base = fresh();
  try {
    const { builder } = representativeChain();
    const hashed = (rows) => rows.filter((x) => x.hash);

    let rows = cloneRows(builder.rows);
    rows.splice(rows.indexOf(hashed(rows)[3]), 1);
    let r = run(base, auditFixture(base, rows));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /1 failed check\(s\) on 1 row\(s\) — 0 content-hash mismatch\(es\), 1 broken hash-chain link\(s\)/);
    assert.equal(latestReceipt(base).json.checks.auditChainGaps, 1);
    assert.equal(latestReceipt(base).json.checks.auditChain.firstFailure.check, "prev-hash-link");

    rows = cloneRows(builder.rows);
    rows.splice(rows.indexOf(hashed(rows)[3]), 1);
    hashed(rows)[3].prev_hash = hashed(rows)[2].hash; // hide the removal
    r = run(base, auditFixture(base, rows));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /1 content-hash mismatch\(es\), 0 broken hash-chain link\(s\)/);

    rows = cloneRows(builder.rows);
    hashed(rows)[1].hash = "e".repeat(64);
    r = run(base, auditFixture(base, rows));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /2 failed check\(s\) on 2 row\(s\) — 1 content-hash mismatch\(es\), 1 broken hash-chain link\(s\)/);

    // a hash removed while its prev_hash was left behind
    rows = cloneRows(builder.rows);
    hashed(rows)[4].hash = null;
    r = run(base, auditFixture(base, rows));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /1 missing or malformed hash\(es\)/);
    assert.equal(latestReceipt(base).json.outcome, "failed");
    assert.equal(latestReceipt(base).json.checks.auditChain.firstFailure.check, "malformed-hash");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("hash-chained audit_events: a failed, truncated or dying row export never verifies (fail closed)", () => {
  const base = fresh();
  try {
    const { builder } = representativeChain();
    const fx = auditFixture(base, builder.rows);

    // the export query itself errors: nothing reaches the verifier
    let r = run(base, { ...fx, FAKE_PSQL_FAIL_ON: "json_build_object" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /FAIL: audit chain could not be verified after restore: row stream carried 0 row\(s\) but the table holds 10 — truncated or changed while it was read — failing closed/);
    assert.equal(latestReceipt(base).json.outcome, "failed");
    assert.equal(latestReceipt(base).json.checks.auditChain.contentVerified, false);
    assert.match(latestReceipt(base).json.checks.auditChain.cannotVerify, /truncated or changed/);

    // the stream stops short of the table's row count
    r = run(base, auditFixture(base, builder.rows.slice(0, 7), { count: 10 }));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /row stream carried 7 row\(s\) but the table holds 10/);

    // psql delivers every row and then dies: the rows verified, the export did not
    auditFixture(base, builder.rows); // (the truncated case above rewrote the rows file)
    r = run(base, { ...fx, FAKE_AUDIT_EXPORT_DIES: "1" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /FAIL: audit-chain row export failed \(SQL error\)/);
    assert.equal(latestReceipt(base).json.outcome, "failed");

    // the earlier schema / shape / count queries fail closed as well
    for (const [on, msg] of [
      ["information_schema.columns", /audit-chain schema query failed \(SQL error\)/],
      ["data_type", /audit-chain schema query failed \(SQL error\)|audit-chain shape query failed \(SQL error\)/],
      ["audit_chain_rows", /audit-chain row count failed \(SQL error\)/],
    ]) {
      r = run(base, { ...fx, FAKE_PSQL_FAIL_ON: on });
      assert.equal(r.status, 1, `${on}: ${r.stderr}`);
      assert.match(r.stderr, msg);
    }
    // a count that is not a number, and a schema probe answering garbage
    r = run(base, { ...fx, FAKE_AUDIT_ROW_COUNT: "many" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /audit-chain row count returned an unexpected answer — failing closed/);
    r = run(base, { ...fx, FAKE_AUDIT_HASH_COLUMNS: "t" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /audit-chain schema query returned an unexpected answer — refusing to guess the audit_events shape/);

    // every row stripped of hash AND prev_hash: not "10 pre-chain rows", a refusal
    const stripped = cloneRows(builder.rows).map((x) => ({ ...x, hash: null, prev_hash: null }));
    r = run(base, auditFixture(base, stripped));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /none of its 10 row\(s\) carries a hash — nothing could be verified — failing closed/);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("a half hash-chain schema (only one of prev_hash/hash) fails closed — it never takes the legacy sequence check", () => {
  const base = fresh();
  try {
    for (const only of ["hash", "prev_hash"]) {
      const r = run(base, { FAKE_AUDIT_HASH_COLUMNS: only });
      assert.equal(r.status, 1, r.stderr);
      assert.match(r.stderr, new RegExp(`FAIL: audit_events carries the '${only}' column but not both prev_hash and hash — a half hash-chain schema cannot be verified, and the legacy sequence-only check is refused for it`));
      assert.ok(!/lag\(seq\)/.test(r.log), "the legacy query was never run");
      assert.ok(!/json_build_object/.test(r.log), "no row was exported");
      const rec = latestReceipt(base).json;
      assert.equal(rec.outcome, "failed");
      assert.equal(rec.checks.auditChain.mode, "refused-half-schema");
      assert.equal(rec.checks.auditChainGaps, null);
      writeFileSync(join(base, "fake.log"), "");
    }
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("a hash chain of a shape the drill does not understand (the web BFF's per-tenant audit_events, a drifted column) is refused, not mis-verified", () => {
  const base = fresh();
  try {
    const { builder } = representativeChain();
    let r = run(base, auditFixture(base, builder.rows, { shape: WEB_BFF_SHAPE_LINES }));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /FAIL: audit_events carries prev_hash\/hash but is not a table shape this drill can verify \(unsupported audit_events shape: missing column\(s\): user_id, on_behalf_of_id, event_type, .*unexpected column\(s\): action, actor_id, .*seq is integer \(expected bigint\).*\) — refusing to verify, or to pass, an unknown hash chain/);
    assert.ok(!/json_build_object/.test(r.log), "no row of an unknown shape was read");
    assert.ok(!/lag\(seq\)/.test(r.log));
    let rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "failed");
    assert.equal(rec.checks.auditChain.mode, "refused-unsupported-shape");

    writeFileSync(join(base, "fake.log"), "");
    r = run(base, auditFixture(base, builder.rows, { shape: [...CANONICAL_SHAPE_LINES, "actor_role:text"] }));
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /unexpected column\(s\): actor_role/);
    assert.ok(!/json_build_object/.test(r.log));
    rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "failed");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("a hash-chained table without the verifier or without node fails closed — never a linkage-only or sequence-only pass", () => {
  const base = fresh();
  try {
    const { builder } = representativeChain();
    const fx = auditFixture(base, builder.rows);

    // the drill script alone, as an image built without the verifier would carry it
    const lone = join(base, "image-without-verifier");
    mkdirSync(lone);
    writeFileSync(join(lone, "verify-restore.sh"), readFileSync(SCRIPT));
    let res = spawnSync("bash", [join(lone, "verify-restore.sh")], { encoding: "utf8", env: env(base, fx) });
    assert.equal(res.status, 1, res.stderr);
    assert.match(res.stderr, /FAIL: audit_events carries a hash chain but the audit-chain verifier is not installed next to the drill script — row content cannot be recomputed, and a linkage-only pass is refused/);
    assert.equal(latestReceipt(base).json.outcome, "failed");
    assert.equal(latestReceipt(base).json.checks.auditChain.contentVerified, false);

    // an environment variable cannot point the drill at another "verifier"
    const decoy = join(base, "always-ok.mjs");
    writeFileSync(decoy, 'process.stdout.write(JSON.stringify({kind:"aivo-audit-chain-verification",ok:true,rows:10,failures:{total:0}})+"\\n");\n');
    const tampered = cloneRows(builder.rows);
    tampered.find((x) => x.event_type === "auth.logout").event_type = "auth.rewritten";
    const r = run(base, { ...auditFixture(base, tampered), AUDIT_CHAIN_VERIFIER: decoy });
    assert.equal(r.status, 1, "AUDIT_CHAIN_VERIFIER from the environment must be ignored");
    assert.match(r.stderr, /1 content-hash mismatch\(es\)/);

    // no node on PATH (only meaningful where node does not share a directory
    // with the tools the drill needs)
    const nodeless = (process.env.PATH ?? "").split(":").filter((d) => d && !existsSync(join(d, "node")));
    const have = (tool) => nodeless.some((d) => existsSync(join(d, tool)));
    if (["bash", "jq", "sha256sum", "openssl", "realpath", "date"].every(have)) {
      res = spawnSync("bash", [SCRIPT], { encoding: "utf8", env: { ...env(base, fx), PATH: `${join(base, "fakebin")}:${nodeless.join(":")}` } });
      assert.equal(res.status, 1, res.stderr);
      assert.match(res.stderr, /FAIL: audit_events carries a hash chain but this image has no node runtime — row content cannot be recomputed, and a linkage-only pass is refused/);
      assert.equal(latestReceipt(base).json.outcome, "failed");
    }
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("legacy audit_events (no hash columns) keeps the sequence-contiguity check and is reported as legacy, content NOT verified", () => {
  const base = fresh();
  try {
    const pass = run(base);
    assert.equal(pass.status, 0, pass.stderr);
    assert.match(pass.stderr, /audit_events: LEGACY schema \(no prev_hash\/hash columns\) — sequence-contiguity check only; row content is NOT verified/);
    let rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "passed");
    assert.equal(rec.checks.auditChainGaps, 0);
    assert.deepEqual(rec.checks.auditChain, { mode: "legacy-seq", contentVerified: false, sequenceGaps: 0 });
    assert.match(pass.log, /lag\(seq\)/);
    assert.ok(!/json_build_object/.test(pass.log), "the legacy path needs neither node nor the verifier");
    // The legacy receipt is ordinary evidence for a gate that does not demand
    // content verification, and is refused by one that does.
    const receiptPath = join(base, "receipts", "latest.json");
    const lax = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", receiptPath, "--image-digest", GOOD_DIGEST, "--max-age-hours", "1"], { encoding: "utf8" });
    assert.equal(lax.status, 0, lax.stderr);
    const strict = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", receiptPath, "--image-digest", GOOD_DIGEST, "--max-age-hours", "1", "--require-audit-content-verification"], { encoding: "utf8" });
    assert.equal(strict.status, 1, strict.stdout + strict.stderr);
    assert.match(strict.stderr, /audit content verification is required but the receipt records audit mode "legacy-seq"/);

    const gap = run(base, { FAKE_AUDIT_SEQ_GAPS: "2" });
    assert.equal(gap.status, 1, gap.stderr);
    assert.match(gap.stderr, /audit chain has 2 sequence gaps after restore/);
    rec = latestReceipt(base).json;
    assert.equal(rec.outcome, "failed");
    assert.equal(rec.checks.auditChainGaps, 2);
    assert.deepEqual(rec.checks.auditChain, { mode: "legacy-seq", contentVerified: false, sequenceGaps: 2 });

    const sqlErr = run(base, { FAKE_PSQL_FAIL_ON: "lag(seq)" });
    assert.equal(sqlErr.status, 1, sqlErr.stderr);
    assert.match(sqlErr.stderr, /audit-chain query failed \(SQL error\)/);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});


// ── P8: the web BFF database's audit chain (owner accepted the recommended default on 2026-11-15) ──
const WEB_FROM = "2026-11-20T00:00:00Z";
function webFixture(base, rows, { shape = WEB_BFF_SHAPE_LINES, count = rows.length, db = "aivo_web", from = WEB_FROM } = {}) {
  const rowsFile = join(base, "web-audit-rows.ndjson");
  const shapeFile = join(base, "web-audit-shape.txt");
  writeFileSync(rowsFile, ndjson(rows));
  writeFileSync(shapeFile, `${shape.join("\n")}\n`);
  return {
    RECOVERY_WEB_DB: db,
    ...(from === null ? {} : { RECOVERY_WEB_AUDIT_VERIFY_FROM: from }),
    FAKE_WEB_DB: db, FAKE_WEB_SHAPE_FILE: shapeFile, FAKE_WEB_ROWS_FILE: rowsFile, FAKE_WEB_ROW_COUNT: String(count),
  };
}
const webChains = () => [...webTenantRows("tenant-a", 3), ...webTenantRows("tenant-b", 2, { startSeq: 5, anchorPrev: "c".repeat(64) })];

test("P8: without RECOVERY_WEB_DB the drill is unchanged and the receipt records no web chain", () => {
  const base = fresh();
  try {
    const { builder } = representativeChain();
    const r = run(base, auditFixture(base, builder.rows));
    assert.equal(r.status, 0, r.stderr);
    const rec = latestReceipt(base).json;
    assert.equal(rec.checks.webAuditChain, null);
    assert.ok(!/-d aivo_web/.test(r.log), "no second database is queried");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("P8: RECOVERY_WEB_DB without a start point does NOT verify the web chain and the receipt says so", () => {
  const base = fresh();
  try {
    const { builder } = representativeChain();
    const r = run(base, { ...auditFixture(base, builder.rows), ...webFixture(base, webChains(), { from: null }) });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /aivo_web audit_events: NOT verified — RECOVERY_WEB_AUDIT_VERIFY_FROM/);
    assert.deepEqual(latestReceipt(base).json.checks.webAuditChain, { db: "aivo_web", profile: "aivo_web", mode: "not-enabled", contentVerified: false });
    assert.ok(!/-d aivo_web/.test(r.log), "nothing is read from the web database while it is not enabled");
    const v = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", join(base, "receipts", "latest.json"), "--image-digest", GOOD_DIGEST, "--max-age-hours", "1"], { encoding: "utf8" });
    assert.equal(v.status, 0, v.stderr);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("P8: with a start point the web chain is recomputed by content from it; the receipt records it and still verifies at the gate", () => {
  const base = fresh();
  try {
    const { builder } = representativeChain();
    const r = run(base, { ...auditFixture(base, builder.rows), ...webFixture(base, webChains()) });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /aivo_web audit_events: verified — 5 row\(s\) since 2026-11-20T00:00:00Z in 2 tenant chain\(s\)/);
    const web = latestReceipt(base).json.checks.webAuditChain;
    assert.equal(web.db, "aivo_web");
    assert.equal(web.mode, "hash-chain");
    assert.equal(web.contentVerified, true);
    assert.equal(web.verifyFrom, WEB_FROM);
    assert.equal(web.rows, 5);
    assert.equal(web.tenants, 2);
    assert.equal(web.failures.total, 0);
    assert.match(r.log, /^psql .*-d aivo_web .*-v FETCH_COUNT=2000/m, "the web rows are streamed from the web database");
    assert.match(r.log, new RegExp(`^psql-sql WITH start AS \\(SELECT tenant_id, min\\(seq\\) AS first_seq FROM audit_events WHERE created_at >= '${WEB_FROM}'::timestamptz GROUP BY tenant_id\\) SELECT json_build_object\\('tenant_id'.* WHERE e\\.seq >= s\\.first_seq ORDER BY`, "m"));
    for (const secret of ["tenant-a", "tenant-b", "actor-", "subject-"]) assert.ok(!r.stderr.includes(secret) && !latestReceipt(base).bytes.toString().includes(secret), secret);
    const v = spawnSync("node", [RECEIPT_VERIFIER, "--receipt", join(base, "receipts", "latest.json"), "--image-digest", GOOD_DIGEST, "--max-age-hours", "1"], { encoding: "utf8" });
    assert.equal(v.status, 0, v.stderr);
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

test("P8: an altered, forked or truncated web chain, a foreign shape and a missing web database each FAIL the drill", () => {
  const cases = [
    ["content altered", () => { const rows = webChains(); rows[1].action = "learner.delete"; return { rows }; }, /web BFF audit chain FAILED verification after restore: 1 failed check\(s\) on 1 row\(s\) — 1 content-hash/],
    ["fork", () => { const rows = webChains(); rows.splice(2, 0, { ...rows[1], id: "00000000-0000-4000-8000-000000000099" }); return { rows }; }, /forked seq/],
    ["truncated export", () => ({ rows: webChains(), count: 6 }), /web BFF audit chain could not be verified after restore: row stream carried 5 row\(s\) but the table holds 6/],
    ["platform shape in the web database", () => ({ rows: webChains(), shape: CANONICAL_SHAPE_LINES }), /web BFF audit_events in 'aivo_web' is not the shape this drill can verify/],
    ["web database absent from the backup", () => ({ rows: webChains(), missing: true }), /the web BFF database 'aivo_web' could not be queried in the restored cluster/],
  ];
  for (const [label, make, message] of cases) {
    const base = fresh();
    try {
      const { builder } = representativeChain();
      const c = make();
      const extra = { ...auditFixture(base, builder.rows), ...webFixture(base, c.rows, { ...(c.count ? { count: c.count } : {}), ...(c.shape ? { shape: c.shape } : {}) }), ...(c.missing ? { FAKE_WEB_DB_MISSING: "1" } : {}) };
      const r = run(base, extra);
      assert.notEqual(r.status, 0, label);
      assert.match(r.stderr, message, `${label}: ${r.stderr.split("\n").filter((l) => /FAIL|could not|not the shape/.test(l)).join(" | ")}`);
      const rec = latestReceipt(base).json;
      assert.equal(rec.outcome, "failed", label);
      for (const secret of ["tenant-a", "tenant-b", "actor-", "subject-"]) assert.ok(!r.stderr.includes(secret), `${label}: ${secret}`);
    } finally {
      killLeftoverPids(base);
      rmSync(base, { recursive: true, force: true });
    }
  }
});

test("P8: a malformed start point, a start point without a web database, or the web database named as RECOVERY_DB is refused in preflight", () => {
  for (const [label, extra, message] of [
    ["date only", { RECOVERY_WEB_DB: "aivo_web", RECOVERY_WEB_AUDIT_VERIFY_FROM: "2026-11-20" }, /RECOVERY_WEB_AUDIT_VERIFY_FROM must be an RFC3339 UTC instant/],
    ["offset", { RECOVERY_WEB_DB: "aivo_web", RECOVERY_WEB_AUDIT_VERIFY_FROM: "2026-11-20T00:00:00+01:00" }, /RFC3339 UTC instant/],
    ["injection", { RECOVERY_WEB_DB: "aivo_web", RECOVERY_WEB_AUDIT_VERIFY_FROM: "2026-11-20T00:00:00Z' OR '1'='1" }, /RFC3339 UTC instant/],
    ["no database", { RECOVERY_WEB_AUDIT_VERIFY_FROM: WEB_FROM }, /RECOVERY_WEB_AUDIT_VERIFY_FROM is set but RECOVERY_WEB_DB is not/],
    ["same database", { RECOVERY_WEB_DB: "aivo", RECOVERY_WEB_AUDIT_VERIFY_FROM: WEB_FROM }, /names the same database as RECOVERY_DB/],
    ["bad identifier", { RECOVERY_WEB_DB: "aivo-web;drop", RECOVERY_WEB_AUDIT_VERIFY_FROM: WEB_FROM }, /lower-case database identifier/],
  ]) {
    const base = fresh();
    try {
      const r = run(base, extra);
      assert.notEqual(r.status, 0, label);
      assert.match(r.stderr, message, label);
      assert.ok(!/^pg_ctl /m.test(r.log) && !/^pgbackrest .*restore/m.test(r.log), `${label}: refused before any restore`);
    } finally {
      killLeftoverPids(base);
      rmSync(base, { recursive: true, force: true });
    }
  }
});
