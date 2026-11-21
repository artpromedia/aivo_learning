import { expect, test, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

async function addVest(page: Page) {
  await page.goto("/products/comfort-vest/");
  await page.locator(".size-options").getByRole("button", { name: "M", exact: true }).click();
  await page.getByRole("button", { name: "Add to bag", exact: true }).click();
  await expect(page.getByRole("button", { name: "Added to bag" })).toBeVisible();
  await expect(page.locator(".bag-count")).toHaveText("1");
}

async function savedBag(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem("aivo-cart-v1") ?? "[]"));
}

test("token-backed product and collection swatches keep the original colourways", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/products/comfort-vest/");
  const colourways = [
    { name: "Navy & Sage", primary: "39, 58, 76", accent: "166, 180, 154" },
    { name: "Ocean & Teal", primary: "57, 126, 170", accent: "57, 165, 173" },
    { name: "Lilac & Rose", primary: "167, 146, 199", accent: "222, 176, 191" },
  ];
  for (const colour of colourways) {
    const swatch = page.locator(".colour-options").getByRole("button", { name: colour.name, exact: true });
    const gradient = `linear-gradient(135deg, rgb(${colour.primary}) 50%, rgb(${colour.accent}) 50%)`;
    await expect(swatch).toHaveCSS("background-image", gradient);
    await swatch.click();
    await expect(swatch).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".selected-colour-dot")).toHaveCSS("background-image", gradient);
  }
  await page.locator(".colour-options").getByRole("button", { name: "Navy & Sage", exact: true }).click();
  if (process.env.E2E_SHOP_SCREENSHOTS) {
    await mkdir(process.env.E2E_SHOP_SCREENSHOTS, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(process.env.E2E_SHOP_SCREENSHOTS, "after-product-swatches-1440.png"), fullPage: true });
  }
  await page.goto("/");
  const cardSwatches = page.locator(".product-card").first().locator(".card-colours button");
  for (const [index, colour] of colourways.entries()) {
    await expect(cardSwatches.nth(index).locator("span")).toHaveCSS(
      "background-image",
      `linear-gradient(135deg, rgb(${colour.primary}) 50%, rgb(${colour.accent}) 50%)`,
    );
  }
});

test("one centered shop header, active category, compact menu and footer destinations", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const header = page.locator("header");
  const nav = page.getByRole("navigation", { name: "Shop navigation" });
  await expect(header).toHaveCount(1);
  await expect(header.locator(".header-inner")).toHaveCount(1);
  await expect(header.locator(".marketing-header, .shop-navigation")).toHaveCount(0);
  await expect(header.getByRole("img", { name: "Aivo Learning", exact: true })).toBeVisible();
  await expect(header.locator(".brand")).toHaveAttribute("href", "/");
  await expect(nav.getByRole("link", { name: "Shop all", exact: true })).toHaveAttribute("aria-current", "page");
  const centerOffset = await nav.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return Math.abs((rect.left + rect.right) / 2 - window.innerWidth / 2);
  });
  expect(centerOffset).toBeLessThanOrEqual(2);
  await nav.getByRole("link", { name: "Backpacks", exact: true }).click();
  await expect(nav.getByRole("link", { name: "Backpacks", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(nav.locator("[aria-current]")).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 900 });
  const menu = header.getByRole("button", { name: "Menu", exact: true });
  await expect(nav).toBeHidden();
  await expect(menu).toHaveAttribute("aria-controls", "shop-menu");
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(nav.getByRole("link", { name: "Back to Aivo" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Back to Aivo" })).toHaveAttribute("href", "https://aivolearning.com");
  await nav.getByRole("link", { name: "Help", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(menu).toBeFocused();
  await expect(nav).toBeHidden();
  await menu.click();
  await menu.click();
  await expect(nav).toBeHidden();
  await menu.click();
  await nav.getByRole("link", { name: "Help", exact: true }).click();
  await expect(page).toHaveURL(/\/help\/$/);
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(nav).toBeHidden();
  for (const [name, destination] of [
    ["Families", "/families"], ["Schools & districts", "/institutions"],
    ["Pricing", "/pricing"], ["Trust", "/trust"], ["Log in", "/signin"],
  ]) {
    const link = page.locator(".footer-main").getByRole("link", { name, exact: true });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", "https://aivolearning.com" + destination);
  }
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/products/comfort-vest/", "/cart/", "/help/", "/policies/delivery/"]) {
      await page.goto(route);
      await expect(page.locator("main")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(width);
    }
    await addVest(page);
    await page.goto("/cart/");
    await expect(page.locator(".cart-line")).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), "populated bag").toBeLessThanOrEqual(width);
  });
}

test("product adds to bag, quantity controls, badge, reload persistence and removal", async ({ page }) => {
  await addVest(page);
  await page.getByRole("link", { name: "View your bag" }).click();
  const line = page.locator(".cart-line");
  await expect(line).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Shopping bag, 1 items", exact: true })).toBeVisible();
  await line.getByRole("button", { name: "Increase Comfort Vest quantity", exact: true }).click();
  await expect(page.locator(".bag-count")).toHaveText("2");
  await expect(line.locator(".quantity span")).toHaveText("2");
  await line.getByRole("button", { name: "Decrease Comfort Vest quantity", exact: true }).click();
  await expect(line.locator(".quantity span")).toHaveText("1");
  const bag = [{ variantId: "vest:0:M", quantity: 1 }];
  await expect.poll(() => savedBag(page)).toEqual(bag);
  await page.reload();
  await expect(line).toHaveCount(1);
  await expect(page.locator(".bag-count")).toHaveText("1");
  expect(await savedBag(page)).toEqual(bag);
  await line.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(line).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "A little room for possibility." })).toBeVisible();
  await expect(page.locator(".bag-count")).toHaveText("0");
  await expect.poll(() => savedBag(page)).toEqual([]);
});

test("provider cancellation explains no charge and preserves the saved bag", async ({ page }) => {
  await addVest(page);
  const bag = await savedBag(page);
  await page.goto("/cart/?checkout=cancelled");
  const notice = page.getByRole("status").filter({ hasText: "Checkout was cancelled." });
  await expect(notice).toHaveClass(/status-warning/);
  await expect(notice).toContainText("You weren't charged and your bag is saved.");
  await expect(notice.locator("svg.lucide-triangle-alert")).toBeVisible();
  await expect(notice.getByRole("link", { name: "Return to checkout" })).toHaveAttribute("href", "/checkout/");
  await expect(page.locator(".cart-line")).toHaveCount(1);
  await expect(page.locator(".bag-count")).toHaveText("1");
  expect(await savedBag(page)).toEqual(bag);
});

test("checkout error is critical and Try again makes a second POST", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await addVest(page);
  await page.goto("/checkout/");
  let requests = 0;
  await page.route("**/api/checkout/", async route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ items: [{ variantId: "vest:0:M", quantity: 1 }] });
    requests += 1;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ error: { message: "Checkout is temporarily unavailable. Please try again." } }),
    });
  });
  await page.getByRole("button", { name: "Continue to secure checkout" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Checkout is temporarily unavailable." });
  await expect(alert).toBeVisible();
  await expect(alert).toHaveClass(/status-critical/);
  await expect(alert.locator("svg.lucide-triangle-alert")).toBeVisible();
  expect(requests).toBe(1);
  await alert.getByRole("button", { name: "Try again", exact: true }).click();
  await expect.poll(() => requests).toBe(2);
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("button", { name: "Try again", exact: true })).toBeEnabled();
  expect(await savedBag(page)).toEqual([{ variantId: "vest:0:M", quantity: 1 }]);
});
