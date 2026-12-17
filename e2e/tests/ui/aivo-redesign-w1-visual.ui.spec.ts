import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";
import { UI_LEARNER } from "../../utils/ui-login";
import { waitForSettledLearnerShell } from "../../utils/learner-shell";
import type { AvailabilityTutor } from "../../../apps/web/src/lib/api/effective-availability";
import type { TodayPlanApiVM } from "../../../apps/web/src/lib/api/adaptive-plan";

/**
 * Aivo redesign W1 visual matrix — learner home + tutor discovery.
 *
 * Implementation-side captures for the pixel-perfect redesign
 * (design_handoff_aivo_redesign/W1). Reference pixels for comparison live in
 * e2e/visual-references/aivo-redesign/w1 (captured from the prototypes by
 * capture-references.mjs); the goldens here pin the PRODUCTION rendering so
 * regressions against the implemented design fail CI.
 *
 * Gated on E2E_VISUAL=1 exactly like admin-visual-matrix.ui.spec.ts: goldens
 * are platform-renderer dependent and are produced on linux chromium.
 * First run: `E2E_VISUAL=1 npx playwright test --project=ui-chromium
 *   aivo-redesign-w1-visual --update-snapshots`.
 */

const visual = process.env.E2E_VISUAL === "1";
type TodayPlanResponse = {
  status: "success";
  data: {
    state: "live";
    data: TodayPlanApiVM;
    asOf?: string;
  };
};
let todayPlanFixture: TodayPlanResponse | undefined;

// Deterministic resume state: prepare a REAL lesson session using the same
// learner identity as the captures, then prove the run is readable before any
// screenshot is taken.
test.beforeAll(async ({ request, baseURL }) => {
  if (!visual) return;
  const [name, value] = mintCookie("learner", UI_LEARNER.id, UI_LEARNER.name).split("=");
  const cookie = `${name}=${value}`;
  const prepare = await request.post(`${baseURL}/api/lesson-shell/prepare`, {
    headers: { cookie, "content-type": "application/json" },
    data: { learnerId: UI_LEARNER.id, tutorSlug: "nova", mode: "lesson" },
  });
  const prepareBody = await prepare.text();
  console.info(
    `[W1 fixture] learner=${UI_LEARNER.id} name=${UI_LEARNER.name} prepare status=${prepare.status()} body=${prepareBody}`,
  );
  expect(prepare.ok(), "preparing the Nova lesson run must succeed").toBeTruthy();

  const presentationResponse = await request.get(
    `${baseURL}/api/parent/learners/${UI_LEARNER.id}`,
    { headers: { cookie } },
  );
  const presentationBody = await presentationResponse.text();
  console.info(
    `[W1 fixture] learner=${UI_LEARNER.id} presentation status=${presentationResponse.status()} body=${presentationBody}`,
  );
  expect(presentationResponse.ok(), "the learner presentation must be readable").toBeTruthy();
  const presentationPayload = JSON.parse(presentationBody) as {
    data?: { functioningLevel?: number };
  };
  expect(presentationPayload.data?.functioningLevel).toBe(2);

  const supportResponse = await request.get(
    `${baseURL}/api/assessments/accessibility-preferences/${UI_LEARNER.id}`,
    { headers: { cookie } },
  );
  const supportBody = await supportResponse.text();
  console.info(
    `[W1 fixture] learner=${UI_LEARNER.id} accessibility-preferences status=${supportResponse.status()} body=${supportBody}`,
  );
  expect(supportResponse.ok(), "the learner support preferences must be readable").toBeTruthy();
  const supportPayload = JSON.parse(supportBody) as {
    data?: { prefs?: unknown };
  };
  expect(supportPayload.data?.prefs).toBeNull();

  const runsResponse = await request.get(
    `${baseURL}/api/learner/lesson-runs/${UI_LEARNER.id}`,
    { headers: { cookie } },
  );
  const runsBody = await runsResponse.text();
  console.info(
    `[W1 fixture] learner=${UI_LEARNER.id} lesson-runs status=${runsResponse.status()} body=${runsBody}`,
  );
  expect(runsResponse.ok(), "the learner must be able to read lesson runs").toBeTruthy();
  const runsPayload = JSON.parse(runsBody) as {
    data?: Array<{ learnerId?: string; tutorId?: string; status?: string }>;
  };
  expect(runsPayload.data).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        learnerId: UI_LEARNER.id,
        tutorId: "nova",
        status: "in_progress",
      }),
    ]),
  );

  const planResponse = await request.get(`${baseURL}/api/learn/plan/today`, {
    headers: { cookie },
  });
  const planBody = await planResponse.text();
  console.info(
    `[W1 fixture] learner=${UI_LEARNER.id} today-plan status=${planResponse.status()} body=${planBody}`,
  );
  expect(planResponse.ok(), "the learner Today Plan must be readable").toBeTruthy();
  const planPayload = JSON.parse(planBody) as TodayPlanResponse;
  expect(planPayload.status).toBe("success");
  expect(planPayload.data.state).toBe("live");
  expect(planPayload.data.data.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: "resume",
        title: "Comparing fractions",
        tutor: expect.objectContaining({ id: "nova" }),
      }),
    ]),
  );
  // The isolated web server has no FAMILY_SVC_URL; this UI fixture simulates
  // the settled plan read when the family day-context source is available.
  todayPlanFixture = {
    ...planPayload,
    data: {
      ...planPayload.data,
      data: {
        ...planPayload.data.data,
        workloadSourceState: "live",
      },
    },
  };
});

// W1 required responsive references (handoff): four web-capturable sizes plus
// both phone widths. 1194/834 tablet behavior is web-rendered at those widths.
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1194, height: 834 },
  { width: 834, height: 1100 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
];

const SCREENS: { slug: string; path: string }[] = [
  { slug: "home", path: "/learner" },
  { slug: "discovery", path: "/learner/stages" },
];

async function signInAsLearner(context: BrowserContext, baseURL: string): Promise<void> {
  const role: Role = "learner";
  const [name, value] = mintCookie(role, UI_LEARNER.id, UI_LEARNER.name).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

async function fulfillTutorAvailability(page: Page): Promise<{ settled: Promise<void> }> {
  let fulfilled = 0;
  let resolveSettled!: () => void;
  const settled = new Promise<void>((resolve) => {
    resolveSettled = resolve;
  });
  await page.route("**/api/bff/tutor/api/tutors/*/availability*", async (route) => {
    const url = new URL(route.request().url());
    const tutorKey = decodeURIComponent(url.pathname.split("/").at(-2)!);
    const response: AvailabilityTutor = {
      tutorKey,
      gradeBand: url.searchParams.get("gradeBand"),
      content: { state: "available", sources: ["cms:reviewed"] },
      agenticSession: {
        state: "disabled",
        reason: "tutorAgenticMode flag off",
        stage: null,
        rolloutPercent: null,
      },
      tools: [],
      session: { state: "allowed" },
      asOf: new Date().toISOString(),
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(response),
    });
    fulfilled += 1;
    if (fulfilled >= 14) resolveSettled();
  });
  return { settled };
}

test.describe("aivo redesign W1 visual matrix", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");

  for (const screen of SCREENS) {
    for (const vp of VIEWPORTS) {
      test(`${screen.slug} @ ${vp.width}x${vp.height}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          reducedMotion: "reduce",
        });
        await signInAsLearner(context, baseURL!);
        const page = await context.newPage();
        let availabilityFixture: { settled: Promise<void> } | undefined;
        if (screen.slug === "discovery") {
          test.setTimeout(120_000);
          availabilityFixture = await fulfillTutorAvailability(page);
        } else {
          await page.route("**/api/learn/plan/today", async (route) => {
            if (!todayPlanFixture) throw new Error("the Today Plan fixture was not prepared");
            await route.fulfill({
              status: 200,
              contentType: "application/json",
              body: JSON.stringify(todayPlanFixture),
            });
          });
        }
        await page.goto(screen.path);
        await waitForSettledLearnerShell(page, UI_LEARNER.name);
        if (screen.slug === "discovery") {
          await page
            .locator('[data-testid="tutors-availability-notice"][data-state="loading"]')
            .waitFor({ state: "detached", timeout: 45_000 });
          await page.getByTestId("tutors-root-loading").waitFor({
            state: "detached",
            timeout: 45_000,
          });
          await page.getByTestId("tutors-root-ready").waitFor({
            state: "visible",
            timeout: 45_000,
          });
          // The Continue-with card: the resume link to Nova's SHELL route,
          // carrying the continue CTA by id; its title is the prepared run's.
          const continueCard = page
            .locator('a[href="/learner/stage/nova"]')
            .filter({ has: page.locator('[data-testid="lesson-start-cta"][data-cta-kind="continue"]') });
          await continueCard.waitFor({ state: "visible", timeout: 45_000 });
          await expect(continueCard).toContainText("Math · Comparing fractions");
          await availabilityFixture?.settled;
        } else {
          await page.getByTestId("plan-card-resume").waitFor({
            state: "visible",
            timeout: 45_000,
          });
          const resumeCard = page.getByTestId("plan-card-resume");
          await expect(resumeCard).toContainText(/finish what you started/i);
          await expect(resumeCard).toContainText("Math");
          await expect(resumeCard).toContainText("Comparing fractions");
          await expect(resumeCard.getByRole("link", { name: "Resume" })).toBeVisible();
          await expect(page.locator("[data-primary-action]")).toHaveCount(1);
          await expect(page.locator("main h1")).toContainText("Liam");
        }
        // Deterministic content: seeded demo tenant (liam). Greeting varies by
        // clock, so it is masked; everything else must be pixel-stable.
        await page.evaluate(async () => {
          await document.fonts.ready;
          // Deterministic pixels: every image fully loaded + decoded — <img>
          // elements AND CSS background-image urls (TutorAvatar paints its PNG
          // as a background, which document.images never covers).
          const waits = Array.from(document.images).map((img) =>
            img.complete ? img.decode().catch(() => {}) : new Promise((done) => { img.onload = img.onerror = done; }),
          );
          const bgUrls = new Set<string>();
          for (const el of document.querySelectorAll("*")) {
            const bg = getComputedStyle(el).backgroundImage;
            for (const m of bg.matchAll(/url\("?([^")]+)"?\)/g)) bgUrls.add(m[1]);
          }
          for (const url of bgUrls) {
            waits.push(
              new Promise((done) => {
                const probe = new Image();
                probe.onload = probe.onerror = done;
                probe.src = url;
                if (probe.complete) done(undefined);
              }),
            );
          }
          await Promise.all(waits);
        });
        await expect(page).toHaveScreenshot(`w1-${screen.slug}-${vp.width}.png`, {
          fullPage: true,
          animations: "disabled",
          mask: [page.locator("[data-visual-mask]")],
          maxDiffPixelRatio: 0.003,
        });
        await context.close();
      });
    }
  }
});
