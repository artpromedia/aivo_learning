// =============================================================================
// verify-restore-c08-verify1-probe.test.mjs  (C08 verification round 1 probes)
// -----------------------------------------------------------------------------
// Sharper refutation attempts against infra/backup/verify-restore.sh and the
// promotion gate (scripts/ci/verify-restore-receipt.mjs) than the shipped
// harnesses make. Fake-command style (no real Postgres needed):
//
//   1. basebackup-archive: a base backup whose pg_wal is a SYMLINK (the layout
//      `pg_basebackup --waldir=<dir>` produces) — the drill must never write
//      through it into a path outside its own drill directory (the symlink
//      target is the backup's OWN WAL directory, i.e. an input). Expected:
//      refusal like the tablespace-link refusal, nothing created outside.
//   2. gate: a FRESH, signed, PASSED point-in-time receipt whose target (and
//      last replayed commit) is 60 days old must NOT satisfy the promotion
//      gate — otherwise a manual/misconfigured PITR drill at any old target
//      escapes the RPO bound that a "latest" drill is held to.
//   3. pgbackrest source with a POSIX repository: the repository path
//      (PGBACKREST_REPO1_PATH) is a source/input path; a scratch root inside
//      it must be refused like PGDATA / the WAL archive dir are.
//
// Run: node --test scripts/ci/__tests__/verify-restore-c08-verify1-probe.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { verifyRestoreReceipt } from "../verify-restore-receipt.mjs";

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

const FAKE_PSQL = `#!/usr/bin/env bash
set -u
printf 'psql %s\\n' "$*" >> "$FAKE_LOG"
sql=""
while [ $# -gt 0 ]; do case "$1" in -c) sql="$2"; shift 2;; *) shift;; esac; done
[ -z "$sql" ] && sql="$(cat)"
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
    ["pg_controldata", "#!/usr/bin/env bash\necho 'max_connections setting:              100'\n"],
  ]) {
    writeFileSync(join(bin, name), body);
    chmodSync(join(bin, name), 0o755);
  }
  return bin;
}

function run(base, extra = {}) {
  const bin = join(base, "fakebin");
  const log = join(base, "fake.log");
  if (!existsSync(log)) writeFileSync(log, "");
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(DATABASE_URL|PG[A-Z_]*|STAGING_DB_[A-Z_]*|RECOVERY_[A-Z_]*|RESTORE_[A-Z_]*|KUBERNETES_[A-Z_]*)$/.test(k))),
    PATH: `${bin}:${process.env.PATH}`,
    PG_BIN: bin,
    FAKE_LOG: log,
    RECOVERY_IMAGE_DIGEST: GOOD_DIGEST,
    RESTORE_SENTINEL: "tenants:id:11111111-1111-4111-8111-111111111111",
    RESTORE_RECEIPT_DIR: join(base, "receipts"),
    RESTORE_SCRATCH_ROOT: join(base, "scratch"),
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

// A minimal pg_basebackup -Fp layout whose pg_wal is a symlink (--waldir).
function baseBackupWithWalSymlink(dir, walTarget) {
  mkdirSync(join(dir, "global"), { recursive: true });
  mkdirSync(join(dir, "base"), { recursive: true });
  mkdirSync(join(dir, "pg_tblspc"), { recursive: true });
  writeFileSync(join(dir, "PG_VERSION"), "16\n");
  writeFileSync(join(dir, "postgresql.conf"), "max_connections = 100\n");
  writeFileSync(join(dir, "postgresql.auto.conf"), "# restored\n");
  writeFileSync(
    join(dir, "backup_label"),
    "START WAL LOCATION: 0/2000028 (file 000000010000000000000002)\nCHECKPOINT LOCATION: 0/2000060\nBACKUP METHOD: streamed\nSTART TIME: 2026-09-21 01:00:00 UTC\nLABEL: pg_basebackup base backup\n"
  );
  writeFileSync(join(dir, "backup_manifest"), JSON.stringify({ "WAL-Ranges": [{ Timeline: 1, "Start-LSN": "0/2000028", "End-LSN": "0/3000100" }] }));
  symlinkSync(walTarget, join(dir, "pg_wal"));
}

test("C08 verify-1 probe: a base backup with a SYMLINKED pg_wal (pg_basebackup --waldir layout) must not make the drill write outside its drill directory", () => {
  const base = mkdtempSync(join(tmpdir(), "c08-v1-probe-"));
  makeFakes(base);
  try {
    // the symlink target is the backup's own WAL dir — an INPUT of the drill
    const outsideWal = join(base, "backup-waldir");
    mkdirSync(outsideWal, { mode: 0o700 });
    writeFileSync(join(outsideWal, "keep"), "backup wal dir — must stay untouched\n");
    const backup = join(base, "backup");
    baseBackupWithWalSymlink(backup, outsideWal);
    const archive = join(base, "wal-archive");
    mkdirSync(archive);
    writeFileSync(join(archive, "000000010000000000000003"), "wal bytes\n");
    const before = readdirSync(outsideWal).sort();

    const r = run(base, {
      RESTORE_SOURCE: "basebackup-archive",
      RESTORE_BASEBACKUP_DIR: backup,
      RESTORE_WAL_ARCHIVE_DIR: archive,
    });
    // Whatever the outcome, NOTHING may have been created through the symlink.
    const after = readdirSync(outsideWal).sort();
    assert.deepEqual(after, before, `the drill wrote through the restored pg_wal symlink into ${outsideWal} (created: ${after.filter((e) => !before.includes(e)).join(", ")})`);
    assert.ok(!existsSync(join(outsideWal, "archive_status")), "archive_status created outside the drill directory");
    // and the drill must have REFUSED the backup (a restored symlink pointing
    // outside the drill dir is the same class as a tablespace link)
    assert.equal(r.status, 1, `expected a refusal, got exit ${r.status}:\n${r.stderr}`);
    assert.match(r.stderr, /symlink|refus/i);
    assert.deepEqual(existsSync(join(base, "scratch")) ? readdirSync(join(base, "scratch")) : [], [], "drill dir cleaned up");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});

// ── gate: PITR receipts are exempt from the RPO bound ──────────────────────
const DR_DIGEST = `sha256:${"d".repeat(64)}`;
const KEY = "gate-probe-key";

function pack(receipt) {
  const bytes = Buffer.from(`${JSON.stringify(receipt, null, 2)}\n`, "utf8");
  return {
    receiptBytes: bytes,
    sha256Sidecar: `${createHash("sha256").update(bytes).digest("hex")}\n`,
    hmacSidecar: `${createHmac("sha256", KEY).update(bytes).digest("hex")}\n`,
  };
}

function oldTargetPitrReceipt(daysOld) {
  const now = Date.now();
  const target = new Date(now - daysOld * 86_400_000);
  const targetIso = target.toISOString();
  const targetPg = `${targetIso.slice(0, 10)} ${targetIso.slice(11, 19)}+00`;
  const lastReplay = new Date(target.getTime() - 2_000).toISOString();
  return {
    schemaVersion: 1,
    kind: "aivo-restore-drill-receipt",
    drillId: "20260921T040000Z-42-abcdef01",
    outcome: "passed",
    detail: "restore verified against a booted recovery instance of backup 20260722-010000F",
    stanza: "aivo",
    recoveryDb: "aivo",
    restoreSource: "pgbackrest",
    requestedTarget: { type: "time", time: targetPg },
    backup: {
      label: "20260722-010000F",
      type: "full",
      timestampStart: "2026-07-22T01:00:00Z",
      timestampStop: "2026-07-22T01:04:00Z",
      lsnStart: "5/1A000028",
      lsnStop: "5/1A0F0000",
      manifestSha256: null,
      walArchiveMin: "000000010000000500000001",
      walArchiveMax: "00000001000000050000001B",
      backupLabelFile: { label: "pgBackRest backup started at 2026-07-22 01:00:00", startWal: "5/1A000028", startTime: "2026-07-22 01:00:00 UTC", checkpoint: "5/1A000060" },
    },
    recovered: {
      lsn: "5/1A100000",
      lastReplayTimestamp: lastReplay,
      timelineId: "2",
      lastReplayedWalSegment: "000000020000000500000010",
      backupStopLsnReached: true,
      archiveEndReached: null,
      promotedAt: new Date(now - 60_000).toISOString(),
      inRecovery: false,
      targetReached: true,
      secondsBeforeTarget: 2,
      recoveryStopLine: "recovery stopping before commit of transaction 742",
    },
    measured: { drillStartedAt: new Date(now - 400_000).toISOString(), restoreSeconds: 240.5, bootSeconds: 120.2, verifySeconds: 9.7, rtoSeconds: 360.7, totalSeconds: 371.1, recoveryLagSeconds: daysOld * 86_400, maxRecoveryLagSeconds: null },
    checks: {
      migrationJournal: true,
      requiredTables: [
        { table: "tenants", rows: 812 },
        { table: "learners", rows: 30412 },
        { table: "iep_profiles", rows: 2104 },
        { table: "audit_events", rows: 9812311 },
      ],
      sentinels: [{ table: "tenants", column: "id", value: "6e0d6c1e-3a3d-4a2b-9c48-2f0c2b0c1a11", rows: 1, found: true }],
      sentinelsAbsent: [],
      orphanLearners: 0,
      auditChainGaps: 0,
    },
    image: { digest: DR_DIGEST, repository: "ghcr.io/artpromedia/aivo-pgbackrest" },
    scriptSha256: "9".repeat(64),
    releaseCommit: "ab".repeat(20),
    credentials: { sourceConnectionCredentialsPresent: false, repositoryAccess: "read-only" },
    host: "backup-restore-verify-x",
    scratchRoot: "/var/lib/aivo-restore/scratch",
    drillDir: "/var/lib/aivo-restore/scratch/drill-20260921T040000Z-42-abcdef01",
    generatedAt: new Date(now - 30 * 60_000).toISOString(),
  };
}

test("C08 verify-1 probe: a fresh, signed, PASSED point-in-time receipt whose target is 60 days old must not satisfy the promotion gate (RPO bound escapable via PITR)", () => {
  const args = { hmacKey: KEY, requireSignature: true, acceptedImageDigests: [DR_DIGEST], expectedStanza: "aivo", maxAgeHours: 48, maxRecoveryLagHours: 26 };
  // a recent PITR target (2h ago) is legitimate evidence and must still pass
  const recent = verifyRestoreReceipt({ ...pack(oldTargetPitrReceipt(2 / 24)), ...args });
  assert.equal(recent.ok, true, recent.errors.join("; "));
  // a 60-day-old target proves nothing about the last 60 days of backups/WAL
  const ancient = verifyRestoreReceipt({ ...pack(oldTargetPitrReceipt(60)), ...args });
  assert.equal(ancient.ok, false, "a 60-day-old PITR target passed the promotion gate as fresh restore evidence");
  assert.ok(ancient.errors.some((e) => /RPO|target/i.test(e)), ancient.errors.join("; "));
});

// ── pgbackrest source: posix repository path is a source/input path ────────
test("C08 verify-1 probe: with a POSIX repository, a scratch root inside PGBACKREST_REPO1_PATH is refused like any other source path", () => {
  const base = mkdtempSync(join(tmpdir(), "c08-v1-probe-"));
  makeFakes(base);
  try {
    const repo = join(base, "repo");
    mkdirSync(join(repo, "archive", "aivo"), { recursive: true });
    mkdirSync(join(repo, "backup", "aivo"), { recursive: true });
    const r = run(base, {
      PGBACKREST_REPO1_TYPE: "posix",
      PGBACKREST_REPO1_PATH: repo,
      RESTORE_SCRATCH_ROOT: join(repo, "scratch"),
    });
    assert.equal(r.status, 1, `expected a refusal, got exit ${r.status}:\n${r.stderr}`);
    assert.match(r.stderr, /overlaps a protected source\/input path/);
    assert.ok(!existsSync(join(repo, "scratch")), "nothing was created inside the backup repository");
    assert.ok(!/^(pg_ctl|rm) /m.test(r.log), "no pg_ctl/rm on a refusal");
  } finally {
    killLeftoverPids(base);
    rmSync(base, { recursive: true, force: true });
  }
});
