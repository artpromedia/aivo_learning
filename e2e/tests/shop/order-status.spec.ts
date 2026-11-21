import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { orderCookieName, sealOrderToken, shopBaseURL, shopCookieSecret, shopSql } from "../../utils/shop";

const cases = [
  { state: "paid-released", kind: "paid", status: "paid", tone: "success", icon: "circle-check", heading: "Payment received", detail: "Your order has been sent for packing." },
  { state: "paid-queued", kind: "paid", status: "paid", tone: "success", icon: "circle-check", heading: "Payment received", detail: "Your payment is confirmed and your order is queued for packing." },
  { state: "confirming", kind: "confirming", status: "pending", tone: "warning", icon: "clock", heading: "Confirming your payment", detail: "Please don't pay again" },
  // The schema permits pending/paid/expired, not failed; expired is the failed-checkout view.
  { state: "expired", kind: "expired", status: "expired", tone: "critical", icon: "triangle-alert", heading: "Checkout expired", detail: "no payment was taken" },
  { state: "no-cookie", kind: "unverified", tone: "critical", icon: "triangle-alert", heading: "Checking your order?", detail: "Reaching this page alone does not confirm that payment completed" },
  { state: "missing-order", kind: "unknown", tone: "critical", icon: "triangle-alert", heading: "We couldn't find that order", detail: "This link doesn't match an order placed from this browser." },
] as const;

for (const width of [390, 1440]) {
  for (const scenario of cases) {
    test(`${scenario.state} order status at ${width}px`, async ({ page, context }) => {
      const id = randomUUID();
      try {
        if ("status" in scenario) {
          shopSql(`INSERT INTO shop_orders (id,status,subtotal_cents,total_cents,currency,stripe_session_id)
            VALUES ('${id}','${scenario.status}',7900,7900,'usd','cs_shop_e2e_${id.replaceAll("-", "")}')`);
          if (scenario.state === "paid-released") {
            shopSql(`INSERT INTO shop_fulfillment_outbox (order_id,stripe_session_id,processed_at)
              SELECT id,stripe_session_id,now() FROM shop_orders WHERE id='${id}'`);
          }
        }
        if (scenario.state !== "no-cookie") {
          await context.addCookies([{
            name: orderCookieName(id),
            value: sealOrderToken(id, { STRIPE_SECRET_KEY: shopCookieSecret }),
            url: shopBaseURL,
            httpOnly: true,
            sameSite: "Lax",
          }]);
        }
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/order-status/");
        await expect(page.locator("main")).toHaveAttribute("data-order-status", scenario.kind);
        const notice = page.locator("main").getByRole("status");
        await expect(notice).toHaveClass(new RegExp(`status-${scenario.tone}`));
        await expect(notice.getByRole("heading", { name: scenario.heading, exact: true })).toBeVisible();
        await expect(notice).toContainText(scenario.detail);
        await expect(notice.locator(`svg.lucide-${scenario.icon}`)).toBeVisible();
        if ("status" in scenario) {
          await expect(notice).toContainText(id.slice(0, 8).toUpperCase());
          await expect(notice).toContainText("$79.00");
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        const screenshotDir = process.env.E2E_SHOP_SCREENSHOTS;
        if (screenshotDir) {
          await mkdir(screenshotDir, { recursive: true });
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: path.join(screenshotDir, `after-order-${scenario.state}-${width}.png`), fullPage: true });
        }
      } finally {
        shopSql(`DELETE FROM shop_fulfillment_outbox WHERE order_id='${id}';
          DELETE FROM shop_orders WHERE id='${id}';`);
      }
    });
  }
}
