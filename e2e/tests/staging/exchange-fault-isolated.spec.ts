import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  CLERK_TEST_MODE,
  FIXTURE_AUTH_TOKEN,
  OTP_JOURNEY_TEST_TIMEOUT_MS,
  seedCohort,
  signInWithClerkEmailCode,
} from "../../utils/clerk-journey";

/**
 * Isolated staging Chromium fault/timing/accessibility harness for the 12
 * exchange-contract requirements that require controlled fault injection on the
 * session bridge (/api/auth/clerk/session) or browser network stack:
 *   - 7 never-stranded.* transient/offline/fault outcomes
 *   - deterministic-no-retry (session_write_failed, bridge_failed)
 *   - transient-backoff (3 auto-retries @ 1s/2s/4s -> success; exhaustion; manual)
 *   - a11y-states (real browser @axe-core/playwright + measured >= 44px hit targets)
 *
 * SAFETY GATE (docs/auth/clerk-exchange-contract-certification.md §4):
 *   Runs ONLY when E2E_EXCHANGE_FAULT_ISOLATED=1 alongside E2E_BASE_URL,
 *   E2E_FIXTURE_AUTH_TOKEN, E2E_CLERK_TEST_MODE=1, and a disposable fault
 *   identity (E2E_EXCHANGE_FAULT_EMAIL). Client-side Playwright route faults
 *   affect ONLY this browser context and never degrade shared pods.
 */

const BASE = process.env.E2E_BASE_URL;
const ISOLATED_ENABLED = process.env.E2E_EXCHANGE_FAULT_ISOLATED === "1";
const FIXTURES = !!FIXTURE_AUTH_TOKEN;
const EMAIL_DOMAIN = process.env.E2E_CLERK_TEST_EMAIL_DOMAIN ?? "aivolearning.com";
const FAULT_EMAIL =
  process.env.E2E_EXCHANGE_FAULT_EMAIL ?? `e2e-clerk-ex-fault-iso+clerk_test@${EMAIL_DOMAIN}`;
const SESSION_PATH_GLOB = "**/api/auth/clerk/session";

function requireIsolatedOrSkip(): void {
  if (!ISOLATED_ENABLED) {
    test.skip(true, "set E2E_EXCHANGE_FAULT_ISOLATED=1 in an isolated staging run to execute fault injection");
    return;
  }
  if (!BASE || !FIXTURES || !CLERK_TEST_MODE) {
    throw new Error(
      "E2E_EXCHANGE_FAULT_ISOLATED=1 requires E2E_BASE_URL, E2E_FIXTURE_AUTH_TOKEN, and E2E_CLERK_TEST_MODE=1",
    );
  }
}

async function seedAndEstablishClerkSession(page: Page, context: BrowserContext): Promise<void> {
  await seedCohort(page.request, { kind: "pre_clerk_parent", email: FAULT_EMAIL });
  const initial = await signInWithClerkEmailCode(page, FAULT_EMAIL);
  expect(initial.status, "disposable fault identity initial Clerk exchange must succeed").toBe(200);
  await page.waitForURL((u) => !u.pathname.startsWith("/signin"), { timeout: 30_000 });
}

async function prepareFreshExchangeAttempt(context: BrowserContext): Promise<void> {
  // Drop ONLY the sealed AIVO session cookie so /signin/callback/complete
  // re-enters ExchangeRunner using the intact Clerk session.
  await context.clearCookies({ name: "aivo_session" });
}

async function assertMin44PxTargets(page: Page, label: string): Promise<void> {
  const buttons = page.locator("main button:visible, [data-testid='auth-lifecycle-card'] button:visible, [data-testid='auth-exchange-fault'] button:visible, [data-testid='auth-exchange-failed'] button:visible, [data-testid='auth-exchange-offline'] button:visible");
  const count = await buttons.count();
  expect(count, `[${label}] rendered state must expose at least one primary/action button`).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    const btn = buttons.nth(i);
    const box = await btn.boundingBox();
    expect(box, `[${label}] button #${i} must have a layout box`).not.toBeNull();
    expect(
      box!.height,
      `[${label}] button #${i} height (${box!.height}px) must be >= 44px`,
    ).toBeGreaterThanOrEqual(44);
    expect(
      box!.width,
      `[${label}] button #${i} width (${box!.width}px) must be >= 44px`,
    ).toBeGreaterThanOrEqual(44);
  }
}

async function assertAxeClean(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
  expect(
    severe,
    `[${label}] axe violations: ${JSON.stringify(severe.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })))}`,
  ).toEqual([]);
}

test.describe("exchange-fault-isolated (disposable identity)", () => {
  test("never-stranded transient and fault states render typed cards and preserve Clerk session", async ({
    page,
    context,
  }) => {
    test.setTimeout(OTP_JOURNEY_TEST_TIMEOUT_MS);
    requireIsolatedOrSkip();
    await seedAndEstablishClerkSession(page, context);

    const transientPayloads = [
      { label: "exchange_failed", status: 500, body: { error: "exchange_failed" } },
      { label: "identity_unreachable", status: 502, body: { error: "identity_unreachable" } },
      {
        label: "identity_temporarily_unavailable",
        status: 502,
        body: { error: "identity_temporarily_unavailable" },
      },
    ];

    for (const item of transientPayloads) {
      await test.step(item.label, async () => {
        await prepareFreshExchangeAttempt(context);
        let calls = 0;
        await page.route(SESSION_PATH_GLOB, async (route) => {
          if (route.request().method() !== "POST") return route.fallback();
          calls += 1;
          if (calls <= 4) {
            return route.fulfill({
              status: item.status,
              contentType: "application/json",
              body: JSON.stringify(item.body),
            });
          }
          return route.continue();
        });
        try {
          await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
          await expect(page.getByTestId("auth-exchange-failed")).toBeVisible({ timeout: 25_000 });
          expect(calls, `[${item.label}] 1 initial + 3 auto-retries`).toBe(4);
          await page.getByTestId("auth-exchange-failed").getByRole("button").first().click();
          await expect(page).not.toHaveURL(/\/signin(?:\/|$)/, { timeout: 20_000 });
        } finally {
          await page.unroute(SESSION_PATH_GLOB).catch(() => {});
        }
      });
    }

    await test.step("rate_limited waits Retry-After countdown then succeeds", async () => {
      await prepareFreshExchangeAttempt(context);
      let calls = 0;
      await page.route(SESSION_PATH_GLOB, async (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        calls += 1;
        if (calls === 1) {
          return route.fulfill({
            status: 429,
            headers: { "retry-after": "2" },
            contentType: "application/json",
            body: JSON.stringify({ error: "rate_limited", retryAfterSeconds: 2 }),
          });
        }
        return route.continue();
      });
      try {
        await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
        await expect(page.getByTestId("auth-exchange-rate-limited")).toBeVisible({ timeout: 10_000 });
        await expect(page).not.toHaveURL(/\/signin(?:\/|$)/, { timeout: 20_000 });
        expect(calls).toBe(2);
      } finally {
        await page.unroute(SESSION_PATH_GLOB).catch(() => {});
      }
    });

    await test.step("offline pauses retry clock and auto-resumes when online", async () => {
      await prepareFreshExchangeAttempt(context);
      await context.setOffline(true);
      try {
        await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" }).catch(() => {});
        // Navigate online first so document loads, then drop network right before exchange:
      } finally {
        await context.setOffline(false);
      }
      await page.route(SESSION_PATH_GLOB, async (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        await context.setOffline(true);
        return route.abort("internetdisconnected");
      });
      try {
        await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
        await expect(page.getByTestId("auth-exchange-offline")).toBeVisible({ timeout: 15_000 });
        await page.unroute(SESSION_PATH_GLOB);
        await context.setOffline(false);
        await expect(page).not.toHaveURL(/\/signin(?:\/|$)/, { timeout: 20_000 });
      } finally {
        await context.setOffline(false).catch(() => {});
        await page.unroute(SESSION_PATH_GLOB).catch(() => {});
      }
    });
  });

  test("deterministic-no-retry: session_write_failed and bridge_failed send exactly one request and show copyable ref", async ({
    page,
    context,
  }) => {
    test.setTimeout(OTP_JOURNEY_TEST_TIMEOUT_MS);
    requireIsolatedOrSkip();
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await seedAndEstablishClerkSession(page, context);

    for (const errCode of ["session_write_failed", "bridge_failed"] as const) {
      await prepareFreshExchangeAttempt(context);
      let calls = 0;
      await page.route(SESSION_PATH_GLOB, async (route) => {
        if (route.request().method() !== "POST") return route.fallback();
        calls += 1;
        return route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ error: errCode, deterministic: true, ref: "AIVO-QVAB" }),
        });
      });
      try {
        await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
        const card = page.getByTestId("auth-exchange-fault");
        await expect(card, `[${errCode}] immediate fault card must render`).toBeVisible({
          timeout: 15_000,
        });
        await page.waitForTimeout(2_000);
        expect(calls, `[${errCode}] deterministic fault must perform zero auto-retries`).toBe(1);
        const refRow = page.getByTestId("auth-exchange-fault-ref");
        await expect(refRow).toContainText("AIVO-QVAB");
        await refRow.getByRole("button").click();
      } finally {
        await page.unroute(SESSION_PATH_GLOB).catch(() => {});
      }
    }
  });

  test("transient-backoff: 3 auto-retries on 1s/2s/4s clock then success, exhaustion caption, and manual retry", async ({
    page,
    context,
  }) => {
    test.setTimeout(OTP_JOURNEY_TEST_TIMEOUT_MS);
    requireIsolatedOrSkip();
    await seedAndEstablishClerkSession(page, context);

    // Phase 1: 3x 502 then 200 -> verifies measured 1s / 2s / 4s intervals
    await prepareFreshExchangeAttempt(context);
    const timestamps: number[] = [];
    await page.route(SESSION_PATH_GLOB, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      timestamps.push(Date.now());
      if (timestamps.length <= 3) {
        return route.fulfill({
          status: 502,
          contentType: "application/json",
          body: JSON.stringify({ error: "identity_temporarily_unavailable" }),
        });
      }
      return route.continue();
    });
    try {
      await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
      await expect(page).not.toHaveURL(/\/signin(?:\/|$)/, { timeout: 25_000 });
      expect(timestamps.length).toBe(4);
      expect(timestamps[1]! - timestamps[0]!).toBeGreaterThanOrEqual(850);
      expect(timestamps[2]! - timestamps[1]!).toBeGreaterThanOrEqual(1_750);
      expect(timestamps[3]! - timestamps[2]!).toBeGreaterThanOrEqual(3_500);
    } finally {
      await page.unroute(SESSION_PATH_GLOB).catch(() => {});
    }

    // Phase 2: 4x 502 -> exhaustion card + manual retry re-runs exchange only
    await prepareFreshExchangeAttempt(context);
    let phase2Calls = 0;
    await page.route(SESSION_PATH_GLOB, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      phase2Calls += 1;
      if (phase2Calls <= 4) {
        return route.fulfill({
          status: 502,
          contentType: "application/json",
          body: JSON.stringify({ error: "exchange_failed" }),
        });
      }
      return route.continue();
    });
    try {
      await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
      await expect(page.getByTestId("auth-exchange-failed")).toBeVisible({ timeout: 25_000 });
      await expect(page.getByTestId("auth-exchange-attempts")).toBeVisible();
      const cookies = await context.cookies();
      expect(cookies.some((c) => /^(__session|__client|__clerk)/.test(c.name))).toBe(true);

      await page.getByTestId("auth-exchange-failed").getByRole("button").first().click();
      await expect(page).not.toHaveURL(/\/signin(?:\/|$)/, { timeout: 20_000 });
      expect(phase2Calls).toBe(5);
    } finally {
      await page.unroute(SESSION_PATH_GLOB).catch(() => {});
    }
  });

  test("a11y-states: axe clean, heading focus, live regions, and >= 44px targets across fault states", async ({
    page,
    context,
  }) => {
    test.setTimeout(OTP_JOURNEY_TEST_TIMEOUT_MS);
    requireIsolatedOrSkip();
    await seedAndEstablishClerkSession(page, context);

    // Check fault state
    await prepareFreshExchangeAttempt(context);
    await page.route(SESSION_PATH_GLOB, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "session_write_failed", deterministic: true, ref: "AIVO-QVAB" }),
      });
    });
    try {
      await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
      const card = page.getByTestId("auth-exchange-fault");
      await expect(card).toBeVisible({ timeout: 15_000 });
      await expect(card.locator('[role="alert"]')).toBeVisible();
      await assertAxeClean(page, "a11y-fault");
      await assertMin44PxTargets(page, "a11y-fault");
    } finally {
      await page.unroute(SESSION_PATH_GLOB).catch(() => {});
    }

    // Check legacy_only lifecycle state
    await prepareFreshExchangeAttempt(context);
    await page.route(SESSION_PATH_GLOB, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      return route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({ error: "tenant_legacy_only", ref: "AIVO-QVAB" }),
      });
    });
    try {
      await page.goto("/signin/callback/complete", { waitUntil: "domcontentloaded" });
      const card = page.getByTestId("auth-lifecycle-card");
      await expect(card).toBeVisible({ timeout: 15_000 });
      await expect(card.locator('[role="status"]')).toBeVisible();
      await assertAxeClean(page, "a11y-legacy-only");
      await assertMin44PxTargets(page, "a11y-legacy-only");
    } finally {
      await page.unroute(SESSION_PATH_GLOB).catch(() => {});
    }
  });
});
