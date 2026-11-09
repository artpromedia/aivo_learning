import { expect, type Page } from "@playwright/test";

type LearnerShellNavigation = "app" | "lesson";

export async function waitForSettledLearnerShell(
  page: Page,
  learnerName: string,
  navigation: LearnerShellNavigation = "app",
): Promise<void> {
  const initials = learnerName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  const accountHeader = page.getByRole("banner").first();

  await expect(accountHeader.locator(`[data-initials="${initials}"]`)).toBeVisible({
    timeout: 60_000,
  });
  await expect(accountHeader).toContainText(learnerName, { timeout: 60_000 });

  const appNavigation = page.getByRole("navigation", {
    name: /^(Learner navigation|Main navigation)$/i,
  });
  if (navigation === "lesson") {
    await expect(page.getByTestId("lesson-shell-root")).toBeVisible({ timeout: 60_000 });
    await expect(appNavigation).toHaveCount(0);
  } else {
    await expect(appNavigation).toBeVisible({ timeout: 60_000 });
    const viewport = page.viewportSize();
    if (viewport) {
      const expectSideRail = viewport.width >= 1100;
      await expect
        .poll(
          async () => {
            const bounds = await appNavigation.boundingBox();
            if (!bounds) return false;
            return expectSideRail
              ? bounds.width < 120 && bounds.height >= viewport.height * 0.9
              : bounds.width >= viewport.width * 0.9 && bounds.height < 140;
          },
          { timeout: 60_000 },
        )
        .toBe(true);
    }
  }

  await expect(page.getByText(/All the helps are on today/i)).toHaveCount(0, {
    timeout: 60_000,
  });
}
