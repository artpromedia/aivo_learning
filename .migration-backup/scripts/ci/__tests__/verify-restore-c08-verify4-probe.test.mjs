// =============================================================================
// verify-restore-c08-verify4-probe.test.mjs  (C08 verification round 4 probe)
// -----------------------------------------------------------------------------
// Refutation attempt against infra/backup/verify-restore.sh's promise that a
// POSIX/CIFS pgBackRest repository is a protected source path ("PGBACKREST_
// REPO1_PATH, repo1-path, or pgBackRest's default /var/lib/pgbackrest": the
// scratch root may never equal, contain or live inside it).
//
// The script reads `repo1-path` / `pg1-path` from ONE file:
// ${PGBACKREST_CONFIG:-/etc/pgbackrest/pgbackrest.conf}. pgBackRest itself
// resolves its configuration from more places (verified on pgBackRest 2.50 with
// `--log-level-console=debug`, which prints the effective option line):
//   - PGBACKREST_CONFIG_PATH=<dir>            → <dir>/pgbackrest.conf AND <dir>/conf.d/*.conf
//   - PGBACKREST_CONFIG_INCLUDE_PATH=<dir>    → <dir>/*.conf (merged with the base file)
//   - the default include path /etc/pgbackrest/conf.d/*.conf
//   - the LEGACY /etc/pgbackrest.conf when /etc/pgbackrest/pgbackrest.conf is
//     absent — the Debian/Ubuntu package's own default location (root-only to
//     reproduce; documented in the round-4 verification report, not asserted here)
// A `repo1-path` that only lives in one of those is invisible to the script, so a
// scratch root INSIDE the repository is accepted and the drill (restore of the
// whole cluster) runs inside the backup repository it reads from.
//
// Fake-command style (no real Postgres needed): every case must be REFUSED in
// preflight with "overlaps a protected source/input path", nothing created inside
// the repository, no pg_ctl / rm. When a real `pgbackrest` binary is on PATH the
// probe first proves, per case, that pgBackRest really resolves repo1-path from
// that layout (so the assertion is about pgBackRest's semantics, not a guess).
//
// Run: node --test scripts/ci/__tests__/verify-restore-c08-verify4-probe.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "infra", "backup", "verify-restore.sh");
const GOOD_DIGEST = `sha256:${"a4".repeat(32)}`;
const REAL_PGBACKREST = (() => {
  const r = spawnSync("bash", ["-c", "command -v pgbackrest"], { encoding: "utf8" });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
})();

// A fake pgbackrest that FAILS on `info`: the refusal must happen in preflight,
// before any pgbackrest call; if the script ever gets this far the drill dir has
// already been created inside the repository and the assertions below catch it.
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
    RESTORE_SENTINEL: "tenants:id:44444444-4444-4444-8444-444444444444",
    RESTORE_RECEIPT_DIR: join(base, "receipts"),
    RESTORE_SOURCE: "pgbackrest",
    ...extra,
  };
  const res = spawnSync("bash", [SCRIPT], { encoding: "utf8", env });
  return { ...res, log: readFileSync(log, "utf8") };
}

// What the REAL pgBackRest resolves repo1-path to under this env (null when
// no real binary is installed). `info` is read-only; the repo is an empty dir.
function realRepoPath(base, env) {
  if (!REAL_PGBACKREST) return null;
  const lock = join(base, "pgb-lock");
  mkdirSync(lock, { recursive: true });
  const r = spawnSync(
    REAL_PGBACKREST,
    ["--stanza=aivo", "--log-level-console=debug", "--log-level-file=off", "--log-level-stderr=off", `--lock-path=${lock}`, "info"],
    { encoding: "utf8", env: { ...cleanEnv(), ...env } }
  );
  const line = `${r.stdout}\n${r.stderr}`.split("\n").find((l) => l.includes("info command begin")) ?? "";
  return line.match(/--repo1-path=(\S+)/)?.[1] ?? `<unresolved: ${(r.stderr || r.stdout).trim().split("\n")[0]}>`;
}

function repoLayout(base, name) {
  const repo = join(base, name);
  mkdirSync(join(repo, "archive", "aivo"), { recursive: true });
  mkdirSync(join(repo, "backup", "aivo"), { recursive: true });
  return repo;
}

test("C08 verify-4 probe: a POSIX repo1-path that pgBackRest resolves from config-path / an include path is a protected source path for the scratch root, exactly like PGBACKREST_REPO1_PATH and PGBACKREST_CONFIG", () => {
  const base = mkdtempSync(join(tmpdir(), "c08-v4-probe-"));
  makeFakes(base);
  try {
    const cases = [];
    // A. PGBACKREST_CONFIG_PATH=<dir>: pgBackRest reads <dir>/pgbackrest.conf
    {
      const repo = repoLayout(base, "repo-a");
      const dir = join(base, "cfgpath-a");
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, "pgbackrest.conf"), `[global]\nrepo1-path=${repo}\n`);
      cases.push(["config-path base file", repo, { PGBACKREST_CONFIG_PATH: dir }]);
    }
    // B. explicit PGBACKREST_CONFIG (no repo path) + PGBACKREST_CONFIG_INCLUDE_PATH=<dir>/*.conf
    {
      const repo = repoLayout(base, "repo-b");
      const conf = join(base, "base-b.conf");
      writeFileSync(conf, "[global]\nrepo1-retention-full=2\n");
      const inc = join(base, "include-b");
      mkdirSync(inc, { recursive: true });
      writeFileSync(join(inc, "10-repo.conf"), `[global]\nrepo1-path=${repo}\n`);
      cases.push(["explicit config + include path", repo, { PGBACKREST_CONFIG: conf, PGBACKREST_CONFIG_INCLUDE_PATH: inc }]);
    }
    // C. PGBACKREST_CONFIG_PATH=<dir> with only <dir>/conf.d/*.conf
    {
      const repo = repoLayout(base, "repo-c");
      const dir = join(base, "cfgpath-c");
      mkdirSync(join(dir, "conf.d"), { recursive: true });
      writeFileSync(join(dir, "conf.d", "repo.conf"), `[global]\nrepo1-path=${repo}\n`);
      cases.push(["config-path conf.d", repo, { PGBACKREST_CONFIG_PATH: dir }]);
    }
    // D. control — the layout the script already reads (PGBACKREST_CONFIG carrying repo1-path) must stay refused
    {
      const repo = repoLayout(base, "repo-d");
      const conf = join(base, "explicit-d.conf");
      writeFileSync(conf, `[global]\nrepo1-path=${repo}\n`);
      cases.push(["explicit config (control)", repo, { PGBACKREST_CONFIG: conf }]);
    }

    for (const [label, repo, env] of cases) {
      const resolved = realRepoPath(base, env);
      if (resolved !== null) assert.equal(resolved, repo, `${label}: pgBackRest itself resolves repo1-path from this layout`);
      const r = run(base, { ...env, RESTORE_SCRATCH_ROOT: join(repo, "scratch") });
      assert.equal(
        r.status,
        1,
        `${label}: expected a preflight refusal (exit 1), got exit ${r.status}:\n${r.stderr}`
      );
      assert.match(
        r.stderr,
        /overlaps a protected source\/input path/,
        `${label}: the scratch root inside the pgBackRest repository (repo1-path resolved by pgBackRest from ${JSON.stringify(env)}) was ACCEPTED — the drill would restore the whole cluster inside the backup repository:\n${r.stderr}`
      );
      assert.ok(!existsSync(join(repo, "scratch")), `${label}: nothing was created inside the backup repository`);
      assert.ok(!/^pgbackrest /m.test(r.log), `${label}: refused before any pgbackrest call`);
      assert.ok(!/^(pg_ctl|rm) /m.test(r.log), `${label}: no pg_ctl/rm on a refusal`);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});
