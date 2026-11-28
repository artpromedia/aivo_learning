/** Phase 1 acceptance. The staff progress report uses its canonical API; the other journeys use product UI writes.
 * Preauthenticated states represent previous UI sign-ins of synthetic actors. S1, S10
 * and S11 exercise the actual sign-in/registration process from a fresh browser. */
import { test, expect } from "@playwright/test";
import { button, emailEntry, fixtures, openToday, visitAs } from "../persona/fixtures";
import { createSeventhGrader, discovery, signupAndAssess, studioResponse } from "../persona/family";
import { captions, firstLesson, offline, reviseWork, scanLesson, uploadHomework, verifyHomework } from "../persona/learner-journeys";
import { districtRoster, iepLifecycle, schoolBadge } from "../persona/district";
import { erasureReceipt, erasureReceiptTimeoutMs, leaving, publicTruth, voucherAndPrivacy } from "../persona/commercial";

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
  test("S1 P1 signs up, consents, adds a grade-7 learner and submits the family assessment", async ({ page, baseURL }) => {
    await signupAndAssess(page, fixtures(baseURL!).p1);
  });
  test("S2 P1 finishes discovery and the parent receives the math and ELA placements", async ({ browser, baseURL }) => {
    const cfg = fixtures(baseURL!).p1;
    await visitAs(browser, baseURL!, "p1Learner", p => discovery(p, cfg.learnerId, cfg.discovery));
    await visitAs(browser, baseURL!, "p1Parent", async p => {
      await p.goto(`/profile-review/${encodeURIComponent(cfg.learnerId)}`);
      const report = p.getByRole("region", { name: "Discovery assessment report" });
      for (const [subject, grade] of [[/math|matemáticas/i,4], [/reading|english|lectura/i,7]] as const) {
        const result = report.locator("section").filter({ hasText: subject }).filter({ hasText: new RegExp(`(?:Grade|Grado) ${grade}\\b`, "i") });
        await expect(result.first()).toBeVisible();
      }
      await p.goto(`/parent/learners/${encodeURIComponent(cfg.learnerId)}`);
      await expect(p.getByText(cfg.placementTitle, { exact: true })).toBeVisible();
    });
  });
  test("S3 P1 approves placement and sees the live brain build and the learner's supports", async ({ browser, baseURL }) => {
    const cfg = fixtures(baseURL!).p1;
    await visitAs(browser, baseURL!, "p1Parent", async p => {
      const learner = encodeURIComponent(cfg.learnerId);
      const readRevision = async () => {
        const response = await p.request.get(`/api/brain/${learner}/clone`);
        await expect(response).toBeOK();
        const { data } = await response.json();
        if (data == null) return 0;
        expect(data.learnerId).toBe(cfg.learnerId);
        expect(Number.isInteger(data.version)).toBe(true);
        return data.version as number;
      };
      await p.goto(`/parent/learners/${learner}`);
      const previousRevision = await readRevision();
      const proposal = p.getByRole("listitem").filter({ has: p.getByText(cfg.placementTitle, { exact: true }) });
      await button(proposal, /approve|accept|aprobar|aceptar/i).click();
      await expect(proposal).toContainText(/approved|applied|aprobada|aplicad/i);
      await p.goto(`/parent/learners/${learner}/brain-clone-watch`);
      const watch = p.getByTestId("brain-clone-watch");
      await expect(watch).toBeVisible();
      const live = await watch.getAttribute("data-watch-mode") === "live";
      if (live) await expect(watch).toHaveAttribute("data-brain-status", /^(?:queued|collecting_evidence|validating_evidence|resolving_conflicts|identifying_strengths|estimating_starting_points|selecting_supports|configuring_tutors|generating_profile|review_required|approved|amended)$/);
      await expect.poll(readRevision, { timeout: 90_000 }).toBeGreaterThan(previousRevision);
      const main = p.locator("main");
      for (const fact of [/soccer|fútbol/i, /read.aloud|lectura en voz alta/i, /extended time|tiempo adicional/i, /standard|estándar/i]) {
        await expect(main).toContainText(fact);
      }
    });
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
    await visitAs(browser, baseURL!, "p1Learner", async p => {
      expect(new Set(cfg.masteryLessons.map(l => l.name)).size).toBeGreaterThanOrEqual(3);
      for (const lesson of cfg.masteryLessons) {
        await openToday(p, lesson.name);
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
        await expect(p.getByText(cfg.difficultyTitle, { exact: true })).toBeVisible();
        if (actor === "p1Caregiver") {
          const form = p.locator("form").filter({ has: p.getByRole("option", { name: /take a smaller step/i }) });
          await form.getByRole("combobox").selectOption("smallerStep");
          await button(form, /record decision/i).click();
          await expect(p.getByRole("status").filter({ hasText: /decision was recorded/i })).toBeVisible();
          await p.reload();
          await expect(p.getByText(/applied|smaller step approved/i).first()).toBeVisible();
        }
      });
    }
    await visitAs(browser, baseURL!, "p1Learner", async p => {
      await openToday(p, cfg.followUpLesson);
      await expect(p.getByTestId("studio-envelope-host")).toHaveAttribute("data-delivery-level", cfg.approvedLevel);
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
  test("S11 P2 school badge opens lessons and the district approver can approve the profile", async ({ page, browser, baseURL }) => {
    const cfg = fixtures(baseURL!).p2;
    await schoolBadge(page, cfg.badge);
    await visitAs(browser, baseURL!, "districtApprover", async p => {
      await p.goto(`/profile-review/${encodeURIComponent(cfg.learnerId)}`);
      await p.getByLabel(/reviewed this assessment/i).check();
      await button(p, /approve this version for learning/i).click();
      await expect(p.getByText(/approved|ready for learning/i).first()).toBeVisible();
    });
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
  test("S16 public product and billing pages describe available capabilities", async ({ page }) => { await publicTruth(page); });
});
