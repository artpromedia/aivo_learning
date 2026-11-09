import assert from "node:assert/strict";
import test from "node:test";
import { parseWorkspaceTheme, planThemeSync } from "../workspaceTheme.ts";

test("workspace theme parsing defaults unknown values to warm", () => {
  assert.equal(parseWorkspaceTheme("classic"), "classic");
  assert.equal(parseWorkspaceTheme("warm"), "warm");
  assert.equal(parseWorkspaceTheme("other"), "warm");
  assert.equal(parseWorkspaceTheme(null), "warm");
});

test("theme sync stores only changes and marks them for the next launch", () => {
  assert.deepEqual(planThemeSync("warm", "warm"), { store: null, needsRelaunch: false });
  assert.deepEqual(planThemeSync("classic", "classic"), { store: null, needsRelaunch: false });
  assert.deepEqual(planThemeSync("warm", "classic"), { store: "classic", needsRelaunch: true });
  assert.deepEqual(planThemeSync("classic", "warm"), { store: "warm", needsRelaunch: true });
  assert.deepEqual(planThemeSync(null, "classic"), { store: "classic", needsRelaunch: true });
});
