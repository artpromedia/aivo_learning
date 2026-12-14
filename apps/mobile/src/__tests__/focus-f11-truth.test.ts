import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const MOBILE_ROOT = path.resolve(import.meta.dirname, "..", "..");

test("F11: e2e-plan.mjs, e2e-journey-groups.mjs, and parent-focus-center.yaml do not falsely claim Focus flows run against production-focus-future", () => {
  const planSrc = fs.readFileSync(path.join(MOBILE_ROOT, "scripts/e2e-plan.mjs"), "utf8");
  const groupsSrc = fs.readFileSync(path.join(MOBILE_ROOT, "scripts/e2e-journey-groups.mjs"), "utf8");
  const flowSrc = fs.readFileSync(path.join(MOBILE_ROOT, ".maestro/flows/parent-focus-center.yaml"), "utf8");
  assert.equal(
    /run against the[\s\S]{0,40}production-focus-future/.test(planSrc),
    false,
    "e2e-plan.mjs must not claim Focus flows already run against production-focus-future",
  );
  assert.equal(
    /runs on the[\s\S]{0,40}production-focus-future/.test(groupsSrc),
    false,
    "e2e-journey-groups.mjs must not claim Focus flows already run on production-focus-future",
  );
  assert.equal(
    /runs against the[\s\S]{0,40}production-focus-future/.test(flowSrc),
    false,
    "parent-focus-center.yaml must not claim it already runs against production-focus-future",
  );
});

test("F11: no committed Gradle cache directory exists under modules/lesson-lock/android/.gradle", () => {
  const gradleDir = path.join(MOBILE_ROOT, "modules/lesson-lock/android/.gradle");
  assert.equal(
    fs.existsSync(gradleDir),
    false,
    "apps/mobile/modules/lesson-lock/android/.gradle must be removed from the tree",
  );
});
