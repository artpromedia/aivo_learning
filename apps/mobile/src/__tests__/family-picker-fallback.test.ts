import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("RT-02: an unpaired device's cold start lets Login load the remembered family instead of passing null", () => {
  const app = read("../../App.tsx");
  assert.match(app, /hasSignedIn\.current \? undefined : family \?\? undefined/);
  const login = read("../screens/Login.tsx");
  assert.match(login, /if \(initialFamily !== undefined\) return;/);
  assert.match(login, /pairedDeviceFamily\(\) : loadDeviceFamily\(\)/);
});

test("RT-02: family memory refreshes on learner create, PIN save, roster read and session restore", () => {
  assert.match(read("../screens/Onboarding.tsx"), /res\.status === "success" && role === "parent"\) void rememberDeviceFamily\(userId\)/);
  assert.match(read("../screens/GuardianPinReset.tsx"), /void rememberDeviceFamily\(parentId\)/);
  assert.match(read("../screens/ParentHome.tsx"), /storeDeviceFamily\(parentId, r\.data\)/);
  assert.match(read("../AppContext.tsx"), /if \(u\.role === "parent"\) void rememberDeviceFamily\(u\.userId\)/);
});
