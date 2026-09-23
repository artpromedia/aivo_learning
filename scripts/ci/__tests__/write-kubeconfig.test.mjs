// =============================================================================
// write-kubeconfig.test.mjs
// -----------------------------------------------------------------------------
// Regression + mutation coverage for scripts/ci/write-kubeconfig.sh — the ONE
// canonical way CI materializes a kubeconfig from a secret — and for its
// integration into scripts/ci/secret-preflight.sh and the deploy workflows.
//
// Covered:
//   - raw kubeconfig YAML accepted (byte-identical output, mode 0600)
//   - base64-encoded kubeconfig accepted (with and without line wrapping)
//   - malformed data rejected (fail closed, non-zero exit)
//   - empty / unset secret rejected
//   - partial kubeconfig (each required section missing) rejected
//   - the secret value NEVER appears on stdout/stderr — success, failure,
//     and even under `bash -x`
//   - temp files are cleaned up on success AND failure paths
//   - secret-preflight.sh accepts raw + base64 and rejects malformed values
//   - workflow seam: no workflow keeps an inline `base64 -d` kubeconfig
//     decoder; every kubeconfig consumer calls the shared helper
//   - mutation: neutered validators / removed cleanup / value-echo mutants of
//     the helper are KILLED by this suite's assertions
//   - remove-kubeconfig.sh (P03): removes exactly the named file (securely),
//     is idempotent, never prints it, and refuses relative or non-canonical
//     paths, symlinks, directories and paths whose REAL location is outside
//     RUNNER_TEMP ("$RUNNER_TEMP/../x", a symlinked directory); it never
//     removes RUNNER_TEMP itself
//
// Run: node --test scripts/ci/__tests__/write-kubeconfig.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const SCRIPT = join(ROOT, "scripts", "ci", "write-kubeconfig.sh");
const PREFLIGHT = join(ROOT, "scripts", "ci", "secret-preflight.sh");
const REMOVE = join(ROOT, "scripts", "ci", "remove-kubeconfig.sh");

// A canary token that must never surface in any output stream.
const CANARY = "S3CRET-CANARY-8f4e2b71";

const SAMPLE = `apiVersion: v1
clusters:
- cluster:
    server: https://example.invalid
  name: example
contexts:
- context:
    cluster: example
    user: example
  name: example
current-context: example
kind: Config
users:
- name: example
  user:
    token: ${CANARY}
`;

const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
const b64wrapped = (s) => b64(s).replace(/(.{64})/g, "$1\n");

/** Run the helper as CI does. Returns {status, stdout, stderr, home}. */
function runHelper({ value, name = "KUBE_CONFIG", out, home, script = SCRIPT, xtrace = false }) {
  const dir = home ?? mkdtempSync(join(tmpdir(), "wkc-home-"));
  const env = { ...process.env, HOME: dir, TMPDIR: dir };
  if (value !== undefined) env[name] = value;
  else delete env[name];
  const args = xtrace ? ["-x", script] : [script];
  if (name !== "KUBE_CONFIG" || out) args.push(name);
  if (out) args.push(out);
  const res = spawnSync("bash", args, { cwd: ROOT, env, encoding: "utf8" });
  return { status: res.status, stdout: res.stdout ?? "", stderr: res.stderr ?? "", home: dir };
}

function cleanup(dir) {
  rmSync(dir, { recursive: true, force: true });
}

/** Every file under dir (recursive) — used to prove no secret residue. */
function filesUnder(dir) {
  const found = [];
  const walk = (d) => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, entry.name);
      if (entry.isDirectory()) walk(p);
      else found.push(p);
    }
  };
  walk(dir);
  return found;
}

/* ------------------------------ acceptance ------------------------------- */

test("raw kubeconfig YAML is written byte-identical with mode 0600", () => {
  const { status, stdout, stderr, home } = runHelper({ value: SAMPLE });
  try {
    assert.equal(status, 0, stdout + stderr);
    const out = join(home, ".kube", "config");
    assert.equal(readFileSync(out, "utf8"), SAMPLE);
    assert.equal(statSync(out).mode & 0o777, 0o600);
  } finally {
    cleanup(home);
  }
});

test("base64-encoded kubeconfig is decoded and written with mode 0600", () => {
  const { status, stdout, stderr, home } = runHelper({ value: b64(SAMPLE) });
  try {
    assert.equal(status, 0, stdout + stderr);
    const out = join(home, ".kube", "config");
    assert.equal(readFileSync(out, "utf8"), SAMPLE);
    assert.equal(statSync(out).mode & 0o777, 0o600);
  } finally {
    cleanup(home);
  }
});

test("line-wrapped base64 (as `base64` emits by default) is accepted", () => {
  const { status, stdout, stderr, home } = runHelper({ value: b64wrapped(SAMPLE) });
  try {
    assert.equal(status, 0, stdout + stderr);
    assert.equal(readFileSync(join(home, ".kube", "config"), "utf8"), SAMPLE);
  } finally {
    cleanup(home);
  }
});

test("custom env-var name and output path are honored", () => {
  const home = mkdtempSync(join(tmpdir(), "wkc-home-"));
  const out = join(home, "custom", "kubecfg");
  try {
    const res = runHelper({ value: SAMPLE, name: "PRODUCTION_KUBE_CONFIG", out, home });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.equal(readFileSync(out, "utf8"), SAMPLE);
    assert.equal(statSync(out).mode & 0o777, 0o600);
  } finally {
    cleanup(home);
  }
});

/* ------------------------------ fail closed ------------------------------ */

test("malformed data (neither base64 nor kubeconfig YAML) is rejected", () => {
  const { status, home } = runHelper({ value: "definitely not a kubeconfig" });
  try {
    assert.notEqual(status, 0);
    assert.equal(existsSync(join(home, ".kube", "config")), false);
  } finally {
    cleanup(home);
  }
});

test("base64 that decodes to non-kubeconfig garbage is rejected", () => {
  const { status, home } = runHelper({ value: b64("hello: world\n") });
  try {
    assert.notEqual(status, 0);
    assert.equal(existsSync(join(home, ".kube", "config")), false);
  } finally {
    cleanup(home);
  }
});

test("empty secret is rejected", () => {
  const { status, stderr, home } = runHelper({ value: "" });
  try {
    assert.notEqual(status, 0);
    assert.match(stderr, /No kubeconfig/);
  } finally {
    cleanup(home);
  }
});

test("unset secret is rejected", () => {
  const { status, stderr, home } = runHelper({ value: undefined });
  try {
    assert.notEqual(status, 0);
    assert.match(stderr, /No kubeconfig/);
  } finally {
    cleanup(home);
  }
});

for (const section of [
  "apiVersion: v1",
  "kind: Config",
  "clusters:",
  "contexts:",
  "users:",
  "current-context: example",
]) {
  test(`partial kubeconfig missing "${section.split(":")[0]}" is rejected (raw and base64)`, () => {
    const partial = SAMPLE.split("\n").filter((l) => !l.startsWith(section.split(":")[0])).join("\n");
    for (const value of [partial, b64(partial)]) {
      const { status, home } = runHelper({ value });
      try {
        assert.notEqual(status, 0, `partial kubeconfig accepted (${section})`);
        assert.equal(existsSync(join(home, ".kube", "config")), false);
      } finally {
        cleanup(home);
      }
    }
  });
}

/* --------------------------- secrecy + cleanup --------------------------- */

test("the secret value never appears on stdout/stderr (success + failure)", () => {
  for (const value of [SAMPLE, b64(SAMPLE)]) {
    const { stdout, stderr, home } = runHelper({ value });
    try {
      assert.ok(!stdout.includes(CANARY), "secret leaked to stdout");
      assert.ok(!stderr.includes(CANARY), "secret leaked to stderr");
      assert.ok(!stdout.includes(value) && !stderr.includes(value), "raw value leaked");
    } finally {
      cleanup(home);
    }
  }
  // Failure path: a malformed value must not be echoed either.
  const bad = `broken ${CANARY} value`;
  const res = runHelper({ value: bad });
  try {
    assert.notEqual(res.status, 0);
    assert.ok(!res.stdout.includes(CANARY) && !res.stderr.includes(CANARY), "failed value leaked");
  } finally {
    cleanup(res.home);
  }
});

test("the secret value never leaks even under `bash -x` (xtrace hardening)", () => {
  const { status, stdout, stderr, home } = runHelper({ value: SAMPLE, xtrace: true });
  try {
    assert.equal(status, 0, stdout + stderr);
    assert.ok(!stdout.includes(CANARY), "secret traced to stdout under -x");
    assert.ok(!stderr.includes(CANARY), "secret traced to stderr under -x");
  } finally {
    cleanup(home);
  }
});

test("no temporary file survives at all (success and failure)", () => {
  // Success path: the ONLY file left behind is $HOME/.kube/config.
  const ok = runHelper({ value: SAMPLE });
  try {
    assert.equal(ok.status, 0);
    assert.deepEqual(filesUnder(ok.home), [join(ok.home, ".kube", "config")]);
  } finally {
    cleanup(ok.home);
  }
  // Failure path: nothing may remain — no temp dirs, no truncated files, and
  // certainly nothing containing the secret.
  const partial = SAMPLE.replace(/^users:$/m, "not-users:");
  const bad = runHelper({ value: partial });
  try {
    assert.notEqual(bad.status, 0);
    const residue = filesUnder(bad.home);
    assert.deepEqual(residue, [], `temp residue left behind: ${residue.join(", ")}`);
  } finally {
    cleanup(bad.home);
  }
});

/* ------------------------- preflight integration ------------------------- */

function runPreflight(kubeValue) {
  const home = mkdtempSync(join(tmpdir(), "wkc-pf-"));
  const res = spawnSync("bash", [PREFLIGHT], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOME: home,
      TMPDIR: home,
      ENVIRONMENT: "staging",
      PREFLIGHT_SCOPE: "deploy",
      STAGING_KUBE_CONFIG: kubeValue,
      GHCR_PAT: "token",
    },
    encoding: "utf8",
  });
  cleanup(home);
  return { status: res.status, out: (res.stdout ?? "") + (res.stderr ?? "") };
}

test("secret-preflight accepts raw kubeconfig secrets", () => {
  const { status, out } = runPreflight(SAMPLE);
  assert.equal(status, 0, out);
  assert.match(out, /FOUND\s+STAGING_KUBE_CONFIG \(kubeconfig ok\)/);
  assert.ok(!out.includes(CANARY), "preflight leaked the secret");
});

test("secret-preflight accepts base64-encoded kubeconfig secrets", () => {
  const { status, out } = runPreflight(b64(SAMPLE));
  assert.equal(status, 0, out);
  assert.match(out, /FOUND\s+STAGING_KUBE_CONFIG \(kubeconfig ok\)/);
});

test("secret-preflight rejects malformed kubeconfig secrets (fail closed)", () => {
  const { status, out } = runPreflight("not-a-kubeconfig");
  assert.notEqual(status, 0);
  assert.match(out, /INVALID FORMAT\s+STAGING_KUBE_CONFIG/);
});

test("secret-preflight rejects partial kubeconfig secrets", () => {
  const partial = SAMPLE.replace(/^current-context: example$/m, "");
  const { status, out } = runPreflight(partial);
  assert.notEqual(status, 0);
  assert.match(out, /INVALID FORMAT\s+STAGING_KUBE_CONFIG/);
});

/* ------------------------- workflow seam assertions ----------------------- */

// Workflows that consume a kubeconfig. Every one must use the shared helper;
// none may keep an inline decoder. This list is the registry of call sites —
// extend it when a new cluster workflow is added.
const KUBECONFIG_WORKFLOWS = [
  "deploy-staging.yml",
  "deploy-production.yml",
  "reusable-deploy.yml",
  "reusable-helm-deploy.yml",
  "reusable-db-migrate.yml",
  "reusable-smoke.yml",
  "rollback.yml",
  "import-assessment-bank.yml",
  "provision-staging-e2e-fixtures.yml",
  "infra-deploy.yml",
  "secrets-infra.yml",
  // P03: writes ONE explicit private path and removes exactly it.
  "model-production-readiness.yml",
];

test("no workflow keeps an inline kubeconfig base64 decoder", () => {
  const wfDir = join(ROOT, ".github", "workflows");
  for (const name of readdirSync(wfDir).filter((f) => f.endsWith(".yml"))) {
    const src = readFileSync(join(wfDir, name), "utf8");
    assert.ok(
      !/base64\s+-d\s*>\s*"?\$HOME\/\.kube\/config/.test(src),
      `${name}: inline kubeconfig decoder found — use scripts/ci/write-kubeconfig.sh`
    );
    assert.ok(
      !/KUBECONFIG_B64.*base64 -d/.test(src),
      `${name}: inline KUBECONFIG_B64 decoder found — use scripts/ci/write-kubeconfig.sh`
    );
  }
});

test("every kubeconfig-consuming workflow calls the shared helper", () => {
  for (const name of KUBECONFIG_WORKFLOWS) {
    const src = readFileSync(join(ROOT, ".github", "workflows", name), "utf8");
    assert.ok(
      src.includes("scripts/ci/write-kubeconfig.sh"),
      `${name}: expected a call to scripts/ci/write-kubeconfig.sh`
    );
  }
});

/* ------------------------- remove-kubeconfig.sh -------------------------- */

// P03: the counterpart for jobs that write ONE explicit private path (the
// Model Production Readiness Audit's $RUNNER_TEMP/model-readiness-kube/config).

function remove(path, env = {}) {
  const result = spawnSync("bash", [REMOVE, ...(path === undefined ? [] : [path])], {
    cwd: ROOT, env: { PATH: process.env.PATH, ...env }, encoding: "utf8",
  });
  return { status: result.status, output: `${result.stdout ?? ""}${result.stderr ?? ""}` };
}

test("remove-kubeconfig removes exactly the named file, securely, and never prints it", () => {
  const root = mkdtempSync(join(tmpdir(), "wkc-remove-"));
  try {
    const dir = join(root, "kube");
    mkdirSync(dir, { mode: 0o700 });
    const path = join(dir, "config");
    writeFileSync(path, SAMPLE, { mode: 0o600 });
    const sibling = join(root, "keep.txt");
    writeFileSync(sibling, "unrelated");
    const done = remove(path, { RUNNER_TEMP: root });
    assert.equal(done.status, 0, done.output);
    assert.ok(!done.output.includes(CANARY) && !done.output.includes(path));
    assert.equal(existsSync(path), false);
    assert.equal(existsSync(dir), false); // emptied private dir removed
    assert.equal(readFileSync(sibling, "utf8"), "unrelated");
    // Idempotent: absent file, unset path.
    assert.equal(remove(path, { RUNNER_TEMP: root }).status, 0);
    assert.equal(remove(undefined).status, 0);
    assert.equal(remove("").status, 0);
    // A parent that still holds other files is left in place.
    mkdirSync(dir);
    writeFileSync(path, SAMPLE);
    writeFileSync(join(dir, "other"), "x");
    assert.equal(remove(path, { RUNNER_TEMP: root }).status, 0);
    assert.equal(existsSync(path), false);
    assert.equal(existsSync(join(dir, "other")), true);
  } finally {
    cleanup(root);
  }
});

test("remove-kubeconfig refuses anything but an absolute regular file under RUNNER_TEMP", () => {
  const root = mkdtempSync(join(tmpdir(), "wkc-refuse-"));
  try {
    const outside = join(root, "outside");
    mkdirSync(outside);
    const precious = join(outside, "precious");
    writeFileSync(precious, "must survive");
    const temp = join(root, "runner-temp");
    mkdirSync(temp);
    const link = join(temp, "config");
    symlinkSync(precious, link);
    for (const [path, env] of [
      ["relative/config", { RUNNER_TEMP: temp }],
      [precious, { RUNNER_TEMP: temp }], // outside RUNNER_TEMP
      [link, { RUNNER_TEMP: temp }], // a symlink to something else
      [temp, { RUNNER_TEMP: root }], // a directory
    ]) {
      const refused = remove(path, env);
      assert.notEqual(refused.status, 0, `${path} should be refused`);
      // Refused up front — never a removal attempt that merely failed.
      assert.match(refused.output, /Kubeconfig cleanup refused/, path);
    }
    assert.equal(readFileSync(precious, "utf8"), "must survive");
    assert.ok(lstatSync(link).isSymbolicLink());
  } finally {
    cleanup(root);
  }
});

test("remove-kubeconfig decides containment on the REAL path: no '..' escape, no symlinked directory", () => {
  // P03 review (rounds 1 and 2): the check was a string prefix match, so
  // "$RUNNER_TEMP/../outside/precious" passed — the file outside RUNNER_TEMP
  // was shredded and its parent directory removed.
  const root = mkdtempSync(join(tmpdir(), "wkc-escape-"));
  try {
    const outside = join(root, "outside");
    mkdirSync(outside);
    const precious = join(outside, "precious");
    writeFileSync(precious, "must survive");
    const temp = join(root, "runner-temp");
    mkdirSync(join(temp, "kube"), { recursive: true });
    // A directory INSIDE RUNNER_TEMP that is a symlink to one outside it.
    symlinkSync(outside, join(temp, "linked"));
    for (const [path, env] of [
      [`${temp}/../outside/precious`, { RUNNER_TEMP: temp }],
      [`${temp}/kube/../../outside/precious`, { RUNNER_TEMP: temp }],
      [`${temp}/linked/precious`, { RUNNER_TEMP: temp }],
      [`${temp}/linked/precious`, { RUNNER_TEMP: `${temp}/` }],
      [`${temp}/./kube/../../outside/precious`, { RUNNER_TEMP: temp }],
      [`${temp}//kube/config`, { RUNNER_TEMP: temp }],
      [`${outside}/precious`, { RUNNER_TEMP: "/" }], // a "private" dir that is the filesystem root
    ]) {
      const refused = remove(path, env);
      assert.notEqual(refused.status, 0, `${path} (RUNNER_TEMP=${env.RUNNER_TEMP}) should be refused`);
      assert.match(refused.output, /Kubeconfig cleanup refused/);
      assert.equal(readFileSync(precious, "utf8"), "must survive", path);
      assert.equal(existsSync(outside), true, path);
    }
    // Without RUNNER_TEMP a lexical ".." path is still refused (not canonical).
    assert.notEqual(remove(`${temp}/../outside/precious`).status, 0);
    assert.equal(readFileSync(precious, "utf8"), "must survive");
    // A symlink to ANOTHER file inside RUNNER_TEMP is refused too: only PATH is ever removed.
    const neighbour = join(temp, "kube", "neighbour");
    writeFileSync(neighbour, "keep me");
    symlinkSync(neighbour, join(temp, "kube", "config"));
    assert.notEqual(remove(join(temp, "kube", "config"), { RUNNER_TEMP: temp }).status, 0);
    assert.equal(readFileSync(neighbour, "utf8"), "keep me");
    assert.ok(lstatSync(join(temp, "kube", "config")).isSymbolicLink());

    // A file directly under RUNNER_TEMP is removed; RUNNER_TEMP itself stays.
    const direct = join(temp, "config");
    writeFileSync(direct, SAMPLE);
    rmSync(join(temp, "kube"), { recursive: true });
    rmSync(join(temp, "linked"));
    assert.equal(remove(direct, { RUNNER_TEMP: temp }).status, 0);
    assert.equal(existsSync(direct), false);
    assert.equal(existsSync(temp), true, "RUNNER_TEMP itself is never removed");
    // A RUNNER_TEMP given with a trailing slash still contains its files.
    mkdirSync(join(temp, "kube"));
    writeFileSync(join(temp, "kube", "config"), SAMPLE);
    assert.equal(remove(join(temp, "kube", "config"), { RUNNER_TEMP: `${temp}/` }).status, 0);
    assert.equal(existsSync(join(temp, "kube")), false);
  } finally {
    cleanup(root);
  }
});

/* ------------------------------- mutation -------------------------------- */

// Prove the suite KILLS dangerous mutants of the helper: each mutant below is
// applied to a COPY of the helper, and `detected` re-runs the exact assertion
// this suite makes against the real helper. A mutant is killed when that
// assertion FAILS against the mutant (detected === true). If a mutant is ever
// NOT detected, the suite has stopped guarding that defect class.
const MUTANTS = [
  {
    name: "validator stops requiring `users:`",
    mutate: (src) => src.replace("grep -Eq '^[[:space:]]*users:' \"${path}\" &&\n", ""),
    // Suite assertion: a partial kubeconfig is rejected. Against this mutant
    // it would be ACCEPTED — that acceptance is the detection signal.
    detected: (script) => {
      const partial = SAMPLE.split("\n").filter((l) => !l.startsWith("users")).join("\n");
      const res = runHelper({ value: partial, script });
      cleanup(res.home);
      return res.status === 0;
    },
  },
  {
    name: "validator stops requiring `current-context:`",
    mutate: (src) =>
      src.replace(
        "grep -Eq '^[[:space:]]*current-context:[[:space:]]*[^[:space:]]' \"${path}\"",
        "true"
      ),
    detected: (script) => {
      const partial = SAMPLE.split("\n").filter((l) => !l.startsWith("current-context")).join("\n");
      const res = runHelper({ value: partial, script });
      cleanup(res.home);
      return res.status === 0;
    },
  },
  {
    name: "helper echoes the secret value",
    mutate: (src) =>
      src.replace(
        'mv -f "${tmp}" "${out}"',
        'echo "DEBUG kubeconfig: ${value}"\n  mv -f "${tmp}" "${out}"'
      ),
    // Suite assertion: the canary never surfaces. The echo makes it surface.
    detected: (script) => {
      const res = runHelper({ value: SAMPLE, script });
      cleanup(res.home);
      return res.stdout.includes(CANARY) || res.stderr.includes(CANARY);
    },
  },
  {
    name: "cleanup removed on the failure path",
    mutate: (src) =>
      src.replace(
        '    cleanup_sensitive_dir "${tmpdir}"\n    trap - EXIT INT TERM\n    umask "${old_umask}"\n    { [ "${xtrace_was_on}" = "1" ] && set -x; } 2>/dev/null\n    return 1',
        '    trap - EXIT INT TERM\n    umask "${old_umask}"\n    return 1'
      ),
    // Suite assertion: the failure path leaves NOTHING behind. Without the
    // explicit cleanup (and with the EXIT trap cleared) the temp dir survives.
    detected: (script) => {
      const partial = SAMPLE.replace(/^users:$/m, "not-users:");
      const res = runHelper({ value: partial, script });
      if (res.status === 0) {
        cleanup(res.home);
        return true; // fail-closed broke too — rejection tests catch that
      }
      const residue = filesUnder(res.home);
      cleanup(res.home);
      return residue.length > 0;
    },
  },
  {
    name: "0600 permission guarantees removed (umask + chmods)",
    mutate: (src) =>
      src
        .replace("umask 077", "umask 022")
        .replace('  : >"${tmp}"\n  chmod 600 "${tmp}"', '  : >"${tmp}"')
        .replace('  mv -f "${tmp}" "${out}"\n  chmod 600 "${out}"', '  mv -f "${tmp}" "${out}"'),
    // Suite assertion: the written kubeconfig is exactly 0600.
    detected: (script) => {
      const res = runHelper({ value: SAMPLE, script });
      if (res.status !== 0) {
        cleanup(res.home);
        return true; // helper broke outright — acceptance tests catch that
      }
      const mode = statSync(join(res.home, ".kube", "config")).mode & 0o777;
      cleanup(res.home);
      return mode !== 0o600;
    },
  },
];

for (const mutant of MUTANTS) {
  test(`mutation killed: ${mutant.name}`, () => {
    const src = readFileSync(SCRIPT, "utf8");
    const mutated = mutant.mutate(src);
    assert.notEqual(mutated, src, "mutation did not apply — update the mutant");
    const dir = mkdtempSync(join(tmpdir(), "wkc-mutant-"));
    const mutantPath = join(dir, "write-kubeconfig.sh");
    writeFileSync(mutantPath, mutated, { mode: 0o755 });
    try {
      assert.equal(
        mutant.detected(mutantPath),
        true,
        `mutant "${mutant.name}" SURVIVED — the suite no longer detects this defect class`
      );
    } finally {
      cleanup(dir);
    }
  });
}
