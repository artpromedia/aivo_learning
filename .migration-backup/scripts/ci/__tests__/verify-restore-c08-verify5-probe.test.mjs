// =============================================================================
// verify-restore-c08-verify5-probe.test.mjs  (C08 verification round 5 probe)
// -----------------------------------------------------------------------------
// Refutation attempt against infra/backup/verify-restore.sh's promise that the
// scratch root is "never equal to / inside / containing a source path (PGDATA,
// the pgBackRest pg-path, a POSIX/CIFS repository, the backup + WAL-archive
// inputs, RESTORE_SOURCE_PATHS)".
//
// validate_scratch_root canonicalises the ROOT (no symlink component, realpath
// == itself) but compares it with every source path TEXTUALLY, as spelled
// (path_within on the strings). A source path handed to the drill through a
// symlink — the ordinary "mounted backup disk" layout: /var/lib/pgbackrest ->
// /mnt/backup/pgbackrest, or a WAL archive reached via a link — or spelled in
// a non-normalised form that pgBackRest accepts verbatim (/srv/./pgbackrest;
// pgBackRest 2.50 keeps the spelling on its effective option line and works on
// the real directory through the kernel) therefore protects only its SPELLED
// location. A scratch root inside the REAL location is accepted: the drill
// creates its scratch root and drill directory inside the backup repository /
// WAL archive it reads from and restores the whole cluster there (proven with
// the exact script and fake commands: "created dedicated scratch root
// <real repo>/scratch", "drill directory <real repo>/scratch/drill-…").
//
// Fake-command style (no real Postgres needed): every case must be REFUSED in
// preflight with "overlaps a protected source/input path", nothing created
// inside the real repository / archive, no pgbackrest / pg_ctl / rm. When a
// real `pgbackrest` binary is on PATH the probe first proves that pgBackRest
// accepts the symlinked / non-normalised repo1-path spelling unchanged (so the
// location that needs protecting really is the canonical one).
//
// Run: node --test scripts/ci/__tests__/verify-restore-c08-verify5-probe.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const GOOD_DIGEST = `sha256:${"a5".repeat(32)}`;
const REAL_PGBACKREST = (() => {
  const r = spawnSync("bash", ["-c", "command -v pgbackrest"], { encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
})();

// A fake pgbackrest that FAILS on first use: the refusal must happen in
// preflight, before any pgbackrest call; if the script gets this far the
// scratch root has already been created inside the input and the assertions
// below catch it.
const FAKE_PGBACKREST = `#!/usr/bin/env bash
printf 'pgbackrest %s\\n' "$*" >> "$FAKE_LOG"
echo "ERROR: fake pgbackrest reached — the scratch root was accepted" >&2
exit 1
`;
const FAKE_PG_CTL = `#!/usr/bin/env bash
printf 'pg_ctl %s\\n' "$*" >> "$FAKE_LOG"
exit 1
`;
const FAKE_PSQL = `#!/usr/bin/env bash
printf 'psql %s\\n' "$*" >> "$FAKE_LOG"
exit 1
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

const cleanEnv = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(DATABASE_URL|PG[A-Z_]*|STAGING_DB_[A-Z_]*|RECOVERY_[A-Z_]*|RESTORE_[A-Z_]*|KUBERNETES_[A-Z_]*)$/.test(k))
  );

function run(base, extra = {}) {
  const bin = join(base, "fakebin");
  const log = join(base, "fake.log");
  writeFileSync(log, "");
  const env = {
    ...cleanEnv(),
    PATH: `${bin}:${process.env.PATH}`,
    PG_BIN: bin,
    FAKE_LOG: log,
    RECOVERY_IMAGE_DIGEST: GOOD_DIGEST,
    RESTORE_SENTINEL: "tenants:id:55555555-5555-4555-8555-555555555555",
    RESTORE_RECEIPT_DIR: join(base, "receipts"),
    RESTORE_SOURCE: "pgbackrest",
    ...extra,
  };
  const res = spawnSync("bash", [SCRIPT], { encoding: "utf8", env });
  return { ...res, log: readFileSync(log, "utf8") };
}

// The spelling the REAL pgBackRest keeps for --repo1-path under this env
// (null when no real binary is installed). `info` is read-only on an empty
// posix repository; rc 0 means the spelling is accepted as a repository path.
function realRepoSpelling(base, spelled) {
  if (!REAL_PGBACKREST) return null;
  const lock = join(base, "pgb-lock");
  mkdirSync(lock, { recursive: true });
  // An explicit, empty config file: without one pgBackRest reads the host's
  // /etc/pgbackrest.conf, which the distro package ships as postgres:postgres
  // 0640 — unreadable for the unprivileged CI runner user (FileOpenError, rc 41)
  // and nothing to do with the spelling under test.
  const conf = join(base, "pgb-empty.conf");
  writeFileSync(conf, "");
  const r = spawnSync(
    REAL_PGBACKREST,
    [`--config=${conf}`, "--stanza=aivo", "--repo1-type=posix", `--repo1-path=${spelled}`, "--log-level-console=debug", "--log-level-file=off", "--log-level-stderr=off", `--lock-path=${lock}`, "info"],
    { encoding: "utf8", env: cleanEnv() }
  );
  const line = `${r.stdout}\n${r.stderr}`.split("\n").find((l) => l.includes("info command begin")) ?? "";
  return { rc: r.status, effective: line.match(/--repo1-path=(\S+)/)?.[1] ?? null };
}

function repoLayout(base, name) {
  const repo = join(base, name);
  mkdirSync(join(repo, "archive", "aivo"), { recursive: true });
  mkdirSync(join(repo, "backup", "aivo"), { recursive: true });
  return repo;
}

test("C08 verify-5 probe: a source/input path reached through a symlink or spelled non-normalised protects its REAL location — a scratch root inside (or containing) the canonical repository / WAL archive is refused like the spelled path", () => {
  const base = mkdtempSync(join(tmpdir(), "c08-v5-probe-"));
  makeFakes(base);
  try {
    // Real repositories / archive and the symlinks an operator would hand the drill.
    const realRepo = repoLayout(base, "real-repo");
    const linkRepo = join(base, "link-repo");
    symlinkSync(realRepo, linkRepo);
    const realWal = join(base, "real-wal");
    mkdirSync(realWal, { recursive: true });
    const linkWal = join(base, "link-wal");
    symlinkSync(realWal, linkWal);
    const bb = join(base, "basebackup");
    mkdirSync(bb, { recursive: true });
    writeFileSync(join(bb, "PG_VERSION"), "16\n");
    // A holder whose REAL repository lives one level below (for the "containing" direction).
    const holder = join(base, "holder");
    const holderRepo = repoLayout(holder, "repo");
    const linkHolderRepo = join(base, "link-holder-repo");
    symlinkSync(holderRepo, linkHolderRepo);
    const dotRepo = join(base, ".", "real-repo"); // "<base>/./real-repo" — accepted verbatim by pgBackRest

    // pgBackRest's own behaviour, when the binary is present: the symlinked and
    // the /./ spelling are accepted unchanged (not canonicalised), so the drill
    // must protect the canonical location itself.
    for (const spelled of [linkRepo, dotRepo]) {
      const r = realRepoSpelling(base, spelled);
      if (r !== null) {
        assert.equal(r.rc, 0, `pgBackRest accepts repo1-path spelled '${spelled}'`);
        assert.equal(r.effective, spelled, `pgBackRest keeps the spelling '${spelled}' on its effective option line (no canonicalisation)`);
      }
    }

    const cases = [
      ["env PGBACKREST_REPO1_PATH via symlink, root inside the REAL repo", realRepo, join(realRepo, "scratch"), { PGBACKREST_REPO1_TYPE: "posix", PGBACKREST_REPO1_PATH: linkRepo }],
      ["config-file repo1-path via symlink, root inside the REAL repo", realRepo, join(realRepo, "scratch"), (() => {
        const conf = join(base, "pgbackrest-link.conf");
        writeFileSync(conf, `[global]\nrepo1-path=${linkRepo}\n`);
        return { PGBACKREST_CONFIG: conf };
      })()],
      ["env PGBACKREST_REPO1_PATH spelled /./ (non-normalised, accepted by pgBackRest), root inside the REAL repo", realRepo, join(realRepo, "scratch"), { PGBACKREST_REPO1_TYPE: "posix", PGBACKREST_REPO1_PATH: dotRepo }],
      ["basebackup-archive: RESTORE_WAL_ARCHIVE_DIR via symlink, root inside the REAL WAL archive", realWal, join(realWal, "scratch"), { RESTORE_SOURCE: "basebackup-archive", RESTORE_BASEBACKUP_DIR: bb, RESTORE_WAL_ARCHIVE_DIR: linkWal }],
      ["RESTORE_SOURCE_PATHS via symlink, root inside the REAL target", realRepo, join(realRepo, "scratch"), { RESTORE_SOURCE_PATHS: linkRepo }],
      ["env PGBACKREST_REPO1_PATH via symlink, root CONTAINING the REAL repo", holderRepo, holder, { PGBACKREST_REPO1_TYPE: "posix", PGBACKREST_REPO1_PATH: linkHolderRepo }],
      // control — the same real path spelled directly is already refused
      ["control: env PGBACKREST_REPO1_PATH spelled canonically, root inside it", realRepo, join(realRepo, "scratch"), { PGBACKREST_REPO1_TYPE: "posix", PGBACKREST_REPO1_PATH: realRepo }],
    ];

    for (const [label, realDir, root, env] of cases) {
      const before = spawnSync("bash", ["-c", `ls -A -- "$1"`, "_", realDir], { encoding: "utf8" }).stdout;
      const r = run(base, { ...env, RESTORE_SCRATCH_ROOT: root });
      const after = spawnSync("bash", ["-c", `ls -A -- "$1"`, "_", realDir], { encoding: "utf8" }).stdout;
      assert.equal(r.status, 1, `${label}: expected a preflight refusal (exit 1), got exit ${r.status}:\n${r.stderr}`);
      assert.match(
        r.stderr,
        /overlaps a protected source\/input path/,
        `${label}: the scratch root ${root} was ACCEPTED although the source path ${JSON.stringify(env)} resolves to ${realDir} — the drill would create its scratch root / drill directory inside the backup input and restore the whole cluster there:\n${r.stderr}`
      );
      assert.equal(after, before, `${label}: the real repository / archive listing is unchanged`);
      assert.ok(!existsSync(join(realDir, "scratch")), `${label}: nothing was created inside the real repository / archive`);
      assert.ok(!existsSync(join(holder, "drill-")), `${label}: no drill directory beside the real repository`);
      assert.ok(!/^pgbackrest /m.test(r.log), `${label}: refused before any pgbackrest call`);
      assert.ok(!/^(pg_ctl|rm) /m.test(r.log), `${label}: no pg_ctl/rm on a refusal`);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
