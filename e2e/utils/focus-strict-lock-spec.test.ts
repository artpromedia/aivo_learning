import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const REPO_ROOT = fs.existsSync(path.join(process.cwd(), "e2e/tests/ui/focus-strict-lock.ui.spec.ts"))
  ? process.cwd()
  : path.resolve(process.cwd(), "..");
const UI_SPEC_PATH = path.join(REPO_ROOT, "e2e/tests/ui/focus-strict-lock.ui.spec.ts");
const STAGING_SPEC_PATH = path.join(REPO_ROOT, "e2e/tests/staging/focus-browser-strict-lock.spec.ts");

describe("focus-strict-lock.ui.spec.ts invariants (F3, F8)", () => {
  const src = fs.readFileSync(UI_SPEC_PATH, "utf8");

  it("F3: never uses waitForResponse(isFocusStartResponse) before goto/reload; bounds with firstResponse().within(60_000) after lesson-exit", () => {
    assert.equal(
      src.includes("waitForResponse(isFocusStartResponse"),
      false,
      "openFreshLesson and journey 6 must not start a 60s waitForResponse clock before goto/reload",
    );

    const openFreshMatch = src.match(/async function openFreshLesson[\s\S]*?^}/m);
    assert.ok(openFreshMatch, "openFreshLesson helper must exist");
    const openFreshBody = openFreshMatch[0];
    const armIdx = openFreshBody.indexOf("firstResponse(learnerPage, isFocusStartResponse)");
    const exitVisibleIdx = openFreshBody.indexOf('getByTestId("lesson-exit")).toBeVisible');
    const withinMatch = openFreshBody.match(/\.within\(\s*60_000/);
    const withinIdx = withinMatch?.index ?? -1;
    assert.ok(armIdx > 0, "openFreshLesson must arm firstResponse(learnerPage, isFocusStartResponse)");
    assert.ok(exitVisibleIdx > armIdx, "openFreshLesson must wait for lesson-exit visibility after arming");
    assert.ok(withinIdx > exitVisibleIdx, "openFreshLesson must start the 60s within() clock after lesson-exit is visible");

    const j6Match = src.match(/test\("6\. reload in strict mode[\s\S]*?^\s{2}\}\);/m);
    assert.ok(j6Match, "journey 6 must exist");
    const j6Body = j6Match[0];
    const j6Arm = j6Body.indexOf("firstResponse(learnerPage, isFocusStartResponse)");
    const j6Exit = j6Body.indexOf('getByTestId("lesson-exit")).toBeVisible');
    const j6Within = j6Body.match(/\.within\(\s*60_000/)?.index ?? -1;
    assert.ok(j6Arm > 0, "journey 6 must arm firstResponse(learnerPage, isFocusStartResponse) before reload");
    assert.ok(j6Exit > j6Arm, "journey 6 must wait for lesson-exit visibility after reload");
    assert.ok(j6Within > j6Exit, "journey 6 must start the 60s within() clock after lesson-exit is visible");
  });

  it("F3: warms up the lesson-shell prepare route before journeys begin and adds no retry", () => {
    assert.ok(
      src.includes('"/api/lesson-shell/prepare"'),
      "beforeAll warm-up must include /api/lesson-shell/prepare",
    );
    assert.equal(
      /test\.describe\.configure\([^)]*retries/.test(src),
      false,
      "focus-strict-lock.ui.spec.ts must not configure retries",
    );
  });

  it("F8: includes the 8th journey closing the learner tab and asserting Left the lesson + one focus_learner_left notice", () => {
    const j8Match = src.match(/test\("8\.[\s\S]*?^\s{2}\}\);/m);
    assert.ok(j8Match, "8th journey closing the learner tab must exist");
    const j8Body = j8Match[0];
    assert.ok(j8Body.includes("learnerPage.close("), "journey 8 must close the learner tab");
    assert.ok(j8Body.includes("Left the lesson"), "journey 8 must assert the parent row shows Left the lesson");
    assert.ok(j8Body.includes("focus_learner_left"), "journey 8 must assert one focus_learner_left notice is queued");
  });

  it("F12 / Finding 56(e): pins journey 9 switch presses (including Get my adult and Calm corner) and truthful header", () => {
    const j9Match = src.match(/test\("9\.[\s\S]*?^\s{2}\}\);/m);
    assert.ok(j9Match, "9th journey for switch-only GuardInterceptCard operation must exist");
    const j9Body = j9Match[0];
    for (const target of [
      "focus-guard-ask-unlock",
      "emergency-assist-button",
      "focus-guard-keep-going",
      "focus-calm-corner",
      "focus-guard-ask-adult",
      "focus-guard-save-exit",
    ]) {
      assert.ok(
        j9Body.includes(`scanToAndActivate(`) && j9Body.includes(`"${target}"`),
        `journey 9 must scan-and-activate ${target}`,
      );
    }
    assert.ok(
      j9Body.includes("/api/bff/family/api/family/notify"),
      "journey 9 must verify the Get my adult notify POST",
    );
    assert.ok(
      /\\\/learner\\\/calm|\/learner\/calm/.test(j9Body),
      "journey 9 must verify Calm corner navigation",
    );
    const header = src.slice(0, src.indexOf("const LEARNER_ID"));
    assert.equal(
      header.includes("zero route mocks)"),
      false,
      "header must not claim zero route mocks across all journeys while journey 9 stubs accessibility-preferences",
    );
  });
});

describe("focus-browser-strict-lock.spec.ts invariants (Finding 55)", () => {
  const src = fs.readFileSync(STAGING_SPEC_PATH, "utf8");

  it("always starts fresh when a saved lesson is offered and never clicks Keep going on retry", () => {
    const openFreshMatch = src.match(/async function openFreshLesson[\s\S]*?^}/m);
    assert.ok(openFreshMatch, "openFreshLesson helper must exist");
    const openFreshBody = openFreshMatch[0];
    assert.ok(
      openFreshBody.includes('getByTestId("lesson-resume-start-fresh").click()'),
      "openFreshLesson must always press lesson-resume-start-fresh when a saved lesson is offered",
    );
    assert.equal(
      openFreshBody.includes("lesson-resume-keep-going"),
      false,
      "openFreshLesson must never press Keep going on an unverified saved lesson (Finding 55)",
    );
    assert.equal(
      src.includes("resumeChoiceTestId") || src.includes("allowResumeOnRetry"),
      false,
      "staging spec must not select Keep going via retry helpers (Finding 55)",
    );
    assert.equal(
      src.includes("testInfo.retry"),
      false,
      "staging beforeAll must not alter lesson-open behaviour on retry",
    );
    assert.ok(
      src.includes("formatLessonPrerequisiteError"),
      "staging spec must preserve the lesson prerequisite error prefix",
    );
  });
});
