import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { WEB_TO_MOBILE_ROUTE_PARITY, isRegisteredMobileScreen } from "../routeParity.ts";

const app = readFileSync(join(import.meta.dirname, "../../App.tsx"), "utf8");
const learnerApp = app.slice(app.indexOf("function LearnerApp"), app.indexOf("function RoleSwitcher"));
const adultApp = app.slice(app.indexOf("function AdultApp"), app.indexOf("const header ="));

test("learner baseline is mounted in the learner navigator, not the adult one", () => {
  assert.equal(WEB_TO_MOBILE_ROUTE_PARITY.learner.baseline.mobileScreen, "baseline");
  assert.match(learnerApp, /case "baseline": body = <LearnerBaseline tablet=\{tablet\} \/>/);
  assert.doesNotMatch(adultApp, /<LearnerBaseline/);
  assert.doesNotMatch(adultApp, /role === "learner"/);
});

test("adult learning screens are owned by their role in AdultApp, not LearnerApp", () => {
  const owners: Record<string, "parent" | "teacher"> = {
    "parent-lx-portfolio": "parent",
    "parent-support-requests": "parent",
    "parent-co-learning": "parent",
    "parent-co-learning-session": "parent",
    "teacher-teach": "teacher",
    "teacher-teach-live": "teacher",
    "teacher-teach-review": "teacher",
  };
  for (const [screen, role] of Object.entries(owners)) {
    assert.ok(Object.values(WEB_TO_MOBILE_ROUTE_PARITY[role]).some((r) => r.mobileScreen === screen), `${screen} must be in the ${role} parity table`);
    assert.doesNotMatch(learnerApp, new RegExp(`"${screen}"`), `${screen} must not render in LearnerApp`);
    assert.match(adultApp, new RegExp(`role === "${role}" && screen === "${screen}"`), `${screen} must be gated to ${role}`);
  }
});

test("adult fallback does not silently swallow another role's registered screen", () => {
  assert.equal(isRegisteredMobileScreen("teacher-teach"), true);
  assert.equal(isRegisteredMobileScreen("not-a-screen"), false);
  const fallback = adultApp.indexOf("isRegisteredMobileScreen(screen)");
  assert.ok(fallback > 0 && fallback < adultApp.indexOf('role === "caregiver" ? <CaregiverHome'), "recovery must precede the home fallback");
});
