import { test } from "vitest";
import assert from "node:assert/strict";
import { launchHref, launchScreens, resolveLaunchScreen, type LaunchArea, type LaunchScreen } from "./launch-routes";

test("each customer web screen round-trips only under its own role route", () => {
  const ids = Object.keys(launchScreens) as LaunchScreen[];
  assert.equal(ids.length, 15);
  for (const id of ids) {
    const slug = launchHref(id).split("/").pop()!;
    for (const area of ["district", "school", "teacher"] as LaunchArea[]) {
      assert.equal(resolveLaunchScreen(area, slug), launchScreens[id].area === area ? id : null);
    }
  }
});

test("navigation preserves only the scope needed at its destination", () => {
  const scope = {school: "school A", classId: "class-17", learnerId: "learner-3"};
  assert.equal(launchHref("SA4", scope), "/admin/school/launch/sa4?school=school+A");
  assert.equal(launchHref("T2", scope), "/teacher/launch/t2?classId=class-17");
  assert.equal(launchHref("T3", scope), "/teacher/launch/t3?classId=class-17&learnerId=learner-3");
  assert.equal(launchHref("DA6", scope), "/admin/district/launch/da6");
});

test("district navigation always stays on the web for all eight screens", () => {
  for (const n of [1,2,3,4,5,6,7,8]) {
    const id = ("DA"+n) as LaunchScreen;
    assert.equal(launchHref(id), "/admin/district/launch/da"+n);
  }
  assert.equal(resolveLaunchScreen("district", "all"), null);
  assert.equal(resolveLaunchScreen("school", "da6"), null);
});
