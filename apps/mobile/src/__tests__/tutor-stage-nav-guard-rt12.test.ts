import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../screens/TutorStage.tsx", import.meta.url), "utf8");

test("RT-12: TutorStage registers its leave guard only while a non-welcome step is active", () => {
  assert.match(src, /const guardStep = stepActive && session\.step\?\.kind !== "welcome";/);
  assert.match(src, /if \(!guardStep \|\| !registerNavGuard\) return;/);
  assert.match(src, /registerNavGuard\("tutor-stage", \(\) => "lesson-in-progress", \(\) => exitAndSaveRef\.current\(\)\)/);
});

test("RT-12: the lesson's own exits release the guard before navigating", () => {
  const exit = src.slice(src.indexOf("const exitAndSave = React.useCallback"), src.indexOf("const exitAndSaveRef"));
  assert.ok(exit.indexOf("leaveGuardRelease.current?.()") < exit.indexOf('setScreen("home")'));
  const done = src.slice(src.indexOf("const goToComplete = () => {"));
  assert.ok(done.indexOf("leaveGuardRelease.current?.()") < done.indexOf('navigate("complete"'));
});
