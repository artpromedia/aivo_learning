#!/usr/bin/env node
/**
 * Locale SINGLE-REGISTRY gate.
 *
 * @aivo/i18n-contract is the sole canonical locale registry. This gate fails CI when source
 * code anywhere else re-declares the supported-locale list — the exact drift that produced
 * the original bespoke "EN | AR" marketing controls. Two independent detectors:
 *
 *   1. A literal ARRAY/SEQUENCE of four or more supported-locale tags
 *      (e.g. ["en","es","fr","de"...]) in .ts/.tsx/.js/.mjs source.
 *   2. Three or more NATIVE LANGUAGE NAMES (endonyms — Español, Français, 中文, العربية …)
 *      as string literals in one source file: a hand-rolled native-name map.
 *
 * Message catalogs (messages/*.json), the contract package itself, generated artifacts and
 * lockfiles are out of scope. Files that legitimately pin the list (drift TESTS asserting
 * the canonical order, and the audit scripts that scan for it) are allowlisted BY PATH with
 * the reason inline below — an allowlist entry without a reason is itself a finding.
 *
 * Findings land in .sweep/findings-check-locale-single-registry.json (harness schema) for
 * scripts/run-all-audits.mjs. Exit 1 on any P0/P1.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FINDINGS_FILE = join(ROOT, ".sweep", "findings-check-locale-single-registry.json");

/** Directories scanned for source. */
const SCAN_ROOTS = ["apps", "packages", "services", "scripts", "e2e"];

/** Path prefixes that ARE the registry or mirror it by design. Reason required. */
const ALLOWLIST = [
  // The canonical registry and its own tests/generators.
  "packages/i18n-contract/",
  // Drift tests that deliberately pin the canonical list so an unreviewed registry change
  // fails loudly — they assert the contract, they do not compete with it.
  "apps/web/src/server/__tests__/i18n.test.ts",
  "apps/web/src/server/__tests__/brain-language.test.ts",
  // This gate and the catalog audit enumerate the tags to search FOR them.
  "scripts/check-locale-single-registry.mjs",
  "scripts/i18n-audit.mjs",
  "scripts/i18n-audit-baseline.json",
];

const TAGS = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"];
const NATIVE_NAMES = [
  "Español",
  "Français",
  "Deutsch",
  "Português",
  "中文",
  "日本語",
  "한국어",
  "العربية",
  "हिन्दी",
];

// Four or more quoted supported tags in one literal sequence. Word-bounded so "arch"/"his"
// cannot match; whitespace-tolerant across line breaks.
const tagAlt = `(?:${TAGS.join("|")})`;
const ARRAY_RE = new RegExp(
  `["'\`]${tagAlt}["'\`]\\s*,\\s*["'\`]${tagAlt}["'\`]\\s*,\\s*["'\`]${tagAlt}["'\`]\\s*,\\s*["'\`]${tagAlt}["'\`]`,
  "g",
);

const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  "dist",
  "build",
  ".turbo",
  "coverage",
  "messages",
  "translations",
  ".expo",
  "ios",
  "android",
]);
const EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

/**
 * Test files may pin locale SETS deliberately ("these ten must all format correctly") — that
 * is an assertion about the registry, not a competing registry. Runtime source stays strict.
 */
const isTestFile = (name) =>
  /\.(test|spec)\.[cm]?[jt]sx?$/.test(name) || name === "__tests__" || name === "__fixtures__";

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name) || name === "__tests__" || name === "__fixtures__") continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) yield* walk(full);
    else if (EXTENSIONS.has(name.slice(name.lastIndexOf("."))) && !isTestFile(name)) yield full;
  }
}

const findings = [];
for (const rootName of SCAN_ROOTS) {
  for (const file of walk(join(ROOT, rootName))) {
    const rel = relative(ROOT, file).replaceAll("\\", "/");
    if (ALLOWLIST.some((prefix) => rel.startsWith(prefix))) continue;
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }

    ARRAY_RE.lastIndex = 0;
    const arrayHit = ARRAY_RE.exec(text);
    if (arrayHit) {
      const line = text.slice(0, arrayHit.index).split("\n").length;
      findings.push({
        severity: "P1",
        file: rel,
        line,
        message:
          "literal sequence of supported-locale tags — derive from @aivo/i18n-contract " +
          "(SUPPORTED_LOCALES / publicLocaleOptions) instead of re-declaring the registry",
      });
    }

    const nativeHits = NATIVE_NAMES.filter((n) => text.includes(`"${n}"`) || text.includes(`'${n}'`) || text.includes(`\`${n}\``));
    if (nativeHits.length >= 3) {
      findings.push({
        severity: "P1",
        file: rel,
        message:
          `hand-rolled native-name map (${nativeHits.slice(0, 4).join(", ")}…) — use ` +
          "LOCALE_NATIVE_NAMES from @aivo/i18n-contract",
      });
    }
  }
}

mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ findings }, null, 2) + "\n");

const blocking = findings.filter((f) => f.severity === "P0" || f.severity === "P1");
console.log(
  `locale single-registry: ${findings.length} finding(s), ${blocking.length} blocking.`,
);
for (const f of blocking) {
  console.error(`${f.severity} ${f.file}${f.line ? `:${f.line}` : ""} — ${f.message}`);
}
process.exit(blocking.length > 0 ? 1 : 0);
