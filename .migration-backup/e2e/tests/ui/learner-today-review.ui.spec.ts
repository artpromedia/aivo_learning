import { test, expect, type Browser } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Day-One Adaptive Intelligence — learner Today plan + Keep-It-Fresh review
 * (design_handoff_aivo_day_one_intelligence slices LEARNER-TODAY-01 /
 * WHYTHIS-02 / RETENTION-03).
 *
 * The plan/retention endpoints are route-mocked at the browser edge so the
 * journey pins the CONTRACT (envelope shapes, receipts, server-scored
 * outcomes) independent of seeded lesson history. VERIFIED-AGAINST-MOCK by
 * design — the composer's own behavior is pinned by the DB-backed vitest
 * suite (src/server/services/adaptive-plan/__tests__/composer.test.ts).
 *
 * Honesty rules pinned here:
 *   • plan unavailable → the existing real-state learner home renders (the
 *     deterministic safe fallback) — never a blank page, never a fake plan;
 *   • the review outcome renders only from the SERVER verdict;
 *   • a failed submit shows the explicit queued state with no outcome claim.
 */

let appUp = false;
test.beforeAll(async ({ request }) => {
  test.setTimeout(900_000); // the warm-up pays every cold compile serially
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
  if (!appUp) return;
  // Warm the dev-server compiles outside the assertion budget (run #3470's
  // shard 7: /learner + its data routes + /learner/review/[id] stacked past
  // the 60s budget on the loaded runner). Failures are fine — the compile
  // is the point.
  for (const path of [
    "/learner",
    "/learner/review/rc1",
    "/api/learner/lesson-runs/liam",
    "/api/parent/learners/liam",
    "/api/learner/mission?learnerId=liam",
    "/api/learn/plan/today",
  ]) {
    await request.get(path, { timeout: 120_000 }).catch(() => undefined);
  }
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function learnerContext(browser: Browser, baseURL: string) {
  const context = await browser.newContext();
  const role: Role = "learner";
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

const tutor = {
  id: "spark",
  name: "Spark",
  emoji: "🔬",
  color: "#F59E0B",
  tint: "#FFFBEB",
  subjectLabel: "Science",
};

const plan = {
  status: "success",
  data: {
    state: "live",
    asOf: "2026-08-27T12:00:00.000Z",
    data: {
      planId: "plan_1",
      greetingName: "Maya",
      ageBand: "older",
      estMinutesTotal: 8,
      sourceState: "live",
      items: [
        {
          id: "review:rc1",
          kind: "review",
          tutor,
          title: "Water cycle quick check",
          estMinutes: 3,
          modes: ["type"],
          required: false,
          itemState: "ready",
          href: "/learner/review/rc1",
          whyThis: {
            sections: [
              { headingKey: "toward", bodyKey: "reviewToward", params: { subject: "Science" } },
              { headingKey: "whyNow", bodyKey: "reviewWhyNow", params: { days: 5 } },
            ],
            evidence: [],
            choices: [],
            footerKey: "reviewShort",
            ctaLabelKey: "startNow",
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
      id: "rc1",
      tutor,
      delayDays: 5,
      estMinutes: 3,
      prompt: "Where does the water in clouds mostly come from?",
      choices: [
        { id: "c0", label: "Evaporation" },
        { id: "c1", label: "Rain falling up" },
        { id: "c2", label: "Only plants" },
      ],
      answered: false,
      outcome: null,
    },
  },
};

const receipt = (id: string, kind: string) => ({
  id,
  kind,
  actor: "learner",
  at: "2026-08-27T12:00:01.000Z",
});

// Cold-compile allowance: /learner, its data routes and /learner/review/[id]
// each pay a first-hit Next dev-server compile (measured 12–16s on a cold CI
// runner), so the two first paints get a wider budget than the 15s default.
const COLD_COMPILE_MS = 60_000;

test("today → why-this → review → server-scored remembered", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.route("**/api/learn/plan/today", (r) => r.fulfill({ json: plan }));
  await page.route("**/api/learn/plan/today/items/*/start", (r) =>
    r.fulfill({ json: { status: "success", data: { receipt: receipt("OP-1", "plan.item.start") } } }),
  );
  await page.route("**/api/learn/retention/checks/rc1", (r) => r.fulfill({ json: check }));
  await page.route("**/api/learn/retention/checks/rc1/respond", (r) =>
    r.fulfill({
      json: {
        status: "success",
        data: {
          receipt: receipt("OP-2", "review.respond"),
          outcome: { outcome: "remembered", nextReviewDays: 21, supportBody: null, attempt: 1 },
        },
      },
    }),
  );

  await page.goto("/learner");
  await expect(page.locator('[data-plan-item-id="review:rc1"]')).toBeVisible({ timeout: COLD_COMPILE_MS });
  await page.getByRole("button", { name: "Why this next?" }).click();
  await expect(page.getByRole("dialog", { name: "Why this next" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Why this next" })).toBeHidden();
  // Navigation CTAs are real links (a11y: the mission CTA is an anchor).
  await page.getByRole("link", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/learner\/review\/rc1/, { timeout: COLD_COMPILE_MS });
  await page.getByTestId("review-choice-0").click({ timeout: COLD_COMPILE_MS });
  await expect(page.getByTestId("review-result-remembered")).toBeVisible();
  await expect(page.locator('[data-receipt-id="OP-2"]')).toBeVisible();
  await context.close();
});

test("failed submit → explicit queued state, no outcome claim", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.route("**/api/learn/retention/checks/rc1", (r) => r.fulfill({ json: check }));
  await page.route("**/api/learn/retention/checks/rc1/respond", (r) => r.abort("connectionfailed"));

  await page.goto("/learner/review/rc1");
  await page.getByTestId("review-choice-0").click();
  await expect(page.getByTestId("review-queued")).toBeVisible();
  await expect(page.getByTestId("review-result-remembered")).toHaveCount(0);
  await context.close();
});

test("plan endpoint missing → the real-state home fallback renders, no crash", async ({
  browser,
  baseURL,
}) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.route("**/api/learn/plan/today", (r) =>
    r.fulfill({ status: 404, json: { status: "error", error: { code: "NOT_FOUND", message: "" } } }),
  );
  await page.goto("/learner");
  // The W1 home's main landmark renders (its own data may load or degrade
  // honestly); the Today plan surface never fabricates.
  await expect(page.locator("main#main")).toBeVisible();
  await expect(page.getByTestId("plan-list")).toHaveCount(0);
  await context.close();
});
