import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const workflow = readFileSync(new URL("../../../.github/workflows/model-runtime-balancer-supply-chain.yml", import.meta.url), "utf8");
const dockerfile = readFileSync(new URL("../../../infra/runpod/balancer/Dockerfile", import.meta.url), "utf8");
test("producer is manual main-only, digest-pinned, non-root, signed by the exact workflow and cannot install/activate", () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /github.ref == 'refs\/heads\/main'/);
  for (const line of workflow.matchAll(/^\s*- uses: (.+)$/gm)) assert.match(line[1], /@[a-f0-9]{40}(?: |$)/);
  assert.match(workflow, /--platform linux\/amd64/);
  assert.match(workflow, /--build-arg "BALANCER_BASE_IMAGE=\$\{BASE_REPOSITORY\}@\$\{BASE_DIGEST\}"/);
  assert.match(dockerfile, /FROM \$\{BALANCER_BASE_IMAGE\}/);
  assert.match(dockerfile, /^ARG BALANCER_BASE_IMAGE\s*$/m);
  assert.match(dockerfile, /USER 10001:10001/);
  assert.match(workflow, /--network none/);
  assert.match(workflow, /--fail-on high/);
  assert.match(workflow, /SYFT_CATALOGER_SELECTION: ""/);
  assert.match(workflow, /--certificate-identity "https:\/\/github.com\/\$\{GITHUB_REPOSITORY\}\/\.github\/workflows\/model-runtime-balancer-supply-chain.yml@\$\{GITHUB_REF\}"/);
  assert.match(workflow, /workflowRunAttempt.*GITHUB_RUN_ATTEMPT/);
  assert.match(workflow, /if: always\(\) && steps.build.outputs.digest != ''/);
  assert.doesNotMatch(workflow, /kubectl|runpodctl|production-model-traffic\.json/);
});

test("real preflight shell refuses missing credentials, placeholders, non-hex pins and allows a reviewed digest", () => {
  const preflight = workflow.match(/        run: \|\n([\s\S]*?)\n\n  runtime-balancer-supply-chain:/)[1]
    .split("\n").map((line) => line.slice(10)).join("\n");
  const dir = mkdtempSync(join(tmpdir(), "balancer-preflight-"));
  try {
    for (const [token, pin, expected] of [["false", `sha256:${"a".repeat(64)}`, 1],
      ["true", "", 1], ["true", `sha256:${"0".repeat(64)}`, 1],
      ["true", `sha256:${"g".repeat(64)}`, 1], ["true", `sha256:${"a".repeat(64)}`, 0]]) {
      const run = spawnSync("bash", ["-euo", "pipefail", "-c", preflight], { encoding: "utf8", env: {
        PATH: process.env.PATH, HAS_REGISTRY_TOKEN: token, INPUT_DIGEST: pin, VAR_DIGEST: "",
        GITHUB_OUTPUT: join(dir, "output"), GITHUB_STEP_SUMMARY: join(dir, "summary"),
      } });
      assert.equal(run.status, expected, run.stderr + run.stdout);
      if (expected) assert.match(run.stdout, /BLOCKED_REAL_ENV/);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
