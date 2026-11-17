import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stageParityFindings, stageAdaptiveFindings } from "../learner-stage-guardrails.mjs";

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
for (const guard of [stageParityFindings, stageAdaptiveFindings]) {
  test(`${guard.name} accepts installed wiring and fails closed for missing sources`, () => {
    assert.deepEqual(guard(), []);
    assert.ok(guard(() => { throw new Error("missing"); }).length > 0);
    assert.ok(guard(() => "").length > 0);
  });
}
for (const [guard, file, needle] of [
  [stageParityFindings, "apps/mobile/src/routeParity.ts", '"resume"'],
  [stageParityFindings, "packages/lesson-shell/src/learner-stage-projection.ts", 'inputKinds.includes("manipulation")'],
  [stageParityFindings, "packages/stage-runtime/src/learner/capability-matrix.ts", 'READ_ALOUD_CAPTURE_STATUS: EvidenceStatus = "not-enabled"'],
  [stageAdaptiveFindings, "apps/web/src/lib/lesson-shell/useLearnerStageSession.ts", 'type: "PATCH_RECEIVED"'],
  [stageAdaptiveFindings, "services/learning-svc/src/routes/lesson-shell.ts", "learnerStagePatch"],
]) {
  test(`removing ${needle} is a blocking finding`, () => {
    const findings = guard((name) => name === file ? read(name).replaceAll(needle, "REMOVED") : read(name));
    assert.ok(findings.some((finding) => finding.file === file && finding.severity === "P1"));
  });
}
