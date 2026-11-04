#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import {
  GALLERY_CARD_PATTERN_IDS,
  GALLERY_CARD_SKILL_IDS,
} from "../../../packages/content-pack/dist/pattern-gallery-fixtures.js";
import { SCIENCE_MODEL_IDS } from "../../../packages/lesson-shell/dist/science/models.js";
import { P7_SCENE_INPUTS } from "../../../packages/content-pack/dist/scenes/p7.js";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const require = createRequire(import.meta.url);
const { chromium } = require(
  path.join(root, "e2e/node_modules/@playwright/test"),
);
const axePath = path.join(root, "e2e/node_modules/axe-core/axe.min.js");
const defaults = {
  "base-url": "http://localhost:3000",
  out: "out/shots-gallery",
  patterns: "all",
  registers: "prek2,g35,g68,g912",
  widths: "375,834,1440,320x568,820x1180",
  levels: "STANDARD",
  locales: "en",
  models: "",
  "wait-until": "networkidle",
};

function parseArgs(argv) {
  const args = {
    ...defaults,
    ls: false,
    rm: false,
    axe: false,
    overwrite: false,
    "card-only": false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (
      arg === "--ls" ||
      arg === "--rm" ||
      arg === "--axe" ||
      arg === "--overwrite" ||
      arg === "--card-only"
    )
      args[arg.slice(2)] = true;
    else if (arg.startsWith("--")) args[arg.slice(2)] = argv[++i];
  }
  return args;
}
const split = (value) =>
  String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
const args = parseArgs(process.argv.slice(2));
const cardIds = [...new Set([
  ...Object.keys(GALLERY_CARD_SKILL_IDS),
  ...Object.keys(GALLERY_CARD_PATTERN_IDS),
  ...P7_SCENE_INPUTS.map((scene) => scene.sceneId),
])];
const groups = {
  kit: cardIds.filter((id) => id.startsWith("kit-")),
  band: cardIds.filter((id) => id.startsWith("band-")),
  stage: ["stage-register"],
  domain: cardIds.filter((id) => id.startsWith("domain-")),
  science: cardIds.filter((id) => id.startsWith("sci-")),
  literacy: cardIds.filter((id) => id.startsWith("literacy-")),
  p7: cardIds.filter((id) => id.startsWith("p7-")),
  p2: cardIds.filter((id) => id.startsWith("nova-")),
  p3: cardIds.filter((id) => id.startsWith("p3-")),
  p8: cardIds.filter((id) => id.startsWith("domain-")),
};
const patterns =
  args.patterns === "all"
    ? cardIds
    : split(args.patterns).flatMap((id) => groups[id] ?? [id]);
const registers = split(args.registers);
const locales = split(args.locales);
const widths = split(args.widths).map((value) => {
  const [width, height] = value.split("x").map(Number);
  return { name: value, width, height: height ?? 900 };
});
const levels = split(args.levels);
const output = path.resolve(root, args.out);
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const summaryPath = path.join(output, args.summary ?? "summary.json");
const previousSummary = await fs
  .readFile(summaryPath, "utf8")
  .then((raw) => JSON.parse(raw))
  .catch(() => []);
const summaryByScreenshot = new Map(
  previousSummary.map((entry) => [entry.screenshot, entry]),
);
let loadedPageKey = null;
let loadedModelKey = null;
let page = await browser.newPage();

try {
  for (const pattern of patterns) {
    for (const register of registers) {
      for (const level of levels) {
        for (const locale of locales) {
          const models =
            pattern === "sci-scilab" && args.models
              ? args.models === "all"
                ? SCIENCE_MODEL_IDS
                : split(args.models)
              : [""];
          for (const model of models) {
            for (const viewport of widths) {
              const state = {
                pattern,
                register,
                level,
                model: model || undefined,
                width: viewport.name,
                ls: args.ls,
                rm: args.rm,
                locale,
              };
              const stateId = [
                pattern,
                register,
                level,
                model,
                viewport.name,
                args.ls && "ls",
                locale === "ar" && "rtl",
              ]
                .filter(Boolean)
                .join("__");
              const stateDir =
                locales.length > 1 ? path.join(output, locale) : output;
              await fs.mkdir(stateDir, { recursive: true });
              const screenshotPath = path.join(stateDir, `${stateId}.png`);
              const axeResultPath = path.join(stateDir, `axe-${stateId}.json`);
              const screenshot = path.relative(output, screenshotPath);
              const screenshotExists = await fs
                .access(screenshotPath)
                .then(() => true)
                .catch(() => false);
              const axeExpected =
                args.axe &&
                [320, 375, 1440].includes(viewport.width);
              if (
                !args.overwrite &&
                screenshotExists &&
                (!axeExpected ||
                  (await fs
                    .access(axeResultPath)
                    .then(() => true)
                    .catch(() => false)))
              ) {
                const savedAxe = axeExpected
                  ? JSON.parse(await fs.readFile(axeResultPath, "utf8")).results
                  : null;
                summaryByScreenshot.set(screenshot, {
                  state,
                  screenshot,
                  axe: savedAxe
                    ? {
                        violations: savedAxe.violations.length,
                        passes: savedAxe.passes.length,
                        incomplete: savedAxe.incomplete.length,
                      }
                    : null,
                  violationDetails: savedAxe?.violations.map(
                    ({ id, impact, nodes }) => ({
                      id,
                      impact,
                      count: nodes.length,
                    }),
                  ),
                });
                continue;
              }
              await page.setViewportSize({
                width: viewport.width,
                height: viewport.height,
              });
              const pageStateKey = JSON.stringify({
                pattern,
                register,
                level,
                locale,
                lowStimulation: args.ls,
                reducedMotion: args.rm,
              });
              if (loadedPageKey !== pageStateKey) {
                const url = new URL(
                  "/design-system/learning-patterns",
                  args["base-url"],
                );
                if (pattern.startsWith("nova-")) {
                  url.searchParams.set("nova", pattern.slice("nova-".length));
                } else {
                  url.searchParams.set("pattern", pattern);
                }
                url.searchParams.set("register", register);
                url.searchParams.set("level", level);
                url.searchParams.set("locale", locale);
                if (args.ls) url.searchParams.set("ls", "1");
                if (args.rm) url.searchParams.set("rm", "1");
                await page.goto(url.href, {
                  waitUntil: args["wait-until"],
                  timeout: 60_000,
                });
                await page
                  .locator(`[data-pattern="${pattern}"]`)
                  .waitFor({ state: "visible" });
                await page.addStyleTag({
                  content: "nextjs-portal{display:none!important}",
                });
                loadedPageKey = pageStateKey;
                loadedModelKey = null;
              }
              if (model && loadedModelKey !== model) {
                if (level !== "PRE_SYMBOLIC") {
                  const modelSelect = page
                    .locator(`[data-pattern="${pattern}"] select`)
                    .last();
                  const modelVisual = page.locator(
                    `[data-testid="scilab-family-visual-${model}"]`,
                  );
                  await modelSelect.selectOption(model);
                  try {
                    await modelVisual.waitFor({
                      state: "visible",
                      timeout: 5_000,
                    });
                  } catch {
                    const fallback = SCIENCE_MODEL_IDS.find(
                      (id) => id !== model,
                    );
                    if (fallback) {
                      await modelSelect.selectOption(fallback);
                      await modelSelect.selectOption(model);
                    }
                    await modelVisual.waitFor({
                      state: "visible",
                      timeout: 60_000,
                    });
                  }
                } else {
                  await page
                    .locator(`[data-pattern="${pattern}"] select`)
                    .first()
                    .selectOption(model);
                }
                loadedModelKey = model;
              }
              if (pattern === "stage-register") {
                const stage = page.locator(
                  "[data-pattern='stage-register'] [data-stage-phase]",
                );
                await stage.scrollIntoViewIfNeeded();
                await stage.waitFor({ state: "visible" });
                await page.waitForFunction(() => {
                  const phase = document
                    .querySelector(
                      "[data-pattern='stage-register'] [data-stage-phase]",
                    )
                    ?.getAttribute("data-stage-phase");
                  return phase === "instruction" || phase === "working";
                });
                if (
                  (await stage.getAttribute("data-stage-phase")) ===
                  "instruction"
                ) {
                  await stage.locator("button").last().click();
                }
                await page.waitForFunction(
                  () =>
                    document.querySelector("[data-stage-phase='working']") !==
                    null,
                );
                await page.waitForFunction(() => {
                  const host = document.querySelector(
                    "[data-pattern='stage-register'] [data-stage-phase]",
                  );
                  const frame = host?.firstElementChild;
                  const scene = frame?.firstElementChild;
                  if (!host || !frame || !scene) return false;
                  const hostRect = host.getBoundingClientRect();
                  const frameRect = frame.getBoundingClientRect();
                  const sceneRect = scene.getBoundingClientRect();
                  return (
                    Math.abs(frameRect.width - hostRect.width) < 1 &&
                    Math.abs(sceneRect.width - hostRect.width) < 1 &&
                    Math.abs(sceneRect.height - hostRect.width * 0.625) < 1
                  );
                });
                await page.evaluate(
                  () =>
                    new Promise((resolve) =>
                      requestAnimationFrame(() =>
                        requestAnimationFrame(resolve),
                      ),
                    ),
                );
              }
              await page.evaluate(async () => {
                await document.fonts.ready;
              });
              if (pattern.startsWith("domain-") || (args["card-only"] && pattern.startsWith("sci-"))) {
                const card = page.locator(`[data-pattern="${pattern}"]`);
                await card.waitFor({ state: "visible" });
                await card.scrollIntoViewIfNeeded();
                await card.screenshot({ path: screenshotPath });
              } else {
                await page.screenshot({ path: screenshotPath, fullPage: true });
              }
              let axe = null;
              if (
                args.axe &&
                [320, 375, 1440].includes(viewport.width)
              ) {
                await page.addScriptTag({ path: axePath });
                axe = await page.evaluate(async () =>
                  window.axe.run(document, {
                    runOnly: {
                      type: "tag",
                      values: [
                        "wcag2a",
                        "wcag2aa",
                        "wcag21a",
                        "wcag21aa",
                        "wcag22aa",
                      ],
                    },
                  }),
                );
                await fs.writeFile(
                  path.join(stateDir, `axe-${stateId}.json`),
                  JSON.stringify({ state, results: axe }, null, 2),
                );
              }
              summaryByScreenshot.set(screenshot, {
                state,
                screenshot,
                axe: axe
                  ? {
                      violations: axe.violations.length,
                      passes: axe.passes.length,
                      incomplete: axe.incomplete.length,
                    }
                  : null,
                violationDetails: axe?.violations.map(
                  ({ id, impact, nodes }) => ({
                    id,
                    impact,
                    count: nodes.length,
                  }),
                ),
              });
            }
            await page.close();
            page = await browser.newPage();
            loadedPageKey = null;
            loadedModelKey = null;
          }
        }
      }
    }
  }
} finally {
  await page.close();
  await browser.close();
}

const summary = [...summaryByScreenshot.values()];
await fs.writeFile(summaryPath, JSON.stringify(summary, null, 2));
console.log(`Captured ${summaryByScreenshot.size} states in ${output}`);
