import { test, expect, type Browser } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Tutor catalog & entitlement state contract (design/e2e-state-contracts
 * docs 03 + 09 + 10 §A-S2), asserted by ids and data-* only — never copy.
 *
 *   • the shelf mounts `tutors-root-<state>` (+ data-state);
 *   • every card mounts `tutors-card-<slug>` plus EXACTLY ONE of
 *     `-unlocked` / `-locked`;
 *   • a locked tutor's tree contains NO `lesson-start-cta` node (absent,
 *     not hidden/disabled) — proven on the locked preview, the surface that
 *     owns the start affordance;
 *   • the unlocked preview carries exactly one `lesson-start-cta` with a
 *     machine-readable `data-cta-kind`.
 *
 * liam is the seeded Free-plan learner: nova + sage are truthfully unlocked
 * (core), every other tutor is truthfully locked — so both card states and
 * both preview states are reachable without stubbing a route.
 */

const LEARNER_ID = "liam";
const ALL_SLUGS = [
  "atlas", "cadence", "chrono", "compass", "echo", "forge", "harmony",
  "lingua", "muse", "nova", "pixel", "sage", "spark", "vigor",
] as const;

let appUp = false;

// Dev-server cold compiles are paid on first hit: the shelf mounts only after
// /learner/stages AND its data routes (lesson-shell tutors, lesson runs,
// billing usage/plan, parent learner, learner analytics) compile. Run #3441
// measured /api/billing/learners/[id]/usage at 38.6s and /api/learner-analytics
// at 60.1s; run #3463 then timed the shelf's first paint past even a 180s
// budget because the compiles stacked under the page's SEQUENTIAL client fetch
// chain (entitlements 503 → plan fallback) on the loaded runner. So the
// compiles are paid HERE, in beforeAll, by hitting every involved route once
// before any assertion clock starts; the budgets stay as margin for the
// runner's load, and the assertions are unchanged.
test.describe.configure({ timeout: 300_000 });
const FIRST_PAINT_MS = 240_000;

test.beforeAll(async ({ request }) => {
  test.setTimeout(900_000); // the warm-up pays every cold compile serially
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
  if (!appUp) return;
  // Warm the dev-server compiles outside the assertion budget. Failures are
  // fine (503 routes still compile); only the compile cost matters.
  for (const path of [
    "/learner/stages?all=1",
    `/learner/stages/spark`,
    `/learner/stages/nova`,
    `/api/billing/learners/${LEARNER_ID}/plan`,
    `/api/billing/learners/${LEARNER_ID}/usage`,
    `/api/parent/learners/${LEARNER_ID}`,
    `/api/learner/lesson-runs/${LEARNER_ID}`,
    "/api/lesson-shell/tutors",
  ]) {
    await request.get(path, { timeout: 120_000 }).catch(() => undefined);
  }
});

test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function learnerContext(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const role: Role = "learner";
  const [name, value] = mintCookie(role, LEARNER_ID).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

test("the shelf mounts tutors-root-ready and every card carries exactly one entitlement state", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto("/learner/stages?all=1");

  await page.getByTestId("tutors-root-ready").waitFor({ timeout: FIRST_PAINT_MS });
  await expect(page.getByTestId("tutors-root-ready")).toHaveAttribute("data-state", "ready");

  for (const slug of ALL_SLUGS) {
    const card = page.getByTestId(`tutors-card-${slug}`);
    await expect(card, `card ${slug}`).toHaveCount(1);
    const unlocked = await page.getByTestId(`tutors-card-${slug}-unlocked`).count();
    const locked = await page.getByTestId(`tutors-card-${slug}-locked`).count();
    expect(unlocked + locked, `${slug} must carry exactly one entitlement state`).toBe(1);
  }

  // Free plan truth: the two core tutors are unlocked; at least one expansion
  // tutor renders locked (fail-closed proof rides the preview test below).
  await expect(page.getByTestId("tutors-card-nova-unlocked")).toHaveCount(1);
  await expect(page.getByTestId("tutors-card-sage-unlocked")).toHaveCount(1);
  expect(await page.locator('[data-testid$="-locked"][data-testid^="tutors-card-"]').count()).toBeGreaterThan(0);

  await context.close();
});

test("a locked tutor renders tutor-preview-locked with NO lesson-start-cta node", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto("/learner/stages/spark"); // spark: expansion tutor, locked on Free

  await page.getByTestId("tutor-preview-locked").waitFor({ timeout: FIRST_PAINT_MS });
  // Absent — not hidden, not disabled.
  await expect(page.getByTestId("lesson-start-cta")).toHaveCount(0);
  await expect(page.getByTestId("preview-locked-ask")).toBeVisible();

  await context.close();
});

test("an unlocked tutor renders tutor-preview-ready with exactly one machine-readable start CTA", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto("/learner/stages/nova");

  await page.getByTestId("tutor-preview-ready").waitFor({ timeout: FIRST_PAINT_MS });
  const cta = page.getByTestId("lesson-start-cta");
  await expect(cta).toHaveCount(1);
  const kind = await cta.getAttribute("data-cta-kind");
  expect(["continue", "jump-back-in", "meet", "made-for-you"]).toContain(kind);

  await context.close();
});
