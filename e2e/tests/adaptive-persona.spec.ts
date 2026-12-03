/** Phase 1 acceptance through product UI. Preauthenticated states represent
 * previous UI sign-ins of synthetic actors. S1, S10
 * and S11 exercise the actual sign-in/registration process from a fresh browser.
 *
 * Persona 1 (README 6.6 of docs/redteam-learner-journeys-2026-11-28): enrolled in
 * grade 7, math at grade 5, ELA on grade, IEP read aloud and extended time, soccer
 * interest, Spanish-speaking parent. S1-S3 build that learner fresh, so its baseline
 * must propose math at grade 5. S4-S9 use the Wave 4 seeded P1 learner, whose
 * level comes from `p1.approvedLevel`.
 *
 * The "LJ WS1" block asserts the served lesson contract (targetObjective,
 * bridgeSkills, deliveryLevel, placementStatus, levelNotice) that the
 * learning-svc lane is still adding. It runs only with AIVO_LJ_ACCEPTANCE=1 and
 * the `p1Lj` fixture (seed key p1LjMathAtGrade5); otherwise it is collected and
 * skipped, so it cannot turn the gate red before that contract ships. */
import { test, expect } from "@playwright/test";
import { button, emailEntry, fixtures, ljAcceptance, openToday, p4DiscoveryAcceptance, visitAs } from "../persona/fixtures";
import { firstLessonUsesTheBrain, guardianApprovesBrain, guardianSeesBuiltHighSupportBrain, guardianSeesHighSupportProfile, learnerDiscoveryBySwitch } from "../persona/p4-discovery";
import { approveMathPlacement, createSeventhGrader, learnerBaseline, observeLiveBrain, signupAndAssess, studioResponse, verifyBuiltBrain, waitForPlacementRecommendations } from "../persona/family";
import { assertFirstMathLessonAtFunctionalLevel, assertParentSummaryTruthful, type ServedLessonContract } from "../persona/lj-functional-level";
import { captions, firstLesson, offline, openPreparedStudio, reviseWork, scanLesson, uploadHomework, verifyHomework } from "../persona/learner-journeys";
import { approveDistrictBrain, districtRoster, iepLifecycle, inviteDistrictPlacementParent, schoolBadge } from "../persona/district";
import { erasureReceipt, erasureReceiptTimeoutMs, leaving, publicTruth, voucherAndPrivacy } from "../persona/commercial";
import { focusPublicState } from "../utils/focus-public-state";

test.describe("P1–P5 staging acceptance @persona-ui", () => {
  test.setTimeout(240_000);
  test("S1/S4 a new family reaches its own first playable lesson within five minutes", async ({ page, baseURL }, info) => {
    const family = fixtures(baseURL!).timedOnboarding;
    expect(family?.actions?.length, "fresh-family UI fixture for the local curriculum").toBeGreaterThan(0);
    test.setTimeout(310_000);
    const start = performance.now();
    await emailEntry(page, family.email, family.password, family.emailCode, true, "free");
    const name = page.locator("#ln-name");
    const add = page.getByRole("link", { name: /add (a |your )?(child|learner)|añadir.*(menor|estudiante)/i }).first();
    await expect(name.or(add).first()).toBeVisible();
    if (!(await name.isVisible())) await add.click();
    const child = await createSeventhGrader(page, "River Synthetic");
    // A family may defer a district selection when its ZIP has multiple matches.
    const district = page.getByTestId("district-not-sure");
    const next = button(page, /^continue$|^continuar$/i);
    await expect(district.or(next).first()).toBeVisible();
    if (await district.isVisible()) await district.click();
    await next.click();
    for (const step of family.actions) {
      expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
      const control = step.by === "label" ? page.getByLabel(step.name, { exact: true })
        : step.by === "testId" ? page.getByTestId(step.name)
        : page.getByRole(step.by, { name: step.name, exact: true });
      if (step.action === "fill") await control.fill(step.value!);
      else if (step.action === "select") await control.selectOption(step.value!);
      else if (step.action === "check") await control.check();
      else await control.click();
    }
    const stage = page.locator("[data-first-lesson-learner]");
    await expect(stage).toHaveAttribute("data-first-lesson-learner", child.id);
    await expect(page.locator('[data-playable-lesson="true"]')).toBeVisible();
    await expect(stage.getByRole("button").filter({ visible: true }).first()).toBeEnabled();
    const milliseconds = Math.round(performance.now() - start);
    await info.attach("time-to-first-lesson", { body: JSON.stringify({ milliseconds }), contentType: "application/json" });
    expect(milliseconds).toBeLessThanOrEqual(300_000);
  });
  test("S1–S3 P1 signs up, completes the adaptive baseline and sees the live brain build", async ({ browser, page, baseURL }) => {
    test.setTimeout(420_000);
    const cfg = fixtures(baseURL!).p1;
    const learnerId = await test.step("S1 signs up, consents, adds a grade-7 learner and submits the family assessment", () =>
      signupAndAssess(page, cfg),
    );
    const watch = await page.context().newPage();
    try {
      const baselineSessionId = await test.step("S2 the new learner signs in and completes the canonical adaptive baseline", () =>
        learnerBaseline(browser, page, baseURL!, learnerId, cfg.discovery, () =>
          test.step("S3 the parent sees the live build when baseline finalization queues it", () => observeLiveBrain(watch, learnerId)),
        ),
      );
      const placements = await test.step("S2 the parent receives the math and ELA placement proposals", () =>
        waitForPlacementRecommendations(page, learnerId, baselineSessionId),
      );
      await test.step("S3 the parent approves the math placement", () => approveMathPlacement(page, placements));
      await test.step("S3 the build finishes and presents the learner's supports", () => verifyBuiltBrain(watch, learnerId));
    } finally {
      await watch.close();
    }
  });
  test("S4 P1 opens a participating, accessible math lesson from Today", async ({ browser, baseURL }) => {
    await visitAs(browser, baseURL!, "p1Learner", p => firstLesson(p, fixtures(baseURL!).p1));
  });
  test("S5 P1 submits incorrect constructed work, receives feedback and revises", async ({ browser, baseURL }) => {
    await visitAs(browser, baseURL!, "p1Learner", p => reviseWork(p, fixtures(baseURL!).p1));
  });
  test("S6 P1 uploads a homework photo and the guardian reviews that same session", async ({ browser, baseURL }) => {
    let assignment = "";
    await visitAs(browser, baseURL!, "p1Learner", async p => { assignment = await uploadHomework(p); });
    await visitAs(browser, baseURL!, "p1Parent", p => verifyHomework(p, fixtures(baseURL!).p1.learnerId, assignment));
  });
  test("S7 P1 earns a step-up, all three adults see it and the authorized variation takes effect", async ({ browser, baseURL }) => {
    const cfg = fixtures(baseURL!).p1;
    let priorDeliveryLevel = "";
    await visitAs(browser, baseURL!, "p1Learner", async p => {
      expect(new Set(cfg.masteryLessons.map(l => l.name)).size).toBeGreaterThanOrEqual(3);
      for (const lesson of cfg.masteryLessons) {
        const prepared = await openPreparedStudio(p, lesson.name);
        expect(prepared.renderProfile.chunking, "The mastery fixture must start without the smaller-step chunking support").toBe(false);
        priorDeliveryLevel = prepared.deliveryLevel;
        expect(lesson.steps.length).toBeGreaterThan(0);
        for (const [index, step] of lesson.steps.entries()) {
          const verdict = await studioResponse(p, step);
          await expect(verdict).toHaveAttribute("data-status", /^(matched|correct|accepted|passed)$/);
          await button(p, index === lesson.steps.length - 1 ? /finish lesson/i : /next step/i).click();
        }
        await expect(p.getByRole("heading", { name: /lesson work recorded|lesson complete/i })).toBeVisible();
      }
    });
    const learner = encodeURIComponent(cfg.learnerId);
    for (const [actor, path] of [
      ["p1Parent", `/parent/learners/${learner}`],
      ["p1Teacher", `/teacher/students/${learner}/adaptive`],
      ["p1Caregiver", "/caregiver/brain"],
    ] as const) {
      await visitAs(browser, baseURL!, actor, async p => {
        await p.goto(path);
        // The card whose title element IS this recommendation's title (the
        // title is data from the persona fixture; the hook is an id, so the
        // card is never found through display copy).
        const literalTitle = cfg.difficultyTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const exactTitle = new RegExp("^\\s*" + literalTitle + "\\s*$");
        const card = p.getByRole("listitem").filter({ has: p.getByTestId("recommendation-title").filter({ hasText: exactTitle }) });
        await expect(card).toBeVisible();
        if (actor === "p1Caregiver") {
          const form = card.locator("form").filter({ has: p.locator('option[value="smallerStep"]') });
          await form.getByRole("combobox").selectOption("smallerStep");
          const [applied] = await Promise.all([
            p.waitForResponse(response => response.request().method() === "POST" &&
              /\/api\/bff\/recommendations\/api\/recommendations\/[^/]+\/amend$/.test(new URL(response.url()).pathname)),
            form.locator('button[type="submit"]').click(),
          ]);
          expect(applied.ok(), `Difficulty decision returned HTTP ${applied.status()}`).toBe(true);
          expect(await applied.json()).toMatchObject({
            recommendation: { learnerId: cfg.learnerId, title: cfg.difficultyTitle, status: "APPLIED" },
            variation: { kind: "smaller_step", presentationStep: "half_band" },
          });
          await expect(card.getByRole("status").filter({ hasText: /decision was recorded|se registró su decisión/i })).toBeVisible();
        }
      });
    }
    await visitAs(browser, baseURL!, "p1Learner", async p => {
      const prepared = await openPreparedStudio(p, cfg.followUpLesson);
      expect(prepared.deliveryLevel).toBe(priorDeliveryLevel);
      expect(prepared.renderProfile.chunking, "The next Studio envelope must apply the newly approved smaller-step support").toBe(true);
    });
  });
  test("S8 P1 opens three distinct reserved lessons during an outage", async ({ browser, baseURL }) => {
    await visitAs(browser, baseURL!, "p1Learner", p => offline(p, fixtures(baseURL!).p1.offlineLessons));
  });
  test("S9 P1 plays the narrated explainer with active English and Spanish captions", async ({ browser, baseURL }) => {
    await visitAs(browser, baseURL!, "p1Learner", p => captions(p, fixtures(baseURL!).p1));
  });
  test("S10 P2 district setup, school import and teacher sign-in produce the 30-seat contract roster", async ({ page, browser, baseURL }) => {
    await districtRoster(browser, baseURL!, page, fixtures(baseURL!).p2);
  });
  test("S11 P2 a district approver approves the brain and the school badge opens a lesson", async ({ page, browser, baseURL }) => {
    const cfg = fixtures(baseURL!).p2;
    const { s11LearnerId } = cfg;
    if (!s11LearnerId || s11LearnerId === cfg.learnerId) {
      throw new Error("S11 needs p2.s11LearnerId for a separate parentless district learner.");
    }
    await visitAs(browser, baseURL!, "teacher", p => inviteDistrictPlacementParent(p, s11LearnerId));
    await visitAs(browser, baseURL!, "districtApprover", p => approveDistrictBrain(p, s11LearnerId));
    await schoolBadge(page, cfg.badge, s11LearnerId);
  });
  test("S12 P2 staff, guardian and therapist complete the canonical IEP journey", async ({ browser, baseURL }) => {
    await iepLifecycle(browser, baseURL!, fixtures(baseURL!).p2);
  });
  test("S12 P4 uses the learner-stage support dialog with keyboard focus and extended time @p4-access", async ({ browser, baseURL }) => {
    const cfg = fixtures(baseURL!).p4;
    await visitAs(browser, baseURL!, "p4", async p => {
      await openToday(p, cfg.stageLesson);
      const help = p.getByTestId("help");
      await expect(help).toBeVisible();
      // Find the real tab stop without programmatically moving focus onto it.
      for (let i = 0; i < 120 && !(await help.evaluate(el => el === document.activeElement)); i++) {
        await p.keyboard.press("Tab");
      }
      await expect(help).toBeFocused();
      await p.keyboard.press("Enter");
      const dialog = p.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByTestId("lesson-support-read-aloud")).toBeVisible();
      const count = await dialog.getByRole("button").count();
      for (const key of ["Tab", "Shift+Tab"]) {
        for (let i = 0; i <= count; i++) {
          await p.keyboard.press(key);
          await expect.poll(() => dialog.evaluate(el => el.contains(document.activeElement))).toBe(true);
        }
      }
      await p.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(p.getByRole("timer")).toHaveCount(0);
      await expect(p.getByTestId("focus-chip-live").filter({ hasText: /\d+\s*(minutes?|seconds?|minutos?|segundos?)/i })).toHaveCount(0);
      await expect(help).toBeFocused();
    });
  });
  test("S13 P4 completes a NON_VERBAL lesson with the symbol board and a single switch", async ({ browser, baseURL }) => {
    await visitAs(browser, baseURL!, "p4", p => scanLesson(p, fixtures(baseURL!).p4));
  });
  test("S14 P3 voucher grants Pro and a caregiver seat while sponsor access stays aggregate-only", async ({ browser, baseURL }) => {
    await voucherAndPrivacy(browser, baseURL!, fixtures(baseURL!).p3);
  });
  test("S15 P5 downgrades, cancels and verifies a child erasure receipt while retaining the sibling", async ({ browser, baseURL }, info) => {
    test.setTimeout(info.timeout + erasureReceiptTimeoutMs + 30_000);
    const cfg = fixtures(baseURL!).p5;
    await visitAs(browser, baseURL!, "p5Parent", async p => {
      const requestId = await leaving(p, cfg);
      await info.attach("synthetic-deletion-request", { body: requestId, contentType: "text/plain" });
      await erasureReceipt(p, cfg.deletionRequestId ?? requestId, cfg.siblingId);
    });
  });
  test("S16 public product and billing pages describe available capabilities", async ({ page }) => {
    // Resolved here, not at import: a run that was not told the target's Focus state fails this check by name.
    await publicTruth(page, focusPublicState());
  });
});

test.describe("LJ WS1 Persona 1 functional-level lessons @persona-ui @lj-acceptance", () => {
  test.skip(!ljAcceptance(), "LJ acceptance runs only with AIVO_LJ_ACCEPTANCE=1 (needs the LJ WS1 served contract)");
  test.setTimeout(420_000);
  test("Persona 1 is taught the grade-7 objective at grade 5 after discovery, and the parent summary says so", async ({ browser, baseURL }) => {
    const lj = fixtures(baseURL!).p1Lj;
    expect(lj, "AIVO_LJ_ACCEPTANCE needs the p1Lj fixture (seed-staging-personas.mjs --lj)").toBeDefined();
    const cfg = lj!;
    await visitAs(browser, baseURL!, "p1Parent", async parent => {
      const sessionId = await test.step("discovery measures math at grade 5 for the enrolled grade-7 learner", () =>
        learnerBaseline(browser, parent, baseURL!, cfg.learnerId, cfg.discovery, async () => {}),
      );
      if (cfg.preConsented) return;
      const placements = await test.step("the baseline proposes math at grade 5 and ELA at grade 7", () =>
        waitForPlacementRecommendations(parent, cfg.learnerId, sessionId),
      );
      await test.step("the parent consents to the math placement", () => approveMathPlacement(parent, placements));
    });
    let contract: ServedLessonContract | null = null;
    await test.step("the first math lesson: target grade 7, delivery 5, grade-7 skill, readability and math load in band", () =>
      visitAs(browser, baseURL!, "p1LjLearner", async p => { contract = await assertFirstMathLessonAtFunctionalLevel(p, cfg); }),
    );
    await test.step("the parent summary describes the lesson truthfully", () =>
      visitAs(browser, baseURL!, "p1Parent", p => assertParentSummaryTruthful(p, cfg.learnerId, contract!)),
    );
  });
});

/** E2E-10. Written, not run: it needs the staging candidate, AIVO_P4_DISCOVERY_ACCEPTANCE=1 and the
 * `p4Discovery` fixture (e2e/persona/README.md, "P4 discovery"). Without the flag it is collected and
 * skipped, so it cannot turn the persona gate red before the lead has seeded the learner. */
test.describe("E2E-10 P4 discovery, brain finalization and first lesson @persona-ui @p4-discovery", () => {
  test.skip(!p4DiscoveryAcceptance(), "runs only with AIVO_P4_DISCOVERY_ACCEPTANCE=1 (needs the p4Discovery fixture)");
  test.setTimeout(480_000);
  test("S2/S3/S13 P4 completes discovery by switch, the guardian approves a brain that carries the level, supports and interests, and the first lesson uses them", async ({ browser, baseURL }) => {
    const data = fixtures(baseURL!);
    expect(data.p4Discovery, "AIVO_P4_DISCOVERY_ACCEPTANCE needs the p4Discovery fixture").toBeDefined();
    const cfg = data.p4Discovery!;
    await visitAs(browser, baseURL!, "p4DiscoveryGuardian", async parent => {
      await test.step("S1 the parent assessment recorded the functioning level, supports and interests", () =>
        guardianSeesHighSupportProfile(parent, cfg));
      const watch = await parent.context().newPage();
      try {
        await test.step("S2 the learner completes discovery in the switch response mode with no pointer input", () =>
          learnerDiscoveryBySwitch(browser, baseURL!, data.actors.p4DiscoveryLearner, cfg, () =>
            test.step("S3 the guardian sees the live build when finalization queues it", () => observeLiveBrain(watch, cfg.learnerId)),
          ));
        await test.step("S3 the built brain shows NON_VERBAL, the AAC and switch supports and the interests", () =>
          guardianSeesBuiltHighSupportBrain(watch, cfg));
      } finally {
        await watch.close();
      }
      await test.step("S3 the guardian approves the brain", () => guardianApprovesBrain(parent, cfg));
    });
    await test.step("S13 the first lesson from Today is NON_VERBAL, takes symbol-board answers and is completed with one switch", () =>
      visitAs(browser, baseURL!, "p4DiscoveryLearner", p => firstLessonUsesTheBrain(p, cfg)));
  });
  // A recorded gap, not a passing claim. The web discovery baseline offers "Switch access" but sends it as the
  // keyboard response mode and has no scan highlight (AdaptiveBaselineRunner.tsx: RESPONSE_MODES and the
  // `wireResponseMode` mapping), so a learner with ONE switch cannot answer discovery without a partner.
  // The Studio has single-switch scanning (StudioAccessRegion). Remove `fixme` when discovery has it too.
  test.fixme("S2 P4 answers discovery with a single switch (scan highlight, then select)", async () => {});
});
