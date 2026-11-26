/**
 * run-maestro-with-secure-pin.test.mjs — redaction and containment proofs for
 * the secure-PIN transport wrapper (mobile E2E security response, P0).
 *
 * The properties pinned here ARE the incident's fix, so every one is asserted
 * end-to-end against the real CLI (spawned, never mocked) plus the pure
 * helpers:
 *   1. digits are derived in memory and exist ONLY in the child process env;
 *   2. the full PIN never reaches the child env, the wrapper's stdout, or its
 *      stderr — on success AND on every failure path;
 *   3. a malformed PIN is refused without echoing any part of the value;
 *   4. env-dumping child commands/flags are refused;
 *   5. the child's exit status is preserved exactly;
 *   6. the diagnostic child-env listing redacts every sensitive name.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildChildEnv,
  deriveCollabCredentials,
  envDumpRefusal,
  isRedactedEnvName,
  pinShapeValid,
  renderChildEnvDiagnostic,
} from "../run-maestro-with-secure-pin.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WRAPPER = path.resolve(HERE, "../run-maestro-with-secure-pin.mjs");
// A deliberately fake PIN for the tests — never a real secret.
const TEST_PIN = "8351";

/** Run the wrapper with a controlled env; capture stdout/stderr/status. */
function runWrapper(args, env) {
  return spawnSync(process.execPath, [WRAPPER, ...args], {
    env: { PATH: process.env.PATH, ...env },
    encoding: "utf8",
  });
}

test("digits land ONLY in the spawned child env; the full PIN reaches nothing", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "securepin-"));
  const outFile = path.join(dir, "child-env.json");
  try {
    const r = runWrapper(
      ["--", process.execPath, "-e", `require("fs").writeFileSync(${JSON.stringify(outFile)}, JSON.stringify(process.env))`],
      { MAESTRO_LEARNER_PIN: TEST_PIN, UNRELATED: "kept" },
    );
    assert.equal(r.status, 0, r.stderr);
    const childEnv = JSON.parse(readFileSync(outFile, "utf8"));
    assert.equal(childEnv.MAESTRO_LEARNER_PIN_D1, TEST_PIN[0]);
    assert.equal(childEnv.MAESTRO_LEARNER_PIN_D2, TEST_PIN[1]);
    assert.equal(childEnv.MAESTRO_LEARNER_PIN_D3, TEST_PIN[2]);
    assert.equal(childEnv.MAESTRO_LEARNER_PIN_D4, TEST_PIN[3]);
    // The full PIN is stripped from the child: no flow reads it, and Maestro
    // embeds the child env verbatim into its debug artifacts.
    assert.equal(childEnv.MAESTRO_LEARNER_PIN, undefined);
    assert.equal(childEnv.UNRELATED, "kept");
    // The wrapper's own streams never carry the PIN.
    assert.ok(!String(r.stdout).includes(TEST_PIN), "stdout leaked the PIN");
    assert.ok(!String(r.stderr).includes(TEST_PIN), "stderr leaked the PIN");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a stale digit variable in the parent env is never inherited", () => {
  const childEnv = buildChildEnv(
    { MAESTRO_LEARNER_PIN: "1111", MAESTRO_LEARNER_PIN_D1: "9", KEEP: "yes" },
    "2222",
  );
  assert.equal(childEnv.MAESTRO_LEARNER_PIN, undefined);
  assert.equal(childEnv.MAESTRO_LEARNER_PIN_D1, "2");
  assert.equal(childEnv.KEEP, "yes");
});

test("collab credentials derive from the parent identity when absent or empty", () => {
  assert.deepEqual(
    deriveCollabCredentials({
      MAESTRO_PARENT_EMAIL: "Local@DOMAIN.example",
      MAESTRO_PARENT_PASSWORD: "parent-password",
      MAESTRO_COLLAB_EMAIL: "",
      MAESTRO_COLLAB_PASSWORD: undefined,
    }),
    {
      MAESTRO_COLLAB_EMAIL: "local+e2e-collab-caregiver@domain.example",
      MAESTRO_COLLAB_PASSWORD: "parent-passwordCb7!",
    },
  );
});

test("explicit non-empty collab credentials are never overridden", () => {
  assert.deepEqual(
    deriveCollabCredentials({
      MAESTRO_PARENT_EMAIL: "parent@domain.example",
      MAESTRO_PARENT_PASSWORD: "parent-password",
      MAESTRO_COLLAB_EMAIL: "explicit@domain.example",
      MAESTRO_COLLAB_PASSWORD: "explicit-password",
    }),
    {},
  );
});

test("without parent credentials, collab credentials are not derived", () => {
  assert.deepEqual(deriveCollabCredentials({}), {});
  assert.deepEqual(
    deriveCollabCredentials({ MAESTRO_COLLAB_EMAIL: "", MAESTRO_COLLAB_PASSWORD: "" }),
    {},
  );
});

test("absent PIN: child runs WITHOUT digit variables (honest missing-fixture symptom)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "securepin-"));
  const outFile = path.join(dir, "child-env.json");
  try {
    const r = runWrapper(
      ["--", process.execPath, "-e", `require("fs").writeFileSync(${JSON.stringify(outFile)}, JSON.stringify(process.env))`],
      {},
    );
    assert.equal(r.status, 0, r.stderr);
    const childEnv = JSON.parse(readFileSync(outFile, "utf8"));
    for (const k of Object.keys(childEnv)) {
      assert.ok(!k.startsWith("MAESTRO_LEARNER_PIN"), `unexpected ${k} in child env`);
    }
    assert.match(r.stderr, /not provisioned/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("absent PIN + --require-pin fails closed", () => {
  const r = runWrapper(["--require-pin", "--", process.execPath, "-e", "process.exit(0)"], {});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /MAESTRO_LEARNER_PIN required/);
});

test("malformed PIN is refused without echoing any part of the value", () => {
  for (const bad of ["123", "12345", "12a4", " 1234", "abcd"]) {
    const r = runWrapper(["--", process.execPath, "-e", "process.exit(0)"], { MAESTRO_LEARNER_PIN: bad });
    assert.equal(r.status, 1, `"${bad}" was not refused`);
    assert.ok(!String(r.stderr).includes(bad.trim()), "refusal echoed the malformed value");
    assert.ok(!String(r.stdout).includes(bad.trim()), "stdout echoed the malformed value");
    assert.match(r.stderr, /malformed/);
  }
});

test("env-dumping commands and flags are refused (policy pinned)", () => {
  assert.equal(envDumpRefusal(["node", "runner.mjs", "--flows", "x.yaml"]), null);
  assert.match(envDumpRefusal(["env"]) ?? "", /refusing to run "env"/);
  assert.match(envDumpRefusal(["printenv"]) ?? "", /refusing to run/);
  assert.match(envDumpRefusal(["/usr/bin/printenv"]) ?? "", /refusing to run/);
  assert.match(envDumpRefusal(["node", "x.mjs", "--print-env"]) ?? "", /env-dumping/);
  assert.match(envDumpRefusal(["node", "x.mjs", "--debug-env"]) ?? "", /env-dumping/);
  assert.match(envDumpRefusal(["bash", "-x", "script.sh"]) ?? "", /xtrace/);
  assert.match(envDumpRefusal(["sh", "-ex", "script.sh"]) ?? "", /xtrace/);
  // -e alone (errexit) is fine.
  assert.equal(envDumpRefusal(["bash", "-e", "script.sh"]), null);

  const r = runWrapper(["--", "printenv"], { MAESTRO_LEARNER_PIN: TEST_PIN });
  assert.equal(r.status, 1);
  assert.ok(!String(r.stderr).includes(TEST_PIN));
});

test("child exit status is preserved exactly", () => {
  const r = runWrapper(["--", process.execPath, "-e", "process.exit(7)"], { MAESTRO_LEARNER_PIN: TEST_PIN });
  assert.equal(r.status, 7);
});

test("--print-child-env redacts every PIN-derived and secret-shaped name", () => {
  const r = runWrapper(
    ["--print-child-env", "--", process.execPath, "-e", "process.exit(0)"],
    { MAESTRO_LEARNER_PIN: TEST_PIN, MAESTRO_PARENT_PASSWORD: "hunter22", SAFE_NAME: "visible-not-needed" },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!r.stderr.includes(TEST_PIN), "diagnostic leaked the PIN");
  for (const d of TEST_PIN) {
    assert.ok(!new RegExp(`MAESTRO_LEARNER_PIN_D[1-4]=${d}`).test(r.stderr), "diagnostic leaked a digit");
  }
  assert.ok(!r.stderr.includes("hunter22"), "diagnostic leaked a password value");
  assert.match(r.stderr, /MAESTRO_LEARNER_PIN_D1=\[redacted\]/);
  assert.match(r.stderr, /MAESTRO_PARENT_PASSWORD=\[redacted\]/);
});

test("--print-child-env redacts derived collab password and never prints its value", () => {
  const derivedPassword = "parent-passwordCb7!";
  const r = runWrapper(
    ["--print-child-env", "--", process.execPath, "-e", "process.exit(0)"],
    {
      MAESTRO_PARENT_EMAIL: "Parent@Example.com",
      MAESTRO_PARENT_PASSWORD: "parent-password",
    },
  );
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stderr, /MAESTRO_COLLAB_PASSWORD=\[redacted\]/);
  assert.ok(!r.stderr.includes(derivedPassword), "diagnostic leaked the derived collab password");
});

test("pure helpers: shape validation and redaction policy", () => {
  assert.ok(pinShapeValid("0000") && pinShapeValid("9876"));
  assert.ok(!pinShapeValid("123") && !pinShapeValid("12345") && !pinShapeValid("12a4") && !pinShapeValid(undefined));
  assert.ok(isRedactedEnvName("MAESTRO_LEARNER_PIN"));
  assert.ok(isRedactedEnvName("MAESTRO_LEARNER_PIN_D3"));
  assert.ok(isRedactedEnvName("MAESTRO_PARENT_PASSWORD"));
  assert.ok(isRedactedEnvName("MAESTRO_INVITE_TOKEN"));
  assert.ok(!isRedactedEnvName("MAESTRO_LEARNER_ID"));
  const listing = renderChildEnvDiagnostic({ MAESTRO_LEARNER_PIN_D2: "4", MAESTRO_LEARNER_ID: "uuid" });
  assert.ok(!listing.includes("=4"));
  assert.match(listing, /MAESTRO_LEARNER_PIN_D2=\[redacted\]/);
  assert.match(listing, /MAESTRO_LEARNER_ID=\[set\]/);
});

test("no child command is a usage error (exit 2), not a silent success", () => {
  const r = runWrapper([], { MAESTRO_LEARNER_PIN: TEST_PIN });
  assert.equal(r.status, 2);
});

// Guard against accidental import-time side effects (the workflow self-test
// imports the module in-process).
test("module is import-safe (no CLI execution on import)", () => {
  const out = execFileSync(
    process.execPath,
    ["-e", `import(${JSON.stringify(WRAPPER)}).then(() => console.log("imported-ok"))`],
    { encoding: "utf8", env: { PATH: process.env.PATH } },
  );
  assert.match(out, /imported-ok/);
});
