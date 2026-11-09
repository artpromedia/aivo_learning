#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { GALLERY_CARD_PATTERN_IDS, GALLERY_CARD_SKILL_IDS } from "../../../../packages/content-pack/dist/pattern-gallery-fixtures.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(root, "e2e/node_modules/@playwright/test"));
const baseUrl = process.env.BASE_URL ?? "http://localhost:3100";
const cards = [...new Set([...Object.keys(GALLERY_CARD_SKILL_IDS), ...Object.keys(GALLERY_CARD_PATTERN_IDS)])];
const results = [];
const browser = await chromium.launch({ headless: true });

for (const width of [375, 1440]) {
  for (const pattern of cards) {
    const url = new URL("/design-system/learning-patterns", baseUrl);
    url.searchParams.set("register", "g35");
    url.searchParams.set("level", "STANDARD");
    url.searchParams.set("locale", "en");
    if (pattern.startsWith("nova-")) url.searchParams.set("nova", pattern.slice(5));
    else url.searchParams.set("pattern", pattern);
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    const card = page.locator(`[data-pattern="${pattern}"]`);
    const result = { pattern, width, tab: true, overflow: true, motion: true, failures: [] };
    try {
      await card.waitFor({ state: "visible", timeout: 15000 });
      const controls = await card.locator("button, a, input, select, textarea, [tabindex]:not([tabindex='-1'])").count();
      const seen = new Set();
      let previous = "";
      let escaped = false;
      let focusVisible = true;
      for (let index = 0; index < Math.max(controls * 3, 12); index += 1) {
        await page.keyboard.press("Tab");
        const active = await page.evaluate(() => ({
          html: document.activeElement?.outerHTML.slice(0, 200) ?? "",
          inside: Boolean(document.querySelector(`[data-pattern="${CSS.escape(location.search.includes("nova=") ? "nova-" + new URLSearchParams(location.search).get("nova") : new URLSearchParams(location.search).get("pattern")}"]`)?.contains(document.activeElement)),
          outline: getComputedStyle(document.activeElement).outlineStyle,
          outlineWidth: getComputedStyle(document.activeElement).outlineWidth,
          boxShadow: getComputedStyle(document.activeElement).boxShadow,
        }));
        if (!active.inside) {
          escaped = true;
          break;
        }
        if (active.html === previous) {
          result.tab = false;
          result.failures.push("keyboard focus did not advance");
          break;
        }
        previous = active.html;
        focusVisible &&= (active.outlineStyle !== "none" && active.outlineWidth !== "0px") || active.boxShadow !== "none";
        seen.add(active.html);
        if (seen.size >= controls) break;
      }
      if (seen.size < controls) {
        result.tab = false;
        result.failures.push(`tab reached ${seen.size}/${controls} controls`);
      }
      if (!escaped && controls > 0) {
        await page.keyboard.press("Tab");
        escaped = !(await card.evaluate((node) => node.contains(document.activeElement)));
      }
      if (!escaped) {
        result.tab = false;
        result.failures.push("keyboard focus is trapped in the card");
      }
      if (!focusVisible) {
        result.tab = false;
        result.failures.push("focus indicator was not visible");
      }
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      const metrics = await card.evaluate((node) => ({
        overflow: node.scrollWidth <= node.clientWidth + 1,
        clipped: [...node.querySelectorAll("*")].some((element) => element.scrollWidth > element.clientWidth + 1 && element.textContent?.trim()),
        motion: [...node.querySelectorAll("*")].some((element) => {
          const style = getComputedStyle(element);
          return Number.parseFloat(style.animationDuration) > 0 || Number.parseFloat(style.transitionDuration) > 0;
        }),
      }));
      result.overflow = metrics.overflow && !metrics.clipped;
      result.motion = !metrics.motion;
      if (!result.overflow) result.failures.push("200% text or card overflow check failed");
      if (!result.motion) result.failures.push("reduced-motion animation/transition remains active");
    } catch (error) {
      result.tab = result.overflow = result.motion = false;
      result.failures.push(String(error));
    }
    results.push(result);
    await context.close();
  }
}
await browser.close();
const output = process.env.OUTPUT ?? "/home/ubuntu/p9/out/certify/summary.json";
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, `${JSON.stringify({ generatedAt: new Date().toISOString(), cards: cards.length, runs: results.length, failures: results.filter((entry) => entry.failures.length), results }, null, 2)}\n`);
console.log(`certified ${results.length} runs; failures ${results.filter((entry) => entry.failures.length).length}`);
