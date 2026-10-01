import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error — plain .mts module, resolved at runtime by the node runner
import { selectedAliases } from "../../scripts/e2e-fixture-aliases.mts";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { manifest } from "../../scripts/maestro-fixture-manifest.mjs";

test("selectedAliases converges the teacher classroom when a requested platform includes its flow", () => {
  const flowSet = manifest({ suite: "full", platform: "android" }).flows;
  assert.ok(Object.keys(flowSet).some((name) => name.replace(/\.yaml$/, "") === "classroom-sync"));

  const aliases = selectedAliases({ suite: "full", platforms: ["android"] });
  assert.ok(aliases.includes("classroom.teacher_primary"));
  assert.ok(aliases.includes("learner.alpha"));
  assert.ok(aliases.includes("teacher.primary"));
});

test("selectedAliases does not converge the classroom when no requested flow uses it", () => {
  const aliases = selectedAliases({ suite: "auth", platforms: ["ios"] });
  assert.equal(aliases.includes("classroom.teacher_primary"), false);
});
