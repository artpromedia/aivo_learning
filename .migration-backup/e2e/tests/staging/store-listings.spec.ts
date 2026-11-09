import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Store-listing actions against a DEPLOYED environment (homepage + auth).
 *
 * The web app renders an App Store / Google Play action only for a verified
 * listing URL supplied at runtime (AIVO_APP_STORE_URL / AIVO_PLAY_STORE_URL).
 * This journey never skips and never assumes either store exists — one-store
 * and no-store availability are allowed by the product contract — it
 * certifies the fail-closed rules instead:
 *
 *   - every rendered store anchor is HTTPS on the real store host with the
 *     store's listing shape (Play: exactly the canonical Android package
 *     parsed from packages/mobile-store-contract), opens in a new tab with
 *     rel="noopener noreferrer", and carries a destination-bearing name;
 *   - when no store is rendered there is NO wrapper artifact (no empty
 *     section, footer column, or auth strip);
 *   - the homepage closing band, the marketing footer and the sign-in page
 *     agree on which stores are live (one server-side resolver);
 *   - transient auth routes (sign-out) never show the prompt.
 *
 * Self-skips without E2E_BASE_URL exactly like the other staging journeys;
 * E2E_REQUIRE_STAGING_CREDS=1 turns that skip into a hard failure.
 */

const BASE = process.env.E2E_BASE_URL;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(
      `E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — refusing to certify ` +
        `a release whose ${what} journey never ran. Set ${how}.`,
    );
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
function tsConst(name: string, src: string): string {
  const m = src.match(new RegExp(`^export const ${name} = "([^"]+)"`, "m"));
  if (!m) throw new Error(`cannot parse ${name} from canonical source`);
  return m[1];
}
const contractSrc = readFileSync(
  path.join(REPO_ROOT, "packages", "mobile-store-contract", "src", "index.ts"),
  "utf8",
);
const ANDROID_PACKAGE = tsConst("ANDROID_PACKAGE_NAME", contractSrc);
const APPLE_HOST = tsConst("APP_STORE_LISTING_HOST", contractSrc);
const PLAY_HOST = tsConst("PLAY_STORE_LISTING_HOST", contractSrc);
const PLAY_PATH = tsConst("PLAY_STORE_LISTING_PATH", contractSrc);

const APPLE_PATH_RE = /^\/(?:[a-z]{2}\/)?app\/(?:[a-z0-9][a-z0-9-]*\/)?id\d{6,}\/?$/i;

type Store = "apple" | "google";

async function storeAnchors(page: import("@playwright/test").Page, scope: string) {
  const anchors = page.locator(`${scope} a[data-store]`);
  const n = await anchors.count();
  const out: Array<{ store: Store; href: string; target: string | null; rel: string | null; name: string | null }> = [];
  for (let i = 0; i < n; i++) {
    const a = anchors.nth(i);
    out.push({
      store: (await a.getAttribute("data-store")) as Store,
      href: (await a.getAttribute("href")) ?? "",
      target: await a.getAttribute("target"),
      rel: await a.getAttribute("rel"),
      name: await a.getAttribute("aria-label"),
    });
  }
  return out;
}

function assertStoreAnchor(a: { store: Store; href: string; target: string | null; rel: string | null; name: string | null }) {
  const url = new URL(a.href);
  expect(url.protocol, `${a.store} must be https`).toBe("https:");
  if (a.store === "apple") {
    expect(url.hostname).toBe(APPLE_HOST);
    expect(url.pathname).toMatch(APPLE_PATH_RE);
  } else {
    expect(url.hostname).toBe(PLAY_HOST);
    expect(url.pathname.replace(/\/+$/, "")).toBe(PLAY_PATH);
    expect(url.searchParams.get("id")).toBe(ANDROID_PACKAGE);
  }
  expect(a.target).toBe("_blank");
  expect(a.rel).toContain("noopener");
  expect(a.rel).toContain("noreferrer");
  expect(a.name, "accessible name names the destination store").toMatch(
    a.store === "apple" ? /app store/i : /google play/i,
  );
}

test.describe("store listing actions", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");

  test("homepage, footer and sign-in expose only verified live listings, fail closed otherwise", async ({ page }) => {
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });

    const band = await storeAnchors(page, '[data-testid="app-download-section"]');
    const footer = await storeAnchors(page, '[data-testid="footer-app-links"]');
    for (const a of [...band, ...footer]) assertStoreAnchor(a);

    const liveStores = [...new Set(band.map((a) => a.store))].sort();
    expect([...new Set(footer.map((a) => a.store))].sort(), "footer agrees with the closing band").toEqual(liveStores);
    expect(band.length, "at most one action per store").toBeLessThanOrEqual(2);

    if (liveStores.length === 0) {
      // No store configured: no artifact of the module may remain anywhere.
      await expect(page.locator('[data-testid="app-download-section"]')).toHaveCount(0);
      await expect(page.locator('[data-testid="footer-app-links"]')).toHaveCount(0);
      await expect(page.locator("[data-app-download-surface]")).toHaveCount(0);
    } else {
      await expect(page.locator('[data-testid="app-download-section"]')).toHaveCount(1);
      await expect(page.locator('[data-testid="footer-app-links"]')).toHaveCount(1);
    }

    // Sign-in (human-facing) shows the same stores; nothing else, nothing more.
    await page.goto(`${BASE}/signin`, { waitUntil: "domcontentloaded" });
    const auth = await storeAnchors(page, '[data-testid="auth-app-prompt"]');
    for (const a of auth) assertStoreAnchor(a);
    expect([...new Set(auth.map((a) => a.store))].sort(), "auth prompt agrees with the homepage").toEqual(liveStores);
    if (liveStores.length === 0) {
      await expect(page.locator('[data-testid="auth-app-prompt"]')).toHaveCount(0);
    }

    // Transient routes: never a store prompt during a hand-off. An anonymous /signout
    // may bounce to /signin (legacy) — only a rendered sign-out screen is asserted;
    // /verify-email renders under the same layout on every deployment.
    await page.goto(`${BASE}/signout`, { waitUntil: "domcontentloaded" });
    if (!/\/signin(?:[/?#]|$)/.test(page.url())) await expect(page.locator('[data-testid="auth-app-prompt"]')).toHaveCount(0);
    await page.goto(`${BASE}/verify-email`, { waitUntil: "domcontentloaded" });
    await expect(page.locator('[data-testid="auth-language-control"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="auth-app-prompt"]')).toHaveCount(0);
  });
});
