import { test, expect, type Browser } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { LEARNER_ID, mintCookie, type Role } from "../../utils/session";
import { UI_LEARNER } from "../../utils/ui-login";
import { waitForSettledLearnerShell } from "../../utils/learner-shell";

/**
 * Day-One Adaptive Intelligence — deterministic production captures
 * (design_handoff_aivo_day_one_intelligence deliverable 35: captures from the
 * PRODUCTION implementation, not the prototype).
 *
 * Writes numbered PNGs into design_handoff_aivo_day_one_intelligence/
 * production-captures/ at the required viewports (1440 desktop / 768 tablet
 * portrait / 390 phone).
 *
 * Provenance (stated, per the honest-evidence rule): the app, routes, and
 * components are the real production implementation; the PLAN/RETENTION
 * payloads are route-mocked fixtures because the seeded demo learner has no
 * lesson history for the composer to draw on — so these captures are
 * VERIFIED-AGAINST-MOCK visual evidence for the frontend slices, matching
 * the mock provenance recorded in IMPLEMENTATION-STATUS.md. The 90-real
 * capture uses NO mocks: it shows whatever the seeded state truthfully
 * renders (the W1 home fallback when no plan data exists).
 */

const OUT = path.resolve(
  process.env.LEARNER_TODAY_CAPTURE_OUT ??
    path.resolve(__dirname, "../../..", "design_handoff_aivo_day_one_intelligence", "production-captures"),
);

let appUp = false;
test.beforeAll(async ({ request }) => {
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }

  if (appUp && !process.env.E2E_BASE_URL) {
    // Compile /learner's data routes in setup, not under the page's own reads.
    // plan-list renders only once the presentation read
    // (/api/parent/learners/[id]) succeeds, and the client gives that read
    // READ_TIMEOUT_MS (15s) with no retry. Run #3449 compiled that route in
    // 33.5s, queued behind a 65s /api/learner-analytics compile, so the read
    // timed out, the gate stayed on the fallback home, and no budget on
    // plan-list could rescue the attempt or its retry. Sequential, so each
    // compile runs alone; GET on the POST-only route returns 405 without
    // recording anything.
    test.setTimeout(420_000);
    const routes: [string, number][] = [
      ["/learner", 200],
      [`/api/parent/learners/${LEARNER_ID}`, 200],
      [`/api/learner/lesson-runs/${LEARNER_ID}`, 200],
      [`/api/learner/mission?learnerId=${LEARNER_ID}`, 200],
      ["/api/learner-analytics", 405],
    ];
    for (const [route, status] of routes) {
      const response = await request.get(route, {
        headers: { cookie: mintCookie("learner", LEARNER_ID) },
        timeout: 180_000,
        maxRedirects: 0,
      });
      expect(response.status(), `local module preflight: ${route}`).toBe(status);
    }
  }
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function learnerContext(
  browser: Browser,
  baseURL: string,
  viewport: { width: number; height: number },
  userId?: string,
) {
  const context = await browser.newContext({ viewport });
  const role: Role = "learner";
  const learnerId = userId ?? UI_LEARNER.id;
  const learnerName = learnerId === "maya" ? "Maya Chen" : UI_LEARNER.name;
  const [name, value] = mintCookie(role, learnerId, learnerName).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

const tutor = { id: "spark", name: "Spark", emoji: "🔬", color: "#F59E0B", tint: "#FFFBEB", subjectLabel: "Science" };
const nova = { id: "nova", name: "Nova", emoji: "🔢", color: "#7C3AED", tint: "#F5F3FF", subjectLabel: "Math" };
const sage = { id: "sage", name: "Sage", emoji: "📚", color: "#10B981", tint: "#ECFDF5", subjectLabel: "Reading & Writing" };
const harmony = { id: "harmony", name: "Harmony", emoji: "💚", color: "#14B8A6", tint: "#F0FDFA", subjectLabel: "Feelings & Friends" };

const plan = {
  status: "success",
  data: {
    state: "live",
    asOf: "2026-08-27T12:00:00.000Z",
    data: {
      planId: "plan_1",
      greetingName: "Maya",
      ageBand: "older",
      estMinutesTotal: 21,
      sourceState: "live",
      items: [
        {
          id: "resume:s1", kind: "resume", tutor: nova, title: "Multiplying fractions with area models",
          estMinutes: 8, modes: ["type"], required: false, itemState: "ready", href: "/learner/stage/nova",
          whyThis: {
            sections: [
              { headingKey: "toward", body: "You can multiply fractions using a picture." },
              { headingKey: "whyNow", bodyKey: "resumeWhyNow" },
              { headingKey: "unchanged", bodyKey: "unchangedGoal" },
            ],
            evidence: [], choices: [], footerKey: "planSafe", ctaLabelKey: "startNow",
          },
        },
        {
          id: "review:rc1", kind: "review", tutor, title: "Water cycle quick check",
          estMinutes: 3, modes: ["type"], required: false, itemState: "ready", href: "/learner/review/rc1",
          whyThis: {
            sections: [
              { headingKey: "toward", bodyKey: "reviewToward", params: { subject: "Science" } },
              { headingKey: "whyNow", bodyKey: "reviewWhyNow", params: { days: 5 } },
              { headingKey: "help", bodyKey: "reviewHelp" },
              { headingKey: "unchanged", bodyKey: "unchangedGoal" },
            ],
            evidence: [], choices: [], footerKey: "reviewShort", ctaLabelKey: "startNow",
          },
        },
        {
          id: "choice:sage", kind: "choice", tutor: sage, titleKey: "choicePick",
          estMinutes: 8, modes: ["type"], required: false, itemState: "ready", href: null,
          whyThis: {
            sections: [
              { headingKey: "toward", bodyKey: "choiceToward" },
              { headingKey: "whyNow", bodyKey: "choiceWhyNow" },
              { headingKey: "unchanged", bodyKey: "unchangedGoal" },
            ],
            evidence: [],
            choices: [
              { id: "sage", emoji: "📚", title: "Sage", subtitle: "Reading & Writing" },
              { id: "spark", emoji: "🔬", title: "Spark", subtitle: "Science" },
            ],
            footerKey: "planSafe", ctaLabelKey: "choose",
          },
        },
        {
          id: "reset:calm", kind: "reset", tutor: harmony, titleKey: "resetBreak",
          estMinutes: 2, modes: ["type"], required: false, itemState: "ready", href: "/learner/calm",
          whyThis: {
            sections: [
              { headingKey: "toward", bodyKey: "resetToward" },
              { headingKey: "whyNow", bodyKey: "resetWhyNow" },
              { headingKey: "unchanged", bodyKey: "unchangedGoal" },
            ],
            evidence: [], choices: [], footerKey: "planSafe", ctaLabelKey: "startNow",
          },
        },
      ],
    },
  },
};

const check = {
  status: "success",
  data: {
    state: "live",
    data: {
      id: "rc1", tutor, delayDays: 5, estMinutes: 3,
      prompt: "Where does the water in clouds mostly come from?",
      choices: [
        { id: "c0", label: "Evaporation" },
        { id: "c1", label: "Rain falling up" },
        { id: "c2", label: "Only plants" },
      ],
      answered: false, outcome: null,
    },
  },
};

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "768", width: 768, height: 1024 },
  { name: "375", width: 375, height: 812 },
  { name: "390", width: 390, height: 844 },
] as const;

for (const vp of VIEWPORTS) {
  test(`captures — Today plan @${vp.name}`, async ({ browser, baseURL }) => {
    // The first viewport pays the shard's cold compiles of /learner and its
    // data routes; run #3443 measured /api/learner/lesson-runs at 24.9s and
    // /api/learner-analytics at 63.8s on a loaded runner, past the old 45s
    // wait on both the attempt and its retry. Same budget as the tutor
    // entitlement and learner sign-in journeys; the assertions are unchanged.
    test.setTimeout(240_000);
    const context = await learnerContext(
      browser,
      baseURL!,
      vp,
      vp.name === "375" ? "maya" : undefined,
    );
    const page = await context.newPage();
    await page.route("**/api/learn/plan/today", (r) => r.fulfill({ json: plan }));
    await page.goto("/learner");
    await waitForSettledLearnerShell(page, vp.name === "375" ? "Maya Chen" : UI_LEARNER.name);
    // plan-list waits on the presentation read (/api/parent/learners/[id]); the
    // first hit in a shard pays that route's dev-server compile (run #2905: 12s
    // + 14.7s for lesson-runs), which is a cold path, not a product failure.
    await expect(page.getByTestId("plan-list")).toBeVisible({ timeout: 180_000 });
    if (vp.name === "375") {
      await expect(page.getByRole("button", { name: "Maya Chen" }).locator("[data-initials]"))
        .toHaveAttribute("data-initials", "MC");
    }
    await page.screenshot({ path: path.join(OUT, `01-today-plan-${vp.name}.png`), fullPage: true });
    if (vp.name === "1440") {
      await page.getByTestId("plan-card-review").getByRole("button", { name: "Why this next?" }).click();
      await expect(page.getByRole("dialog", { name: "Why this next" })).toBeVisible();
      await page.screenshot({ path: path.join(OUT, `02-why-this-drawer-${vp.name}.png`), fullPage: true });
    }
    await context.close();
  });
}

test("disabled-looking Find a lesson control has sufficient text contrast", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!, { width: 375, height: 812 });
  const page = await context.newPage();
  await page.route("**/api/learn/plan/today", (r) => r.fulfill({ json: plan }));
  await page.goto("/learner");
  await waitForSettledLearnerShell(page, UI_LEARNER.name);
  const intake = page.getByTestId("topic-intake");
  await expect(intake).toBeVisible();
  const submit = page.getByTestId("topic-intake-submit");
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  expect(await submit.evaluate((button: HTMLButtonElement) => button.disabled)).toBe(false);
  const axe = await new AxeBuilder({ page })
    .include('[data-testid="topic-intake"]')
    .withRules(["color-contrast"])
    .analyze();
  expect(axe.violations).toEqual([]);
  await context.close();
});

test("captures — review question + server-scored result @1440", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!, { width: 1440, height: 900 });
  const page = await context.newPage();
  await page.route("**/api/learn/retention/checks/rc1", (r) => r.fulfill({ json: check }));
  await page.route("**/api/learn/retention/checks/rc1/respond", (r) =>
    r.fulfill({
      json: {
        status: "success",
        data: {
          receipt: { id: "OP-2", kind: "review.respond", actor: "learner", at: "2026-08-27T12:00:01.000Z" },
          outcome: { outcome: "remembered", nextReviewDays: 21, supportBody: null, attempt: 1 },
        },
      },
    }),
  );
  await page.goto("/learner/review/rc1");
  await waitForSettledLearnerShell(page, UI_LEARNER.name);
  await expect(page.getByTestId("review-choice-0")).toBeVisible();
  await page.screenshot({ path: path.join(OUT, "03-review-question-1440.png"), fullPage: true });
  await page.getByTestId("review-choice-0").click();
  await expect(page.getByTestId("review-result-remembered")).toBeVisible();
  await page.screenshot({ path: path.join(OUT, "04-review-remembered-1440.png"), fullPage: true });
  await context.close();
});

test("captures — unavailable home @375", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!, { width: 375, height: 812 });
  const page = await context.newPage();
  const unavailable = {
    error: { code: "SERVICE_UNAVAILABLE", message: "The service is unavailable." },
  };
  await page.route("**/api/learner/mission**", (route) =>
    route.fulfill({ status: 503, json: unavailable }),
  );
  await page.route("**/api/parent/learners/**", (route) =>
    route.fulfill({ status: 503, json: unavailable }),
  );
  await page.route("**/api/learner/lesson-runs/**", (route) =>
    route.fulfill({ json: { status: "success", data: [] } }),
  );
  await page.goto("/learner");
  // This capture deliberately exercises the unresolved safe-unknown shell.
  await expect(page.getByText(/All the helps are on today/i)).toBeVisible();
  await expect(page.getByTestId("lesson-shell-root")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Choose a lesson" })).toHaveCount(1, {
    timeout: 60_000,
  });
  await page.screenshot({ path: path.join(OUT, "05-unavailable-375.png"), fullPage: true });
  await context.close();
});

test("captures — real seeded state, no mocks (honest fallback) @1440", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!, { width: 1440, height: 900 });
  const page = await context.newPage();
  await page.goto("/learner");
  await waitForSettledLearnerShell(page, UI_LEARNER.name);
  await expect(page.locator("main#main")).toBeVisible();
  await page.screenshot({ path: path.join(OUT, "05-real-seeded-state-1440.png"), fullPage: true });
  await context.close();
});
