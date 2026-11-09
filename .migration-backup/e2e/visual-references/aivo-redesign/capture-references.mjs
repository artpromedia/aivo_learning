// Deterministic reference capture for the Aivo redesign prototypes.
//
// Opens each design_handoff_aivo_redesign/*.dc.html prototype in Chromium,
// serves the frozen ./vendor CDN assets via route interception (no live
// network), drives the LEFT CONTROL RAIL by clicking its labeled buttons,
// then screenshots ONLY the product device frame (never the rail) into
// ./references/<workstream>/<name>.png.
//
// Usage:
//   node capture-references.mjs [shots.w1.json ...]
// With no args, captures every shots.*.json list in this directory.
//
// Env: E2E_CHROMIUM_PATH — pre-installed Chromium (falls back to Playwright
// resolution). These references are TEST ARTIFACTS; they are never bundled
// into production applications.
import { chromium } from "@playwright/test";
import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..");
const handoffDir = path.join(repoRoot, "design_handoff_aivo_redesign");
const vendorDir = path.join(here, "vendor");
const urlMap = JSON.parse(readFileSync(path.join(vendorDir, "url-map.json"), "utf8"));

const shotFiles = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readdirSync(here).filter((f) => /^shots\..*\.json$/.test(f));

const executablePath = process.env.E2E_CHROMIUM_PATH || undefined;
const browser = await chromium.launch({ executablePath });

const FREEZE_CSS = `
  *, *::before, *::after {
    animation-play-state: paused !important;
    transition: none !important;
    caret-color: transparent !important;
  }
`;

let failures = 0;
for (const shotFile of shotFiles) {
  const list = JSON.parse(readFileSync(path.join(here, shotFile), "utf8"));
  const outDir = path.join(here, "references", list.workstream);
  mkdirSync(outDir, { recursive: true });

  const context = await browser.newContext({
    viewport: { width: list.viewport?.width ?? 1920, height: list.viewport?.height ?? 1400 },
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
    locale: "en-US",
    timezoneId: "UTC",
  });
  // Serve frozen vendor assets; block any other external request so a CDN
  // outage or drift can never change the reference pixels.
  await context.route(/^https:\/\//, async (route) => {
    const url = route.request().url();
    const hit = urlMap[url];
    if (hit) {
      await route.fulfill({
        body: readFileSync(path.join(vendorDir, hit.file)),
        contentType: hit.contentType,
      });
    } else {
      await route.abort();
    }
  });

  const page = await context.newPage();
  const fileUrl = pathToFileURL(path.join(handoffDir, list.prototype)).href;
  await page.goto(fileUrl);
  // The prototype mounts after Babel compiles the inline JSX.
  await page.locator("aside button").first().waitFor({ timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: FREEZE_CSS });

  for (const shot of list.shots) {
    try {
      for (const label of shot.clicks ?? []) {
        await page
          .locator("aside")
          .getByText(label, { exact: true })
          .first()
          .click({ timeout: 10_000 });
        await page.waitForTimeout(120);
      }
      if (shot.settleMs) await page.waitForTimeout(shot.settleMs);
      await page.evaluate(() => document.fonts.ready);
      // The device frame is the fixed-size inner div (transform-origin:top left);
      // capturing it excludes the review rail by construction.
      const frame = page.locator('main div[style*="transform-origin"]').first();
      await frame.waitFor({ timeout: 10_000 });
      await frame.screenshot({
        path: path.join(outDir, `${shot.name}.png`),
        animations: "disabled",
      });
      console.log(`ok  ${list.workstream}/${shot.name}`);
    } catch (err) {
      failures++;
      console.error(`FAIL ${list.workstream}/${shot.name}: ${String(err).split("\n")[0]}`);
    }
  }
  await context.close();
}

await browser.close();
if (failures) {
  console.error(`${failures} capture(s) failed`);
  process.exit(1);
}
