// =============================================================================
// rollback-from-manifest.test.mjs — the rollback.yml -> rollback-from-manifest.sh
// contract seam (P01 review).
// -----------------------------------------------------------------------------
// rollback.yml used to call the script with --environment/--namespace/--manifest,
// flags it has never accepted ("ERROR: unknown argument: --environment"), so the
// re-pin path could not work at all. This test EXTRACTS the exact invocation
// from the workflow's backend step and runs it against a copy of the real script
// whose deploy + smoke primitives are shims (no cluster): the call must be
// accepted, re-pin through deploy-from-manifest.sh with the verified manifest,
// and smoke exactly the re-pinned components by NAME (kinds expanded).
//
// Run: node --test scripts/rollback/__tests__/rollback-from-manifest.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";

function workflowStep(rel, jobId, namePattern) {
  const res = spawnSync(PYTHON, ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, rel)], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  const step = JSON.parse(res.stdout).jobs[jobId].steps.find((s) => namePattern.test(String(s.name ?? "")));
  assert.ok(step, `${rel}:${jobId} has no step matching ${namePattern}`);
  return step;
}

/** The exact `bash scripts/rollback/rollback-from-manifest.sh ...` command of the workflow step (continuations joined). */
function repinInvocation(run) {
  const lines = run.split("\n");
  const start = lines.findIndex((l) => /\bscripts\/rollback\/rollback-from-manifest\.sh\b/.test(l));
  assert.ok(start >= 0, "rollback.yml re-pins through scripts/rollback/rollback-from-manifest.sh");
  const cmd = [];
  for (let i = start; i < lines.length; i++) {
    cmd.push(lines[i].replace(/\\\s*$/, "").trim());
    if (!/\\\s*$/.test(lines[i])) break;
  }
  return cmd.join(" ");
}

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "p01-rollback-"));
  for (const d of ["scripts/rollback", "scripts/deploy", "scripts/smoke", "ci", "bin", "target"]) mkdirSync(join(dir, d), { recursive: true });
  copyFileSync(join(ROOT, "scripts", "rollback", "rollback-from-manifest.sh"), join(dir, "scripts", "rollback", "rollback-from-manifest.sh"));
  copyFileSync(join(ROOT, "ci", "components.json"), join(dir, "ci", "components.json"));
  const shim = (path, log) => {
    writeFileSync(path, `#!/usr/bin/env bash\nprintf '%s\\n' "$*" >> "${log}"\nexit "\${SHIM_EXIT:-0}"\n`);
    chmodSync(path, 0o755);
  };
  shim(join(dir, "scripts", "deploy", "deploy-from-manifest.sh"), join(dir, "deploy.log"));
  shim(join(dir, "scripts", "smoke", "smoke-all.sh"), join(dir, "smoke.log"));
  shim(join(dir, "bin", "kubectl"), join(dir, "kubectl.log"));
  const components = JSON.parse(readFileSync(join(ROOT, "ci", "components.json"), "utf8")).components;
  const images = Object.fromEntries(
    components
      .filter((c) => ["node-service", "python-service"].includes(c.kind))
      .slice(0, 6)
      .map((c) => [c.name, { repository: `ghcr.io/artpromedia/${c.image}`, tag: "sha-x", digest: `sha256:${"a".repeat(64)}`, kind: c.kind }]),
  );
  writeFileSync(join(dir, "target", "release-manifest.json"), JSON.stringify({ schemaVersion: 1, commit: "3f2a9c1d".repeat(5), runId: "700000001", images }, null, 2));
  return { dir, images, run: (cmd, env = {}) => spawnSync("bash", ["-c", cmd], { cwd: dir, encoding: "utf8", env: { PATH: `${join(dir, "bin")}:${process.env.PATH}`, ...env } }) };
}

test("rollback.yml's exact re-pin invocation is accepted, re-pins the verified manifest and smokes the re-pinned components by name", () => {
  const step = workflowStep(".github/workflows/rollback.yml", "rollback", /Roll back backend components/);
  const cmd = repinInvocation(String(step.run));
  assert.doesNotMatch(cmd, /--environment|--namespace|--manifest\s/, "the script accepts --env/--only/--to-manifest only");
  const sb = sandbox();
  try {
    const r = sb.run(cmd, { ENVIRONMENT: "production" });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const deploy = readFileSync(join(sb.dir, "deploy.log"), "utf8").trim().split("\n");
    assert.equal(deploy.length, 1);
    assert.equal(deploy[0], "--manifest target/release-manifest.json --env production --only node-service,python-service");
    const smoke = readFileSync(join(sb.dir, "smoke.log"), "utf8").trim();
    const m = /--components (\S+)/.exec(smoke);
    assert.ok(m, `smoke is scoped to the re-pinned set: ${smoke}`);
    const names = m[1].split(",");
    assert.ok(!names.includes("node-service") && !names.includes("python-service"), "kinds are expanded to component names");
    for (const name of Object.keys(sb.images)) assert.ok(names.includes(name), `${name} (re-pinned) is smoked`);
    assert.match(smoke, /--manifest target\/release-manifest\.json --env production/);
    // A failed re-pin fails the rollback (no partial green).
    const failed = sb.run(cmd, { ENVIRONMENT: "production", SHIM_EXIT: "1" });
    assert.notEqual(failed.status, 0);
  } finally {
    rmSync(sb.dir, { recursive: true, force: true });
  }
});

// The sandbox above replaces the deploy + smoke primitives with shims it chmods
// 0o755 itself, so it can never notice the REAL files losing their executable
// bit. rollback-from-manifest.sh execs both DIRECTLY (no `bash` prefix): at
// 100644 the exec returns 126 ("Permission denied") and the manifest re-pin
// dies before re-pinning anything. deploy-from-manifest.sh shipped that way
// once (an API-side push recreated it as 100644), so pin the committed mode of
// every primitive the rollback script executes directly.
test("every primitive the rollback script executes directly is committed executable (100755)", () => {
  const script = readFileSync(join(ROOT, "scripts", "rollback", "rollback-from-manifest.sh"), "utf8");
  const direct = new Set();
  for (const line of script.split("\n")) {
    if (/^\s*#/.test(line)) continue;
    // A sibling script at command position: `"${SCRIPT_DIR}/../<dir>/<name>.sh" args…`,
    // optionally behind `if !`. A `bash "<path>"` call does not need the bit.
    const m = /^\s*(?:if\s+)?(?:!\s+)?"\$\{SCRIPT_DIR\}\/\.\.\/([A-Za-z0-9_./-]+\.sh)"/.exec(line);
    if (m) direct.add(`scripts/${m[1]}`);
  }
  assert.deepEqual([...direct].sort(), ["scripts/deploy/deploy-from-manifest.sh", "scripts/smoke/smoke-all.sh"], "the directly-executed primitives of the rollback script");
  for (const rel of direct) {
    // The mode git recorded is the one a fresh checkout (the rollback runner) gets.
    const ls = spawnSync("git", ["ls-files", "-s", "--", rel], { cwd: ROOT, encoding: "utf8" });
    if (ls.status === 0 && ls.stdout.trim() !== "") {
      assert.equal(ls.stdout.trim().split(/\s+/)[0], "100755", `${rel} must be committed with mode 100755 (rollback-from-manifest.sh executes it directly)`);
    } else if (process.platform !== "win32") {
      // Not a git work tree (e.g. an exported tarball): fall back to the file mode.
      assert.notEqual(statSync(join(ROOT, rel)).mode & 0o111, 0, `${rel} must be executable (rollback-from-manifest.sh executes it directly)`);
    }
  }
});

test("the historical invocation (--environment/--namespace/--manifest) is refused — the bug this seam guards", () => {
  const sb = sandbox();
  try {
    const r = sb.run("bash scripts/rollback/rollback-from-manifest.sh --environment production --namespace aivo-prod --manifest target/release-manifest.json");
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /unknown argument: --environment/);
  } finally {
    rmSync(sb.dir, { recursive: true, force: true });
  }
});

test("production re-pin re-verifies THIS run's rollback-target verdict for the exact commit and manifest bytes before re-pinning", () => {
  const run = String(workflowStep(".github/workflows/rollback.yml", "rollback", /Roll back backend components/).run);
  const verifyAt = run.indexOf("verify-candidate-evidence.mjs verify");
  const repinAt = run.indexOf("rollback-from-manifest.sh");
  assert.ok(verifyAt > 0 && verifyAt < repinAt, "the verdict is re-verified before any re-pin");
  const verify = run.slice(verifyAt, repinAt);
  for (const flag of ["--expect-phase rollback-target", "--expect-decision PHASE_PASS", '--expect-sha "${COMMIT}"', "--expect-manifest target/release-manifest.json", "--same-run"]) {
    assert.ok(verify.includes(flag), `re-verification uses ${flag}`);
  }
  assert.match(run.slice(0, verifyAt), /if \[ "\$\{ENVIRONMENT\}" = "production" \]; then\s*$/m);
});
