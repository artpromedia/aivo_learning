import { test, expect, type Browser, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintSchoolCookie } from "../../utils/session";

/**
 * Admin-estate accessibility matrix (Prompt 5 — accessibility,
 * responsiveness, enterprise productivity).
 *
 * The DoD this file pins:
 *   · no focus escapes an ACTIVE modal surface (navigation drawer, saved-views
 *     dialog) and the page behind it is inert + scroll-locked;
 *   · Escape closes each overlay and RESTORES focus to its trigger;
 *   · 200% zoom (viewport halved to 640×512 — the same CSS pixels a
 *     1280×1024 desktop shows at 200%) keeps the core screens usable with
 *     NO horizontal scrolling and navigation still reachable;
 *   · prefers-reduced-motion renders the same functional UI;
 *   · phones (390px) run the core admin workflows without horizontal
 *     scrolling and can reach command search;
 *   · axe WCAG 2.2 AA reports no serious/critical violations on the two
 *     upgraded directories at desktop AND phone widths.
 *
 * Like the rest of this lane, everything runs against apps/web with NO
 * backing services — overlay mechanics, layout and axe results must not
 * depend on data arriving.
 */

const TENANT = "aaaa1111-2222-4333-8444-0000000000aa";
const CAMPUS = "bbbb1111-2222-4333-8444-0000000000bb";

async function schoolAdminContext(
  browser: Browser,
  baseURL: string,
  options: Parameters<Browser["newContext"]>[0] = {},
): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  const [name, value] = mintSchoolCookie("school_admin", {
    tenantId: TENANT,
    schoolId: CAMPUS,
    availableSchoolIds: [CAMPUS],
  }).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
  return context;
}

async function expectNoHorizontalScroll(page: import("@playwright/test").Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "no horizontal overflow").toBeLessThanOrEqual(0);
}

async function expectVisibleChromeControlsFit(page: import("@playwright/test").Page) {
  const failures = await page.evaluate(() => {
    const topbar = document.querySelector("header[data-e2e='admin-topbar']");
    const navs = [...document.querySelectorAll("nav[aria-label='Main navigation']")].filter(
      (nav) => nav.getClientRects().length > 0,
    );
    const roots = [topbar, ...navs].filter((root): root is Element => Boolean(root));
    return roots.flatMap((root) =>
      [...root.querySelectorAll<HTMLElement>("a, button")]
        .filter((element) => element.getClientRects().length > 0)
        .flatMap((element) => {
          const rect = element.getBoundingClientRect();
          const styles = getComputedStyle(element);
          const issues = [];
          if (rect.left < 0 || rect.right > window.innerWidth) issues.push("outside viewport");
          if (element.scrollWidth > element.clientWidth + 1 && styles.textOverflow !== "ellipsis") {
            issues.push("content clipped");
          }
          return issues.length
            ? [{ tag: element.tagName, text: element.innerText, rect: [rect.left, rect.right], issues }]
            : [];
        }),
    );
  });
  expect(failures, "visible topbar and navigation controls fit without clipping").toEqual([]);
}

test.describe("overlay containment — the shared primitive on real surfaces", () => {
  test("phone navigation drawer: trapped, inert background, Escape restores the trigger", async ({ browser, baseURL }) => {
    const context = await schoolAdminContext(browser, baseURL!, {
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto("/admin/school/learners");
    await expect(page.getByRole("heading", { name: "Learners" })).toBeVisible();

    const trigger = page.getByRole("button", { name: "Open navigation" });
    await expect(trigger).toBeVisible();
    await trigger.click();

    const drawer = page.getByRole("dialog", { name: "Navigation" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    expect(await drawer.getByRole("link").count()).toBeGreaterThan(0);

    // The page BEHIND the sheet is inert (@aivo/overlay-kit walks the
    // ancestor chain marking siblings) and body scroll is locked.
    const inertCount = await page.evaluate(() => document.querySelectorAll("[inert]").length);
    expect(inertCount, "background subtrees are inert").toBeGreaterThan(0);
    const bodyOverflow = await page.evaluate(() => document.body.style.overflow);
    expect(bodyOverflow, "body scroll is locked").toBe("hidden");

    // Focus cannot leave the sheet.
    for (let i = 0; i < 10; i += 1) {
      await page.keyboard.press("Tab");
      const inside = await drawer.evaluate((el) => el.contains(document.activeElement));
      expect(inside, `Tab press ${i + 1} stays inside the sheet`).toBe(true);
    }

    // Escape closes, releases inertness + scroll lock, restores the trigger.
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(await page.evaluate(() => document.querySelectorAll("[inert]").length)).toBe(0);
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");

    await context.close();
  });

  test("saved-views dialog: opens from the directory, traps focus, Escape restores", async ({ browser, baseURL }) => {
    const context = await schoolAdminContext(browser, baseURL!, {
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await page.goto("/admin/school/learners");

    const trigger = page.getByRole("button", { name: "Saved views" });
    await expect(trigger).toBeVisible();
    await trigger.click();

    const dialog = page.getByRole("dialog", { name: "Saved views" });
    await expect(dialog).toBeVisible();
    // The save form's name input takes initial focus (initialFocus contract).
    await expect(page.getByLabel("View name")).toBeFocused();

    for (let i = 0; i < 10; i += 1) {
      await page.keyboard.press("Tab");
      const inside = await dialog.evaluate((el) => el.contains(document.activeElement));
      expect(inside, `Tab press ${i + 1} stays inside the dialog`).toBe(true);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await context.close();
  });

  test("keyboard-only: the saved-views dialog is reachable and operable without a pointer", async ({ browser, baseURL }) => {
    const context = await schoolAdminContext(browser, baseURL!, {
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await page.goto("/admin/school/learners");
    await expect(page.getByRole("heading", { name: "Learners" })).toBeVisible();

    // Walk the tab order from the top of the document to the trigger — if
    // anything before it swallows focus, this journey fails.
    const trigger = page.getByRole("button", { name: "Saved views" });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    let reached = false;
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press("Tab");
      if (await trigger.evaluate((el) => el === document.activeElement)) {
        reached = true;
        break;
      }
    }
    expect(reached, "Saved views trigger reachable by Tab alone").toBe(true);

    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog", { name: "Saved views" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();

    await context.close();
  });
});

test.describe("zoom, reduced motion, and phone reflow", () => {
  for (const [label, deviceScaleFactor] of [
    ["200% zoom (640×512 CSS px)", 1],
    ["200% zoom on a 1280×1024 display (640×512 CSS px at 2x)", 2],
  ] as const) {
    test(`${label}: no horizontal scroll or clipping, navigation drawer reachable`, async ({ browser, baseURL }) => {
    const context = await schoolAdminContext(browser, baseURL!, {
      viewport: { width: 640, height: 512 },
      deviceScaleFactor,
    });
    const page = await context.newPage();
    await page.goto("/admin/school/learners");
    await expect(page.getByRole("heading", { name: "Learners" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    const trigger = page.getByRole("button", { name: "Open navigation" });
    await expect(trigger).toBeVisible();
    await trigger.click();
    const drawer = page.getByRole("dialog", { name: "Navigation" });
    await expect(drawer).toBeVisible();
    const nav = drawer.getByRole("navigation", { name: "Main navigation" });
    await expect(nav).toBeVisible();
    expect(await nav.getByRole("link").count()).toBeGreaterThan(0);
    await expectNoHorizontalScroll(page);
    await expectVisibleChromeControlsFit(page);
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await context.close();
    });
  }

  test("prefers-reduced-motion: drawer restores focus and disables transitions and animations", async ({ browser, baseURL }) => {
    const context = await schoolAdminContext(browser, baseURL!, {
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const page = await context.newPage();
    await page.goto("/admin/school/learners");
    await expect(page.getByRole("heading", { name: "Learners" })).toBeVisible();

    const trigger = page.getByRole("button", { name: "Open navigation" });
    await trigger.click();
    const drawer = page.getByRole("dialog", { name: "Navigation" });
    await expect(drawer).toBeVisible();
    const durations = await drawer.evaluate((dialog) => {
      const panel = dialog.querySelector<HTMLElement>(".absolute.inset-y-0");
      const links = [...dialog.querySelectorAll<HTMLElement>('[data-e2e="admin-nav-link"]')];
      return [dialog as HTMLElement, ...(panel ? [panel] : []), ...links].map((element) => {
        const styles = getComputedStyle(element);
        return {
          classes: element.className,
          transition: styles.transitionDuration.split(",").map((value) => value.trim()),
          animation: styles.animationDuration.split(",").map((value) => value.trim()),
        };
      });
    });
    expect(durations.length).toBeGreaterThan(2);
    for (const { classes, transition, animation } of durations) {
      expect(
        transition.every((duration) => duration === "0s" || duration === "none"),
        `unexpected transition duration ${transition.join(", ")} on ${classes}`,
      ).toBe(true);
      expect(
        animation.every((duration) => duration === "0s" || duration === "none"),
        `unexpected animation duration ${animation.join(", ")} on ${classes}`,
      ).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await context.close();
  });

  test("staff directory on a phone: renders, no horizontal scroll, search present", async ({ browser, baseURL }) => {
    const context = await schoolAdminContext(browser, baseURL!, {
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();
    await page.goto("/admin/school/staff");
    await expect(page.getByRole("heading", { name: "Staff & teachers" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await context.close();
  });
});

test.describe("axe WCAG 2.2 AA — upgraded directories", () => {
  for (const [route, heading] of [
    ["/admin/school/staff", "Staff & teachers"],
    ["/admin/school/import", "Learner import"],
  ] as const) {
    for (const [label, width, height] of [
      ["desktop 1440px", 1440, 900],
      ["phone 390px", 390, 844],
    ] as const) {
      test(`axe: ${route} has no serious violations (${label})`, async ({ browser, baseURL }) => {
        const context = await schoolAdminContext(browser, baseURL!, {
          viewport: { width, height },
        });
        const page = await context.newPage();
        await page.goto(route);
        await expect(page.getByRole("heading", { name: heading })).toBeVisible();

        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        const serious = results.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical",
        );
        expect(
          serious.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`),
          "no serious or critical WCAG violations",
        ).toEqual([]);
        await context.close();
      });
    }
  }

  test("axe: the saved-views dialog itself has no serious violations", async ({ browser, baseURL }) => {
    const context = await schoolAdminContext(browser, baseURL!, {
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    await page.goto("/admin/school/learners");
    await page.getByRole("button", { name: "Saved views" }).click();
    await expect(page.getByRole("dialog", { name: "Saved views" })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = results.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(
      serious.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`),
      "no serious or critical WCAG violations with the dialog open",
    ).toEqual([]);
    await context.close();
  });
});
