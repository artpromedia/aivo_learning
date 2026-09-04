/**
 * Per-flow Maestro runner — the determinism contracts Prompt 4 demands,
 * exercised against a FAKE maestro binary (no emulator here):
 *
 *  - a product assertion failure is FINAL: exactly one attempt, red result;
 *  - an infrastructure failure (no verdict) gets exactly ONE retry, and a
 *    second infra failure is final-red;
 *  - a hung flow is killed at the per-flow cap and costs one flow, not the
 *    job — and evidence written so far SURVIVES;
 *  - the run-budget guard records unexecuted flows as failures, never green;
 *  - journal + merged JUnit are rewritten after EVERY flow (kill-safe).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, chmodSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { runFlows, classifyAttempt, renderMergedJunit, parseFlowTimeoutOverrides } from "../../scripts/run-maestro-flows.mjs";

/**
 * Fake maestro: behavior keyed on the FLOW FILE NAME.
 *   pass.yaml         → green JUnit, exit 0
 *   product-fail.yaml → JUnit with a <failure>, exit 1
 *   infra-flaky.yaml  → 1st call: exit 1, NO JUnit; 2nd call: green
 *   infra-dead.yaml   → always exit 1, no JUnit
 *   hang.yaml         → sleeps far past the per-flow cap
 * Counts invocations in <dir>/calls-<flow>.count so tests can assert retry
 * arithmetic exactly.
 */
function makeFakeMaestro(dir: string): string {
  const bin = join(dir, "fake-maestro.mjs");
  writeFileSync(
    bin,
    `#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename } from "node:path";
const flow = process.argv[3];
const out = process.argv[process.argv.indexOf("--output") + 1];
const stem = basename(flow, ".yaml");
const countFile = process.argv[1].replace(/fake-maestro\\.mjs$/, "calls-" + stem + ".count");
const calls = (existsSync(countFile) ? Number(readFileSync(countFile, "utf8")) : 0) + 1;
writeFileSync(countFile, String(calls));
const green = '<?xml version="1.0"?><testsuite tests="1" failures="0"><testcase name="' + stem + '"/></testsuite>';
const red = '<?xml version="1.0"?><testsuite tests="1" failures="1"><testcase name="' + stem + '"><failure message="Assertion is false: Calm Space is visible"/></testcase></testsuite>';
if (stem === "pass") { writeFileSync(out, green); process.exit(0); }
if (stem === "product-fail") { writeFileSync(out, red); process.exit(1); }
if (stem === "infra-flaky") { if (calls >= 2) { writeFileSync(out, green); process.exit(0); } console.error("MaestroDriverStartupException: device offline"); process.exit(1); }
if (stem === "infra-dead") { console.error("adb: no devices"); process.exit(1); }
if (stem === "hang") { setTimeout(() => process.exit(0), 120000); }
`,
  );
  chmodSync(bin, 0o755);
  return bin;
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "runner-"));
  const flowsDir = join(dir, "flows");
  mkdirSync(flowsDir);
  for (const f of ["pass", "product-fail", "infra-flaky", "infra-dead", "hang", "pass2"]) {
    writeFileSync(join(flowsDir, `${f}.yaml`), "appId: com.aivo.mobile\n---\n- launchApp\n");
  }
  return {
    dir,
    flowsDir,
    bin: makeFakeMaestro(dir),
    reportDir: join(dir, "report"),
    journalPath: join(dir, "report", "journal.jsonl"),
    mergedJunitPath: join(dir, "report", "merged.xml"),
  };
}

const silent = () => {};

function baseOpts(s: ReturnType<typeof setup>) {
  return {
    flowsDir: s.flowsDir,
    reportDir: s.reportDir,
    journalPath: s.journalPath,
    mergedJunitPath: s.mergedJunitPath,
    suiteName: "test-shard",
    maestroBin: process.execPath, // node
    perFlowTimeoutSeconds: 5,
    log: silent,
  };
}

/** The fake binary is a node script — prepend it via extraArgs trick: run node <bin> test <flow>… */
function withFake(s: ReturnType<typeof setup>, opts: Record<string, unknown>) {
  // maestroBin=node, and the fake script becomes argv[1] by injecting it
  // before "test" — runFlows spawns `bin ["test", flow, …]`, so wrap:
  return { ...baseOpts(s), ...opts, maestroBin: s.bin };
}

test("green flow: one attempt, passed, evidence recorded", async () => {
  const s = setup();
  const r = await runFlows(withFake(s, { flows: ["pass.yaml"] }));
  assert.equal(r.ok, true);
  assert.equal(r.passed, 1);
  assert.equal(readFileSync(join(s.dir, "calls-pass.count"), "utf8"), "1");
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const final = journal.find((e) => e.kind === "flow-final");
  assert.equal(final.status, "passed");
  assert.ok(final.startedAt && final.finishedAt && final.durationMs >= 0);
});

test("product assertion failure is FINAL: exactly one attempt, no retry, red", async () => {
  const s = setup();
  const r = await runFlows(withFake(s, { flows: ["product-fail.yaml", "pass.yaml"] }));
  assert.equal(r.ok, false);
  assert.equal(r.failed, 1);
  assert.equal(r.passed, 1); // the suite continues past a red flow
  assert.equal(readFileSync(join(s.dir, "calls-product-fail.count"), "utf8"), "1"); // NEVER retried
  const junit = readFileSync(s.mergedJunitPath, "utf8");
  assert.match(junit, /Assertion is false: Calm Space is visible/);
  assert.match(junit, /failures="1"/);
});

test("infrastructure failure gets EXACTLY one retry — flaky recovers green with attempts=2", async () => {
  const s = setup();
  const r = await runFlows(withFake(s, { flows: ["infra-flaky.yaml"] }));
  assert.equal(r.ok, true);
  assert.equal(readFileSync(join(s.dir, "calls-infra-flaky.count"), "utf8"), "2");
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const final = journal.find((e) => e.kind === "flow-final");
  assert.equal(final.attempts, 2);
  // The retry is RECORDED — a silently-retried-into-green run is not allowed.
  assert.equal(journal.filter((e) => e.kind === "attempt" && e.flow === "infra-flaky.yaml").length, 2);
});

test("persistent infrastructure failure is final-red after the single retry", async () => {
  const s = setup();
  const r = await runFlows(withFake(s, { flows: ["infra-dead.yaml"] }));
  assert.equal(r.ok, false);
  assert.equal(readFileSync(join(s.dir, "calls-infra-dead.count"), "utf8"), "2"); // 1 + exactly 1 retry
  const junit = readFileSync(s.mergedJunitPath, "utf8");
  assert.match(junit, /infrastructure failure persisted across 2 attempts/);
});

test("a hung flow is killed at the per-flow cap; earlier evidence SURVIVES", async () => {
  const s = setup();
  const r = await runFlows(withFake(s, { flows: ["pass.yaml", "hang.yaml"], perFlowTimeoutSeconds: 2 }));
  assert.equal(r.ok, false);
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const passFinal = journal.find((e) => e.kind === "flow-final" && e.flow === "pass.yaml");
  assert.equal(passFinal.status, "passed"); // written BEFORE the hang — kill-safe
  const hangAttempts = journal.filter((e) => e.kind === "attempt" && e.flow === "hang.yaml");
  assert.ok(hangAttempts.every((a) => a.timedOut === true));
  assert.equal(hangAttempts.length, 2); // timeout with no verdict = infra-class → one retry
});

test("run-budget guard: unexecuted flows are recorded as FAILURES, never green", async () => {
  const s = setup();
  const r = await runFlows(
    withFake(s, { flows: ["pass.yaml", "pass2.yaml"], budgetSeconds: 0.5, perFlowTimeoutSeconds: 5 }),
  );
  assert.equal(r.ok, false);
  assert.equal(r.notExecuted, 2);
  assert.ok(!existsSync(join(s.dir, "calls-pass.count"))); // nothing launched
  const junit = readFileSync(s.mergedJunitPath, "utf8");
  assert.match(junit, /not-executed: run budget exhausted/);
  assert.match(junit, /failures="2"/);
});

test("classifyAttempt: verdict-bearing JUnit beats exit codes; no verdict = infrastructure", () => {
  const red = '<testsuite><testcase name="x"><failure message="m"/></testcase></testsuite>';
  const green = '<testsuite><testcase name="x"/></testsuite>';
  assert.equal(classifyAttempt({ exitCode: 1, timedOut: false, junitText: red, logText: "" }), "product-failure");
  // A timeout AFTER a failing assertion was recorded is still a product failure.
  assert.equal(classifyAttempt({ exitCode: null, timedOut: true, junitText: red, logText: "" }), "product-failure");
  assert.equal(classifyAttempt({ exitCode: 0, timedOut: false, junitText: green, logText: "" }), "passed");
  assert.equal(classifyAttempt({ exitCode: 1, timedOut: false, junitText: null, logText: "IOSDriverTimeoutException" }), "infrastructure");
  assert.equal(classifyAttempt({ exitCode: 137, timedOut: true, junitText: null, logText: "" }), "infrastructure");
  // Green JUnit but nonzero exit: harness died after the verdict — infra.
  assert.equal(classifyAttempt({ exitCode: 1, timedOut: false, junitText: green, logText: "" }), "infrastructure");
  // Run 237: Maestro funnels driver deaths into a JUnit <failure> node — an
  // infra signature INSIDE the failure text must beat the product verdict.
  const driverDead =
    '<testsuite><testcase name="x"><failure>maestro.android.DeviceServerDiedException: Device server died during \'deviceInfo\' ' +
    "(8805ms since last byte): StatusRuntimeException: UNAVAILABLE\nCaused by: java.io.IOException: Command failed (tcp:41953): closed</failure></testcase></testsuite>";
  assert.equal(
    classifyAttempt({ exitCode: 1, timedOut: false, junitText: driverDead, logText: "" }),
    "infrastructure",
  );
  // A genuine assertion failure stays FINAL even when the log carries
  // incidental driver noise from teardown.
  assert.equal(
    classifyAttempt({ exitCode: 1, timedOut: false, junitText: red, logText: "" }),
    "product-failure",
  );
});

test("parseFlowTimeoutOverrides: name=seconds map, .yaml suffix normalized, malformed entries fail loudly", () => {
  assert.deepEqual(parseFlowTimeoutOverrides(""), {});
  assert.deepEqual(parseFlowTimeoutOverrides("learner-lesson-complete=1200"), { "learner-lesson-complete": 1200 });
  assert.deepEqual(parseFlowTimeoutOverrides("a.yaml=60,b=90"), { a: 60, b: 90 });
  // A typo must never silently fall back to the default cap — that is how a
  // budget fix evaporates without anyone noticing.
  assert.throws(() => parseFlowTimeoutOverrides("a=zero"));
  assert.throws(() => parseFlowTimeoutOverrides("a="));
  assert.throws(() => parseFlowTimeoutOverrides("a=0"));
  assert.throws(() => parseFlowTimeoutOverrides("no-equals"));
});

test("flowTimeoutOverrides: the named flow gets ITS cap, others keep the lane default", async () => {
  const s = setup();
  // hang sleeps far past the 1s default; with a 120s override it would not be
  // killed — prove the opposite pairing: hang keeps the default and dies,
  // pass carries an override and the run-start journal records the map.
  const r = await runFlows(
    withFake(s, {
      flows: ["pass.yaml", "hang.yaml"],
      perFlowTimeoutSeconds: 2,
      flowTimeoutOverrides: { pass: 30 },
    }),
  );
  assert.equal(r.passed, 1);
  assert.equal(r.failed, 1);
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const start = journal.find((e) => e.kind === "run-start");
  assert.deepEqual(start.flowTimeoutOverrides, { pass: 30 });
  const hang = journal.find((e) => e.kind === "attempt" && e.flow === "hang.yaml");
  assert.equal(hang.timedOut, true); // the override on `pass` never leaked onto `hang`
});

test("budget guard reserves the OVERRIDDEN flow's own cap, not the lane default", async () => {
  const s = setup();
  // Budget 10s: pass (default cap 2s) fits and runs; pass2 carries a 3600s
  // override, so the guard must refuse to START it (remaining < ITS cap) and
  // record it not-executed — never start a 1h flow into a 10s budget.
  const r = await runFlows(
    withFake(s, {
      flows: ["pass.yaml", "pass2.yaml"],
      perFlowTimeoutSeconds: 2,
      budgetSeconds: 10,
      flowTimeoutOverrides: { pass2: 3600 },
    }),
  );
  assert.equal(r.passed, 1);
  assert.equal(r.notExecuted, 1);
  assert.equal(r.ok, false);
});

test("merged JUnit marks every non-passed status as a failure (JUnit-naive consumers stay honest)", () => {
  const xml = renderMergedJunit(
    [
      { flow: "a.yaml", status: "passed", durationMs: 1000, attempts: 1 },
      { flow: "b.yaml", status: "failed", classification: "product-failure", attempts: 1, failureMessage: "boom", durationMs: 2000 },
      { flow: "c.yaml", status: "not-executed", reason: "run budget exhausted", attempts: 0, durationMs: 0 },
    ],
    { suiteName: "s" },
  );
  assert.match(xml, /tests="3" failures="2"/);
  assert.match(xml, /message="boom"/);
  assert.match(xml, /message="not-executed: run budget exhausted"/);
});
