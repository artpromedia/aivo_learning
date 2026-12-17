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
//
// The warm-up runs AS LIAM (session cookie) and includes the BFF proxy. Every
// read the shelf issues goes through the generic /api/bff/[svc]/[...path]
// route first and only then falls back to its local route, and that proxy is
// its own compile unit: CI shard 8/8 had the dev server evict it and recompile
// it (12-16s) under the measured test. The browser's BFF reads then hit their
// 15s read deadline, listTutorsForLearner answered REQUEST_TIMEOUT — it falls
// back to the local plan only on SERVICE_UNCONFIGURED / SERVICE_UNREACHABLE —
// and the shelf settled on registry-unavailable, which never retries, so
// tutors-root-ready never mounted. Hitting the proxy here, with the cookie
// the page's reads carry, compiles it before the clock; its 503
// SERVICE_UNCONFIGURED answer is the expected one in this lane and is exactly
// what the page falls back from. The signed-in cookie also makes the page
// warm-up render the same /learner/stages?all=1 the test navigates to, not
// the anonymous redirect.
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
  // Warm the dev-server compiles outside the assertion budget, as the learner
  // the test signs in as. Failures are fine (503 routes still compile); only
  // the compile cost matters, so every response is awaited regardless of status.
  const headers = { cookie: mintCookie("learner", LEARNER_ID) };
  for (const path of [
    "/learner/stages?all=1",
    `/learner/stages/spark`,
    `/learner/stages/nova`,
    // The shelf's first-paint reads through the BFF proxy (lib/api viaService
    // + lesson-shell dual()): entitlements gates tutors-root-ready; the rest
    // shape the cards. One hit compiles the proxy route; the others are cheap.
    `/api/bff/tutor/api/tutors/entitlements/${LEARNER_ID}`,
    `/api/bff/billing/api/billing/learners/${LEARNER_ID}/plan`,
    `/api/bff/billing/api/billing/learners/${LEARNER_ID}/usage`,
    `/api/bff/family/api/family/learners/${LEARNER_ID}/detail`,
    `/api/bff/family/api/family/learners/${LEARNER_ID}/lesson-runs`,
    `/api/bff/engagement/api/engagement/learners/${LEARNER_ID}/levels`,
    "/api/bff/learning/api/learning/lesson-shell/tutors",
    `/api/bff/learning/api/learning/lesson-shell/tutors?learnerId=${LEARNER_ID}`,
    // Their local fallbacks, which answer in this lane.
    `/api/billing/learners/${LEARNER_ID}/plan`,
    `/api/billing/learners/${LEARNER_ID}/usage`,
    `/api/parent/learners/${LEARNER_ID}`,
    `/api/learner/lesson-runs/${LEARNER_ID}`,
    "/api/lesson-shell/tutors",
    `/api/lesson-shell/tutors?learnerId=${LEARNER_ID}`,
    // The learner shell's language-picker reads, issued on the same first
    // paint: left cold, their compile queues the shelf's reads behind it.
    "/api/public/locale-options?displayLocale=en",
    "/api/account/language-preferences",
  ]) {
    await request.get(path, { headers, timeout: 120_000 }).catch(() => undefined);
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

  const subjectsMode = (await page.getByTestId("subjects-browser").count()) > 0;
  if (subjectsMode) {
    // Subjects page (AIVO_FEATURE_LEARNER_SUBJECTS_V1 on): only openable
    // (entitled + available) subjects render. On Free plan (liam), nova (math)
    // and sage (reading, writing) are unlocked; locked expansion subjects stay hidden.
    await expect(page.getByTestId("subject-tile-math")).toHaveAttribute("data-entitlement", "unlocked");
    await expect(page.getByTestId("subject-tile-reading")).toHaveAttribute("data-entitlement", "unlocked");
    await expect(page.getByTestId("subject-tile-writing")).toHaveAttribute("data-entitlement", "unlocked");
    await expect(page.getByTestId("subject-tile-science")).toHaveCount(0);
    await expect(page.getByTestId("subject-tile-coding")).toHaveCount(0);
  } else {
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
  }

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
