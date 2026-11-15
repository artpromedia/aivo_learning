import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

function attachRuntimeErrorCollector(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error" || /hydration|did not match|Minified React error/i.test(text)) {
      errors.push(`console.${msg.type()}: ${text}`);
    }
  });
  return errors;
}

test.describe("Aivo Multi-Surface Case Study, Testimonials, Spotlight Modal & Print Layout Gates", () => {
  test("Public /case-study reconciles N=47 parity, syncs testimonials & k >= 5 filters, and opens Before/After Spotlight Modal", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorCollector(page);
    await page.goto("/case-study");

    // 1. Verify Governance Disclosure Badge & KPI Strip Parity (N=47)
    // Selected by id; the asserted values are the payload's figures.
    const disclosure = page.getByTestId("case-study-disclosure-badge");
    await expect(disclosure).toBeVisible();
    await expect(disclosure).toContainText(/Privacy-Preserving Digital Twin Telemetry \(N=47\)/i);
    await expect(page.getByTestId("case-study-kpi-mastery")).toContainText("+17.8 pts");
    await expect(page.getByTestId("case-study-kpi-gle")).toContainText("+1.27 GLE");
    await expect(page.getByTestId("case-study-kpi-completion")).toContainText("+38.3 pp");
    await expect(page.getByTestId("case-study-kpi-taper-detail")).toContainText(/536↑/);
    await expect(page.getByTestId("case-study-kpi-supervision")).toContainText(/72% Auto/i);

    // 2. Verify Featured Twin CTA opens pinned LRN-1531 Case Card with unlinked Pathway Parent Voice
    await page.getByTestId("open-featured-twin-btn").click();
    const modal = page.getByTestId("learner-spotlight-modal");
    await expect(modal).toBeVisible();
    await expect(modal).toContainText("LRN-1531");
    await expect(modal).toContainText("Bilingual / ELL Academic Transfer");
    await expect(page.getByTestId("spotlight-radar-svg")).toBeVisible();

    const pathwayVoice = page.getByTestId("spotlight-pathway-parent-voice");
    await expect(pathwayVoice).toBeVisible();
    await expect(pathwayVoice).toContainText("Unlinked pathway perspective • Not tied to LRN-1531");

    // Toggle from Radar Polygon to Shift Bars inside modal, then close with Escape
    await modal.getByRole("button", { name: /Shift Bars/i }).click();
    await expect(page.getByTestId("spotlight-bars-view")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();

    // 3. Verify Profile Metric Switcher updates before/after delta displays
    await page.getByRole("button", { name: "Task Completion %" }).click();
    const ranges = page.getByTestId("profile-metric-range");
    await expect(ranges.first()).toHaveAttribute("data-metric", "completion");
    await expect(ranges.filter({ hasText: "52% → 90%" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Grade Deficit Shrunk" }).click();
    const deltas = page.getByTestId("profile-metric-delta");
    await expect(deltas.first()).toHaveAttribute("data-metric", "gle");
    await expect(deltas.filter({ hasText: "+1.3 GLE" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Unassisted Mastery" }).click();

    // 4. Verify Voices from Home FTC Provenance Banner & Synchronized Profile Filtering
    const testimonialsSection = page.getByTestId("parent-testimonials-section");
    await expect(testimonialsSection).toBeVisible();
    await expect(page.getByTestId("testimonial-provenance-banner")).toContainText(
      /Representative de-identified parent feedback themes synthesized from pilot check-in notes/i
    );

    await page.getByRole("button", { name: /Dyslexia & Reading SLD/i }).first().click();
    await expect(page.getByTestId("synchronized-profile-callout")).toContainText("45.6 → 63.8 pts");
    await expect(page.getByTestId("testimonial-card-PT-02")).toBeVisible();
    await expect(page.getByTestId("testimonial-card-PT-01")).toHaveCount(0);

    // 5. Test every Learning Profile filter button -> visible roster rows must always be >= 5 and not {6, 14, 27}
    const rosterRows = page.locator('[data-testid="learner-roster-table"] tbody tr');
    const profileButtons = page.locator("button", {
      hasText: /Autism|Dyslexia|ADHD|Speech-Language|Bilingual/i,
    });
    const btnCount = await profileButtons.count();
    expect(btnCount).toBeGreaterThanOrEqual(5);

    for (let i = 0; i < btnCount; i++) {
      await profileButtons.nth(i).click();
      const rowCount = await rosterRows.count();
      expect(rowCount).toBeGreaterThanOrEqual(5);
      expect([6, 14, 27]).not.toContain(rowCount);
    }

    // Reset filter and verify full 47-twin roster + row click opens modal
    await page.getByRole("button", { name: /All Disability Profiles/i }).click();
    expect(await rosterRows.count()).toBe(47);

    // 6. Test Scissors Crossover interactive SVG week scrubber & collapsible telemetry table
    await expect(page.getByTestId("scissors-crossover-svg")).toBeVisible();
    await page.getByTestId("scissors-week-8").click();
    const readout = page.getByTestId("active-week-readout");
    await expect(readout).toContainText("Week 8");
    await expect(readout).toContainText("118m/wk");
    await expect(readout).toContainText("74.9%");

    const toggleTableBtn = page.getByRole("button", {
      name: /Show 12-Week Reconciled Telemetry Table/i,
    });
    await toggleTableBtn.click();
    const telemetryTable = page.getByTestId("weekly-telemetry-table");
    await expect(telemetryTable).toBeVisible();
    expect(await telemetryTable.locator("tbody tr").count()).toBe(12);
    await expect(telemetryTable).toContainText("536");
    await page
      .getByRole("button", { name: /Hide 12-Week Reconciled Telemetry Table/i })
      .click();
    await expect(telemetryTable).toBeHidden();

    // 7. Click first roster row to confirm Case Card navigation works cleanly
    await rosterRows.first().click();
    await expect(modal).toBeVisible();
    await modal.getByRole("button", { name: /Next learner/i }).click();
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();

    expect(runtimeErrors).toEqual([]);
  });

  test("Platform Console /console/pilot-monitor supports Queue tabs, 1-click Virtual Brain approval & Parent Micro-Check-In Preview", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorCollector(page);
    await page.goto("/console/pilot-monitor");
    await expect(page.getByTestId("pilot-monitor-sandbox-badge")).toContainText(/Sandbox Safe • Zero Live PII/i);

    // Default Flagged queue -> approve 1-click adjustment
    const approveBtn = page.getByRole("button", { name: /Approve 1-Click Adjustment/i });
    await expect(approveBtn).toBeVisible();
    await approveBtn.click();
    await expect(page.getByTestId("pilot-monitor-adjustment-approved")).toContainText(/Approved in Demo/i);

    // Verify Autonomous (34) and All (47) queue tabs work
    await page.getByTestId("queue-tab-autonomous").click();
    await expect(page.getByTestId("pilot-monitor-autonomous-pathway")).toContainText(/Autonomous pathway: cleared/i);
    await page.getByTestId("queue-tab-all").click();
    await page.getByTestId("queue-tab-flagged").click();

    // Switch to Parent Micro-Check-In Preview tab -> verify unlinked PT-06 quote & approval flow
    await page.getByTestId("inspector-tab-parent").click();
    await expect(page.getByTestId("parent-checkin-preview-panel")).toBeVisible();
    const quoteCard = page.getByTestId("supervision-parent-quote-card");
    await expect(quoteCard).toBeVisible();
    await expect(quoteCard).toContainText("PT-06");
    await expect(quoteCard).toContainText(/Unlinked • Not tied to/i);
    await expect(quoteCard).toContainText(/Representative Pilot Feedback Preview/i);

    await page.getByRole("button", { name: /Approve Mobile Warm-Up Adjustment/i }).click();
    await expect(page.getByTestId("pilot-monitor-checkin-confirmed")).toContainText(/Mobile Check-In Confirmed in Preview/i);

    // Featured Spotlight quick button works
    await page.getByRole("button", { name: /Spotlight LRN-1531/i }).click();
    await expect(page.getByTestId("learner-spotlight-modal")).toBeVisible();
    await expect(page.getByTestId("spotlight-pathway-parent-voice")).toContainText(
      "Unlinked pathway perspective • Not tied to LRN-1531"
    );
    await page.keyboard.press("Escape");

    expect(runtimeErrors).toEqual([]);
  });

  test("Platform Admin /admin/investor-teaser fits 1 US Letter PDF page with Parent Quotes and strips admin toolbar in print mode", async ({
    page,
  }) => {
    const runtimeErrors = attachRuntimeErrorCollector(page);
    await page.setViewportSize({ width: 1280, height: 1100 });
    await page.goto("/admin/investor-teaser");

    // Verify 2-card compact Parent Testimonials strip is enabled by default & toggles cleanly
    const compactQuotes = page.getByTestId("parent-testimonials-compact");
    await expect(compactQuotes).toBeVisible();
    const quoteToggle = page.getByTestId("toggle-teaser-quotes-btn");
    await quoteToggle.click();
    await expect(compactQuotes).toBeHidden();
    await quoteToggle.click();
    await expect(compactQuotes).toBeVisible();

    // Verify Copy Deal-Room Summary confirmation feedback
    await page.getByTestId("copy-deal-room-summary-btn").click();
    await expect(page.getByTestId("copy-deal-room-summary-btn")).toContainText("Copied Brief ✓");

    // Verify NDA MOU partner-naming toggle works before printing
    const modeBtn = page.getByRole("button", { name: /Mode:/i });
    await modeBtn.click();
    await expect(page.getByTestId("teaser-channel-title-2")).toContainText(/Rewired for Autism Cohort Pilot/i);

    // Switch browser into @media print emulation with NDA + 2 Parent Quotes active
    await page.emulateMedia({ media: "print" });

    // Admin bar must be completely hidden in PDF print output
    await expect(page.getByRole("button", { name: /Export 1-Page PDF/i })).toBeHidden();
    await expect(compactQuotes).toBeVisible();

    // Verify single-page US Letter height budget (11in @ 96dpi = 1056px minus margins -> <= 1010px)
    const articleBox = await page.locator("article").boundingBox();
    expect(articleBox).not.toBeNull();
    expect(articleBox!.height).toBeLessThanOrEqual(1010);

    expect(runtimeErrors).toEqual([]);
  });

  // The parent testimonials change put small coloured figures on tinted
  // grounds (4.2:1 and less at 12 px) and marked the crossover chart up as an
  // image while it holds focusable week markers. Both were found by a one-off
  // scan after the suite had passed, so the scan is part of the suite now.
  test("the three screens and the spotlight modal have no serious or critical accessibility violation", async ({
    page,
  }) => {
    const scan = async (surface: string) => {
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id} x${v.nodes.length}: ${v.nodes[0]?.target.join(" ")}`);
      expect(blocking, `${surface}: serious or critical axe violations`).toEqual([]);
    };

    for (const [surface, url] of [
      ["public case study", "/case-study"],
      ["pilot monitor console", "/console/pilot-monitor"],
      ["investor teaser", "/admin/investor-teaser"],
    ] as const) {
      await page.goto(url, { waitUntil: "networkidle" });
      await scan(surface);
    }

    // The opened row keeps focus behind the modal, so its focus state is
    // scanned with it: that state is where the roster's figures failed.
    await page.goto("/case-study", { waitUntil: "networkidle" });
    await page.locator('[data-testid="learner-roster-table"] tbody tr').first().click();
    await expect(page.getByTestId("learner-spotlight-modal")).toBeVisible();
    await scan("spotlight modal over the roster");
  });
});
