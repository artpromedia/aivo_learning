// SEC-3 (red team 2026-11-04): the dependency-review availability probe in
// security.yml must FAIL when GitHub does not serve dependency review (it
// used to print "NOT RUN" and pass), and gitleaks must scan pushes to every
// branch again.
//
// The probe test executes the workflow's own `run:` script with a stub `curl`
// on PATH, so the assertion is about the committed step, not a copy.
//
// Run: node --test scripts/ci/__tests__/dependency-review-probe.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { loadWorkflows } from "../check-reusable-workflow-permissions.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const WF = loadWorkflows(join(ROOT, ".github", "workflows"));

const security = WF["security.yml"];
const probe = security.jobs["dependency-review"].steps.find((s) => s.id === "dependency_review_availability");

function runProbe(httpCode) {
  const dir = mkdtempSync(join(tmpdir(), "dep-review-probe-"));
  try {
    // Stub curl: honour `-o <file>` and print the status for `-w '%{http_code}'`.
    const curl = join(dir, "curl");
    writeFileSync(
      curl,
      `#!/usr/bin/env bash\nout=""\nwhile [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2;; *) shift;; esac; done\n[ -n "$out" ] && echo '{}' > "$out"\nprintf '%s' "${httpCode}"\n`,
    );
    chmodSync(curl, 0o755);
    const output = join(dir, "github_output");
    writeFileSync(output, "");
    const r = spawnSync("bash", ["-c", probe.run], {
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        GITHUB_OUTPUT: output,
        GITHUB_REPOSITORY: "acme/repo",
        GH_TOKEN: "t",
        BASE_SHA: "a",
        HEAD_SHA: "b",
      },
      encoding: "utf8",
    });
    return { status: r.status, stdout: r.stdout, output: readFileSync(output, "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("probe step exists and only runs when dependency manifests changed", () => {
  assert.ok(probe, "dependency_review_availability step present");
  assert.match(String(probe.if), /should_run == 'true'/);
});

for (const code of ["403", "404"]) {
  test(`feature unavailable (HTTP ${code}) FAILS the job instead of passing as NOT RUN`, () => {
    const r = runProbe(code);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /::error/);
    assert.doesNotMatch(r.stdout, /NOT RUN/);
  });
}

test("available (HTTP 200) lets the review action run", () => {
  const r = runProbe("200");
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.output, /available=true/);
});

test("any other answer fails closed", () => {
  assert.equal(runProbe("500").status, 1);
});

test("security-gate does not excuse a failed dependency-review on a PR", () => {
  const gate = security.jobs["security-gate"];
  assert.ok(gate.needs.includes("dependency-review"));
  const script = gate.steps.map((s) => s.run ?? "").join("\n");
  // The only allowance is "skipped" off-PR.
  assert.match(script, /"\$\{job\}" = "dependency-review" \] && \[ "\$\{result\}" = "skipped" \] && \[ "\$\{\{ github\.event_name \}\}" != "pull_request" \]/);
});

test("gitleaks.yml scans pushes to every branch and every PR to main", () => {
  const gl = WF["gitleaks.yml"];
  const on = gl.on ?? gl.true;
  assert.deepEqual(on.push.branches, ["**"]);
  assert.deepEqual(on.pull_request.branches, ["main"]);
  assert.ok(gl.jobs.scan, "the required `scan` job keeps its id");
  assert.equal(gl.jobs.scan.if, undefined, "scan is unconditional");
});
