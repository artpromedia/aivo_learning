import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintTenantCookie, type Role } from "../../utils/session";

/**
 * UNMASKED dashboard goldens (redesign Phase 17, doc 16). Unlike the shell
 * matrix (which masks `main`), these pin the DASHBOARD CONTENT itself: the
 * three role compositions and the degraded source states, at the design
 * ladder widths plus RTL. In this harness admin-svc is unconfigured, so
 * every card deterministically renders its `not_configured` state word —
 * exactly the trust/degraded frame set from the wireframes.
 *
 * Masked: ONLY the nondeterministic timestamps — the snapshot chip's clock
 * ([role=status]) and the per-card provenance rows ([data-provenance]),
 * which carry request read-times. The content under test is never masked.
 *
 * Gated behind E2E_VISUAL=1 (same policy as the shell matrix): goldens are
 * renderer-dependent; the first CI run generates them with
 * `--update-snapshots`.
 */

const visual = process.env.E2E_VISUAL === "1";
const TENANT = "tenant-demo";

const ROLES: { role: Role; slug: string }[] = [
  { role: "district_admin", slug: "district" },
  { role: "school_admin", slug: "school" },
  { role: "sped_lead", slug: "sped" },
];

const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1100, height: 800 },
  { width: 800, height: 1000 },
  { width: 390, height: 844 },
];

async function signInScoped(
  context: BrowserContext,
  baseURL: string,
  role: Role,
  locale?: string,
): Promise<void> {
  const [name, value] = mintTenantCookie(role, TENANT).split("=");
  const cookies = [{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }];
  if (locale) {
    cookies.push({ name: "aivo_locale", value: locale, url: baseURL, httpOnly: false, sameSite: "Lax" as const });
  }
  await context.addCookies(cookies);
}

interface LanguagePreferenceSnapshot {
  stored: boolean;
  uiLocale: string;
  source: string;
  explicit: boolean;
}

async function readLanguagePreference(
  context: BrowserContext,
  baseURL: string,
): Promise<LanguagePreferenceSnapshot> {
  const response = await context.request.get(`${baseURL}/api/account/language-preferences`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  const preferences = body.data?.preferences;
  if (body.status !== "ok" || !body.data || !preferences) {
    throw new Error("account language-preferences response was missing data");
  }
  return {
    stored: Boolean(body.data.stored),
    uiLocale: String(preferences.uiLocale ?? "en"),
    source: String(preferences.source ?? "device_hint"),
    explicit: Boolean(preferences.explicit),
  };
}

async function writeLanguagePreference(
  context: BrowserContext,
  baseURL: string,
  uiLocale: string,
  source: "self" | "device_hint",
): Promise<void> {
  const response = await context.request.patch(`${baseURL}/api/account/language-preferences`, {
    data: { uiLocale, source },
  });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.data?.effective?.uiLocale).toBe(uiLocale);
}

test.describe("dashboard content goldens (unmasked, degraded-state truth)", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");

  for (const { role, slug } of ROLES) {
    for (const vp of WIDTHS) {
      test(`dashboard:${slug} @ ${vp.width}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          reducedMotion: "reduce",
        });
        await signInScoped(context, baseURL!, role);
        const page = await context.newPage();
        await page.goto("/admin");
        await page.getByRole("button", { name: "Refresh" }).waitFor();
        await expect(page).toHaveScreenshot(`admin-dashboard-${slug}-${vp.width}.png`, {
mask: [
            page.locator("[role=status]"),
            page.locator("[data-provenance]"),
            // Per-request correlation id — a fresh value on every render.
            page.locator("[data-support-reference]"),
          ],
          fullPage: true,
          animations: "disabled",
          // Sub-0.1% tolerance: the masked clock strings vary in glyph width
          // between runs, which can shift a wrapped line by a pixel. Real
          // layout regressions move thousands of pixels, not hundreds.
          maxDiffPixels: 1500,
        });
        await context.close();
      });
    }
  }

  test("dashboard:district RTL (Arabic)", async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await signInScoped(context, baseURL!, "district_admin", "ar");
    let page: Page | null = null;
    let previous: LanguagePreferenceSnapshot | null = null;
    let arabicPreferenceWritten = false;
    try {
      previous = await readLanguagePreference(context, baseURL!);
      if (previous.stored) {
        const source = previous.source === "device_hint" && !previous.explicit ? "device_hint" : "self";
        await writeLanguagePreference(context, baseURL!, "ar", source);
        arabicPreferenceWritten = true;
      }

      page = await context.newPage();
      if (!previous.stored) {
        await page.route("**/api/account/language-preferences", async (route) => {
          const request = route.request();
          const payload = request.postData() ? JSON.parse(request.postData()!) : {};
          if (request.method() === "PATCH" && payload.source === "device_hint") {
            await route.fulfill({
              status: 503,
              contentType: "application/json",
              body: JSON.stringify({ status: "error", code: "E2E_DEVICE_HINT_WRITE_SUPPRESSED" }),
            });
            return;
          }
          await route.continue();
        });
      }

      await page.goto("/admin");
      await page.getByRole("main").waitFor();
      await expect(page.locator("html")).toHaveAttribute("lang", "ar");
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page).toHaveScreenshot("admin-dashboard-district-rtl.png", {
        mask: [
          page.locator("[role=status]"),
          page.locator("[data-provenance]"),
          // Per-request correlation id — a fresh value on every render.
          page.locator("[data-support-reference]"),
        ],
        fullPage: true,
        animations: "disabled",
        maxDiffPixels: 1500,
      });
    } finally {
      try {
        if (page) await page.close();
        if (previous?.stored && arabicPreferenceWritten) {
          const source =
            previous.source === "device_hint" && !previous.explicit ? "device_hint" : "self";
          await writeLanguagePreference(context, baseURL!, previous.uiLocale, source);
        }
        if (previous) {
          const restored = await readLanguagePreference(context, baseURL!);
          expect(restored.stored).toBe(previous.stored);
          if (previous.stored) expect(restored.uiLocale).toBe(previous.uiLocale);
        }
      } finally {
        await context.close();
      }
    }
  });
});
