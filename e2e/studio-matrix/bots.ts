import { expect, type Browser } from "@playwright/test";
import { getAssignment, type Assignment } from "./cells";
import { control, openFromToday } from "./walk";

export type Bot = "first" | "rapid";

export async function checkChoiceBot(browser: Browser, baseURL: string, assignments: Record<string, Assignment>, bot: Bot) {
  const prefix = `bot/${bot}/`;
  const keys = Object.keys(assignments).filter(k => k.startsWith(prefix));
  const attempts = new Set<string>();
  const occurrences = new Set<string>();
  let expected = 0, variance = 0, correct = 0, flagged = 0;
  expect(keys.length, "missing independent, disposable bot assignments").toBeGreaterThan(0);
  for (const key of keys) {
    const item = getAssignment(assignments, key);
    const context = await browser.newContext({ baseURL });
    try {
      const page = await context.newPage();
      const served = await openFromToday(page, item);
      const host = page.getByTestId("studio-envelope-host");
      await expect(host).toBeVisible();
      await expect(host).toHaveAttribute("data-objective-skill", item.skillCode);
      const active = host.locator("[data-step-stage][data-step-kind]");
      const count = await host.getByTestId(/^studio-step-pill-/).count();
      for (let n = 0; n < count; n++) {
        const id = (await active.getAttribute("data-testid"))?.replace(/^studio-step-/, "");
        const step = id && (item.steps[id] ?? item.steps[String(n + 1)]);
        if (!step) throw new Error("Missing bot step inputs for this staged lesson.");
        const next = host.getByTestId("studio-next-step-button");
        const choices = active.getByTestId(/^studio-choice-/);
        const options = await choices.count();
        if (options > 0) {
          expect(options).toBeGreaterThan(1);
          if (!step.check) throw new Error("A keyed bot question must persist an attempt.");
          if (bot === "first") await new Promise(resolve => setTimeout(resolve, 1800));
          await choices.first().click();
          const [res] = await Promise.all([
            page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname.endsWith("/lesson-studio/check")),
            control(host, step.check).click(),
          ]);
          expect(res.ok()).toBe(true);
          const result = await res.json();
          const receipt = result.workReceipt;
          expect(result.replayed).toBe(false);
          expect(receipt.attemptKey).toBeTruthy();
          expect(receipt.stepId).toBe(served.occurrences[n]);
          expect(receipt.evidence.content.id.startsWith(served.generationId + "/")).toBe(true);
          expect(attempts.has(receipt.attemptKey) || occurrences.has(receipt.stepId), "each measurement is a distinct first try").toBe(false);
          attempts.add(receipt.attemptKey);
          occurrences.add(receipt.stepId);
          if (bot === "first") {
            expect(result.check.status).toMatch(/^(matched|revise)$/);
            expect(receipt.evidence.scorer).toBeTruthy();
            correct += Number(result.check.status === "matched");
            const p = 1 / options;
            expected += p;
            variance += p * (1 - p);
          } else {
            const isRapid = /rapid.?guess/i.test(receipt.reasonCode ?? "");
            if (isRapid) flagged++;
            expect(receipt.countsTowardMastery, "rapid bot gained mastery credit").toBe(false);
          }
          // Wrong answers can hold this question for revision. Subsequent
          // presses would no longer measure a first try; use the next task.
          if (!(await next.isEnabled())) break;
        }
        if (n + 1 < count) {
          await next.click();
          await expect(active).not.toHaveAttribute("data-testid", "studio-step-" + id);
        }
      }
    } finally {
      await context.close();
    }
  }
  if (bot === "first") {
    expect(attempts.size, "too few independent first choices to measure position bias").toBeGreaterThanOrEqual(30);
    expect(Math.abs(correct - expected), "first-choice success exceeds the three-sigma chance band").toBeLessThanOrEqual(3 * Math.sqrt(variance));
  } else {
    expect(attempts.size).toBeGreaterThanOrEqual(3);
    expect(flagged, "the learner's persisted work never recorded rapid guessing").toBeGreaterThan(0);
  }
}
