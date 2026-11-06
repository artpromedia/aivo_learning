import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = new URL("../../../.github/workflows/e2e.yml", import.meta.url);
const config = readFileSync(new URL("../../../e2e/playwright.config.ts", import.meta.url), "utf8");
const uiDir = new URL("../../../e2e/tests/ui/", import.meta.url);

// The single heavy files that measured heaviest on their own (each still runs
// alone on its own dev server); the remaining lanes group the other files by
// the route family they compile.
const ALONE = [
  "learner-redesign-a11y",
  "learner-redesign-support-tray",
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

test("every browser spec file runs in exactly one explicit ui-journeys lane, heavy files alone, no shard filter", () => {
  const jobs = loadWorkflow().jobs;
  const ui = jobs["ui-journeys"];
  assert.ok(ui, "the browser lanes run as the ui-journeys matrix job");
  assert.equal(ui["continue-on-error"], undefined);
  assert.equal(ui.strategy["fail-fast"], false, "one lane's failure must not cancel the others' evidence");
  const lanes = ui.strategy.matrix.include;
  assert.ok(lanes.length >= 16, `the browser suite stays split across at least 16 lanes (got ${lanes.length})`);
  assert.equal(new Set(lanes.map((lane) => lane.id)).size, lanes.length, "lane ids are unique (they key the PGlite namespace and the report artifact)");

  const seen = new Map();
  for (const lane of lanes) {
    assert.equal(lane.shard, undefined, `${lane.id}: lanes are explicit spec lists, never a count-based shard`);
    assert.equal(typeof lane.specs, "string", `${lane.id} lists its spec files`);
    const specs = lane.specs.split(/\s+/).filter(Boolean);
    assert.ok(specs.length >= 1, `${lane.id} lists at least one spec file`);
    for (const spec of specs) {
      assert.match(spec, /^tests\/ui\/[a-z0-9-]+\.ui\.spec\.ts$/, `${lane.id}: ${spec} is a repo-relative ui spec path`);
      assert.ok(existsSync(new URL(`../../../e2e/${spec}`, import.meta.url)), `${lane.id}: ${spec} exists (a rename must update the lane)`);
      assert.equal(seen.get(spec), undefined, `${spec} runs in exactly one lane (also in ${seen.get(spec)})`);
      seen.set(spec, lane.id);
    }
  }
  const onDisk = readdirSync(uiDir).filter((name) => name.endsWith(".ui.spec.ts")).map((name) => `tests/ui/${name}`).sort();
  assert.deepEqual([...seen.keys()].sort(), onDisk, "the lanes cover every tests/ui/*.ui.spec.ts file and nothing else");

  for (const file of ALONE) {
    const lane = lanes.find((item) => item.specs.trim() === `tests/ui/${file}.ui.spec.ts`);
    assert.ok(lane, `${file} runs alone on its own dev server`);
  }
  assert.ok(!config.includes("E2E_UI_ISOLATE_HEAVY"), "the config no longer carries a shard exclusion flag");
  assert.ok(!/testIgnore:\s*process\.env/.test(config), "the ui project collects the full suite outside CI");

  const run = ui.steps.find((step) => step.name === "Run the lane (fresh dev server, blocking)");
  assert.ok(run, "every lane runs through the one named blocking step");
  assert.equal(run["continue-on-error"], undefined);
  assert.equal(run.if, undefined);
  assert.equal(run.env.LANE_SPECS, "${{ matrix.specs }}");
  assert.match(run.run, /npx playwright test \$\{LANE_SPECS\} --project=ui-chromium/);
  assert.ok(!/--shard/.test(run.run), "no shard filter on the browser lanes");
  assert.match(run.run, /\[ -n "\$\{LANE_SPECS:-\}" \] \|\|[^\n]*exit 1/, "an empty lane fails loudly instead of running nothing");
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
