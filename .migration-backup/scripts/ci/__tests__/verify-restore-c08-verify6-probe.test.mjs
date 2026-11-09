// =============================================================================
// verify-restore-c08-verify6-probe.test.mjs  (C08 verification round 6 probe)
// -----------------------------------------------------------------------------
// Refutation attempt against infra/backup/verify-restore.sh's promise that a
// POSIX/CIFS pgBackRest repository is a protected source path for the scratch
// root, with repo<N>-path / repo<N>-type "read from EVERY file pgBackRest
// itself reads … plus every *.conf in PGBACKREST_CONFIG_INCLUDE_PATH (default
// <config-path>/conf.d)" and from the PGBACKREST_REPO<N>_* environment.
//
// Three spellings pgBackRest 2.50 resolves to --repo1-path=<repo> (verified on
// its effective option line, asserted below when the real binary is on PATH)
// are NOT read by the script, so the repository they name is unprotected and a
// scratch root inside it is accepted — the drill creates its scratch root and
// drill directory inside the backup repository and runs `pgbackrest info` /
// the restore there (proven with the exact script and fake commands):
//   (a) a DOTFILE in the include dir (conf.d/.10-repo.conf, or
//       PGBACKREST_CONFIG_INCLUDE_PATH/.repo.conf): pgBackRest lists every
//       include entry whose name ends in `.conf`; the script's bash glob
//       "$inc"/*.conf skips names starting with `.` (no dotglob);
//   (b) the UN-INDEXED environment spelling PGBACKREST_REPO_PATH (and
//       PGBACKREST_REPO_TYPE), which pgBackRest maps to repo1; the script only
//       reads PGBACKREST_REPO<N>_PATH;
//   (c) the UN-INDEXED config keys repo-path / repo-type (pgBackRest's
//       pre-2.x spelling, still mapped to repo1); the script's sed key is the
//       literal repo1-path / repo1-type.
// Each case must be REFUSED in preflight with "overlaps a protected
// source/input path", nothing created inside the repository, no pgbackrest /
// pg_ctl / rm. The indexed / visible-file controls are already refused.
//
// C08_VERIFY_RESTORE_SCRIPT=<path> points the probe at a copy of the script
// (used to verify a candidate fix without touching the repository file).
//
// Run: node --test scripts/ci/__tests__/verify-restore-c08-verify6-probe.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = process.env.C08_VERIFY_RESTORE_SCRIPT || join(ROOT, "infra", "backup", "verify-restore.sh");
const GOOD_DIGEST = `sha256:${"a5".repeat(32)}`;
const REAL_PGBACKREST = (() => {
  const r = spawnSync("bash", ["-c", "command -v pgbackrest"], { encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
})();

// A fake pgbackrest that FAILS on first use: the refusal must happen in
// preflight, before any pgbackrest call; if the script gets this far the
// scratch root has already been created inside the repository.
const FAKE_PGBACKREST = `#!/usr/bin/env bash
printf 'pgbackrest %s\\n' "$*" >> "$FAKE_LOG"
echo "ERROR: fake pgbackrest reached — the scratch root was accepted" >&2
exit 1
`;
const FAKE_FAIL = (name) => `#!/usr/bin/env bash
printf '${name} %s\\n' "$*" >> "$FAKE_LOG"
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
    ["pg_ctl", FAKE_FAIL("pg_ctl")],
    ["psql", FAKE_FAIL("psql")],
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

// The repo1-path the REAL pgBackRest resolves under this env (null when no
// real binary is installed). `info` is read-only; the effective option line
// is what pgBackRest itself will use for `restore`.
function realRepo1Path(base, env) {
  if (!REAL_PGBACKREST) return null;
  const lock = join(base, "pgb-lock");
  mkdirSync(lock, { recursive: true });
  const r = spawnSync(
    REAL_PGBACKREST,
    ["--stanza=aivo", "--log-level-console=debug", "--log-level-file=off", "--log-level-stderr=off", `--lock-path=${lock}`, "info"],
    { encoding: "utf8", env: { ...cleanEnv(), ...env } }
  );
  const line = `${r.stdout}\n${r.stderr}`.split("\n").find((l) => l.includes("info command begin")) ?? "";
  return { rc: r.status, repo1Path: line.match(/--repo1-path=(\S+)/)?.[1] ?? null, repo1Type: line.match(/--repo1-type=(\S+)/)?.[1] ?? null };
}

function repoLayout(base, name) {
  const repo = join(base, name);
  mkdirSync(join(repo, "archive", "aivo"), { recursive: true });
  mkdirSync(join(repo, "backup", "aivo"), { recursive: true });
  return repo;
}

test("C08 verify-6 probe: a POSIX repository pgBackRest resolves from a DOTFILE include (*.conf), from the un-indexed PGBACKREST_REPO_PATH env, or from the un-indexed repo-path config key is a protected source path for the scratch root — exactly like repo1-path / PGBACKREST_REPO1_PATH", () => {
  // A short base: the drill refuses a root whose socket path would exceed 107 bytes,
  // and that refusal must not mask the acceptance this probe is about.
  const base = mkdtempSync(join(tmpdir(), "c08v6-"));
  makeFakes(base);
  try {
    const repoA = repoLayout(base, "repo-a");
    const repoB = repoLayout(base, "repo-b");
    const repoC = repoLayout(base, "repo-c");
    // (a) config-path layout: base file without a repository, dotfile in conf.d
    const cfgDir = join(base, "cfg");
    mkdirSync(join(cfgDir, "conf.d"), { recursive: true });
    writeFileSync(join(cfgDir, "pgbackrest.conf"), "[global]\nlog-level-file=off\n");
    writeFileSync(join(cfgDir, "conf.d", ".10-repo.conf"), `[global]\nrepo1-type=posix\nrepo1-path=${repoA}\n`);
    // (a') explicit base file + include path with a dotfile
    const baseOnly = join(base, "base-only.conf");
    writeFileSync(baseOnly, "[global]\nrepo1-retention-full=2\n");
    const inc = join(base, "include.d");
    mkdirSync(inc, { recursive: true });
    writeFileSync(join(inc, ".repo.conf"), `[global]\nrepo1-path=${repoA}\n`);
    // (c) un-indexed config keys
    const unindexed = join(base, "unindexed.conf");
    writeFileSync(unindexed, `[global]\nrepo-path=${repoC}\n`);
    const unindexedPair = join(base, "unindexed-pair.conf");
    writeFileSync(unindexedPair, `[global]\nrepo-type=cifs\nrepo-path=${repoC}\n`);
    // controls (indexed / visible spellings)
    const cfgDirVisible = join(base, "cfg-visible");
    mkdirSync(join(cfgDirVisible, "conf.d"), { recursive: true });
    writeFileSync(join(cfgDirVisible, "pgbackrest.conf"), "[global]\nlog-level-file=off\n");
    writeFileSync(join(cfgDirVisible, "conf.d", "10-repo.conf"), `[global]\nrepo1-type=posix\nrepo1-path=${repoA}\n`);
    const indexed = join(base, "indexed.conf");
    writeFileSync(indexed, `[global]\nrepo1-path=${repoC}\n`);

    const cases = [
      // label, real repo dir, env, expected repo1-type on pgBackRest's option line (null = default)
      ["(a) PGBACKREST_CONFIG_PATH: repo1-path only in conf.d/.10-repo.conf (dotfile)", repoA, { PGBACKREST_CONFIG_PATH: cfgDir }, "posix"],
      ["(a') PGBACKREST_CONFIG + PGBACKREST_CONFIG_INCLUDE_PATH: repo1-path only in <include>/.repo.conf (dotfile)", repoA, { PGBACKREST_CONFIG: baseOnly, PGBACKREST_CONFIG_INCLUDE_PATH: inc }, null],
      ["(b) env PGBACKREST_REPO_PATH (un-indexed, default posix type)", repoB, { PGBACKREST_CONFIG: baseOnly, PGBACKREST_REPO_PATH: repoB }, null],
      ["(b') env PGBACKREST_REPO_TYPE=posix + PGBACKREST_REPO_PATH (un-indexed pair)", repoB, { PGBACKREST_CONFIG: baseOnly, PGBACKREST_REPO_TYPE: "posix", PGBACKREST_REPO_PATH: repoB }, "posix"],
      ["(c) config repo-path= (un-indexed key)", repoC, { PGBACKREST_CONFIG: unindexed }, null],
      ["(c') config repo-type=cifs + repo-path= (un-indexed pair)", repoC, { PGBACKREST_CONFIG: unindexedPair }, "cifs"],
      // controls — the indexed / visible spellings are already refused
      ["control: visible conf.d/10-repo.conf", repoA, { PGBACKREST_CONFIG_PATH: cfgDirVisible }, "posix"],
      ["control: env PGBACKREST_REPO1_PATH", repoB, { PGBACKREST_CONFIG: baseOnly, PGBACKREST_REPO1_PATH: repoB }, null],
      ["control: config repo1-path=", repoC, { PGBACKREST_CONFIG: indexed }, null],
    ];

    for (const [label, realDir, env, expectedType] of cases) {
      // pgBackRest's own resolution of this layout: the repository it would restore FROM.
      const real = realRepo1Path(base, env);
      if (real !== null) {
        assert.equal(real.rc, 0, `${label}: pgBackRest accepts this configuration`);
        assert.equal(real.repo1Path, realDir, `${label}: pgBackRest resolves --repo1-path=${realDir} from this spelling`);
        if (expectedType) assert.equal(real.repo1Type, expectedType, `${label}: pgBackRest resolves --repo1-type=${expectedType}`);
        else assert.equal(real.repo1Type, null, `${label}: no explicit repo1-type (pgBackRest's default is posix)`);
      }
      const root = join(realDir, "scratch");
      const before = readdirSync(realDir).sort().join();
      const r = run(base, { ...env, RESTORE_SCRATCH_ROOT: root });
      const after = readdirSync(realDir).sort().join();
      assert.equal(r.status, 1, `${label}: expected a preflight refusal (exit 1), got exit ${r.status}:\n${r.stderr}`);
      assert.match(
        r.stderr,
        /overlaps a protected source\/input path/,
        `${label}: the scratch root ${root} was ACCEPTED although pgBackRest resolves the repository ${realDir} from ${JSON.stringify(env)} — the drill would create its scratch root / drill directory inside the backup repository and restore the whole cluster there:\n${r.stderr}`
      );
      assert.equal(after, before, `${label}: the repository listing is unchanged`);
      assert.ok(!existsSync(root), `${label}: nothing was created inside the repository`);
      assert.ok(!/^pgbackrest /m.test(r.log), `${label}: refused before any pgbackrest call`);
      assert.ok(!/^(pg_ctl|rm) /m.test(r.log), `${label}: no pg_ctl/rm on a refusal`);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
