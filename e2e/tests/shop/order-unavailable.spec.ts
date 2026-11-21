import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { orderCookieName, sealOrderToken, shopCookieSecret } from "../../utils/shop";

for (const width of [390, 1440]) {
  test(`database lookup failure is unavailable, not a fabricated order, at ${width}px`, async ({ page, context, baseURL }) => {
    const id = randomUUID();
    await context.addCookies([{
      name: orderCookieName(id),
      value: sealOrderToken(id, { STRIPE_SECRET_KEY: shopCookieSecret }),
      url: baseURL!,
      httpOnly: true,
      sameSite: "Lax",
    }]);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/order-status/");
    await expect(page.locator("main")).toHaveAttribute("data-order-status", "unavailable");
    const notice = page.locator("main").getByRole("status");
    await expect(notice).toHaveClass(/status-critical/);
    await expect(notice.getByRole("heading", { name: "We can't check your order right now", exact: true })).toBeVisible();
    await expect(notice.locator("svg.lucide-triangle-alert")).toBeVisible();
    await expect(notice).toContainText("Please don't pay again");
    await expect(notice).not.toContainText(/Order reference:|Total \$|Payment received|queued for packing/);
    await expect(notice).not.toContainText(id.slice(0, 8).toUpperCase());
    await expect(notice.getByRole("link", { name: "Try again", exact: true })).toHaveAttribute("href", "/order-status/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const screenshotDir = process.env.E2E_SHOP_SCREENSHOTS;
    if (screenshotDir) {
      await mkdir(screenshotDir, { recursive: true });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(screenshotDir, `after-order-unavailable-${width}.png`), fullPage: true });
    }
  });
}
