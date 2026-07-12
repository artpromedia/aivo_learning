#!/usr/bin/env node
/**
 * Mobile i18n CONSUMPTION ratchet.
 *
 * The catalog-side audit (scripts/i18n-audit.mjs) proves every key exists in
 * every locale — but a routed mobile screen that never calls
 * `useTranslations()` ships hardcoded English no matter how complete the
 * catalogs are. This gate closes that blind spot the same way the catalog
 * audit closes its own: a committed baseline of screens that do NOT yet
 * consume the translation API, allowed only to SHRINK.
 *
 *   • A NEW screen that ships without useTranslations()   → P1 (regression)
 *   • A localized screen that loses its useTranslations() → P1 (regression)
 *   • The pre-existing backlog (baseline)                 → P2 (visible, ratcheted)
 *
 * Localize a screen, then run with --update-baseline to shrink the list.
 * Findings land in .sweep/findings-mobile-i18n-consumption.json for the
 * release-gate aggregator.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCREENS_DIR = join(ROOT, "apps/mobile/src/screens");
const BASELINE_FILE = join(ROOT, "scripts/mobile-i18n-consumption-baseline.json");
const FINDINGS_FILE = join(ROOT, ".sweep/findings-mobile-i18n-consumption.json");
const UPDATE = process.argv.includes("--update-baseline");

const screens = readdirSync(SCREENS_DIR).filter((f) => f.endsWith(".tsx")).sort();
const unlocalized = screens.filter((f) => {
  const src = readFileSync(join(SCREENS_DIR, f), "utf8");
  return !src.includes("useTranslations");
});

let baseline = null;
if (existsSync(BASELINE_FILE)) {
  baseline = JSON.parse(readFileSync(BASELINE_FILE, "utf8")).unlocalized;
}

if (UPDATE || !baseline) {
  mkdirSync(dirname(BASELINE_FILE), { recursive: true });
  writeFileSync(
    BASELINE_FILE,
    JSON.stringify(
      {
        note:
          "Routed mobile screens not yet consuming useTranslations() — this list may ONLY shrink. " +
          "Localize a screen (useTranslations + catalog keys in all 10 locales), then run " +
          "`node scripts/check-mobile-i18n-consumption.mjs --update-baseline`.",
        unlocalized,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Baseline ${baseline ? "updated" : "created"}: ${unlocalized.length} unlocalized screen(s).`);
  if (!UPDATE) baseline = unlocalized;
  else process.exit(0);
}

const findings = [];
for (const f of unlocalized) {
  if (!baseline.includes(f)) {
    findings.push({
      severity: "P1",
      file: `apps/mobile/src/screens/${f}`,
      message: `REGRESSION: ${f} ships without useTranslations() (new screen or localization removed) — mobile i18n consumption may only improve`,
    });
  }
}
for (const f of baseline) {
  if (!screens.includes(f)) continue; // screen deleted — fine, shrink on next --update-baseline
  if (unlocalized.includes(f)) {
    findings.push({
      severity: "P2",
      file: `apps/mobile/src/screens/${f}`,
      message: `backlog: ${f} does not consume useTranslations() yet (hardcoded English)`,
    });
  }
}

mkdirSync(dirname(FINDINGS_FILE), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ findings }, null, 2) + "\n");

const p1 = findings.filter((x) => x.severity === "P1");
console.log(
  `mobile i18n consumption: ${screens.length - unlocalized.length}/${screens.length} screens localized; ` +
    `${unlocalized.length} in backlog; ${p1.length} regression(s).`,
);
for (const f of p1) console.error(`P1 ${f.file}: ${f.message}`);
process.exit(p1.length > 0 ? 1 : 0);
