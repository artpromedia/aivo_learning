import { expect, test } from "@playwright/test";

test("Stripe sandbox purchase returns to a confirmed Shop order", async ({ browser, page, baseURL }) => {
  test.skip(process.env.E2E_SHOP_STRIPE_SANDBOX !== "1", "Requires isolated Stripe test-mode checkout, inventory, webhook and fulfillment.");
  test.setTimeout(180_000);
  const origin = baseURL && new URL(baseURL);
  if (!origin || origin.protocol !== "https:" ||
      !["shop-staging.aivolearning.com", "localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)) {
    throw new Error("Use a sandbox-enabled Shop on the staging host or an HTTPS loopback origin.");
  }

  await page.goto("/");
  await page.getByRole("link", { name: "Comfort Vest", exact: true }).click();
  await page.getByRole("button", { name: "S", exact: true }).click();
  await page.getByRole("button", { name: "Add to bag" }).click();
  await page.getByRole("link", { name: "View your bag" }).click();
  await page.getByRole("link", { name: /^review (?:& checkout|bag)$/i }).click();
  const [checkout] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === "POST" && /^\/api\/checkout\/?$/.test(new URL(r.url()).pathname)),
    page.getByRole("button", { name: "Continue to secure checkout" }).click(),
  ]);
  expect(checkout.ok()).toBe(true);
  const reply = await checkout.json();
  const target = new URL(reply.data.checkoutUrl);
  const isTestSession = (url: URL) =>
    url.origin === "https://checkout.stripe.com" && /\/cs_test_[a-z0-9]+$/i.test(url.pathname);
  expect(isTestSession(target), "Stripe returned a test-mode Checkout Session").toBe(true);
  await page.waitForURL(isTestSession);

  await page.locator("#email").fill("shop-acceptance@example.test");
  await page.locator("#shippingName").fill("Synthetic Shopper");
  const manual = page.getByRole("button", { name: /enter address manually/i });
  if (await manual.isVisible()) await manual.click();
  await page.locator("#shippingAddressLine1").fill("123 Test Street");
  await page.locator("#shippingLocality").fill("Portland");
  await page.locator("#shippingAdministrativeArea").selectOption("OR");
  await page.locator("#shippingPostalCode").fill("97201");
  await page.locator("#cardNumber").fill("4242424242424242"); // Stripe's public sandbox card.
  await page.locator("#cardExpiry").fill("12 / 40");
  await page.locator("#cardCvc").fill("123");
  await page.getByRole("button", { name: /^pay\b/i }).click();

  await page.waitForURL((url) => url.origin === origin.origin && /^\/order-status\/?$/.test(url.pathname));
  const status = page.locator("main[data-order-status]");
  await expect.poll(async () => {
    const state = await status.getAttribute("data-order-status");
    if (state === "confirming") await page.reload();
    return state;
  }, { timeout: 60_000, intervals: [1_000, 2_000, 4_000] }).toBe("paid");
  await expect(page.getByRole("heading", { name: "Payment received" })).toBeVisible();
  await expect(page.getByText(/^Order reference:/i)).toBeVisible();

  // The return URL alone must not disclose an order to another browser.
  const other = await browser.newContext();
  try {
    const visitor = await other.newPage();
    await visitor.goto(page.url());
    await expect(visitor.locator("main[data-order-status]")).not.toHaveAttribute("data-order-status", "paid");
    await expect(visitor.getByText(/^Order reference:/i)).toHaveCount(0);
  } finally {
    await other.close();
  }
});
