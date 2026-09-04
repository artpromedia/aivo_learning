#!/usr/bin/env node
/**
 * One-shot merge helper (PR3-P1-04 backlog reduction).
 *
 * Reads per-batch translation files produced by localization agents from a
 * scratchpad directory and deep-merges each screen namespace into every one of
 * the 10 supported locale catalogs under apps/web/messages. Every namespace
 * must supply ALL 10 locales with an IDENTICAL key set, or the merge aborts —
 * this is what keeps the i18n audit's "missing keys (strict)" check green.
 *
 * Batch file schema:
 *   { "<namespace>": { "en": {..}, "es": {..}, ... "hi": {..} }, ... }
 * where <namespace> is the mobile.pages.<screen> leaf (e.g. "settings").
 *
 * Usage: node scripts/merge-mobile-i18n-batches.mjs <scratchpad-dir>
 */
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MESSAGES = join(ROOT, "apps/web/messages");
// The canonical registry's JSON mirror — never a re-declared list.
const LOCALES = JSON.parse(
  readFileSync(join(ROOT, "packages/i18n-contract/locales.json"), "utf8"),
).supportedLocales;

const dir = process.argv[2];
if (!dir) {
  console.error("usage: merge-mobile-i18n-batches.mjs <scratchpad-dir>");
  process.exit(2);
}

const batchFiles = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
if (batchFiles.length === 0) {
  console.error(`no .json batch files in ${dir}`);
  process.exit(2);
}

// Collect + validate every namespace across every batch file first (fail before writing).
const namespaces = {}; // ns -> { locale -> {k:v} }
for (const bf of batchFiles) {
  const data = JSON.parse(readFileSync(join(dir, bf), "utf8"));
  for (const [ns, byLocale] of Object.entries(data)) {
    if (namespaces[ns]) {
      console.error(`duplicate namespace "${ns}" (second in ${bf})`);
      process.exit(1);
    }
    const enKeys = byLocale.en ? Object.keys(byLocale.en).sort() : null;
    if (!enKeys) {
      console.error(`namespace "${ns}" (${bf}) missing en locale`);
      process.exit(1);
    }
    for (const loc of LOCALES) {
      if (!byLocale[loc]) {
        console.error(`namespace "${ns}" (${bf}) missing locale "${loc}"`);
        process.exit(1);
      }
      const k = Object.keys(byLocale[loc]).sort();
      if (JSON.stringify(k) !== JSON.stringify(enKeys)) {
        console.error(`namespace "${ns}" (${bf}) locale "${loc}" key set differs from en:\n  en=${enKeys}\n  ${loc}=${k}`);
        process.exit(1);
      }
    }
    namespaces[ns] = byLocale;
  }
}

// Apply to each locale catalog.
for (const loc of LOCALES) {
  const path = join(MESSAGES, `${loc}.json`);
  const cat = JSON.parse(readFileSync(path, "utf8"));
  cat.mobile = cat.mobile || {};
  cat.mobile.pages = cat.mobile.pages || {};
  for (const [ns, byLocale] of Object.entries(namespaces)) {
    cat.mobile.pages[ns] = byLocale[loc];
  }
  writeFileSync(path, JSON.stringify(cat, null, 2) + "\n");
}

console.log(`Merged ${Object.keys(namespaces).length} namespace(s) into ${LOCALES.length} locales: ${Object.keys(namespaces).join(", ")}`);
