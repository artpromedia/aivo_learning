import { expect, test } from "@playwright/test";

test.describe("Aivo Multi-Surface Case Study, Spotlight Modal & Print Layout Gates", () => {
  test("Public /case-study enforces k >= 5 across UI filters and opens Before/After Spotlight Modal", async ({
    page,
  }) => {
    await page.goto("/case-study");

    // 1. Verify Governance Disclosure Badge
    await expect(page.getByText(/Privacy-Preserving Digital Twin Telemetry \(N=47\)/i)).toBeVisible();

    // 2. Test every Disability Profile filter button -> visible rows must always be >= 5 and not {6, 14, 27}
    const profileButtons = page.locator("button", {
      hasText: /Autism|Dyslexia|ADHD|Speech-Language|Bilingual/i,
    });
    const btnCount = await profileButtons.count();
    expect(btnCount).toBeGreaterThanOrEqual(4);

    for (let i = 0; i < btnCount; i++) {
      await profileButtons.nth(i).click();
      const rows = page.locator("tbody tr");
      const rowCount = await rows.count();
      expect(rowCount).toBeGreaterThanOrEqual(5);
      expect([6, 14, 27]).not.toContain(rowCount);
    }

    // Reset filter and open Learner Spotlight Modal
    await page.getByRole("button", { name: /All Disability Profiles/i }).click();
    await page.locator("tbody tr").first().click();

    const modal = page.getByTestId("learner-spotlight-modal");
    await expect(modal).toBeVisible();
    await expect(page.getByTestId("spotlight-radar-svg")).toBeVisible();

    // Toggle from Radar Polygon to Shift Bars inside modal
    await modal.getByRole("button", { name: /Shift Bars/i }).click();
    await expect(page.getByTestId("spotlight-bars-view")).toBeVisible();

    // Keyboard Escape closes modal cleanly
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
  });

  test("Platform Console /console/pilot-monitor supports 1-click Virtual Brain approval", async ({
    page,
  }) => {
    await page.goto("/console/pilot-monitor");
    await expect(page.getByText(/Sandbox Safe • Zero Live PII/i)).toBeVisible();

    const approveBtn = page.getByRole("button", { name: /Approve 1-Click Adjustment/i });
    await expect(approveBtn).toBeVisible();
    await approveBtn.click();
    await expect(page.getByText(/Approved in Demo/i)).toBeVisible();
  });

  test("Platform Admin /admin/investor-teaser fits 1 US Letter PDF page and strips admin toolbar in print mode", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.goto("/admin/investor-teaser");

    // Verify NDA MOU partner-naming toggle works before printing
    const modeBtn = page.getByRole("button", { name: /Mode:/i });
    await modeBtn.click();
    await expect(page.getByText(/Rewired for Autism Cohort Pilot/i)).toBeVisible();

    // Switch browser into @media print emulation
    await page.emulateMedia({ media: "print" });

    // Admin bar must be completely hidden in PDF print output
    await expect(page.getByRole("button", { name: /Export 1-Page PDF/i })).toBeHidden();

    // Verify single-page US Letter height budget (11in @ 96dpi = 1056px minus margins)
    const articleBox = await page.locator("article").boundingBox();
    expect(articleBox).not.toBeNull();
    expect(articleBox!.height).toBeLessThanOrEqual(1010);
  });
});
