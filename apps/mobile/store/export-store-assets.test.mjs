// Run explicitly with node --test store/export-store-assets.test.mjs.
// Only flat colour probes in disposable directories. No product data or network.
import assert from "node:assert/strict";
import { test } from "node:test";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { checkCaptions, checkPng, exportStore, readCaptures } from "../scripts/export-store-assets.mjs";

const mobile = fileURLToPath(new URL("../", import.meta.url));
const profiles = [
  ["en-US/iphone", 1290, 2796, 7],
  ["en-US/ipad", 2732, 2048, 6],
  ["en-US/android-phone", 1080, 1920, 7],
  ["en-US/android-tablet-7", 1920, 1080, 6],
  ["en-US/android-tablet-10", 2560, 1440, 6],
  ["ar/iphone", 1290, 2796, 1],
];
const stories = ["01-lesson", "02-progress", "03-accessibility", "04-iep-goals", "05-care-team", "06-homework", "07-motivation"];

function temporary(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "d19-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function swatch(width, height, red = 1, channels = 3) {
  return sharp({ create: { width, height, channels, background: { r: red, g: 70, b: 89 } } }).png().toBuffer();
}

test("missing files, swapped orientation and non-PNG bytes stop before output", async t => {
  const root = temporary(t);
  const file = path.join(root, "en-US/iphone/01-lesson.png");
  mkdirSync(path.dirname(file), { recursive: true });
  await assert.rejects(readCaptures(), /capture-folder/);
  await assert.rejects(exportStore(root, root), /Missing I2 capture: en-US\/iphone\/01-lesson.png/);
  writeFileSync(file, await swatch(2796, 1290));
  await assert.rejects(exportStore(root, root), /1290×2796 PNG/);
  writeFileSync(file, await sharp(await swatch(1290, 2796)).jpeg().toBuffer());
  await assert.rejects(exportStore(root, root), /1290×2796 PNG/);
  assert.ok(!existsSync(path.join(root, "store/out")));
});

test("a valid PNG header cannot hide a truncated device capture", async () => {
  const image = await swatch(1290, 2796);
  const damaged = Buffer.concat([image.subarray(0, -256), image.subarray(-12)]);
  assert.equal((await sharp(damaged).metadata()).height, 2796);
  for (const bytes of [damaged, image.subarray(0, -12)]) {
    await assert.rejects(checkPng(bytes, "01-lesson.png", 1290, 2796, "capture"), /Invalid capture: 01-lesson/);
  }
});

test("output dimensions, RGB and Play icon alpha are mandatory", async () => {
  const rgb = await swatch(1024, 500);
  const rgba = await swatch(1024, 500, 1, 4);
  await checkPng(rgb, "graphic", 1024, 500, "play-feature");
  await assert.rejects(checkPng(rgb, "graphic", 1024, 501, "play-feature"), /1024×501/);
  await assert.rejects(checkPng(rgba, "graphic", 1024, 500, "play-feature"), /without alpha/);
  await assert.rejects(checkPng(rgb, "phone", 1024, 500, "play-icon"), /with alpha/);
  await assert.rejects(checkPng(rgba, "tablet", 1024, 500, "ios-ipad-13"), /without alpha/);
});

const record = {
  claimId: "colour-probe", status: "verified", nextReviewAt: "2099-01-01",
  surfaces: ["app_store", "play_store"],
};

test("a current exact caption is required on its own store surface", () => {
  const copy = [{ surface: "app_store", title: "Title", detail: "Supporting line" }];
  const entry = { id: "test", surface: "app_store", text: "Title — Supporting line", claimId: record.claimId };
  const verify = (row, claim) => checkCaptions(copy, { entries: [row] }, { records: [claim] });
  verify(entry, record);
  assert.throws(() => verify({ ...entry, surface: "play_store" }, record), /Missing R4/);
  assert.throws(() => verify({ ...entry, text: "Title" }, record), /Missing R4/);
  assert.throws(() => verify(entry, { ...record, nextReviewAt: "2000-01-01" }), /past_review_date/);
  assert.throws(() => verify(entry, { ...record, status: "withdrawn" }), /claim_not_verified/);
  assert.throws(() => verify(entry, { ...record, surfaces: ["play_store"] }), /missing_store_surface/);
});

function installTemplates(repo) {
  const target = path.join(repo, "apps/mobile");
  const copy = relative => {
    const dest = path.join(target, relative);
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(path.join(mobile, relative), dest);
  };
  for (const file of ["assets/aivo-logo-purple.png", "assets/icon.png", "assets/favicon.png", "store/frames.css",
    "store/appstore/AppStore-Phone.html", "store/appstore/AppStore-Tablet.html",
    "store/playstore/PlayStore-Phone.html", "store/playstore/PlayStore-Tablet.html"]) copy(file);
  for (const font of ["inter", "inter-bold", "arabic", "arabic-bold"]) {
    copy(`../../design/samples/2026-12-clean/assets/${font}.woff2`);
  }
  for (const pose of ["wave", "reading", "quiet", "presenting", "listening", "hint", "well-done"]) {
    copy(`../../design/samples/2026-12-clean/cloud-coach/${pose}.svg`);
  }
  return target;
}

test("render every profile offline, reject incomplete sets, separate the Arabic proof", async t => {
  const repo = temporary(t);
  const root = installTemplates(repo);
  const store = path.join(root, "store");
  const captures = path.join(repo, "probes");
  const output = path.join(store, "out");
  for (const [i, [folder, width, height, count]] of profiles.entries()) {
    const dir = path.join(captures, folder);
    mkdirSync(dir, { recursive: true });
    const png = await swatch(width, height, 10 + i, 4);
    for (const id of stories.slice(0, count)) writeFileSync(path.join(dir, id + ".png"), png);
  }
  const last = path.join(captures, "ar/iphone/01-lesson.png");
  const arabic = readFileSync(last);
  rmSync(last);
  await assert.rejects(exportStore(captures, root), /ar\/iphone\/01-lesson.png/);
  writeFileSync(last, arabic);
  assert.equal((await readCaptures(captures)).size, 33);

  const registry = path.join(repo, "packages/public-claims-registry/src");
  mkdirSync(registry, { recursive: true });
  writeFileSync(path.join(registry, "records.json"), JSON.stringify({ records: [record] }));
  const map = path.join(store, "store-claims-map.json");
  writeFileSync(map, '{"entries":[]}');
  await assert.rejects(exportStore(captures, root), /Missing R4/);
  assert.ok(!existsSync(output));

  // An isolated contract fixture exercises the success path independently of
  // the live review dates. Neither this fixture nor the PNGs are shipped.
  const phone = readFileSync(path.join(store, "appstore/AppStore-Phone.html"), "utf8");
  const labels = [...phone.matchAll(/<div class="cap">([^<]+)<span>([^<]+)<\/span><\/div>\s*<div class="capsub">([^<]+)<\/div>/g)];
  assert.equal(labels.length, 7);
  const entries = record.surfaces.flatMap(surface => labels.map(([, first, last, line], i) =>
    ({ id: String(i), surface, text: first + last + " " + line, claimId: record.claimId })));
  entries.push({ id: "graphic", surface: "play_store", text: labels[0][1] + labels[0][2], claimId: record.claimId });
  writeFileSync(map, JSON.stringify({ entries }));

  const proofFile = path.join(store, "appstore/AppStore-Phone.html");
  writeFileSync(proofFile, phone.replace('class="proof"', 'class="removed"'));
  await assert.rejects(exportStore(captures, root), /Unexpected count or order/);
  assert.deepEqual(readdirSync(output), []);
  writeFileSync(proofFile, phone);

  const result = await exportStore(captures, root);
  const english = path.join(result, "en-US");
  assert.equal(readdirSync(english).length, 42);
  assert.deepEqual(readdirSync(path.join(result, "review-only")), ["ar-iphone-01.png"]);
  for (const [prefix, count, width, height, profile] of [
    ["ios-iphone-6_7", 7, 1290, 2796, 0], ["ios-iphone-medium", 7, 1179, 2556, 0],
    ["ios-ipad-13", 6, 2732, 2048, 1], ["play-phone", 7, 1080, 1920, 2],
    ["play-tablet-7", 6, 1920, 1080, 3], ["play-tablet-10", 6, 2560, 1440, 4],
    ["ar-iphone", 1, 1290, 2796, 5],
  ]) {
    for (let i = 1; i <= count; i++) {
      const file = path.join(profile === 5 ? path.join(result, "review-only") : english, `${prefix}-0${i}.png`);
      const img = sharp(file);
      const meta = await img.metadata();
      assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [width, height, false]);
      const left = Math.round(width * (profile === 1 ? .68 : .5));
      const top = Math.round(height * (profile === 1 ? .5 : .7));
      const pixel = await img.extract({ width: 1, height: 1, left, top }).raw().toBuffer();
      assert.deepEqual([...pixel], [10 + profile, 70, 89], file);
    }
  }
  for (const [name, width, height, alpha] of [
    ["play-feature", 1024, 500, false], ["play-app-icon-512", 512, 512, true], ["ios-app-icon-1024", 1024, 1024, false],
  ]) {
    const meta = await sharp(path.join(english, name + ".png")).metadata();
    assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [width, height, alpha]);
  }
});
