import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

const browser = await chromium.launch({ executablePath: "/repl/tools/bin/chromium", headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));
try {
  await page.goto("http://127.0.0.1/control-plane/login", { waitUntil: "networkidle" });
  console.log((await page.locator("body").innerText()).slice(0, 1200));
  await page.locator('input[type="email"]').fill("staff-regression@example.invalid");
  await page.locator('input[type="password"]').fill("not-a-real-password");
  await page.locator('button[type="submit"]').click();
  await page.waitForTimeout(1800);
  const body = await page.locator("body").innerText();
  assert.ok(/credentials|sign.in|password|email/i.test(body));
  assert.ok(!page.url().endsWith("/platform"), "Invalid credentials must not authenticate.");
  assert.ok(!(await page.context().cookies()).some(cookie => cookie.name === "aivo_platform_session"));
  await page.goto("http://127.0.0.1/control-plane/platform/billing", { waitUntil: "networkidle" });
  await page.waitForURL("**/control-plane/login");
  const read = await page.evaluate(async () => {
    const response = await fetch("/control-plane/api/_loaders", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ module: "platform-api/server", name: "readTenantsSource", args: [] }),
    });
    return response.json();
  });
  assert.equal(read.redirect, "/login");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Mobile layout overflows.");
  assert.deepEqual(errors, []);
  fs.mkdirSync("generated-artifacts/browser", { recursive: true });
  await page.screenshot({ path: "generated-artifacts/browser/staff-login-mobile.png" });
  console.log("Staff sign-in, invalid credentials, private-route denial, loader authorization and mobile layout passed.");
} finally {
  await browser.close();
}
