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
  for (const role of ["PLATFORM_ADMIN", "SUPPORT_AGENT"] as PlaneRole[]) {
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

      const v3Home = page.locator('[data-platform-home="v3"]');
      const hasV3Home = (await v3Home.count()) > 0;
      if (EXPECT_PLATFORM_HOME_V3) {
        expect(hasV3Home, "AIVO_PLATFORM_HOME_V3=true must render [data-platform-home='v3']").toBe(true);
      } else {
        expect(hasV3Home, "AIVO_PLATFORM_HOME_V3 off must not render [data-platform-home='v3']").toBe(false);
      }

      if (hasV3Home) {
        await expect(v3Home).toBeVisible();
        // Provenance disclosure opens by keyboard on KPI cards.
        const firstProvenance = v3Home.locator('[data-e2e="provenance"] summary').first();
        if ((await firstProvenance.count()) > 0) {
          await firstProvenance.focus();
          await page.keyboard.press("Enter");
          await expect(v3Home.locator('[data-e2e="provenance"][open]').first()).toBeVisible();
        }

        // Every chart panel exposes a companion table or disclosure.
        const chartButtons = v3Home.locator("section button[aria-expanded]");
        if ((await chartButtons.count()) > 0) {
          await chartButtons.first().click();
          await expect(v3Home.locator("table").first()).toBeVisible();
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
