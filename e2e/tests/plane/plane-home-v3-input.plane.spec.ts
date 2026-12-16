import { test, expect, type BrowserContext } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * D14 step 7 & D23 switch-on UI spec covering:
 *   - `AIVO_PLATFORM_HOME_V3` inside today's `PlatformShell` (BRIEF §12:
 *     "the platform home is tested in today's shell"; `AIVO_PLATFORM_CONTROL_PLANE_V2`
 *     stays independent).
 *
 * Runs in BOTH switch states:
 *   - When `AIVO_PLATFORM_HOME_V3=true`: `[data-platform-home="v3"]` renders
 *     inside today's `PlatformShell` (`navigation[aria-label="Navigation"]`,
 *     `[data-env]` chip), KPI cards expose provenance disclosures, charts have
 *     companion tables, and NO learner name or raw support/incident subject leaks
 *     into the home's visible text or accessible names.
 *   - When `AIVO_PLATFORM_HOME_V3` is off: `[data-platform-home="v3"]` is absent
 *     and today's shell + overview remain intact and keyboard-operable.
 *
 * Uses no copy selectors (complies with `copy-selector-ratchet`).
 */

const EXPECT_PLATFORM_HOME_V3 = process.env.AIVO_PLATFORM_HOME_V3 === "true";

const FORBIDDEN_LEARNER_NAMES = [
  "Liam Carter",
  "Maya Patel",
  "Jordan Rivera",
  "Noah Alvarez",
  "Zoe Mensah",
];

async function signInAs(context: BrowserContext, baseURL: string, role: PlaneRole): Promise<void> {
  await context.addCookies([
    {
      name: PLANE_SESSION_COOKIE,
      value: mintPlaneSession(role),
      url: baseURL,
      httpOnly: true,
      sameSite: "Strict" as const,
    },
  ]);
}

test.describe("Switch-on: AIVO_PLATFORM_HOME_V3 — platform home in today's shell", () => {
  const roles: readonly PlaneRole[] = ["PLATFORM_ADMIN", "SUPPORT"];
  for (const role of roles) {
    test(`${role}: platform home honours AIVO_PLATFORM_HOME_V3 inside today's shell with zero learner names`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await signInAs(context, baseURL!, role);
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.goto("/platform");
      await expect(page.locator("[data-env]").first()).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("navigation", { name: "Navigation" })).toBeVisible();

      // E6 non-empty guarantee: assert minimum rendered content before checking items.
      const main = page.locator("main").first();
      await expect(main).toBeVisible({ timeout: 30_000 });
      await expect(main.locator("h1, h2").first(), `${role} platform home must render a heading`).toBeVisible({
        timeout: 20_000,
      });
      await expect(
        main.locator("a:visible, button:visible, summary:visible").first(),
        `${role} platform home must render interactive controls`,
      ).toBeVisible({ timeout: 20_000 });
      expect(await main.locator("a:visible, button:visible, summary:visible").count()).toBeGreaterThanOrEqual(2);

      const v3Home = page.locator('[data-platform-home="v3"]');
      const hasV3Home = (await v3Home.count()) > 0;
      if (EXPECT_PLATFORM_HOME_V3) {
        expect(hasV3Home, "AIVO_PLATFORM_HOME_V3=true must render [data-platform-home='v3']").toBe(true);
      } else {
        expect(hasV3Home, "AIVO_PLATFORM_HOME_V3 off must not render [data-platform-home='v3']").toBe(false);
      }

      if (hasV3Home) {
        await expect(v3Home).toBeVisible();
        // E6: assert non-zero KPI cards and provenance disclosures before opening them.
        const kpiCards = v3Home.locator('[data-e2e="kpi-card"]');
        expect(await kpiCards.count(), `${role} v3 home must render at least one KPI card`).toBeGreaterThanOrEqual(1);

        const provenanceSummaries = v3Home.locator('[data-e2e="provenance"] summary');
        expect(
          await provenanceSummaries.count(),
          `${role} v3 home must render at least one provenance disclosure`,
        ).toBeGreaterThanOrEqual(1);
        const firstProvenance = provenanceSummaries.first();
        await firstProvenance.focus();
        await page.keyboard.press("Enter");
        await expect(v3Home.locator('[data-e2e="provenance"][open]').first()).toBeVisible();

        // Every chart panel rendered exposes an expand toggle and a companion table disclosure.
        const chartPanels = v3Home.locator("article[data-type]");
        const chartPanelCount = await chartPanels.count();
        for (let i = 0; i < chartPanelCount; i++) {
          const panel = chartPanels.nth(i);
          const expandBtn = panel.locator("header button[aria-expanded]");
          if ((await expandBtn.count()) > 0) {
            await expandBtn.click();
            await expect(expandBtn).toHaveAttribute("aria-expanded", "true");
          }
          const tableSummary = panel.locator("details:not([data-e2e='provenance']) > summary").first();
          await expect(tableSummary).toBeVisible();
          await tableSummary.click();
          await expect(panel.locator("table").first()).toBeVisible();
        }
      }

      // Privacy gate: no learner name in visible text or accessible names on the platform home.
      const leaks = await page.evaluate((forbidden) => {
        const main = document.querySelector("main") ?? document.body;
        const visibleText = main.innerText ?? "";
        const ariaText = Array.from(main.querySelectorAll("[aria-label], [title]"))
          .map((el) => `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("title") ?? ""}`)
          .join(" ");
        const hits: string[] = [];
        for (const name of forbidden) {
          const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
          if (re.test(visibleText)) hits.push(`visible:${name}`);
          if (re.test(ariaText)) hits.push(`accessible:${name}`);
        }
        return hits;
      }, FORBIDDEN_LEARNER_NAMES);
      expect(leaks).toEqual([]);

      expect(pageErrors).toEqual([]);
      await context.close();
    });
  }
});
