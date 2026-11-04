import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = new URL("../../../.github/workflows/e2e.yml", import.meta.url);
const config = readFileSync(new URL("../../../e2e/playwright.config.ts", import.meta.url), "utf8");

// The heavy browser files that must run on their own dev server (and their own
// runner): each is a named spec path in the ui-journeys matrix, excluded from
// the shard split through E2E_UI_ISOLATE_HEAVY in playwright.config.ts.
const ISOLATED = [
  "learner-redesign-a11y",
  "learner-signin-journey",
  "parent-session-review",
  "aivo-redesign-w4-role-homes",
  "aivo-redesign-w4-a11y",
  "language-picker",
  "learner-today-captures",
];

function loadWorkflow() {
  const parsed = spawnSync("python3", [
    "-c",
    "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))",
    workflow.pathname,
  ], { encoding: "utf8" });
  assert.equal(parsed.status, 0, parsed.stderr);
  return JSON.parse(parsed.stdout);
}

test("heavy browser journeys remain blocking, isolated on their own lanes, and excluded only from shared shards", () => {
  const jobs = loadWorkflow().jobs;
  const ui = jobs["ui-journeys"];
  assert.ok(ui, "the browser lanes run as the ui-journeys matrix job");
  assert.equal(ui["continue-on-error"], undefined);
  assert.equal(ui.strategy["fail-fast"], false, "one lane's failure must not cancel the others' evidence");
  const lanes = ui.strategy.matrix.include;
  const isolated = lanes.filter((lane) => lane.spec);
  const shards = lanes.filter((lane) => lane.shard);
  assert.equal(isolated.length, ISOLATED.length);
  assert.equal(new Set(lanes.map((lane) => lane.id)).size, lanes.length, "lane ids are unique (they key the PGlite namespace and the report artifact)");
  for (const file of ISOLATED) {
    const lane = isolated.find((item) => item.spec === `tests/ui/${file}.ui.spec.ts`);
    assert.ok(lane, `${file} must run explicitly, not disappear from CI`);
    assert.equal(lane.shard, undefined, `${file} runs whole, never through the shard filter`);
    assert.ok(config.includes(`/${file}\\.ui\\.spec\\.ts$/`), `${file} is excluded from the shard split`);
  }
  assert.match(config, /testIgnore: process\.env\.E2E_UI_ISOLATE_HEAVY\s*\? \[[\s\S]*?\]\s*: \[\]/);
  assert.ok(shards.length >= 8, `the shard split stays at least 8-way (got ${shards.length})`);
  for (const [index, lane] of shards.entries()) assert.equal(lane.shard, `${index + 1}/${shards.length}`);

  const run = ui.steps.find((step) => step.name === "Run the lane (fresh dev server, blocking)");
  assert.ok(run, "every lane runs through the one named blocking step");
  assert.equal(run["continue-on-error"], undefined);
  assert.equal(run.if, undefined);
  // The isolated branch must not carry the exclusion flag (it would exclude the
  // very file it runs); the shard branch must carry it.
  assert.match(run.run, /if \[ -n "\$\{LANE_SPEC:-\}" \]; then[\s\S]*?npx playwright test "\$\{LANE_SPEC\}" --project=ui-chromium/);
  assert.match(run.run, /else\s+E2E_UI_ISOLATE_HEAVY=1 npx playwright test --project=ui-chromium --shard="\$\{LANE_SHARD\}"/);
  assert.equal(run.env.E2E_UI_ISOLATE_HEAVY, undefined, "the flag is set per branch inside the step, never for the whole step");
  assert.equal(run.env.E2E_DB_NAMESPACE, "${{ github.run_id }}-${{ github.run_attempt }}-ui-${{ matrix.id }}");
});

test("the api-e2e check fans in the API lanes and every browser lane, fail closed", () => {
  const jobs = loadWorkflow().jobs;
  const gate = jobs["api-e2e"];
  assert.ok(gate, "the required check keeps its pinned name");
  assert.deepEqual([...gate.needs].sort(), ["api-lanes", "ui-journeys"]);
  assert.equal(gate.if, "${{ !cancelled() }}");
  const fanIn = gate.steps.find((step) => /fail closed/.test(step.name ?? ""));
  assert.ok(fanIn);
  assert.equal(fanIn.env.API_LANES, "${{ needs.api-lanes.result }}");
  assert.equal(fanIn.env.UI_JOURNEYS, "${{ needs.ui-journeys.result }}");
  assert.match(fanIn.run, /"\$\{API_LANES\}" != "success" \] \|\| \[ "\$\{UI_JOURNEYS\}" != "success"/);
  assert.match(fanIn.run, /exit 1/);

  const api = jobs["api-lanes"];
  assert.ok(api, "the API lanes keep their own job");
  const names = api.steps.map((step) => step.name ?? "");
  assert.ok(names.some((name) => name.startsWith("Run API E2E — shard 1/4")));
  assert.ok(names.includes("District dashboard certification journeys (blocking)"));
  assert.ok(!names.some((name) => /Real-browser UI-login journeys/.test(name)), "no UI shard runs in the API job any more");
  assert.ok(!api.steps.some((step) => /--project=ui-chromium --shard=/.test(step.run ?? "")));
});
