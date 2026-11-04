#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { GALLERY_CARD_PATTERN_IDS, GALLERY_CARD_SKILL_IDS } from "../../../packages/content-pack/dist/pattern-gallery-fixtures.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const require = createRequire(import.meta.url);
const { chromium } = require(path.join(root, "e2e/node_modules/@playwright/test"));
const baseUrl = process.env.BASE_URL ?? "http://localhost:3100";
const output = process.env.OUTPUT ?? "/home/ubuntu/p9/out/layout-scan.md";
const cards = [...new Set([...Object.keys(GALLERY_CARD_SKILL_IDS), ...Object.keys(GALLERY_CARD_PATTERN_IDS)])];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const findings = [];
for (const width of [375, 320]) {
  for (const pattern of cards) {
    const url = new URL("/design-system/learning-patterns", baseUrl);
    url.searchParams.set("pattern", pattern);
    url.searchParams.set("register", "g35");
    url.searchParams.set("level", "STANDARD");
    url.searchParams.set("locale", "en");
    if (pattern.startsWith("nova-")) {
      url.searchParams.delete("pattern");
      url.searchParams.set("nova", pattern.slice("nova-".length));
    }
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    const card = page.locator(`[data-pattern="${pattern}"]`);
    try { await card.waitFor({ state: "visible", timeout: 15000 }); } catch { findings.push({ pattern, width, defect: "card did not render", fixed: false }); continue; }
    const result = await card.evaluate((root) => {
      const text = [...root.querySelectorAll("*")].filter((node) => node.children.length === 0 && node.textContent?.trim() && !node.closest(".sr-only,[aria-hidden='true'],svg"));
      const overflow = text.filter((node) => {
        const box =
          node.clientWidth > 0 && getComputedStyle(node).display !== "inline"
            ? node
            : node.parentElement;
        return box && box.clientWidth > 0 && box.scrollWidth > box.clientWidth + 1;
      }).map((node) => node.textContent.trim().slice(0, 80));
      const bars = [...root.querySelectorAll("[data-register-target]")];
      const labels = text.map((node) => ({ node, rect: node.getBoundingClientRect() })).filter(({ rect }) => rect.width > 0 && rect.height > 0);
      const overlaps = [];
      for (const bar of bars) {
        const rect = bar.getBoundingClientRect();
        for (const label of labels) {
          if (label.node === bar || bar.contains(label.node)) continue;
          const other = label.rect;
          if (rect.left < other.right - 1 && rect.right > other.left + 1 && rect.top < other.bottom - 1 && rect.bottom > other.top + 1) overlaps.push(`bar ↔ ${label.node.textContent.trim().slice(0, 80)}`);
        }
      }
      for (let i = 0; i < labels.length; i += 1) {
        for (let j = i + 1; j < labels.length; j += 1) {
          const first = labels[i];
          const second = labels[j];
          if (first.node.parentElement !== second.node.parentElement) continue;
          if (first.rect.left < second.rect.right - 1 && first.rect.right > second.rect.left + 1 && first.rect.top < second.rect.bottom - 1 && first.rect.bottom > second.rect.top + 1) {
            overlaps.push(`${first.node.textContent.trim().slice(0, 40)} ↔ ${second.node.textContent.trim().slice(0, 40)}`);
          }
        }
      }
      return { overflow, overlaps };
    });
    for (const defect of result.overflow) findings.push({ pattern, width, defect: `text overflow: ${defect}`, fixed: false });
    for (const defect of result.overlaps) findings.push({ pattern, width, defect: `overlap: ${defect}`, fixed: false });
  }
}
await browser.close();
const lines = ["# Narrow layout scan", "", `Scanned ${cards.length} cards at widths 375 and 320 (320×568 viewport).`, ""];
if (!findings.length) lines.push("| card | width | defect | fixed? |", "|---|---:|---|---|", "| — | — | No text overflow or bar/text overlap detected. | yes |");
else {
  lines.push("| card | width | defect | fixed? |", "|---|---:|---|---|");
  for (const finding of findings) lines.push(`| ${finding.pattern} | ${finding.width} | ${finding.defect.replaceAll("|", "\\|")} | ${finding.fixed ? "yes" : "no"} |`);
}
await fs.writeFile(output, `${lines.join("\n")}\n`);
console.log(`layout findings: ${findings.length}`);
