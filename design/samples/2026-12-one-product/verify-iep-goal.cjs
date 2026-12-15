// node verify-iep-goal.cjs [--write] with the same Chromium setup as verify.cjs.
// The goal's lesson card is below the fold, so these eight captures need the full page.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(require.resolve("playwright", {
  paths: [__dirname, path.resolve(__dirname, "../../../e2e")],
}));

async function check(browser, suffix, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  const name = `iep-goal-${width}${suffix}.webp`;
  const file = path.join(__dirname, "shots", name);
  try {
    await page.route(/^https?:/, route => route.abort());
    await page.goto(pathToFileURL(path.join(__dirname, `iep-goal${suffix}.html`)).href);
    const bounds = await page.evaluate(async () => {
      await document.fonts.ready;
      const card = document.querySelector('section[aria-labelledby="lesson-practice"]');
      if (!card || !card.previousElementSibling.querySelector("table") || card.querySelectorAll("dd").length !== 3) {
        throw new Error("Missing lesson practice details after the measured evidence");
      }
      return {
        width: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
        bottom: card.getBoundingClientRect().bottom,
        lines: [...card.querySelectorAll("h2, p, dd")].map(el => el.getBoundingClientRect().toJSON()),
      };
    });
    assert.equal(bounds.width, width, name + " horizontal overflow");
    if (process.argv.includes("--write")) {
      // Keep the fixed phone navigation below the content in a full-page capture.
      await page.setViewportSize({ width, height: bounds.height });
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      const session = await page.context().newCDPSession(page);
      const { data } = await session.send("Page.captureScreenshot", {
        format: "webp", quality: 92, captureBeyondViewport: false,
      });
      fs.writeFileSync(file, Buffer.from(data, "base64"));
    }
    // Check the stored pixels, not only the HTML. Allow subpixel text rendering differences.
    const stored = await page.evaluate(async ({ url, lines }) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const visible = lines.every(({ x, y, width, height }) => {
        const pixels = ctx.getImageData(x, y, width, height).data;
        return pixels.some((channel, index) => index % 4 === 0 && channel < 150 && pixels[index + 3] > 0);
      });
      return { width: canvas.width, height: canvas.height, visible };
    }, { url: "data:image/webp;base64," + fs.readFileSync(file, "base64"), lines: bounds.lines });
    assert.equal(stored.width, width, name);
    assert(stored.height >= bounds.bottom, name + " cuts off lesson practice");
    assert(stored.visible, name + " missing lesson heading, explanation or values");
    console.log("PASS", name);
  } finally {
    await page.close();
  }
}

(async () => {
  const options = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
  const browser = await chromium.launch(options);
  const failures = [];
  try {
    for (const [width, height] of [[390, 844], [834, 1194], [1112, 834], [1440, 960]]) {
      for (const suffix of ["", "-ar"]) {
        await check(browser, suffix, width, height).catch(error => failures.push(error.message));
      }
    }
  } finally {
    await browser.close();
  }
  assert.equal(failures.length, 0, failures.join("\n"));
})().catch(error => { console.error(error); process.exitCode = 1; });
