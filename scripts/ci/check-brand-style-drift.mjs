#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SCAN_ROOTS = ["apps/web", "apps/shop", "apps/help-center", "apps/platform-admin", "apps/mobile/src"];
const SKIP = /^(?:node_modules|dist|build|generated|coverage|\.next.*)$/;
const SOURCE = /\.(?:[cm]?js|jsx|ts|tsx|css|scss)$/;
const baselineFile = "scripts/ci/brand-style-drift-baseline.json";
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Rule-specific exceptions: tests may assert token values, but may not import
// remote fonts or introduce global resets. Generated directories are skipped.
export function allowed(file, rule) {
  return rule === "raw-hex" && /(?:^|\/)(?:__tests__|__snapshots__)(?:\/|$)|\.(?:test|spec)\.[^/]+$/.test(file);
}

const normalize = (value) => value.toLowerCase().replace(/\s+/g, " ").replace(/\s*([:;,{}])\s*/g, "$1").trim();

export function findings(source, file) {
  const out = [];
  // Keep line numbers while ignoring block comments and standalone JS comments.
  const code = source.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^\s*\/\/.*$/gm, (m) => " ".repeat(m.length));
  function add(rule, match, index) {
    if (!allowed(file, rule)) out.push({
      file, rule, match: normalize(match),
      line: code.slice(0, index).split("\n").length,
    });
  }
  for (const m of code.matchAll(/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3})(?![\w-])/gi)) {
    if (!/^\s*\{/.test(code.slice(m.index + m[0].length))) add("raw-hex", m[0], m.index);
  }
  for (const m of code.matchAll(/(?:fonts\.(?:googleapis|gstatic)\.com|next\/font\/google|use\.typekit\.net|(?:fast\.)?fonts\.(?:net|com)|@import\s+(?:url\(\s*)?["']?(?:https?:)?\/\/[^\s"'();]*(?:font|typekit)[^\s"'();]*)/gi)) {
    add("remote-font", m[0], m.index);
  }
  for (const m of code.matchAll(/(?:@import\s+(?:url\(\s*)?|\bimport\s*(?:[^;\n]*?from\s*)?|\brequire\(\s*)["'][^"'\n]*(?:normalize|reset)(?:\.min)?\.css["']/gi)) {
    add("global-reset", m[0], m.index);
  }
  for (const m of code.matchAll(/(?:^|(?<=[}\n]))\s*([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(",").map((s) => s.trim().toLowerCase());
    if (selectors.includes("*") && /\bmargin\s*:\s*0(?:px)?\s*[;!}]/i.test(m[2] + "}")
      && /\bpadding\s*:\s*0(?:px)?\s*[;!}]/i.test(m[2] + "}")) {
      add("global-reset", "*{margin:0;padding:0}", m.index);
    }
    if (selectors.some((s) => ["html", "body", "*"].includes(s))) {
      const font = /font-family\s*:\s*([^;}]+)/i.exec(m[2]);
      if (font && /(?:system-ui|-apple-system|BlinkMacSystemFont|Segoe UI|Arial|sans-serif|monospace)/i.test(font[1])
        && !/var\(/i.test(font[1])) add("global-reset", selectors.join(",") + "{font-family:" + font[1] + "}", m.index);
    }
  }
  return out;
}

export function scan(root = repoRoot) {
  const result = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isSymbolicLink() || SKIP.test(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (SOURCE.test(entry.name)) result.push(...findings(fs.readFileSync(full, "utf8"), path.relative(root, full).split(path.sep).join("/")));
    }
  }
  for (const dir of SCAN_ROOTS) walk(path.join(root, dir));
  return result;
}

export function count(findings) {
  const entries = {};
  for (const { file, rule, match } of findings) {
    entries[file] ??= {};
    entries[file][rule] ??= {};
    entries[file][rule][match] = (entries[file][rule][match] ?? 0) + 1;
  }
  return entries;
}

export function excess(findings, baseline) {
  const seen = {};
  return findings.filter((finding) => {
    const { file, rule, match } = finding;
    const key = JSON.stringify([file, rule, match]);
    seen[key] = (seen[key] ?? 0) + 1;
    return seen[key] > (baseline[file]?.[rule]?.[match] ?? 0);
  });
}

export function main(args = process.argv.slice(2)) {
  const current = scan();
  const file = path.join(repoRoot, baselineFile);
  if (args.includes("--write-baseline")) {
    fs.writeFileSync(file, JSON.stringify(count(current), null, 2) + "\n");
    console.log(`Wrote ${baselineFile} (${current.length} occurrences). Review baseline changes; do not bless new styling.`);
    return;
  }
  const failures = excess(current, JSON.parse(fs.readFileSync(file, "utf8")));
  if (failures.length) {
    for (const f of failures) console.error(`${f.file}:${f.line} [${f.rule}] ${f.match}`);
    console.error("Brand style drift: use semantic color/type tokens and bundled fonts; do not add raw colors, remote fonts, or global resets. See scripts/ci/brand-style-drift.md.");
    process.exitCode = 1;
  } else console.log(`✓ brand-style drift guard passed (${current.length} baselined occurrences)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
