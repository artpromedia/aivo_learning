// Run from the repo or a local copy with Playwright and Chromium installed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(require.resolve("playwright", {
  paths: [__dirname, path.resolve(__dirname, "../../../e2e")],
}));
const root = path.resolve(process.argv[2] || __dirname);
const sizes = [[390, 844], [834, 1194], [1112, 834], [1440, 960]];
const expected = [
  "invitations", "family-invitations", "district-invitations", "school-link",
  "index", "access", "onboarding", "assessment", "documents", "family", "family-progress",
  "family-plan", "family-messages", "family-account", "caregiver", "teacher", "teacher-class",
  "classwork", "review", "learner-record", "therapist", "caseload", "sessions", "data-entry",
  "iep-workspace", "iep-goal", "iep-authoring", "iep-proposal", "parts", "states",
  ...["index", "families", "schools", "special-education", "subjects", "tutors", "homework",
    "tutors-portraits", "homework-portraits", "pricing", "trust", "preview"].map(x => "marketing/" + x),
];

async function run() {
  const queue = [];
  for (const arabic of [false, true]) {
    const suffix = arabic ? "-ar" : "";
    const index = fs.readFileSync(path.join(root, "index" + suffix + ".html"), "utf8");
    for (const slug of expected) {
      const pub = slug.startsWith("marketing/");
      const file = slug + (pub ? "" : suffix) + ".html";
      const query = pub && arabic ? "?lang=ar" : "";
      if (slug !== "index") assert(index.includes('href="' + file + query + '"'), "Missing link " + file + query);
      const url = pathToFileURL(path.join(root, file)).href + query;
      for (const [width, height] of sizes) {
        const capture = slug.replace("/", "-") + "-" + width + suffix + ".webp";
        assert(fs.statSync(path.join(root, "shots", capture)).size > 0, capture);
        queue.push({ url, arabic, width, height });
      }
    }
  }
  const options = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
  const browser = await chromium.launch(options);
  const errors = [];
  let passes = 0;
  async function walk() {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", r => {
      if (!/^(file:|data:|blob:)/.test(r.url())) errors.push("Remote resource " + r.url());
    });
    await page.route(/^https?:/, route => route.abort());
    while (queue.length) {
      const { url, arabic, width, height } = queue.shift();
      await page.setViewportSize({ width, height });
      await page.goto(url);
      const state = await page.evaluate(async () => {
        await document.fonts.ready;
        const logo = document.querySelector("img[data-aivo-logo]");
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          rtl: getComputedStyle(document.documentElement).direction === "rtl",
          logo: Boolean(logo?.naturalWidth && logo.alt === "Aivo Learning"),
          broken: [...document.images].some(img => img.complete && !img.naturalWidth),
        };
      });
      assert.deepEqual(state, { overflow: false, rtl: arabic, logo: true, broken: false }, url + " at " + width);
      passes++;
    }
    await page.close();
  }
  try {
    await Promise.all([walk(), walk()]);
    assert.deepEqual(errors, []);
    console.log(passes + " offline layouts passed.");
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
