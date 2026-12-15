/**
 * D19 I4. Run npm run export:store -- /path/to/the/extracted/I2/artifact.
 * Read only the expected files. Never fall back to a previous screenshot.
 */
import { chromium } from "playwright-core";
import sharp from "sharp";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { verifyStoreClaims } from "../../../scripts/ci/verify-store-claims.mjs";

const MOBILE = fileURLToPath(new URL("../", import.meta.url));
const STORIES = ["01-lesson", "02-progress", "03-accessibility", "04-iep-goals", "05-care-team", "06-homework", "07-motivation"];
const IPHONE = "appstore/AppStore-Phone.html";
const PLAY = "playstore/PlayStore-Phone.html";
const TABLET = "playstore/PlayStore-Tablet.html";

// The medium iPhone frame uses the large capture. Its UI is identical.
// Only the frame changes size. The screen always keeps its native proportions.
const JOBS = [
  { file: IPHONE, sel: ".panel", prefix: "ios-iphone-6_7", dir: "en-US/iphone", w: 1290, h: 2796 },
  { file: IPHONE, sel: ".panel", prefix: "ios-iphone-medium", dir: "en-US/iphone", w: 1179, h: 2556 },
  { file: "appstore/AppStore-Tablet.html", sel: ".tpanel", prefix: "ios-ipad-13", dir: "en-US/ipad", w: 2732, h: 2048 },
  { file: PLAY, sel: ".panel", prefix: "play-phone", dir: "en-US/android-phone", w: 1080, h: 1920 },
  { file: TABLET, sel: ".tpanel", prefix: "play-tablet-7", dir: "en-US/android-tablet-7", w: 1920, h: 1080 },
  { file: TABLET, sel: ".tpanel", prefix: "play-tablet-10", dir: "en-US/android-tablet-10", w: 2560, h: 1440 },
  { file: PLAY, sel: "#aivo-feature", prefix: "play-feature", w: 1024, h: 500 },
  { file: IPHONE, sel: ".proof", prefix: "ar-iphone", dir: "ar/iphone", w: 1290, h: 2796 },
];

function stories(job) {
  if (!job.dir) return [null];
  if (job.sel === ".proof") return STORIES.slice(0, 1);
  return job.sel === ".tpanel" ? STORIES.slice(0, 6) : STORIES;
}

function findChromium() {
  const base = process.env.PLAYWRIGHT_BROWSERS_PATH || "/opt/pw-browsers";
  if (!existsSync(base)) return;
  for (const dir of readdirSync(base)) {
    if (!/^chromium-\d+$/.test(dir)) continue;
    for (const linux of ["chrome-linux", "chrome-linux64"]) {
      const exe = path.join(base, dir, linux, "chrome");
      if (existsSync(exe)) return exe;
    }
  }
}

export async function checkPng(bytes, name, w, h, kind) {
  const meta = await sharp(bytes).metadata();
  if (meta.format !== "png" || meta.width !== w || meta.height !== h ||
      (meta.pages ?? 1) !== 1 || (meta.orientation ?? 1) !== 1) {
    throw new Error(`${name} must be a single ${w}×${h} PNG in the stated orientation`);
  }
  if (kind === "capture") {
    // Metadata and browser decode can both succeed on a partially written PNG.
    // Require its terminating IEND chunk and decode every scanline up front.
    try {
      if (!bytes.subarray(-12).equals(Buffer.from("0000000049454e44ae426082", "hex"))) {
        throw new Error("Missing PNG end marker");
      }
      await sharp(bytes, { failOn: "warning" }).raw().toBuffer();
    } catch (cause) {
      throw new Error(`Invalid capture: ${name}`, { cause });
    }
    return;
  }
  const icon = kind === "play-icon";
  if (meta.hasAlpha !== icon || meta.channels !== (icon ? 4 : 3) || meta.depth !== "uchar") {
    throw new Error(`${name} must be ${icon ? "32-bit with alpha" : "24-bit without alpha"}`);
  }
  if ((icon && bytes.length > 1024 * 1024) || (kind === "play-phone" && bytes.length > 8_000_000)) {
    throw new Error(`${name} exceeds the Play file size limit`);
  }
}

// Keep the validated bytes, so a changed file cannot be substituted during rendering.
export async function readCaptures(folder) {
  if (!folder) throw new Error("Provide the I2 folder with npm run export:store -- <capture-folder>");
  const captures = new Map();
  for (const job of JOBS) {
    if (!job.dir) continue;
    for (const story of stories(job)) {
      const name = `${job.dir}/${story}.png`;
      if (captures.has(name)) continue;
      const file = path.join(folder, name);
      if (!existsSync(file)) throw new Error(`Missing I2 capture: ${name}`);
      const bytes = readFileSync(file);
      const [width, height] = job.file === IPHONE ? [1290, 2796] : [job.w, job.h];
      await checkPng(bytes, name, width, height, "capture");
      captures.set(name, bytes);
    }
  }
  return captures;
}

const normalize = text => text.replace(/\s+/gu, " ").trim();

// R4 validates mapped entries. Also require coverage for the actual caption,
// otherwise the old templates' map could pass without covering the new words.
export function checkCaptions(captions, mapDoc, recordsDoc) {
  const entries = [];
  for (const { surface, title, detail } of captions) {
    const variants = detail ? [" ", " — "].map(join => title + join + detail) : [title];
    const entry = mapDoc.entries.find(row => row.surface === surface &&
      variants.includes(normalize(row.text ?? "")));
    if (!entry) throw new Error(`Missing R4 caption mapping for ${surface}: ${title}`);
    entries.push(entry);
  }
  const result = verifyStoreClaims({ recordsDoc, mapDoc: { entries } });
  if (!result.ok) throw new Error(result.errors.map(e => `${e.entry}: ${e.code}`).join("\n"));
}

async function openJob(page, store, job) {
  await page.setViewportSize({ width: job.w, height: job.h });
  await page.goto(pathToFileURL(path.join(store, job.file)).href, { waitUntil: "load" });
  const frames = page.locator(job.sel);
  const expected = stories(job);
  const actual = await frames.evaluateAll(nodes => nodes.map(el => el.dataset.story ?? null));
  if (actual.length !== expected.length || actual.some((id, i) => id !== expected[i])) {
    throw new Error(`Unexpected count or order in ${job.file} (${job.sel})`);
  }
  return frames;
}

async function readCaptions(page, store) {
  const captions = [];
  for (const job of JOBS) {
    // Play large screens have no overlays. Arabic is a separate layout proof.
    if (job.file === TABLET || job.sel === ".proof" || job.prefix === "ios-iphone-medium") continue;
    const frames = await openJob(page, store, job);
    const copy = await frames.evaluateAll(nodes => nodes.map(el =>
      Array.from(el.querySelectorAll(".copy > div"), line => line.textContent)));
    for (const lines of copy) {
      if (lines.length !== (job.dir ? 2 : 1) || lines.some(line => !line.trim())) {
        throw new Error(`Missing or unexpected caption in ${job.file}`);
      }
      captions.push({
        surface: job.file === PLAY ? "play_store" : "app_store",
        title: normalize(lines[0]),
        detail: normalize(lines[1] ?? ""),
      });
    }
  }
  return captions;
}

async function render(frame, job, bytes) {
  await frame.evaluate(async (el, { source, medium, bare }) => {
    for (const other of document.body.children) other.hidden = other !== el;
    if (medium) el.style.aspectRatio = "1179 / 2556";
    const capture = el.querySelector(".capture");
    if (Boolean(capture) !== Boolean(source)) throw new Error("Capture slot mismatch");
    if (source) capture.src = source;
    await Promise.all(Array.from(el.querySelectorAll("img"), image => image.decode()));
    const font = el.dir === "rtl" ? "Noto Sans Arabic" : "Inter";
    await document.fonts.ready;
    if (!bare) {
      for (const weight of [400, 700]) {
        const faces = await document.fonts.load(`${weight} 16px "${font}"`);
        if (!faces.length) throw new Error(`Missing font: ${font} ${weight}`);
      }
    }
    const bounds = el.getBoundingClientRect();
    const copy = el.querySelector(".copy").getBoundingClientRect();
    if (bare && Array.from(el.children).some(child => child !== capture && child.getClientRects().length)) {
      throw new Error("Play tablets must show the app alone");
    }
    if (!bare && (!copy.width || !copy.height)) throw new Error("Missing caption");
    if (el.matches(".play .panel") && copy.width * copy.height > bounds.width * bounds.height * 0.2) {
      throw new Error("Play phone caption exceeds 20% of the image");
    }
    if (!capture) return;
    const rect = capture.getBoundingClientRect();
    if (getComputedStyle(capture).objectFit !== "contain" || !rect.width || !rect.height ||
        rect.top < bounds.top || rect.left < bounds.left || rect.right > bounds.right || rect.bottom > bounds.bottom ||
        (bare && (rect.width !== bounds.width || rect.height !== bounds.height)) ||
        (!bare && copy.bottom > rect.top && copy.right > rect.left)) {
      throw new Error("Capture does not fit the frame");
    }
  }, {
    source: bytes ? "data:image/png;base64," + bytes.toString("base64") : null,
    medium: job.prefix === "ios-iphone-medium",
    bare: job.file === TABLET,
  });
  // Render at physical output size. Never resize a wrong-sized screenshot to pass.
  const shot = await frame.screenshot();
  return sharp(shot).flatten({ background: "#ffffff" }).removeAlpha().png().toBuffer();
}

async function writeIcons(mobile, dest) {
  const apple = readFileSync(path.join(mobile, "assets/icon.png"));
  await checkPng(apple, "icon.png", 1024, 1024, "ios-icon");
  writeFileSync(path.join(dest, "ios-app-icon-1024.png"), apple);
  const play = await sharp(path.join(mobile, "assets/favicon.png"))
    .resize(512, 512).ensureAlpha().png().toBuffer();
  await checkPng(play, "play-app-icon-512.png", 512, 512, "play-icon");
  writeFileSync(path.join(dest, "play-app-icon-512.png"), play);
}

export async function exportStore(folder, mobile = MOBILE) {
  const captures = await readCaptures(folder);
  const store = path.join(mobile, "store");
  const output = path.join(store, "out");
  const readJson = file => JSON.parse(readFileSync(file, "utf8"));
  const browser = await chromium.launch({ executablePath: findChromium(), headless: true });
  let stage;
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1, offline: true });
    const captions = await readCaptions(page, store);
    checkCaptions(captions, readJson(path.join(store, "store-claims-map.json")),
      readJson(path.resolve(mobile, "../../packages/public-claims-registry/src/records.json")));

    // Publish a whole new set only after every check succeeds. Existing runs
    // remain separate so an obsolete eighth screenshot cannot reappear.
    mkdirSync(output, { recursive: true });
    stage = mkdtempSync(path.join(output, ".pending-"));
    const english = path.join(stage, "en-US");
    const proofs = path.join(stage, "review-only");
    mkdirSync(english);
    mkdirSync(proofs);
    await writeIcons(mobile, english);
    for (const job of JOBS) {
      const frames = await openJob(page, store, job);
      for (const [i, story] of stories(job).entries()) {
        const input = story ? captures.get(`${job.dir}/${story}.png`) : null;
        const name = story ? `${job.prefix}-${story.slice(0, 2)}.png` : "play-feature.png";
        const png = await render(frames.nth(i), job, input);
        await checkPng(png, name, job.w, job.h, job.prefix);
        writeFileSync(path.join(job.sel === ".proof" ? proofs : english, name), png);
      }
    }
    const dest = path.join(output, path.basename(stage).replace(".pending-", "set-"));
    renameSync(stage, dest);
    stage = undefined;
    return dest;
  } finally {
    if (stage) rmSync(stage, { recursive: true, force: true });
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const dest = await exportStore(process.argv[2]);
    console.log(`Store artwork written to ${dest}. Only en-US is for upload review.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
