/**
 * Store-listing asset exporter.
 *
 * Renders the pixel-accurate design HTML in `store/` (App Store + Play Store) with
 * headless Chromium and exports upload-ready PNGs at each store's required native
 * size. The HTML panels are authored at preview scale, so we render at high DPI and
 * downscale to the exact spec dimensions (crisp). App icons are copied from the
 * already-generated mobile assets.
 *
 * Run:  npm run export:store     (from apps/mobile)
 * Needs Chromium: the script uses a cached browser at $PLAYWRIGHT_BROWSERS_PATH
 * (or /opt/pw-browsers); otherwise run `npx playwright install chromium` first.
 *
 * Output: store/out/  (gitignored)
 */
import { chromium } from "playwright-core";
import sharp from "sharp";
import { existsSync, mkdirSync, copyFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");            // apps/mobile
const STORE = path.join(ROOT, "store");
const OUT = path.join(STORE, "out");
const ASSETS = path.join(ROOT, "assets");

const DSF = 5; // render at 5× CSS px, then downscale to exact native size

// File, selector, and native dimensions for each store listing slot.
const JOBS = [
  { file: "appstore/AppStore-Phone.html",   sel: ".panel",        w: 1290, h: 2796, prefix: "ios-iphone-6_7" },
  { file: "playstore/PlayStore-Phone.html", sel: ".panel",        w: 1080, h: 1920, prefix: "play-phone" },
  { file: "appstore/AppStore-Tablet.html",  sel: ".tpanel",       w: 2732, h: 2048, prefix: "ios-ipad-12_9" },
  { file: "playstore/PlayStore-Tablet.html", sel: ".tpanel",      w: 2560, h: 1600, prefix: "play-tablet-10" },
  { file: "playstore/PlayStore-Phone.html", sel: "#aivo-feature", w: 1024, h: 500,  prefix: "play-feature", flatten: true },
];

function findChromium() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || "/opt/pw-browsers";
  if (existsSync(base)) {
    for (const d of readdirSync(base)) {
      if (/^chromium-\d+$/.test(d)) {
        const exe = path.join(base, d, "chrome-linux", "chrome");
        if (existsSync(exe)) return exe;
      }
    }
  }
  return undefined; // fall back to a playwright-managed install
}

async function run() {
  mkdirSync(OUT, { recursive: true });
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromium(),
    args: ["--ignore-certificate-errors"],
    ...(proxy ? { proxy: { server: proxy } } : {}),
  });
  const page = await browser.newPage({ deviceScaleFactor: DSF, viewport: { width: 1400, height: 2200 } });

  let total = 0;
  for (const job of JOBS) {
    await page.goto(pathToFileURL(path.join(STORE, job.file)).href, { waitUntil: "networkidle", timeout: 60_000 });
    await page.evaluate(() => (document.fonts ? document.fonts.ready : null)).catch(() => {});
    await page.waitForTimeout(400); // let webfonts + images settle
    const els = page.locator(job.sel);
    const n = await els.count();
    if (n === 0) { console.warn("!! no elements for", job.sel, "in", job.file); continue; }
    for (let i = 0; i < n; i++) {
      const buf = await els.nth(i).screenshot();
      const name = n > 1 ? `${job.prefix}-${String(i + 1).padStart(2, "0")}.png` : `${job.prefix}.png`;
      let img = sharp(buf).resize(job.w, job.h, { fit: "fill" });
      if (job.flatten) img = img.flatten({ background: "#ffffff" }).removeAlpha();
      await img.png().toFile(path.join(OUT, name));
      total++;
      console.log("wrote", name, `${job.w}×${job.h}`);
    }
  }
  await browser.close();

  // Store icons — reuse the generated app assets at their store names.
  copyFileSync(path.join(ASSETS, "icon.png"), path.join(OUT, "ios-app-icon-1024.png"));
  await sharp(path.join(ASSETS, "favicon.png"))
    .resize(512, 512)
    .ensureAlpha()
    .png()
    .toFile(path.join(OUT, "play-app-icon-512.png"));
  console.log(`\n✓ ${total} rendered listing graphics + 2 icons → ${path.relative(ROOT, OUT)}/`);
}

await run();
