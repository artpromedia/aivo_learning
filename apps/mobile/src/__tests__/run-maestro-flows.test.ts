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
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, chmodSync, existsSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import {
  runFlows,
  classifyAttempt,
  explainAttempt,
  firstFailureLine,
  describeCommand,
  readFailingStep,
  failureFingerprint,
  isRepeatedFailure,
  renderMergedJunit,
  parseFlowTimeoutOverrides,
  validateExclusiveFlows,
  maestroEnv,
  readAttemptDebugLog,
} from "../../scripts/run-maestro-flows.mjs";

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
import { readFileSync, writeFileSync, existsSync, appendFileSync, mkdirSync } from "node:fs";
import { basename, join } from "node:path";
const flow = process.argv[3];
const out = process.argv[process.argv.indexOf("--output") + 1];
const stem = basename(flow, ".yaml");
const countFile = process.argv[1].replace(/fake-maestro\\.mjs$/, "calls-" + stem + ".count");
const calls = (existsSync(countFile) ? Number(readFileSync(countFile, "utf8")) : 0) + 1;
writeFileSync(countFile, String(calls));
const green = '<?xml version="1.0"?><testsuite tests="1" failures="0"><testcase name="' + stem + '"/></testsuite>';
appendFileSync(process.argv[1].replace(/fake-maestro\\.mjs$/, "order.log"), stem + "\\n");
const writeDebugLog = (text, hierarchy = null) => {
  const root = process.env.MAESTRO_TEST_DEBUG_ROOT;
  if (!root) return;
  const dir = join(root, new Date().toISOString().replace(/[:.]/g, "-") + "-" + stem + "-" + calls);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "maestro.log"), text);
  if (hierarchy) {
    writeFileSync(join(dir, "screen-hierarchy-01.json"), JSON.stringify(hierarchy));
  }
};
if (stem === "acceptance-probe") {
  if (!existsSync(flow) || basename(join(flow, "..")) !== "acceptance") process.exit(1);
  writeFileSync(out, green); process.exit(0);
}
if (stem === "envprobe") {
  writeFileSync(process.argv[1].replace(/fake-maestro\\.mjs$/, "envprobe.json"), JSON.stringify({
    token: process.env.FIXTURE_AUTH_TOKEN ?? null,
    stagingPw: process.env.E2E_STAGING_PARENT_PASSWORD ?? null,
    parentEmail: process.env.MAESTRO_PARENT_EMAIL ?? null,
  }));
  writeFileSync(out, green); process.exit(0);
}
const red = '<?xml version="1.0"?><testsuite tests="1" failures="1"><testcase name="' + stem + '"><failure message="Assertion is false: Calm Space is visible"/></testcase></testsuite>';
if (stem === "pass" || stem === "pass2" || stem.startsWith("writer")) {
  writeDebugLog("Running flow " + stem + "\\nonCommandFinished: pass");
  writeFileSync(out, green);
  process.exit(0);
}
if (stem === "product-fail") { writeDebugLog("ConnectException: Failed to connect to /127.0.0.1:56118\\nConnection refused"); writeFileSync(out, red); process.exit(1); }
if (stem === "launch-flaky") {
  if (calls >= 2) { writeFileSync(out, green); process.exit(0); }
  writeDebugLog('Simulator device failed to launch com.aivolearning.aivo: The request was denied by service delegate (SBMainWorkspace) for reason: NotFound ("Application "com.aivolearning.aivo" is unknown to FrontBoard")');
  const launchRed = '<?xml version="1.0"?><testsuite tests="1" failures="1"><testcase name="' + stem + '"><failure message="Unknown error">Unknown error</failure></testcase></testsuite>';
  writeFileSync(out, launchRed); process.exit(1);
}
if (stem === "infra-flaky") { if (calls >= 2) { writeFileSync(out, green); process.exit(0); } console.error("MaestroDriverStartupException: device offline"); process.exit(1); }
if (stem === "driver-dead" || stem === "driver-varies" || stem === "driver-flaky") {
  // Run 49390751469, android shard 5: the driver's gRPC call died in the
  // first inputText. Maestro writes that into a JUnit <failure>, with a port
  // and durations that differ on every attempt.
  if (stem === "driver-flaky" && calls >= 2) { writeFileSync(out, green); process.exit(0); }
  const root = process.env.MAESTRO_TEST_DEBUG_ROOT;
  const step = stem === "driver-varies" && calls >= 2 ? "tapOnElement" : "inputTextCommand";
  if (root) {
    const dir = join(root, "2026-12-14_22074" + calls + "-" + stem, stem);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "..", "maestro.log"), "Running flow " + stem + "\\nonCommandStart: Tap on id: auth-email-input RUNNING\\nInputting text: parent@example.test\\nonCommandStart: Input text RUNNING");
    writeFileSync(join(dir, "commands.json"), JSON.stringify([
      { command: { tapOnElement: { selector: { idRegex: "auth-email-input" } } }, metadata: { status: "COMPLETED", sequenceNumber: 36, duration: 12000 + calls } },
      { command: { [step]: step === "tapOnElement" ? { selector: { idRegex: "auth-password-input" } } : { text: "parent@example.test" } }, metadata: { status: "RUNNING", sequenceNumber: 37 } },
    ]));
  }
  const during = step === "tapOnElement" ? "tap" : "inputText";
  const text = "maestro.android.DeviceServerDiedException: Device server died during '" + during + "' on emulator-5554 (12003" + calls + "ms since last byte, connection age 18772" + calls + "ms): StatusRuntimeException: DEADLINE_EXCEEDED: deadline exceeded after 119.99723654" + calls + "s. [closed=[], open=[[remote_addr=/127.0.0.1:3877" + calls + "]]]\\n\\tat maestro.android.AndroidDeviceConnection.onGrpcDeath(AndroidDeviceConnection.kt:309)";
  writeFileSync(out, '<?xml version="1.0"?><testsuite tests="1" failures="1"><testcase name="' + stem + '"><failure>' + text + '</failure></testcase></testsuite>');
  process.exit(1);
}
if (stem === "infra-dead") { console.error("adb: no devices"); process.exit(1); }
if (stem === "no-verdict-fail") {
  writeDebugLog("Running flow no-verdict-fail attempt " + calls + "\\nInputting text 1234\\nERROR: driver exited without writing junit on attempt " + calls);
  process.exit(1);
}
if (stem === "stuck-walk") {
  writeDebugLog(
    "Running flow stuck-walk\\nInputting text 9876\\nonCommandStart: tapOn studio-send\\nwaiting on lesson-root-step",
    {
      attributes: { "resource-id": "lesson-root-step", text: "Draw a square with 100 small boxes" },
      children: [{ attributes: { "resource-id": "ink-pad", accessibilityText: "Scratch pad" }, children: [] }],
    },
  );
  setTimeout(() => process.exit(0), 120000);
}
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
  for (const f of ["pass", "product-fail", "launch-flaky", "infra-flaky", "infra-dead", "no-verdict-fail", "stuck-walk", "hang", "pass2", "driver-dead", "driver-varies", "driver-flaky", "writer1", "writer2", "envprobe"]) {
    writeFileSync(join(flowsDir, `${f}.yaml`), "appId: com.aivo.mobile\n---\n- launchApp\n");
  }
  return {
    dir,
    flowsDir,
    bin: makeFakeMaestro(dir),
    reportDir: join(dir, "report"),
    journalPath: join(dir, "report", "journal.jsonl"),
    mergedJunitPath: join(dir, "report", "merged.xml"),
    debugRoot: join(dir, "maestro-tests"),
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
    captureCrashLog: () => null,
  };
}

/** The fake binary is a node script — prepend it via extraArgs trick: run node <bin> test <flow>… */
function withFake(s: ReturnType<typeof setup>, opts: Record<string, unknown>) {
  // maestroBin=node, and the fake script becomes argv[1] by injecting it
  // before "test" — runFlows spawns `bin ["test", flow, …]`, so wrap:
  return { ...baseOpts(s), ...opts, maestroBin: s.bin };
}

test("the runner opens a planned acceptance flow in its original directory", async () => {
  const s = setup();
  const acceptance = join(s.dir, "acceptance");
  mkdirSync(acceptance);
  writeFileSync(join(acceptance, "acceptance-probe.yaml"), "appId: com.aivo.mobile\n---\n- launchApp\n");
  const result = await runFlows(withFake(s, { flows: ["acceptance-probe.yaml"] }));
  assert.equal(result.ok, true);
});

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

test("FrontBoard launch failure in Maestro debug log retries once and recovers", async () => {
  const s = setup();
  const r = await runFlows(
    withFake(s, {
      flows: ["launch-flaky.yaml"],
      maestroDebugRoot: s.debugRoot,
      env: { ...process.env, MAESTRO_TEST_DEBUG_ROOT: s.debugRoot },
    }),
  );

  assert.equal(r.ok, true);
  assert.equal(readFileSync(join(s.dir, "calls-launch-flaky.count"), "utf8"), "2");
  const final = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l))
    .find((entry) => entry.kind === "flow-final");
  assert.equal(final.status, "passed");
  assert.equal(final.attempts, 2);
});

test("benign debug-log connection noise does not retry a product failure", async () => {
  const s = setup();
  const r = await runFlows(
    withFake(s, {
      flows: ["product-fail.yaml"],
      maestroDebugRoot: s.debugRoot,
      env: { ...process.env, MAESTRO_TEST_DEBUG_ROOT: s.debugRoot },
    }),
  );

  assert.equal(r.ok, false);
  assert.equal(readFileSync(join(s.dir, "calls-product-fail.count"), "utf8"), "1");
  assert.equal(r.records[0].classification, "product-failure");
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

test("timed-out recovery is journaled as failed and the second attempt still runs", async () => {
  const s = setup();
  const r = await runFlows(
    withFake(s, { flows: ["infra-flaky.yaml"], recoverCmd: "sleep 1", recoverTimeoutMs: 200 }),
  );
  assert.equal(r.ok, true);
  assert.equal(readFileSync(join(s.dir, "calls-infra-flaky.count"), "utf8"), "2");
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const recovery = journal.find((e) => e.kind === "recovery");
  assert.equal(recovery.ok, false);
  assert.equal(journal.filter((e) => e.kind === "attempt" && e.flow === "infra-flaky.yaml").length, 2);
});

test("recovery completes under its configured timeout and is journaled as successful", async () => {
  const s = setup();
  const r = await runFlows(
    withFake(s, { flows: ["infra-flaky.yaml"], recoverCmd: "sleep 1", recoverTimeoutMs: 5000 }),
  );
  assert.equal(r.ok, true);
  assert.equal(readFileSync(join(s.dir, "calls-infra-flaky.count"), "utf8"), "2");
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const recovery = journal.find((e) => e.kind === "recovery");
  assert.equal(recovery.ok, true);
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
  assert.equal(classifyAttempt({ exitCode: 0, timedOut: true, junitText: green, logText: "" }), "passed");
  assert.equal(classifyAttempt({ exitCode: 143, timedOut: true, junitText: green, logText: "" }), "infrastructure");
  assert.equal(classifyAttempt({ exitCode: 0, timedOut: true, junitText: null, logText: "" }), "infrastructure");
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

test("classifyAttempt: FrontBoard launch diagnostics are narrowly scoped to the debug log", () => {
  const red = '<testsuite><testcase name="x"><failure message="Unknown error">Unknown error</failure></testcase></testsuite>';
  const frontBoard =
    'Simulator device failed to launch com.aivolearning.aivo: The request was denied by service delegate (SBMainWorkspace) for reason: NotFound ("Application "com.aivolearning.aivo" is unknown to FrontBoard")';
  const benignNoise = "ConnectException: Failed to connect to /127.0.0.1:56118\nConnection refused";

  assert.equal(
    classifyAttempt({ exitCode: 1, timedOut: false, junitText: red, logText: "", debugLogText: frontBoard }),
    "infrastructure",
  );
  assert.equal(
    classifyAttempt({ exitCode: 1, timedOut: false, junitText: red, logText: "", debugLogText: benignNoise }),
    "product-failure",
  );
  assert.equal(classifyAttempt({ exitCode: 1, timedOut: false, junitText: red, logText: "" }), "product-failure");
});

test("readAttemptDebugLog returns the newest fresh direct log and tolerates missing paths", () => {
  const root = mkdtempSync(join(tmpdir(), "runner-debug-"));
  const startedAtMs = Date.now();
  const staleDir = join(root, "stale");
  const firstFreshDir = join(root, "fresh-1");
  const newestDir = join(root, "fresh-2");
  for (const dir of [staleDir, firstFreshDir, newestDir]) mkdirSync(dir);
  writeFileSync(join(staleDir, "maestro.log"), "stale");
  writeFileSync(join(firstFreshDir, "maestro.log"), "older fresh");
  writeFileSync(join(newestDir, "maestro.log"), "newest fresh");
  utimesSync(staleDir, new Date(startedAtMs - 2_000), new Date(startedAtMs - 2_000));
  utimesSync(firstFreshDir, new Date(startedAtMs + 1_000), new Date(startedAtMs + 1_000));
  utimesSync(newestDir, new Date(startedAtMs + 2_000), new Date(startedAtMs + 2_000));

  assert.equal(readAttemptDebugLog(root, startedAtMs), "newest fresh");
  assert.equal(readAttemptDebugLog(join(root, "missing"), startedAtMs), "");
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

// ─────────────────────────────────────────────────────────────────────────────
// EXCLUSIVE SEGMENT (P06): the account-language writers run only after the
// gate holds parent.language-preferences exclusively — i.e. after every
// reader lane drained — and the gate always restores + releases afterwards.
// ─────────────────────────────────────────────────────────────────────────────

/** Fake gate: appends "gate:<phase>:<wait>" to order.log; acquire exits $FAKE_GATE_ACQUIRE_EXIT. */
function makeFakeGate(dir: string): string {
  const bin = join(dir, "fake-gate.mjs");
  writeFileSync(
    bin,
    `import { appendFileSync, writeFileSync } from "node:fs";
const phase = process.argv[2];
appendFileSync(${JSON.stringify(join(dir, "order.log"))}, "gate:" + phase + ":" + process.env.GATE_WAIT_SECONDS + "\\n");
if (phase === "acquire" && process.env.GATE_ACQUIRE_DEADLINE_MS) {
  writeFileSync(${JSON.stringify(join(dir, "gate-deadline.json"))}, JSON.stringify({
    deadline: Number(process.env.GATE_ACQUIRE_DEADLINE_MS), now: Date.now(),
  }));
}
process.exit(phase === "acquire" ? Number(process.env.FAKE_GATE_ACQUIRE_EXIT ?? "0") : 0);
`,
  );
  return `${JSON.stringify(process.execPath)} ${JSON.stringify(bin)}`;
}

const orderOf = (dir: string) => readFileSync(join(dir, "order.log"), "utf8").trim().split("\n");

test("the exclusive segment runs only AFTER the gate acquires, and the gate always releases", async () => {
  const s = setup();
  const gateCmd = makeFakeGate(s.dir);
  const r = await runFlows(
    withFake(s, {
      flows: ["pass.yaml", "pass2.yaml", "writer1.yaml", "writer2.yaml"],
      exclusiveFlows: ["writer1.yaml", "writer2.yaml"],
      gateCmd,
      gateWaitSeconds: 42,
    }),
  );
  assert.equal(r.ok, true);
  assert.deepEqual(orderOf(s.dir), ["pass", "pass2", "gate:acquire:42", "writer1", "writer2", "gate:release:0"]);
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(
    journal.filter((e) => e.kind === "gate").map((e) => `${e.phase}:${e.ok}`),
    ["acquire:true", "release:true"],
    "both gate phases are evidence in the journal",
  );
});

test("a gate that cannot be acquired leaves the segment NOT-EXECUTED (a failure) — and still releases", async () => {
  const s = setup();
  const gateCmd = makeFakeGate(s.dir);
  const r = await runFlows(
    withFake(s, {
      flows: ["pass.yaml", "writer1.yaml", "writer2.yaml"],
      exclusiveFlows: ["writer1.yaml", "writer2.yaml"],
      gateCmd,
      gateWaitSeconds: 30,
      env: { ...process.env, FAKE_GATE_ACQUIRE_EXIT: "1" },
    }),
  );
  assert.equal(r.ok, false, "a segment that never ran is never green");
  assert.equal(r.passed, 1);
  assert.equal(r.notExecuted, 2);
  assert.deepEqual(orderOf(s.dir), ["pass", "gate:acquire:30", "gate:release:0"], "no writer ran unguarded");
  const junit = readFileSync(s.mergedJunitPath, "utf8");
  assert.match(junit, /not-executed: exclusive gate not acquired \(exit 1\) within 30s/);
});

test("an exclusive segment with NO gate command never runs unguarded", async () => {
  const s = setup();
  const r = await runFlows(withFake(s, { flows: ["pass.yaml", "writer1.yaml"], exclusiveFlows: ["writer1.yaml"] }));
  assert.equal(r.notExecuted, 1);
  assert.equal(existsSync(join(s.dir, "calls-writer1.count")), false, "the gated flow was never started");
  assert.match(readFileSync(s.mergedJunitPath, "utf8"), /no --gate-cmd: an exclusive segment never runs without its lease/);
});

test("the gate wait is bounded by what the run budget can still spare", async () => {
  const s = setup();
  const gateCmd = makeFakeGate(s.dir);
  await runFlows(
    withFake(s, {
      flows: ["pass.yaml", "writer1.yaml"],
      exclusiveFlows: ["writer1.yaml"],
      gateCmd,
      gateWaitSeconds: 3600,
      budgetSeconds: 25, // per-flow cap 5 s → at most ~20 s left to wait
    }),
  );
  const acquire = orderOf(s.dir).find((l) => l.startsWith("gate:acquire:"))!;
  const wait = Number(acquire.split(":")[2]);
  assert.ok(wait <= 20, `the gate may not wait past the budget the segment needs (waited ${wait}s)`);
});

test("the same-run gate deadline reserves the whole exclusive segment's planned budget", async () => {
  const s = setup();
  const gateCmd = makeFakeGate(s.dir);
  const result = await runFlows(withFake(s, {
    flows: ["pass.yaml", "writer1.yaml", "writer2.yaml"],
    exclusiveFlows: ["writer1.yaml", "writer2.yaml"],
    gateCmd,
    gateWaitSeconds: 10,
    budgetSeconds: 60,
    exclusiveSegmentBudgetSeconds: 35,
  }));
  const { deadline, now } = JSON.parse(readFileSync(join(s.dir, "gate-deadline.json"), "utf8"));
  const [start] = readFileSync(s.journalPath, "utf8").split("\n").map((line) => line && JSON.parse(line));
  assert.equal(result.ok, true);
  assert.equal(orderOf(s.dir)[1], "gate:acquire:10", "a longer deadline does not extend the planned wait for other runs");
  assert.ok(Math.abs(deadline - (Date.parse(start.at) + 25_000)) < 100);
  assert.ok(deadline > now, "the gate receives a future absolute deadline");
});

test("the runner does not start a gate once its segment's budget must be spent on flows", async () => {
  const s = setup();
  const result = await runFlows(withFake(s, {
    flows: ["pass.yaml", "writer1.yaml", "writer2.yaml"],
    exclusiveFlows: ["writer1.yaml", "writer2.yaml"],
    gateCmd: makeFakeGate(s.dir),
    gateWaitSeconds: 10,
    budgetSeconds: 30,
    exclusiveSegmentBudgetSeconds: 35,
  }));
  assert.equal(result.notExecuted, 2);
  assert.deepEqual(orderOf(s.dir), ["pass"]);
  assert.match(readFileSync(s.mergedJunitPath, "utf8"), /35s reserved for the segment/);
});

test("the main-phase budget bounds the lane's lease window — its overflow is NOT-EXECUTED, and the segment still gets its gate", async () => {
  const s = setup();
  const gateCmd = makeFakeGate(s.dir);
  // pass (cap 5 s) fits the 10 s main phase; pass2 (cap 60 s) does not — it
  // would run past the preflight leases' window. The total budget is ample,
  // so the exclusive segment is still attempted under its own gate.
  const r = await runFlows(
    withFake(s, {
      flows: ["pass.yaml", "pass2.yaml", "writer1.yaml"],
      exclusiveFlows: ["writer1.yaml"],
      gateCmd,
      gateWaitSeconds: 7,
      budgetSeconds: 1000,
      mainBudgetSeconds: 10,
      flowTimeoutOverrides: { pass2: 60 },
    }),
  );
  assert.equal(r.ok, false);
  assert.equal(r.passed, 2);
  assert.equal(r.notExecuted, 1);
  assert.equal(existsSync(join(s.dir, "calls-pass2.count")), false, "a main flow never starts past the main-phase budget");
  assert.deepEqual(orderOf(s.dir), ["pass", "gate:acquire:7", "writer1", "gate:release:0"]);
  assert.match(readFileSync(s.mergedJunitPath, "utf8"), /main-phase budget \(10s, the lane&apos;s lease window\) exhausted/);
});

test("without an exclusive segment the main-phase budget is simply the run guard", async () => {
  const s = setup();
  const r = await runFlows(
    withFake(s, {
      flows: ["pass.yaml", "pass2.yaml"],
      mainBudgetSeconds: 10,
      flowTimeoutOverrides: { pass2: 60 },
    }),
  );
  assert.equal(r.passed, 1);
  assert.equal(r.notExecuted, 1);
  assert.equal(existsSync(join(s.dir, "calls-pass2.count")), false);
});

test("the exclusive segment must be the trailing part of the flow list", () => {
  assert.throws(() => validateExclusiveFlows(["writer1.yaml", "pass.yaml"], ["writer1.yaml"]), /trailing segment/);
  assert.throws(() => validateExclusiveFlows(["pass.yaml", "writer1.yaml", "writer2.yaml"], ["writer2.yaml", "writer1.yaml"]), /same order/);
  assert.doesNotThrow(() => validateExclusiveFlows(["pass.yaml", "writer1.yaml"], ["writer1.yaml"]));
  assert.doesNotThrow(() => validateExclusiveFlows(["pass.yaml"], []));
});

test("Maestro never receives the fixture-control credentials the gate needs", async () => {
  assert.deepEqual(
    Object.keys(maestroEnv({ FIXTURE_AUTH_TOKEN: "t", E2E_STAGING_PARENT_PASSWORD: "p", MAESTRO_PARENT_EMAIL: "e", PATH: "/bin" })).sort(),
    ["MAESTRO_PARENT_EMAIL", "PATH"],
  );
  const s = setup();
  await runFlows(
    withFake(s, {
      flows: ["envprobe.yaml"],
      env: { ...process.env, FIXTURE_AUTH_TOKEN: "fixture-secret", E2E_STAGING_PARENT_PASSWORD: "pw", MAESTRO_PARENT_EMAIL: "parent@example.com" },
    }),
  );
  const seen = JSON.parse(readFileSync(join(s.dir, "envprobe.json"), "utf8"));
  assert.equal(seen.token, null, "FIXTURE_AUTH_TOKEN would be copied into Maestro's debug artifacts");
  assert.equal(seen.stagingPw, null);
  assert.equal(seen.parentEmail, "parent@example.com", "flow inputs still reach Maestro");
});

test("AG1-3 classifyAttempt: timed-out walk with step hierarchies is product-failure; no hierarchy or adb loss stays infrastructure", () => {
  const red = '<testsuite><testcase name="x"><failure message="Assertion is false"/></testcase></testsuite>';
  const contam = '<testsuite><testcase name="x"><failure message="normalize-auth-state failed"/></testcase></testsuite>';
  const green = '<testsuite><testcase name="x"/></testsuite>';
  assert.equal(classifyAttempt({ exitCode: 0, timedOut: false, junitText: green, logText: "", hasStepHierarchy: true }), "passed");
  assert.equal(classifyAttempt({ exitCode: 1, timedOut: false, junitText: red, logText: "", hasStepHierarchy: true }), "product-failure");
  assert.equal(classifyAttempt({ exitCode: 1, timedOut: false, junitText: contam, logText: "", hasStepHierarchy: true }), "state-contamination");
  // Stuck walk: timed out with no JUnit, but produced step hierarchies → reached the app and got stuck.
  assert.equal(
    classifyAttempt({ exitCode: null, timedOut: true, junitText: null, logText: "", hasStepHierarchy: true }),
    "product-failure",
  );
  // Genuine infrastructure: timed out with NO step hierarchies (app never reached).
  assert.equal(
    classifyAttempt({ exitCode: null, timedOut: true, junitText: null, logText: "", hasStepHierarchy: false }),
    "infrastructure",
  );
  // Genuine infrastructure: adb lost mid-run even after earlier hierarchies existed.
  assert.equal(
    classifyAttempt({ exitCode: null, timedOut: true, junitText: null, logText: "adb: no devices", hasStepHierarchy: true }),
    "infrastructure",
  );
});

test("AG1-3 stuck walk with step hierarchies fails FINAL on attempt 1 (no retry) with lastRoot, maestroLogTail, hierarchyDigest and adbCrashLog", async () => {
  const s = setup();
  const r = await runFlows(
    withFake(s, {
      flows: ["stuck-walk.yaml", "pass.yaml"],
      perFlowTimeoutSeconds: 2,
      maestroDebugRoot: s.debugRoot,
      env: { ...process.env, MAESTRO_TEST_DEBUG_ROOT: s.debugRoot },
      captureCrashLog: () => "FATAL EXCEPTION: main\njava.lang.IllegalStateException: synthetic crash",
    }),
  );

  assert.equal(r.ok, false);
  assert.equal(r.failed, 1);
  assert.equal(r.passed, 1, "subsequent flow still runs after a stuck walk fails final");
  assert.equal(readFileSync(join(s.dir, "calls-stuck-walk.count"), "utf8"), "1", "stuck walk must NEVER be retried");

  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const attempt = journal.find((e) => e.kind === "attempt" && e.flow === "stuck-walk.yaml");
  const final = journal.find((e) => e.kind === "flow-final" && e.flow === "stuck-walk.yaml");
  assert.equal(attempt.classification, "product-failure");
  assert.equal(attempt.lastRoot, "lesson-root-step");
  assert.equal(final.classification, "product-failure");
  assert.equal(final.attempts, 1);
  assert.equal(final.failureMessage, "product-failure: stuck at lesson-root-step");
  assert.equal(final.lastRoot, "lesson-root-step");
  assert.match(String(final.hierarchyDigest ?? ""), /lesson-root-step/);
  assert.match(String(final.debugDir ?? ""), /stuck-walk-1/);
  assert.match(String(final.maestroLogTail ?? ""), /waiting on lesson-root-step/);
  assert.doesNotMatch(String(final.maestroLogTail ?? ""), /Inputting text/, "PIN/input trace lines must never land in journal");
  assert.match(String(final.adbCrashLog ?? ""), /FATAL EXCEPTION: main/);

  const junit = readFileSync(s.mergedJunitPath, "utf8");
  assert.match(junit, /product-failure: stuck at lesson-root-step/);
});

test("AG1-3 failing attempt journal records THAT attempt's own maestro.log tail and crash log even when a later flow passes", async () => {
  const s = setup();
  let crashCall = 0;
  const r = await runFlows(
    withFake(s, {
      flows: ["no-verdict-fail.yaml", "pass.yaml"],
      perFlowTimeoutSeconds: 5,
      maestroDebugRoot: s.debugRoot,
      env: { ...process.env, MAESTRO_TEST_DEBUG_ROOT: s.debugRoot },
      captureCrashLog: () => `crash-snapshot-${++crashCall}`,
    }),
  );

  assert.equal(r.ok, false);
  assert.equal(r.failed, 1);
  assert.equal(r.passed, 1);
  assert.equal(readFileSync(join(s.dir, "calls-no-verdict-fail.count"), "utf8"), "2", "no-verdict infra still retries once");

  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const failAttempts = journal.filter((e) => e.kind === "attempt" && e.flow === "no-verdict-fail.yaml");
  assert.equal(failAttempts.length, 2);
  assert.match(String(failAttempts[0].debugDir ?? ""), /no-verdict-fail-1/);
  assert.match(String(failAttempts[0].maestroLogTail ?? ""), /driver exited without writing junit on attempt 1/);
  assert.doesNotMatch(String(failAttempts[0].maestroLogTail ?? ""), /Inputting text/);
  assert.equal(failAttempts[0].adbCrashLog, "crash-snapshot-1");

  assert.match(String(failAttempts[1].debugDir ?? ""), /no-verdict-fail-2/);
  assert.match(String(failAttempts[1].maestroLogTail ?? ""), /driver exited without writing junit on attempt 2/);
  assert.equal(failAttempts[1].adbCrashLog, "crash-snapshot-2");

  const final = journal.find((e) => e.kind === "flow-final" && e.flow === "no-verdict-fail.yaml");
  assert.match(String(final.maestroLogTail ?? ""), /driver exited without writing junit on attempt 2/);
  assert.equal(final.adbCrashLog, "crash-snapshot-2");
});


// ── M4 (D19, run 49390751469): the class's reason, and repeated failures ──

const driverDeathJunit = (during: string, n: number) =>
  `<testsuite tests="1" failures="1"><testcase name="t"><failure>maestro.android.DeviceServerDiedException: Device server died during '${during}' on emulator-5554 (12003${n}ms since last byte): StatusRuntimeException: DEADLINE_EXCEEDED: deadline exceeded after 119.99${n}s. [open=[[remote_addr=/127.0.0.1:3877${n}]]]\n\tat maestro.android.AndroidDeviceConnection.onGrpcDeath(AndroidDeviceConnection.kt:309)</failure></testcase></testsuite>`;

test("explainAttempt names the rule behind an infrastructure verdict", () => {
  const noJunit = explainAttempt({ exitCode: 1, timedOut: false, junitText: null, logText: "" });
  assert.equal(noJunit.classification, "infrastructure");
  assert.match(noJunit.reason, /no JUnit file was written/);

  const emptyJunit = explainAttempt({ exitCode: 1, timedOut: true, junitText: "<testsuite/>", logText: "" });
  assert.equal(emptyJunit.classification, "infrastructure");
  assert.match(emptyJunit.reason, /the JUnit file has no test case/);
  assert.match(emptyJunit.reason, /timed out/);

  const junitSignature = explainAttempt({ exitCode: 1, timedOut: false, junitText: driverDeathJunit("inputText", 7), logText: "" });
  assert.equal(junitSignature.classification, "infrastructure");
  assert.match(junitSignature.reason, /JUnit failure matched the infrastructure signature \/DeviceServerDiedException\/i/);

  const logSignature = explainAttempt({ exitCode: 1, timedOut: false, junitText: null, logText: "adb: no devices" });
  assert.equal(logSignature.classification, "infrastructure");
  assert.match(logSignature.reason, /no JUnit file was written and the attempt log matched the infrastructure signature \/adb: no devices\/i/);

  const greenButDead = explainAttempt({ exitCode: 143, timedOut: true, junitText: '<testsuite><testcase name="t"/></testsuite>', logText: "" });
  assert.equal(greenButDead.classification, "infrastructure");
  assert.match(greenButDead.reason, /no failure but Maestro exited 143/);

  const product = explainAttempt({ exitCode: 1, timedOut: false, junitText: '<testsuite><testcase name="t"><failure message="Assertion is false"/></testcase></testsuite>', logText: "" });
  assert.equal(product.classification, "product-failure");
  assert.match(product.reason, /no infrastructure signature matched/);
});

test("explainAttempt and classifyAttempt always agree", () => {
  const cases = [
    { exitCode: 0, timedOut: false, junitText: '<testsuite><testcase name="t"/></testsuite>', logText: "" },
    { exitCode: 1, timedOut: false, junitText: null, logText: "" },
    { exitCode: 1, timedOut: false, junitText: driverDeathJunit("inputText", 1), logText: "" },
    { exitCode: null, timedOut: true, junitText: null, logText: "", hasStepHierarchy: true },
  ];
  for (const c of cases) assert.equal(explainAttempt(c).classification, classifyAttempt(c));
});

test("firstFailureLine is the failure's first line, without the stack", () => {
  assert.match(firstFailureLine(driverDeathJunit("inputText", 7)) ?? "", /^maestro\.android\.DeviceServerDiedException: Device server died during 'inputText'/);
  assert.doesNotMatch(firstFailureLine(driverDeathJunit("inputText", 7)) ?? "", /onGrpcDeath/);
  assert.equal(firstFailureLine('<testsuite><testcase name="t"><failure message="&quot;Calm Space&quot; is visible"/></testcase></testsuite>'), '"Calm Space" is visible');
  assert.equal(firstFailureLine(null), null);
  assert.equal(firstFailureLine('<testsuite><testcase name="t"/></testsuite>'), null);
});

test("describeCommand names the command and its selector, never typed text", () => {
  assert.equal(describeCommand({ tapOnElement: { selector: { idRegex: "auth-email-input" } } }), "tapOnElement id=auth-email-input");
  assert.equal(describeCommand({ inputTextCommand: { text: "parent@example.test" } }), "inputText");
  assert.equal(describeCommand({ assertConditionCommand: { condition: { visible: { textRegex: "Sign in" } } } }), "assertCondition text=Sign in");
  assert.equal(describeCommand(null), "unknown command");
});

test("readFailingStep finds the command an attempt stopped at", () => {
  const dir = mkdtempSync(join(tmpdir(), "step-"));
  mkdirSync(join(dir, "flow"));
  writeFileSync(
    join(dir, "flow", "commands.json"),
    JSON.stringify([
      { command: { tapOnElement: { selector: { idRegex: "auth-email-input" } } }, metadata: { status: "COMPLETED", sequenceNumber: 36 } },
      { command: { inputTextCommand: { text: "parent@example.test" } }, metadata: { status: "RUNNING", sequenceNumber: 37 } },
    ]),
  );
  const step = readFailingStep(dir);
  assert.equal(step, "inputText (command 37), running");
  assert.doesNotMatch(step ?? "", /example\.test/);
  assert.equal(readFailingStep(join(dir, "missing")), null);
  assert.equal(readFailingStep(null), null);
});

test("a FAILED command wins over a later RUNNING one; an unreadable file is skipped", () => {
  const dir = mkdtempSync(join(tmpdir(), "step-"));
  writeFileSync(
    join(dir, "commands-a.json"),
    JSON.stringify([
      { command: { assertConditionCommand: { condition: { visible: { idRegex: "source-view" } } } }, metadata: { status: "FAILED", sequenceNumber: 9 } },
      { command: { runFlowCommand: {} }, metadata: { status: "RUNNING", sequenceNumber: 3 } },
    ]),
  );
  assert.equal(readFailingStep(dir), "assertCondition id=source-view (command 9), failed");
  const broken = mkdtempSync(join(tmpdir(), "step-"));
  writeFileSync(join(broken, "commands.json"), "{ truncated");
  assert.equal(readFailingStep(broken), null);
});

test("the same failure with different numbers has one fingerprint; a different step or text does not", () => {
  const first = { failureText: firstFailureLine(driverDeathJunit("inputText", 1)), failingStep: "inputText (command 37), running" };
  const second = { failureText: firstFailureLine(driverDeathJunit("inputText", 2)), failingStep: "inputText (command 37), running" };
  assert.notEqual(first.failureText, second.failureText); // port and durations differ
  assert.equal(failureFingerprint(first), failureFingerprint(second));
  assert.equal(isRepeatedFailure(first, second), true);
  assert.equal(isRepeatedFailure(first, { ...second, failingStep: "tapOnElement id=auth-password-input (command 37), running" }), false);
  assert.equal(isRepeatedFailure(first, { ...second, failureText: firstFailureLine(driverDeathJunit("tap", 2)) }), false);
  // No failure text on either side: not known to be the same failure.
  assert.equal(isRepeatedFailure({ failureText: null, failingStep: null }, { failureText: null, failingStep: null }), false);
  assert.equal(isRepeatedFailure(first, { failureText: null, failingStep: first.failingStep }), false);
});

test("two attempts that stop at the same step with the same message are a repeated failure, not infrastructure", async () => {
  const s = setup();
  const lines: string[] = [];
  const r = await runFlows(
    withFake(s, { flows: ["driver-dead.yaml", "pass.yaml"], env: { ...process.env, MAESTRO_TEST_DEBUG_ROOT: s.debugRoot }, maestroDebugRoot: s.debugRoot, log: (l: string) => lines.push(l) }),
  );
  assert.equal(r.ok, false);
  assert.equal(readFileSync(join(s.dir, "calls-driver-dead.count"), "utf8"), "2"); // still exactly one retry
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const attempts = journal.filter((e) => e.kind === "attempt" && e.flow === "driver-dead.yaml");
  assert.equal(attempts.length, 2);
  for (const a of attempts) {
    assert.equal(a.classification, "infrastructure"); // an attempt's own class does not change
    assert.match(a.classificationReason, /JUnit failure matched the infrastructure signature/);
    assert.match(a.failureText, /Device server died during 'inputText'/);
    assert.equal(a.failingStep, "inputText (command 37), running");
    assert.ok(a.debugDir);
  }
  assert.notEqual(attempts[0].debugDir, attempts[1].debugDir); // each attempt keeps its own folder
  const final = journal.find((e) => e.kind === "flow-final" && e.flow === "driver-dead.yaml");
  assert.equal(final.status, "failed");
  assert.equal(final.classification, "repeated-failure");
  assert.match(final.failureMessage, /^repeated failure: both attempts failed at inputText \(command 37\), running: maestro\.android\.DeviceServerDiedException/);
  assert.ok(lines.some((l) => /::warning title=Infrastructure-class failure on driver-dead\.yaml::the JUnit failure matched the infrastructure signature .*failed at inputText .*ONE diagnostic retry/.test(l)));
  assert.ok(lines.some((l) => /::error title=Repeated failure on driver-dead\.yaml::repeated failure: both attempts failed at inputText/.test(l)));
  assert.ok(!lines.some((l) => /example\.test/.test(l))); // typed text never reaches the log
  const junit = readFileSync(s.mergedJunitPath, "utf8");
  assert.match(junit, /repeated failure: both attempts failed/);
  // The flow after it still ran and passed.
  assert.equal(journal.find((e) => e.kind === "flow-final" && e.flow === "pass.yaml").status, "passed");
});

test("two infrastructure failures at different steps stay infrastructure, with the last failure's text", async () => {
  const s = setup();
  const r = await runFlows(withFake(s, { flows: ["driver-varies.yaml"], env: { ...process.env, MAESTRO_TEST_DEBUG_ROOT: s.debugRoot }, maestroDebugRoot: s.debugRoot }));
  assert.equal(r.ok, false);
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const final = journal.find((e) => e.kind === "flow-final");
  assert.equal(final.classification, "infrastructure");
  assert.match(final.failureMessage, /^infrastructure failure persisted across 2 attempts \(exit 1\); attempt 2 failed at tapOnElement id=auth-password-input/);
});

test("an infrastructure failure that passes on its retry is still a pass, and its first attempt is journaled with its reason", async () => {
  const s = setup();
  const r = await runFlows(withFake(s, { flows: ["driver-flaky.yaml"], env: { ...process.env, MAESTRO_TEST_DEBUG_ROOT: s.debugRoot }, maestroDebugRoot: s.debugRoot }));
  assert.equal(r.ok, true);
  const journal = readFileSync(s.journalPath, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const first = journal.find((e) => e.kind === "attempt" && e.attempt === 1);
  assert.equal(first.classification, "infrastructure");
  assert.match(first.failureText, /Device server died/);
  assert.equal(journal.find((e) => e.kind === "flow-final").status, "passed");
});
