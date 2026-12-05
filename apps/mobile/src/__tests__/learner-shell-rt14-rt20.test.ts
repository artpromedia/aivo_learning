import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../../App.tsx", import.meta.url), "utf8");
const learnerApp = app.slice(app.indexOf("function LearnerApp("), app.indexOf("function RoleSwitcher("));

test("RT-14: LearnerApp renders LearnerSetup for the settings destination, never the adult Settings", () => {
  assert.match(learnerApp, /case "settings": body = <LearnerSetup tablet=\{tablet\} \/>/);
  assert.doesNotMatch(learnerApp, /<Settings\b/);
});

test("RT-20: push registration is skipped for learner sessions", () => {
  assert.match(app, /authRole && authRole !== "learner"\) void registerForPush\(\)/);
});

test("RT-34: the signed-in root pads the side insets too", () => {
  assert.match(app, /edges=\{\["top", "left", "right"\]\} testID="auth-signed-in-root"/);
});
