import { test, expect, type BrowserContext } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Aivo redesign W1 visual matrix — learner home + tutor discovery.
 *
 * Implementation-side captures for the pixel-perfect redesign
 * (design_handoff_aivo_redesign/W1). Reference pixels for comparison live in
 * e2e/visual-references/aivo-redesign/w1 (captured from the prototypes by
 * capture-references.mjs); the goldens here pin the PRODUCTION rendering so
 * regressions against the implemented design fail CI.
 *
 * Gated on E2E_VISUAL=1 exactly like admin-visual-matrix.ui.spec.ts: goldens
 * are platform-renderer dependent and are produced on linux chromium.
 * First run: `E2E_VISUAL=1 npx playwright test --project=ui-chromium
 *   aivo-redesign-w1-visual --update-snapshots`.
 */

const visual = process.env.E2E_VISUAL === "1";

// Deterministic resume state: prepare a REAL lesson session for the seeded
// learner through the real API (idempotent — prepare resumes the existing
// in_progress session), so the home mission card and the discovery
// Continue-with card render the same content on every capture.
test.beforeAll(async ({ request, baseURL }) => {
  if (!visual) return;
  const [name, value] = mintCookie("learner").split("=");
  await request.post(`${baseURL}/api/lesson-shell/prepare`, {
    headers: { cookie: `${name}=${value}`, "content-type": "application/json" },
    data: { learnerId: "liam", tutorSlug: "nova", mode: "lesson" },
  });
});

// W1 required responsive references (handoff): four web-capturable sizes plus
// both phone widths. 1194/834 tablet behavior is web-rendered at those widths.
const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1194, height: 834 },
  { width: 834, height: 1100 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
];

const SCREENS: { slug: string; path: string }[] = [
  { slug: "home", path: "/learner" },
  { slug: "discovery", path: "/learner/stages" },
];

async function signInAsLearner(context: BrowserContext, baseURL: string): Promise<void> {
  const role: Role = "learner";
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

test.describe("aivo redesign W1 visual matrix", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");

  for (const screen of SCREENS) {
    for (const vp of VIEWPORTS) {
      test(`${screen.slug} @ ${vp.width}x${vp.height}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          reducedMotion: "reduce",
        });
        await signInAsLearner(context, baseURL!);
        const page = await context.newPage();
        await page.goto(screen.path);
        // Settled state: the redesigned pages render their content sections
        // only after the real reads resolve (loading renders role=status
        // skeletons instead).
        await page.locator("main section").first().waitFor({ timeout: 45_000 });
        // Deterministic content: seeded demo tenant (liam). Greeting varies by
        // clock, so it is masked; everything else must be pixel-stable.
        await page.evaluate(async () => {
        await document.fonts.ready;
        // Deterministic pixels: every image fully loaded + decoded — <img>
        // elements AND CSS background-image urls (TutorAvatar paints its PNG
        // as a background, which document.images never covers).
        const waits = Array.from(document.images).map((img) =>
          img.complete ? img.decode().catch(() => {}) : new Promise((done) => { img.onload = img.onerror = done; }),
        );
        const bgUrls = new Set<string>();
        for (const el of document.querySelectorAll("*")) {
          const bg = getComputedStyle(el).backgroundImage;
          for (const m of bg.matchAll(/url\("?([^")]+)"?\)/g)) bgUrls.add(m[1]);
        }
        for (const url of bgUrls) {
          waits.push(
            new Promise((done) => {
              const probe = new Image();
              probe.onload = probe.onerror = done;
              probe.src = url;
              if (probe.complete) done(undefined);
            }),
          );
        }
        await Promise.all(waits);
      });
        await expect(page).toHaveScreenshot(`w1-${screen.slug}-${vp.width}.png`, {
          fullPage: true,
          animations: "disabled",
          mask: [page.locator("[data-visual-mask]")],
          maxDiffPixelRatio: 0.003,
        });
        await context.close();
      });
    }
  }
});
