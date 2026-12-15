import { test, expect } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE } from "../../utils/plane-session";

/**
 * F01 / G-044: a render error inside a console shows the branded platform
 * boundary inside the shell (nav still usable), never Next's unstyled default.
 * /platform/e2e-render-error is a fixture-harness-only route that throws.
 */
test("a console render error shows the platform error boundary inside the shell", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addCookies([
    {
      name: PLANE_SESSION_COOKIE,
      value: mintPlaneSession("PLATFORM_ADMIN"),
      url: baseURL!,
      httpOnly: true,
      sameSite: "Strict" as const,
    },
  ]);
  const page = await context.newPage();
  await page.goto("/platform/e2e-render-error");

  const heading = page.getByRole("heading", { name: "Something went wrong on this page" });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(page.getByText("The page hit an error. Your work on other pages is not affected.")).toBeVisible();
  await expect(page.getByText("Application error: a server-side exception has occurred")).toHaveCount(0);
  await expect(page.getByText("AIVO INTERNAL CONTROL PLANE")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Navigation" })).toBeVisible();

  await page.getByRole("link", { name: "Back to overview" }).click();
  await expect(page).toHaveURL(/\/platform$/);
  await context.close();
});
