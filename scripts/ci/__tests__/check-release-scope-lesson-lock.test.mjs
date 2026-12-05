import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkLessonLockScope } from "../check-release-scope.mjs";

const SWITCH = "AIVO_LESSON_LOCK_ANDROID";

function moduleDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lesson-lock-"));
  for (const name of files) fs.writeFileSync(path.join(dir, name), "{}");
  return dir;
}

const goodEas = {
  build: {
    preview: { env: {} },
    production: { env: {} },
    "production-focus-future": { env: { [SWITCH]: "1" } },
  },
};

test("D8: the committed state passes", () => {
  assert.deepEqual(checkLessonLockScope({ moduleDir: moduleDir(["expo-module.config.pad.json"]), eas: goodEas, switchName: SWITCH }), []);
});

test("D8: an active module config is a P0, a missing Pad config a P1", () => {
  const rules = checkLessonLockScope({ moduleDir: moduleDir(["expo-module.config.json"]), eas: goodEas, switchName: SWITCH })
    .map((f) => `${f.severity}:${f.rule}`);
  assert.deepEqual(rules, ["P0:lesson-lock-autolinked", "P1:lesson-lock-pad-config-missing"]);
});

test("D8: a store profile that sets the switch is a P0; a future profile without it is a P1", () => {
  const eas = {
    build: {
      preview: { env: {} },
      production: { env: { [SWITCH]: "0" } },
      "production-focus-future": { env: {} },
    },
  };
  const rules = checkLessonLockScope({ moduleDir: moduleDir(["expo-module.config.pad.json"]), eas, switchName: SWITCH })
    .map((f) => `${f.severity}:${f.rule}`);
  assert.deepEqual(rules, ["P0:store-profile-lesson-lock", "P1:future-profile-lesson-lock"]);
});

test("D8: the repository's eas.json and module directory pass", () => {
  const root = new URL("../../../apps/mobile/", import.meta.url);
  const eas = JSON.parse(fs.readFileSync(new URL("eas.json", root), "utf8"));
  assert.deepEqual(checkLessonLockScope({ moduleDir: new URL("modules/lesson-lock", root).pathname, eas, switchName: SWITCH }), []);
});
