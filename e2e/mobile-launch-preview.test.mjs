// From the repository root with the e2e dependencies and Chromium installed:
// node --test e2e/mobile-launch-preview.test.mjs
import test from "node:test";
import { chromium, expect } from "@playwright/test";

test("family registration opens from the adult sign-in storyboard and verifies a sample email", async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.E2E_CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const preview = new URL("../docs/auth/mobile-launch/approved-preview.html", import.meta.url);
  await page.goto(preview.href);
  await page.getByLabel("First screen").selectOption({ label: "Adult sign-in" });
  await page.locator("#steps").getByRole("button", { name: /Adult sign-in/ }).click();

  const phone = page.locator("#surface");
  await phone.getByRole("button", { name: "Create a family account" }).click();
  const email = phone.getByRole("textbox", { name: "Parent or guardian email" });
  await expect(email).toBeVisible();
  await email.fill("parent@example.org");
  await phone.getByRole("button", { name: "Continue with email" }).click();

  await expect(phone.getByRole("heading", { name: "Verify your email" })).toBeVisible();
  await expect(phone).toContainText("parent@example.org");
  const code = await phone.getByText(/Preview code/).innerText();
  const digits = code.match(/\b\d{6}\b/)?.[0];
  expect(digits, "a six-digit code is displayed for this offline preview").toBeTruthy();
  await phone.getByRole("textbox", { name: "Verification code" }).fill(digits);
  await phone.getByRole("button", { name: "Verify email" }).click();
  await expect(phone.getByRole("radio", { checked: true })).toBeVisible();
});
