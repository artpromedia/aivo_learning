import { expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { certifiedSpanish, type Assignment, type Cell, type Control, type Gesture } from "./cells";

export function control(root: Locator, spec: Control): Locator {
  return "testId" in spec ? root.getByTestId(spec.testId) : root.getByRole(spec.role, { name: spec.name, exact: true });
}

async function select(page: Page, target: Locator, scan: boolean) {
  await expect(target).toBeVisible();
  await expect(target).toBeEnabled();
  // A single-switch learner waits for the automatic highlight and presses one key.
  if (scan && await target.evaluate(el => !!el.closest('[data-switch-method="switch_1"]'))) {
    await expect.poll(() => target.getAttribute("data-scan-highlighted"), { intervals: [30, 50], timeout: 90_000 }).toBe("true");
    await page.keyboard.press("Space");
    return;
  }
  for (let index = 0; index < 160; index++) {
    const reached = await target.evaluate((el, bySwitch) =>
      bySwitch ? el.getAttribute("data-scan-highlighted") === "true" : el === document.activeElement, scan);
    if (reached) {
      const toggle = await target.evaluate(el => el.matches('input[type=checkbox], input[type=radio], [role=checkbox], [role=radio]'));
      await page.keyboard.press(scan || toggle ? "Space" : "Enter");
      return;
    }
    await page.keyboard.press(scan ? "ArrowRight" : "Tab");
  }
  throw new Error(`Lesson control is unreachable with ${scan ? "switch scanning" : "the keyboard"}`);
}

async function input(page: Page, step: Locator, gesture: Gesture, scan: boolean) {
  if ("symbol" in gesture) {
    await select(page, step.getByRole("group", { name: "Communication symbols" })
      .getByRole("button", { name: gesture.symbol, exact: true }), scan);
    return;
  }
  const target = control(step, gesture.control);
  if (gesture.text === undefined) {
    await select(page, target, scan);
    return;
  }
  if (scan) throw new Error("A switch or symbol-board assignment required typing.");
  await expect(target).toBeEditable();
  for (let n = 0; n < 160; n++) {
    if (await target.evaluate(el => el === document.activeElement)) {
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.insertText(gesture.text);
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error("The constructed response editor is outside the tab order.");
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.filter(v => v.impact === "serious" || v.impact === "critical")
    .map(v => ({ rule: v.id, targets: v.nodes.map(n => n.target) })), "serious accessibility violations").toEqual([]);
}

export async function openFromToday(page: Page, fixture: Assignment, requireStage = false) {
  await page.goto("/signin/learner");
  await page.getByTestId("existing-learner-pin-toggle").click();
  const id = page.locator("#existing-learner-id");
  await id.fill(fixture.learnerId);
  const form = page.locator("form").filter({ has: id });
  for (const digit of fixture.pin) await form.getByRole("button", { name: digit, exact: true }).click();
  await form.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/learner(?:\/|\?|$)/);
  const stageAction = page.getByTestId("today-start-" + fixture.taskId);
  const cardLink = page.getByTestId(/^plan-card-/).filter({
    has: page.getByText(fixture.taskTitle, { exact: true }),
  }).getByRole("link");
  const entry = requireStage ? stageAction : stageAction.or(cardLink);
  await expect(entry).toHaveCount(1);
  await expect(entry).toBeVisible();
  const [prepared] = await Promise.all([
    page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).origin === new URL(page.url()).origin &&
      new URL(r.url()).pathname.endsWith("/lesson-studio/prepare")),
    entry.click(),
  ]);
  expect(prepared.ok(), "the Today assignment must serve a published generation").toBe(true);
  const document = await prepared.json();
  expect(document.assignment?.assignmentId).toBe(fixture.assignmentId);
  expect(document.generationId).toEqual(expect.any(String));
  expect(document.contentSha256).toMatch(/^[a-f0-9]{64}$/);
  expect(document.sequence?.steps?.length).toBeGreaterThan(0);
  return { generationId: String(document.generationId), occurrences: document.sequence.steps.map((s: { occurrenceId: string }) => s.occurrenceId) as string[] };
}

export async function walkStudio(page: Page, cell: Cell, fixture: Assignment, served: Awaited<ReturnType<typeof openFromToday>>) {
  const host = page.getByTestId("studio-envelope-host");
  await expect(host, "Today must mount the validated envelope host").toBeVisible();
  await expect(host).toHaveAttribute("data-objective-skill", fixture.skillCode);
  await expect(host).toHaveAttribute("data-participation-status", "passed");
  await expect(host).toHaveAttribute("data-independent-review", "true");
  await expect.poll(async () => {
    const direct = await host.getAttribute("data-functioning-level");
    if (direct) return direct;
    const workspace = host.locator("[data-functioning-level]").first();
    return (await workspace.count()) ? workspace.getAttribute("data-functioning-level") : null;
  }, { message: "verified functioning level on the rendered lesson" }).toBe(cell.level);
  if (cell.locale === "es") {
    const spanishContent = host.locator('[lang|="es"]').filter({ hasText: /\S/ }).first();
    const disclosure = page.getByText(/(?:lesson is in English|lecci[oó]n (?:está |estará )?en inglés)/i).first();
    await expect(certifiedSpanish(fixture.subject) ? spanishContent.or(disclosure).first() : disclosure, "Spanish instruction requires subject certification or an explicit English-content notice").toBeVisible();
  }
  const scan = cell.level === "NON_VERBAL" || cell.level === "PRE_SYMBOLIC";
  const stepCount = await host.getByTestId(/^studio-step-pill-/).count();
  expect(stepCount, "rendered steps of the published generation").toBe(served.occurrences.length);
  const visited = new Set<string>();
  let practices = 0, checks = 0, symbols = 0;
  for (let index = 0; index < stepCount; index++) {
    const active = host.locator("[data-step-stage][data-step-kind]");
    await expect(active).toHaveCount(1);
    const id = (await active.getAttribute("data-testid"))?.replace(/^studio-step-/, "");
    if (!id || visited.has(id)) throw new Error("The learner did not advance to a new lesson step.");
    visited.add(id);
    const step = fixture.steps[id] ?? fixture.steps[String(index + 1)];
    if (!step) throw new Error(`Missing staged inputs for ${cell.tutor} step ${id}.`);
    const stage = await active.getAttribute("data-step-stage");
    if (/practice|guided|independent|apply|transfer/i.test(stage ?? "")) {
      practices++;
      if (!step.toolId) throw new Error(`No expected ${cell.tutor} tool registered for practice step ${id}.`);
      await expect(active.getByTestId(step.toolId), "reviewed subject-native tool for this objective").toBeVisible();
      expect(step.actions.length, "practise with the tool before advancing").toBeGreaterThan(0);
    }
    await axe(page);
    for (const gesture of step.actions) {
      await input(page, active, gesture, scan);
      if ("symbol" in gesture) symbols++;
    }
    const kind = (await active.getAttribute("data-step-kind")) ?? "";
    const constructed = step.actions.some(a => "symbol" in a || "text" in a) ||
      /construct|compose|model|board|order|sketch|code|speak|draw|write|mark|map|graph|instrument|build/i.test(kind);
    if (constructed && !step.check) throw new Error(`No automatic work check on ${id}.`);
    if (step.check) {
      const [response] = await Promise.all([
        page.waitForResponse(r => r.request().method() === "POST" && /\/lesson-studio\/check$/.test(new URL(r.url()).pathname)),
        select(page, control(host, step.check), scan),
      ]);
      expect(response.ok(), "work check failed").toBe(true);
      const result = await response.json();
      expect(result.replayed).toBe(false);
      expect(result.check.status).toMatch(/^(matched|revise)$/);
      const receipt = result.workReceipt;
      expect(receipt.stepId).toBe(served.occurrences[index]);
      expect(receipt.evidence.content.id.startsWith(served.generationId + "/")).toBe(true);
      expect(receipt?.evidence?.scorer, "a submitted or adult-review-pending row is not a scored response").toEqual(expect.any(String));
      expect(receipt.evidence.scorer.length).toBeGreaterThan(0);
      expect(receipt.reasonCode ?? "").not.toMatch(/pending|outside_rubric|unscored/i);
      checks++;
    }
    const next = host.getByTestId("studio-next-step-button");
    if (index + 1 === stepCount) {
      const [completion] = await Promise.all([
        page.waitForResponse(r => r.request().method() === "POST" && /\/lesson-studio\/journey\/advance$/.test(new URL(r.url()).pathname)),
        select(page, next, scan),
      ]);
      expect(completion.ok()).toBe(true);
      expect(await completion.json()).toMatchObject({ assignment: { assignmentId: fixture.assignmentId }, cursor: { complete: true }, outcome: "advanced" });
      await expect(host).not.toBeVisible();
    } else {
      await select(page, next, scan);
      await expect(host.locator("[data-step-stage][data-step-kind]")).not.toHaveAttribute("data-testid", "studio-step-" + id);
    }
  }
  expect(practices, "no practice was rendered").toBeGreaterThan(0);
  expect(checks, "no constructed response received an automatic verdict").toBeGreaterThan(0);
  if (cell.level === "NON_VERBAL") expect(symbols, "no symbol-board response was submitted").toBeGreaterThan(0);
}
