import { test, expect, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintCookie, type Role } from "../../utils/session";
import { openLessonReady } from "../../utils/learner-shell";

/**
 * Aivo redesign W2 — accessibility checks for the adaptive lesson shell and
 * the three flagship workbenches (design_handoff_aivo_redesign W6 §7).
 *
 *   • axe-core WCAG 2.x A/AA scan of a real prepared session for Nova
 *     (math), Sage (reading) and Echo (speech)
 *   • main landmark + a single h1 per shell
 *   • the ONE consolidated Support control: labelled, announces its expanded
 *     state, opens a named surface, and every support inside it has a name
 *   • keyboard reaches the Support control with a visible focus ring
 *   • the step's visual carries a text equivalent (never pixels alone)
 *   • app navigation is out of the way during a session (W2: the lesson owns
 *     the frame; Save & exit is the way out)
 *
 * Automated checks complement — never replace — manual AT evidence
 * (packages/accessibility-evidence).
 */

/**
 * Each workbench is exercised as a learner really entitled to it: liam
 * (Free) owns Nova and Sage; Echo is a paid tutor liam's plan truthfully
 * locks, so its workbench runs through zoe, the seeded Premium learner.
 */
const TUTORS = [
  { tutorSlug: "nova", learnerId: "liam" },
  { tutorSlug: "sage", learnerId: "liam" },
  { tutorSlug: "echo", learnerId: "zoe" },
] as const;

/**
 * Per-test budget. The first test of a cold lane meets a dev server that is
 * still compiling the lesson routes: E2E run 43708297835 spent the whole
 * global 60 s there and passed on retry in 21 s. openLessonReady bounds its
 * own wait below this budget, so a lesson that never becomes ready fails
 * with the helper's message (the last lesson state), not a generic timeout.
 */
const LESSON_TEST_TIMEOUT_MS = 120_000;
test.describe.configure({ timeout: LESSON_TEST_TIMEOUT_MS });

let appUp = false;

test.beforeAll(async ({ request, baseURL }) => {
  // Preparing three sessions and compiling the lesson page are this hook's
  // work, not the first test's.
  test.setTimeout(300_000);
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
  if (!appUp) return;
  // Idempotent: prepare resumes an existing in_progress session for the tutor.
  for (const { tutorSlug, learnerId } of TUTORS) {
    const [name, value] = mintCookie("learner", learnerId).split("=");
    await request.post(`${baseURL}/api/lesson-shell/prepare`, {
      headers: { cookie: `${name}=${value}`, "content-type": "application/json" },
      data: { learnerId, tutorSlug, mode: "lesson" },
    });
  }
  // Warm the lesson page route once, so its dev compile is not charged to
  // the first test. A failure here is not hidden: the tests open the same
  // page and report what they see.
  const [name, value] = mintCookie("learner", TUTORS[0].learnerId).split("=");
  await request
    .get(`${baseURL}/learner/stage/${TUTORS[0].tutorSlug}`, {
      headers: { cookie: `${name}=${value}` },
      timeout: 240_000,
    })
    .catch((err: unknown) => console.log(`[w2-a11y] lesson route warm-up did not answer: ${String(err)}`));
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

/**
 * Opens the tutor's lesson and waits until it is READY (shared helper:
 * `lesson-shell-root[data-state]` is an in-step state and the resume offer,
 * when the runtime shows one, has been taken by id). Waiting for the root
 * alone acted on the preparing screen, which has no Support control (E2E
 * run 43692037348, the keyboard test below).
 */
async function openLesson(page: Page, tutorSlug: string): Promise<void> {
  await openLessonReady(page, tutorSlug);
}

test.describe("axe-core scan — lesson shell workbenches", () => {
  for (const { tutorSlug, learnerId } of TUTORS) {
    test(`${tutorSlug} shell has no serious/critical axe violations`, async ({ browser, baseURL }) => {
      const context = await learnerContext(browser, baseURL!, learnerId);
      const page = await context.newPage();
      await openLesson(page, tutorSlug);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      // Print each offending node IMMEDIATELY: the line reporter only prints
      // assertion detail in the end-of-run block, and runner-infrastructure
      // deaths have swallowed that block twice — the inline log is the only
      // record that survives a killed run.
      for (const v of serious) {
        for (const n of v.nodes) {
          console.log(`[axe:${tutorSlug}] ${v.id} :: ${n.target.join(" ")} :: ${n.html.slice(0, 200)}`);
        }
      }
      // Node selectors also ride the failure message: environment-sensitive
      // rules (target-size under a different Chromium's font metrics) are
      // only fixable when the red run names the exact elements.
      expect(
        serious.map(
          (v) =>
            `${v.id}: ${v.nodes.length} node(s) — ${v.help} — ` +
            v.nodes.map((n) => n.target.join(" ")).join(" | "),
        ),
      ).toEqual([]);
      await context.close();
    });

    test(`${tutorSlug} shell exposes a main landmark and one h1`, async ({ browser, baseURL }) => {
      const context = await learnerContext(browser, baseURL!, learnerId);
      const page = await context.newPage();
      await openLesson(page, tutorSlug);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.locator("h1")).toHaveCount(1);
      await context.close();
    });
  }
});

test("the Support control is labelled, announces its state, and names every support inside", async ({
  browser,
  baseURL,
}) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await openLesson(page, "nova");

  const fab = page.getByRole("button", { name: /support/i }).first();
  await expect(fab).toBeVisible();
  await expect(fab).toHaveAttribute("aria-expanded", "false");

  await fab.click();
  await expect(fab).toHaveAttribute("aria-expanded", "true");

  // Every control the tray offers must have an accessible name — an icon-only
  // support a screen-reader user cannot identify is not a support.
  const unnamed = await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("button"));
    return buttons
      .filter((b) => (b.offsetWidth || b.offsetHeight) > 0)
      .filter((b) => !(b.getAttribute("aria-label") ?? b.textContent ?? "").trim())
      .map((b) => b.outerHTML.slice(0, 120));
  });
  expect(unnamed).toEqual([]);

  await context.close();
});

test("keyboard reaches the Support control with a visible focus ring", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await openLesson(page, "nova");

  let onSupport = false;
  for (let i = 0; i < 60 && !onSupport; i++) {
    await page.keyboard.press("Tab");
    onSupport = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const name = (el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim();
      return Boolean(el && el.tagName === "BUTTON" && /support/i.test(name));
    });
  }
  expect(onSupport, "the Support control is keyboard reachable").toBe(true);

  const ring = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement as HTMLElement);
    return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
  });
  expect(ring.style).not.toBe("none");
  expect(ring.width).toBeGreaterThanOrEqual(2);
  await context.close();
});

// The "every visual carries a text equivalent" invariant is pinned
// deterministically at the unit level for ALL variants (bars + per-series
// color, the number-line switch, the reading passage, sentence, scene) in
// apps/web/src/components/learner/lesson-shell/StepVisualView.test.tsx. That
// coverage supersedes the old e2e smoke check here, which depended on the
// resumed step happening to carry a visual and otherwise skipped without ever
// asserting anything — evidence in name only.

test("app navigation stays out of the lesson frame", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await openLesson(page, "nova");
  // W2: the lesson owns the whole frame. The learner leaves through the
  // labelled Save & exit, not by wandering off mid-task through app tabs.
  await expect(page.getByRole("navigation", { name: /learner/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /save (&|and) exit/i }).first()).toBeVisible();
  await context.close();
});
