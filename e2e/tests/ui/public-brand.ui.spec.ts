import fs from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";

/**
 * Public prompt 9 (design sweep, `public-site-brand.md`): the public site
 * renders on the one-product direction in every sitemap route, in a left-to-
 * right and a right-to-left locale, and legacy locale URLs redirect.
 *
 * No screenshots, so no baselines. With `AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE`
 * off (e2e.yml) only the redirect check runs; switch-on.yml loads
 * `scripts/ci/switch-on/switches-on.env` and runs the brand checks too.
 */

const repo = path.resolve(__dirname, "../../..");
const SWITCH_ON = process.env.AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE === "true";
const LOCALES = ["en", "es", "ar"] as const;

/** Paths of the sitemap's ROUTES, read from the source so the list cannot drift. */
function sitemapRoutes(): string[] {
  const src = fs.readFileSync(path.join(repo, "apps/web/src/app/sitemap.ts"), "utf8");
  const block = src.slice(src.indexOf("const ROUTES"), src.indexOf("];", src.indexOf("const ROUTES")));
  const paths = [...block.matchAll(/path:\s*"([^"]+)"/g)].map((m) => m[1]!);
  if (paths.length < 20) throw new Error(`sitemap ROUTES parse found only ${paths.length} paths`);
  return paths;
}

const localized = (locale: string, route: string) => (locale === "en" ? route : `/${locale}${route === "/" ? "" : route}`);

/** Old-direction values (D1/D15): warm paper, sage panel; Manrope / Georgia faces; the access focus blue. */
const WARM_BACKGROUNDS = ["rgb(255, 250, 241)", "rgb(224, 237, 219)"];
const OLD_FACES = /manrope|georgia/i;
const FOCUS_BLUE = "rgb(22, 73, 173)";

test.describe("public site brand direction", () => {
  for (const locale of LOCALES) {
    for (const route of sitemapRoutes()) {
      const url = localized(locale, route);
      test(`${url} is on the one-product direction`, async ({ page }) => {
        test.skip(!SWITCH_ON, "the public-site switch is off in this lane; switch-on.yml runs these");
        const response = await page.goto(url, { waitUntil: "domcontentloaded" });
        expect(response?.status(), url).toBeLessThan(400);

        await expect(page.locator("[data-public-site] header[data-aivo-masthead]")).toHaveCount(1);

        const offenders = await page.evaluate(
          ({ warm, faces }) => {
            const out: string[] = [];
            const re = new RegExp(faces, "i");
            for (const el of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
              const cs = getComputedStyle(el);
              if (warm.includes(cs.backgroundColor)) out.push(`${el.tagName.toLowerCase()} background ${cs.backgroundColor}`);
              if (/^(H1|H2|H3|EM)$/.test(el.tagName) && re.test(cs.fontFamily)) out.push(`${el.tagName.toLowerCase()} font ${cs.fontFamily}`);
            }
            return out.slice(0, 10);
          },
          { warm: WARM_BACKGROUNDS, faces: OLD_FACES.source },
        );
        expect(offenders, url).toEqual([]);

        const firstLink = page.locator("main a[href]").first();
        if ((await firstLink.count()) > 0) {
          await firstLink.focus();
          await page.keyboard.press("Shift+Tab");
          await page.keyboard.press("Tab");
          const outline = await firstLink.evaluate((el) => getComputedStyle(el).outlineColor);
          expect(outline, `${url} focus outline`).toBe(FOCUS_BLUE);
        }
      });
    }
  }
});

test.describe("legacy marketing URLs redirect under a locale prefix", () => {
  test("each /es/<legacy source> answers 308 to /es/<destination>", async ({ request }) => {
    const src = fs.readFileSync(path.join(repo, "apps/web/next.config.mjs"), "utf8");
    const block = src.slice(src.indexOf("PUBLIC_MARKETING_REDIRECTS = ["), src.indexOf("];", src.indexOf("PUBLIC_MARKETING_REDIRECTS = [")));
    const rules = [...block.matchAll(/source:\s*"([^"]+)",\s*destination:\s*"([^"]+)",\s*permanent:\s*true/g)]
      .map((m) => ({ source: m[1]!, destination: m[2]! }))
      .filter((r) => !r.source.includes(":") && !r.source.includes("("));
    expect(rules.length, "parsed redirect rules").toBeGreaterThan(10);
    for (const { source, destination } of rules) {
      const res = await request.get(`/es${source}`, { maxRedirects: 0 });
      expect(res.status(), `/es${source}`).toBe(308);
      const location = new URL(res.headers()["location"] ?? "", "http://x");
      expect(`${location.pathname}${location.hash}`, `/es${source}`).toBe(`/es${destination.split("?")[0]}`);
    }
  });
});
