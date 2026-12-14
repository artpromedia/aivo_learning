import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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

test("F11: no tracked Gradle cache files exist under modules/lesson-lock/android/.gradle and the folder is git-ignored (Finding 58)", () => {
  const tracked = execFileSync(
    "git",
    ["ls-files", "--", "modules/lesson-lock/android/.gradle"],
    { cwd: MOBILE_ROOT, encoding: "utf8" },
  ).trim();
  assert.equal(
    tracked,
    "",
    `apps/mobile/modules/lesson-lock/android/.gradle must not contain git-tracked files (found: ${tracked})`,
  );

  // Verify the ignore rule covers the Gradle cache directory without touching
  // or asserting on the working tree (a local or CI Gradle run may create it).
  const ignored = execFileSync(
    "git",
    ["check-ignore", "modules/lesson-lock/android/.gradle/cache.properties"],
    { cwd: MOBILE_ROOT, encoding: "utf8" },
  ).trim();
  assert.ok(
    ignored.endsWith("modules/lesson-lock/android/.gradle/cache.properties"),
    "modules/lesson-lock/android/.gradle/ must be ignored by git",
  );
});
