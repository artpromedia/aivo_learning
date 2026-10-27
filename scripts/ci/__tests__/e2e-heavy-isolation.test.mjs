import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = new URL("../../../.github/workflows/e2e.yml", import.meta.url);
const config = readFileSync(new URL("../../../e2e/playwright.config.ts", import.meta.url), "utf8");

test("heavy browser journeys remain blocking, isolated, and excluded only from shared shards", () => {
  const parsed = spawnSync("python3", [
    "-c",
    "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))",
    workflow.pathname,
  ], { encoding: "utf8" });
  assert.equal(parsed.status, 0, parsed.stderr);
  const job = JSON.parse(parsed.stdout).jobs["api-e2e"];
  const isolated = job.steps.filter((step) => step.name?.includes("isolated fresh dev server"));
  const files = ["learner-redesign-a11y", "learner-signin-journey", "parent-session-review"];
  assert.equal(isolated.length, files.length);
  assert.equal(job["continue-on-error"], undefined);
  assert.equal(new Set(isolated.map((step) => step.env.E2E_DB_NAMESPACE)).size, files.length);
  for (const file of files) {
    const step = isolated.find((item) =>
      item.run === `npx playwright test tests/ui/${file}.ui.spec.ts --project=ui-chromium`);
    assert.ok(step, `${file} must run explicitly, not disappear from CI`);
    assert.equal(step["continue-on-error"], undefined);
    assert.equal(step.if, undefined);
    assert.equal(step.env.E2E_UI_ISOLATE_HEAVY, undefined);
    assert.ok(config.includes(`/${file}\\.ui\\.spec\\.ts$/`));
  }
  assert.match(config, /testIgnore: process\.env\.E2E_UI_ISOLATE_HEAVY\s*\? \[[\s\S]*?\]\s*: \[\]/);
  const shards = job.steps.filter((step) => /--project=ui-chromium --shard=/.test(step.run ?? ""));
  assert.equal(shards.length, 8);
  for (const step of shards) assert.equal(step.env.E2E_UI_ISOLATE_HEAVY, "1");
});
