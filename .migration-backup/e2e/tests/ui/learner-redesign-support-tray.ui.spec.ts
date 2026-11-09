import { test, expect, type Browser, type Page } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Learner redesign (handoff D9) — the universal support tray on the lesson
 * shell (board 2a): the FAB keeps its aria-expanded contract, the open tray
 * shows every floor item by its real EN label, and Escape returns focus to
 * the FAB.
 *
 * Split out of learner-redesign-a11y.ui.spec.ts (E2E run 41942629958): the
 * stage route is the heaviest compile in the learner family (~8.7k modules on
 * top of the six a11y surfaces), and that lane's dev server crossed Next's
 * 80 %-of-heap restart threshold right after this test's first attempt, so
 * its retry never got a server. On its own lane the server compiles only
 * this surface.
 *
 * Copy assertions read the REAL catalog (apps/web/messages/en.json), so the
 * spec cannot drift from what the app actually says. Automated checks
 * complement, never replace, manual AT evidence
 * (packages/accessibility-evidence).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
const EN: any = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../apps/web/messages/en.json"), "utf8"),
);

/**
 * The nine floor items of the support tray (board 2a order), each matched on
 * the exact EN copy the tray renders. ask_tutor interpolates the tutor name;
 * this suite opens Nova.
 */
const TRAY_FLOOR: { id: string; label: string }[] = [
  { id: "read_aloud", label: EN.learner.lesson.support.readAloud },
  { id: "show_differently", label: EN.learner.lesson.support.showDifferently },
  { id: "hint", label: EN.learner.lesson.support.hint },
  { id: "scratchpad", label: EN.learner.lesson.support.scratchpad },
  { id: "ask_tutor", label: String(EN.learner.lesson.support.askTutor).replace("{tutor}", "Nova") },
  { id: "break", label: EN.learner.lesson.support.takeBreak },
  { id: "repeat", label: EN.learner.lesson.support.repeat },
  { id: "aac_input", label: EN.learner.lesson.support.aacInput },
  { id: "save_exit", label: EN.learner.lesson.support.saveExit },
];

// Cold-compile allowance for first paints that wait on a server round-trip.
const COLD_COMPILE_MS = 60_000;

let appUp = false;

test.beforeAll(async ({ request, baseURL, browser }) => {
  test.setTimeout(300_000);
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
  if (!appUp) return;
  // Idempotent seeding, exactly as the w2 spec does it: prepare resumes an
  // existing in_progress Nova session for liam or creates one. This is what
  // makes the tray session real.
  const [name, value] = mintCookie("learner", "liam").split("=");
  await request.post(`${baseURL}/api/lesson-shell/prepare`, {
    headers: { cookie: `${name}=${value}`, "content-type": "application/json" },
    data: { learnerId: "liam", tutorSlug: "nova", mode: "lesson" },
  });
  // Warm the stage route in a real browser: page, prepare, focus session and
  // the client chunks all compile once here, under a hook budget, instead of
  // inside the test's. Revisit until the shell renders; a shell that still
  // does not render on compiled routes fails here as a product signal.
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  let warmed = false;
  for (let visit = 1; visit <= 4 && !warmed; visit += 1) {
    await page.goto("/learner/stage/nova", { timeout: 120_000 });
    const keepGoing = page.getByTestId("lesson-resume-keep-going");
    try {
      await keepGoing.waitFor({ timeout: 8_000 });
      await keepGoing.click();
    } catch {
      // No resume gate: the session opened straight into the shell.
    }
    await Promise.race([
      page.locator('[data-testid="lesson-shell-root"]').waitFor({ timeout: 120_000 }),
      page.locator("main [role='alert']").first().waitFor({ timeout: 120_000 }),
    ]).catch(() => undefined);
    warmed = await page.locator('[data-testid="lesson-shell-root"]').isVisible();
  }
  await context.close();
  expect(warmed, "/learner/stage/nova never rendered the lesson shell after warm-up visits").toBeTruthy();
});

test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function learnerContext(browser: Browser, baseURL: string, learnerId?: string) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const role: Role = "learner";
  const [name, value] = mintCookie(role, learnerId).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

/** Opens Nova's lesson, taking the resume offer when the runtime shows one. */
async function openLesson(page: Page): Promise<void> {
  await page.goto("/learner/stage/nova");
  // Semantic state contract: lifecycle waits ride stable ids, never copy.
  const keepGoing = page.getByTestId("lesson-resume-keep-going");
  try {
    await keepGoing.waitFor({ timeout: 8_000 });
    await keepGoing.click();
  } catch {
    // No resume gate: the session opened straight into the shell.
  }
  await page.locator('[data-testid="lesson-shell-root"]').waitFor({ timeout: 60_000 });
}

test("the support tray keeps its FAB contract, shows every floor item, and Escape returns focus", async ({
  browser,
  baseURL,
}) => {
  // The stage route pays three on-demand compiles on a cold dev server (the
  // page, prepare, focus session: 45s+ together); the warm-up above absorbs
  // them, and the budgets below still cover a cold first paint.
  test.slow();
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await openLesson(page);

  // The FAB renders only once prepare has answered (a server round-trip that
  // compiled for 11.7s in run 41942629958 and expired this expect's 15s
  // default on the first attempt); give the first paint the cold budget.
  const fab = page.getByRole("button", { name: /support/i }).first();
  await expect(fab).toBeVisible({ timeout: COLD_COMPILE_MS });
  await expect(fab).toHaveAttribute("aria-expanded", "false");

  await fab.click();
  await expect(fab).toHaveAttribute("aria-expanded", "true");

  // AT LEAST the nine floor items, each on its canonical tray id and each
  // carrying the real EN copy. Labels are always words, never emoji alone.
  for (const item of TRAY_FLOOR) {
    const row = page.locator(`[data-tray-id="${item.id}"]`);
    await expect(row, `floor item ${item.id} renders`).toBeVisible();
    await expect(row, `floor item ${item.id} carries its EN label`).toContainText(item.label);
  }
  // The pinned emergency row rides along, never gated.
  await expect(page.locator('[data-tray-id="emergency_help"]')).toBeVisible();
  await expect(page.locator('[data-tray-id="emergency_help"]')).toContainText(
    EN.learner.focus.emergency,
  );

  await page.keyboard.press("Escape");
  await expect(fab).toHaveAttribute("aria-expanded", "false");
  const focusReturned = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    const name = (el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim();
    return Boolean(el && el.tagName === "BUTTON" && /support/i.test(name));
  });
  expect(focusReturned, "Escape returns focus to the Support FAB").toBe(true);
  await context.close();
});
