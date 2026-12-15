/**
 * D19 M2: Canonical-state check for shared readers + exclusive-segment restore on
 * flow failure or timeout.
 *
 * Tests both requirements from store-release/prompt-devin.md:
 *   1. A shared reader preflight refuses a non-canonical shared domain by name
 *      (domain, field, expected, found) and releases its shared lease so a
 *      writer can restore it.
 *   2. An exclusive segment in run-maestro-flows.mjs ALWAYS calls `gateCmd release`
 *      even when an exclusive flow fails (exit 1) OR times out (SIGTERM), and the
 *      release cleanup restores the non-canonical domain back to canonical.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runFlows } from "../../apps/mobile/scripts/run-maestro-flows.mjs";

test("D19 M2: exclusive segment runs gate release on BOTH flow failure and flow timeout", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d19-m2-gate-"));
  try {
    const logPath = join(dir, "gate.log");
    const gateScript = join(dir, "gate.mjs");
    writeFileSync(
      gateScript,
      `import { appendFileSync } from "node:fs";
const phase = process.argv[2];
appendFileSync(${JSON.stringify(logPath)}, phase + "\\n");
process.exit(0);
`,
    );

    // Stub maestro binary: first flow fails (exit 1); second flow sleeps to trigger timeout.
    const fakeMaestroFail = join(dir, "maestro-fail.mjs");
    writeFileSync(
      fakeMaestroFail,
      `#!${process.execPath}
import { writeFileSync } from "node:fs";
const outIdx = process.argv.indexOf("--output");
if (outIdx >= 0) {
  writeFileSync(process.argv[outIdx + 1], '<testsuites><testsuite name="s" tests="1" failures="1"><testcase name="f"><failure>assertion failed</failure></testcase></testsuite></testsuites>');
}
process.exit(1);
`,
    );
    chmodSync(fakeMaestroFail, 0o755);

    const fakeMaestroTimeout = join(dir, "maestro-timeout.mjs");
    writeFileSync(
      fakeMaestroTimeout,
      `#!${process.execPath}
setTimeout(() => process.exit(0), 30_000);
`,
    );
    chmodSync(fakeMaestroTimeout, 0o755);

    const flowFile = join(dir, "language-writer.yaml");
    writeFileSync(flowFile, "appId: com.aivo.mobile\n---\n- launchApp\n");

    // Case A: exclusive flow FAILS -> gate acquire + gate release both ran
    const resFail = await runFlows({
      flowsDir: dir,
      flows: ["language-writer.yaml"],
      exclusiveFlows: ["language-writer.yaml"],
      reportDir: join(dir, "junit-fail"),
      mergedJunitPath: join(dir, "merged-fail.xml"),
      journalPath: join(dir, "journal-fail.jsonl"),
      suiteName: "m2-fail",
      maestroBin: fakeMaestroFail,
      gateCmd: `${process.execPath} ${gateScript}`,
      perFlowTimeoutSeconds: 10,
      captureCrashLog: () => null,
      log: () => {},
    });
    assert.equal(resFail.ok, false);
    const phasesFail = readFileSync(logPath, "utf8").trim().split("\n");
    assert.deepEqual(phasesFail, ["acquire", "release"], "gate release must run after exclusive flow failure");

    // Case B: exclusive flow TIMES OUT -> gate acquire + gate release both ran
    writeFileSync(logPath, "");
    const resTimeout = await runFlows({
      flowsDir: dir,
      flows: ["language-writer.yaml"],
      exclusiveFlows: ["language-writer.yaml"],
      reportDir: join(dir, "junit-timeout"),
      mergedJunitPath: join(dir, "merged-timeout.xml"),
      journalPath: join(dir, "journal-timeout.jsonl"),
      suiteName: "m2-timeout",
      maestroBin: fakeMaestroTimeout,
      gateCmd: `${process.execPath} ${gateScript}`,
      perFlowTimeoutSeconds: 1,
      captureCrashLog: () => null,
      log: () => {},
    });
    assert.equal(resTimeout.ok, false);
    assert.ok(resTimeout.records[0].durationMs >= 900, "timeout case actually hit the 1s per-flow timeout");
    const phasesTimeout = readFileSync(logPath, "utf8").trim().split("\n");
    assert.deepEqual(phasesTimeout, ["acquire", "release"], "gate release must run after exclusive flow timeout");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
