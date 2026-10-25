import { test, expect, type Page } from "@playwright/test";
import { roleContext } from "../../utils/session";

/**
 * F08 — the household billing money path renders in the viewer's locale.
 * Billing-svc's household summary and the parent roster are served at the
 * BFF seam in the service's shapes; the real page, components and catalogs
 * run in the browser.
 */

const LEARNER = "dddddddd-4444-4444-8444-444444444401";

async function serveBillingWire(page: Page) {
  await page.route("**/api/bff/billing/api/billing/households/mine/summary**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        householdId: "hh-e2e",
        currency: "USD",
        status: "active",
        discountPolicyVersion: "household-graduated.v3",
        priceState: "fresh",
        householdTotalCents: 3999,
        annualHouseholdTotalCents: 0,
        heldMonthlySavingsCents: null,
        calculatedAt: "2026-08-31T00:00:00.000Z",
        subscriptions: [
          {
            learnerId: LEARNER,
            learnerSubscriptionId: "ls-e2e-01",
            planId: "pro",
            planVersion: "2026-08-15.1",
            provider: "stripe",
            providerOwnership: "aivo:household",
            billingInterval: "monthly",
            listAmountCents: 3999,
            paidLearnerPosition: 1,
            discountPercent: 0,
            discountAmountCents: 0,
            netAmountCents: 3999,
            status: "active",
            fundingSource: "consumer",
            renewalDate: "2026-09-12T00:00:00.000Z",
            cancelAtPeriodEnd: false,
          },
        ],
      }),
    }),
  );
  await page.route("**/api/parent/learners**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "success", data: [{ id: LEARNER, firstName: "Maya", lastName: "", age: 9 }] }),
    }),
  );
}

const CASES = [
  { path: "/es/parent/billing", lang: "es", dir: "ltr", heading: "Facturación y suscripciones", action: "Cambiar plan" },
  { path: "/ar/parent/billing", lang: "ar", dir: "rtl", heading: "الفوترة والاشتراكات", action: "تغيير الخطة" },
] as const;

for (const c of CASES) {
  test(`billing renders translated and with the right direction at ${c.path}`, async ({ browser, baseURL }) => {
    const context = await roleContext(browser, baseURL!, "parent");
    const page = await context.newPage();
    await serveBillingWire(page);
    await page.goto(c.path);
    await expect(page.locator("html")).toHaveAttribute("lang", c.lang, { timeout: 30_000 });
    await expect(page.locator("html")).toHaveAttribute("dir", c.dir);
    await expect(page.getByRole("heading", { level: 1, name: c.heading })).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("link", { name: c.action })).toBeVisible();
    await expect(page.getByText("Billing & subscriptions")).toHaveCount(0);
    await context.close();
  });
}
