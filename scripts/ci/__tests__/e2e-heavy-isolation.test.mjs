import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

const workflow = new URL("../../../.github/workflows/e2e.yml", import.meta.url);
const config = readFileSync(new URL("../../../e2e/playwright.config.ts", import.meta.url), "utf8");
const uiDir = new URL("../../../e2e/tests/ui/", import.meta.url);

// Dedicated district-certification specs self-skip without ADMIN_SVC_URL /
// IDENTITY_SVC_URL / COMMS_SVC_URL; they execute in `api-district-cert` with
// a hard ran-count floor instead of running as zero-executed `ui-journeys` skips.
const DEDICATED_DISTRICT_SPECS = [
  "tests/ui/district-certification.ui.spec.ts",
  "tests/ui/district-failure-model.ui.spec.ts",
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

test("every browser spec file runs in exactly one explicit lane (ui-journeys or api-district-cert), no shard filter", () => {
  const jobs = loadWorkflow().jobs;
  const ui = jobs["ui-journeys"];
  assert.ok(ui, "the browser lanes run as the ui-journeys matrix job");
  assert.equal(ui["continue-on-error"], undefined);
  assert.equal(ui.strategy["fail-fast"], false, "one lane's failure must not cancel the others' evidence");
  const lanes = ui.strategy.matrix.include;
  assert.ok(lanes.length >= 10, `the browser suite stays split across at least 10 balanced route-family lanes (got ${lanes.length})`);
  assert.equal(new Set(lanes.map((lane) => lane.id)).size, lanes.length, "lane ids are unique (they key the PGlite namespace and the report artifact)");

  const seen = new Map();
  for (const lane of lanes) {
    assert.equal(lane.shard, undefined, `${lane.id}: lanes are explicit spec lists, never a count-based shard`);
    assert.equal(typeof lane.specs, "string", `${lane.id} lists its spec files`);
    assert.equal(typeof lane.warmup, "string", `${lane.id} declares its cold-compile warmup routes`);
    assert.ok(lane.warmup.trim().length > 0, `${lane.id} warmup route list is non-empty`);
    const specs = lane.specs.split(/\s+/).filter(Boolean);
    assert.ok(specs.length >= 1, `${lane.id} lists at least one spec file`);
    for (const spec of specs) {
      assert.match(spec, /^tests\/ui\/[a-z0-9-]+\.ui\.spec\.ts$/, `${lane.id}: ${spec} is a repo-relative ui spec path`);
      assert.ok(existsSync(new URL(`../../../e2e/${spec}`, import.meta.url)), `${lane.id}: ${spec} exists (a rename must update the lane)`);
      assert.ok(!DEDICATED_DISTRICT_SPECS.includes(spec), `${spec} runs in api-district-cert, not ui-journeys where it self-skips`);
      assert.equal(seen.get(spec), undefined, `${spec} runs in exactly one lane (also in ${seen.get(spec)})`);
      seen.set(spec, lane.id);
    }
  }

  const districtJob = jobs["api-district-cert"];
  assert.ok(districtJob, "dedicated api-district-cert job runs district certification specs");
  const districtStep = districtJob.steps.find((step) => step.name === "District dashboard certification journeys (blocking)");
  assert.ok(districtStep, "api-district-cert runs the blocking district certification step");
  for (const spec of DEDICATED_DISTRICT_SPECS) {
    assert.ok(districtStep.run.includes(spec), `api-district-cert executes ${spec}`);
    seen.set(spec, "api-district-cert");
  }

  const onDisk = readdirSync(uiDir).filter((name) => name.endsWith(".ui.spec.ts")).map((name) => `tests/ui/${name}`).sort();
  assert.deepEqual([...seen.keys()].sort(), onDisk, "ui-journeys + api-district-cert cover every tests/ui/*.ui.spec.ts file and nothing else");

  assert.ok(!config.includes("E2E_UI_ISOLATE_HEAVY"), "the config no longer carries a shard exclusion flag");
  assert.ok(!/testIgnore:\s*process\.env/.test(config), "the ui project collects the full suite outside CI");

  const run = ui.steps.find((step) => step.name === "Run the lane (fresh dev server, blocking)");
  assert.ok(run, "every lane runs through the one named blocking step");
  assert.equal(run["continue-on-error"], undefined);
  assert.equal(run.if, undefined);
  assert.equal(run.env.LANE_SPECS, "${{ matrix.specs }}");
  assert.equal(run.env.E2E_WARMUP_ROUTES, "${{ matrix.warmup }}");
  assert.match(run.run, /npx playwright test \$\{LANE_SPECS\} --project=ui-chromium/);
  assert.ok(!/--shard/.test(run.run), "no shard filter on the browser lanes");
  assert.match(run.run, /\[ -n "\$\{LANE_SPECS:-\}" \] \|\|[^\n]*exit 1/, "an empty lane fails loudly instead of running nothing");
  assert.equal(run.env.E2E_DB_NAMESPACE, "${{ github.run_id }}-${{ github.run_attempt }}-ui-${{ matrix.id }}");
});

test("api-lanes fans in the 4 parallel API jobs and api-e2e fans in api-lanes + ui-journeys, fail closed", () => {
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

  const apiFanIn = jobs["api-lanes"];
  assert.ok(apiFanIn, "api-lanes keeps its pinned job name as a fail-closed fan-in");
  assert.deepEqual(
    [...apiFanIn.needs].sort(),
    ["api-district-cert", "api-iep-golden", "api-rbac-shards-1-2", "api-shards-3-4"],
  );
  assert.equal(apiFanIn.if, "${{ !cancelled() }}");

  const apiRuns = (id) => (jobs[id]?.steps ?? []).map((s) => `${s.name ?? ""}\n${s.run ?? ""}`).join("\n");
  assert.match(apiRuns("api-rbac-shards-1-2"), /Run API E2E — shard 1\/4/);
  assert.match(apiRuns("api-rbac-shards-1-2"), /Run API E2E — shard 2\/4/);
  assert.match(apiRuns("api-shards-3-4"), /Run API E2E — shard 3\/4/);
  assert.match(apiRuns("api-shards-3-4"), /Run API E2E — shard 4\/4/);
  assert.match(apiRuns("api-iep-golden"), /pnpm e2e:iep-canonical/);
  assert.match(apiRuns("api-iep-golden"), /pnpm e2e:golden-journey/);
  assert.match(apiRuns("api-district-cert"), /District dashboard certification journeys \(blocking\)/);
  for (const id of ["api-rbac-shards-1-2", "api-shards-3-4", "api-iep-golden", "api-district-cert"]) {
    assert.ok(!jobs[id].steps.some((step) => /--project=ui-chromium --shard=/.test(step.run ?? "")));
  }
});
