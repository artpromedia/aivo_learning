import { expect, test } from "@playwright/test";

test("Shop search, product selection, saved bag, and preview checkout", async ({ page, baseURL }) => {
  if (!baseURL || !["shop-staging.aivolearning.com", "localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname)) {
    throw new Error("Run the Shop preview journey against the staging shop or loopback.");
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Search collection" }).click();
  const search = page.getByRole("searchbox", { name: "Search products" });
  await search.fill("no such product");
  await expect(page.getByRole("button", { name: "View all products" })).toBeVisible();
  await search.fill("Comfort Vest");
  await page.getByRole("link", { name: "Comfort Vest", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Comfort Vest", level: 1 })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "S", exact: true }).click();
  await page.getByRole("button", { name: "Add to bag" }).click();
  await page.getByRole("link", { name: "View your bag" }).click();
  await expect(page.getByRole("heading", { name: "Comfort Vest" })).toBeVisible();
  await page.getByRole("button", { name: "Increase Comfort Vest quantity" }).click();
  await expect(page.getByText("2 little possibilities", { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText("2 little possibilities", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: /^review (?:& checkout|bag)$/i }).click();
  await expect(page.getByRole("heading", { name: "Review your bag." })).toBeVisible();
  const catalog = await page.request.get("/api/catalog/");
  expect(catalog.ok()).toBe(true);
  expect((await catalog.json()).checkoutEnabled).toBe(false);
  const main = page.getByRole("main");
  const blocked = main.getByRole("status").filter({ hasText: /checkout is currently closed/i });
  const pay = main.getByRole("button", { name: "Continue to secure checkout" });
  await expect(blocked.or(pay)).toBeVisible();
  // The existing preview build surfaces the server refusal after a click.
  // The updated preview shows the server-backed closed state immediately.
  if (await pay.isVisible()) {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST" && /^\/api\/checkout\/?$/.test(new URL(r.url()).pathname)),
      pay.click(),
    ]);
    expect(response.status()).toBe(503);
    await expect(main.getByRole("alert")).toContainText(/bag is saved for later/i);
  } else {
    await expect(blocked).toContainText(/bag is saved for later/i);
  }
  await expect(page.getByRole("heading", { name: "Comfort Vest" })).toBeVisible();
  await page.goBack();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("heading", { name: "A little room for possibility." })).toBeVisible();
});
