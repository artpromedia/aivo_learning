#!/usr/bin/env node
/**
 * Stage 1b — Static Code Audit for Placeholders, Stubs, No-Op Controls,
 * Fixture Fallbacks, and Known Contract/Lifecycle Gaps (release/completeness).
 *
 * Reads docs/qa/completeness/inventory.json (produced by stage1-inventory.mjs),
 * scans every screen file (and first-hop local component imports), all API
 * routes, and all 32 backend services.
 *
 * Writes docs/qa/completeness/static-scan.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const INV_FILE = path.join(ROOT, "docs", "qa", "completeness", "inventory.json");
const OUT_FILE = path.join(ROOT, "docs", "qa", "completeness", "static-scan.json");

const inventory = JSON.parse(fs.readFileSync(INV_FILE, "utf8"));

const PATTERNS = [
  { id: "coming_soon", severity: "major", re: /\b(coming soon|under construction|work in progress|not yet implemented|not implemented yet)\b/i },
  { id: "placeholder_copy", severity: "minor", re: /\b(lorem ipsum|placeholder page|stub screen|placeholder screen|tbd\b)/i },
  { id: "noop_handler", severity: "major", re: /\b(?:onClick|onPress|onChange|onSubmit)\s*=\s*\{\s*\([^)]*\)\s*=>\s*\{\s*(?:\/\*[^*]*\*\/\s*|\/\/[^\n]*\n\s*)?\}\s*\}/ },
  { id: "dead_href_hash", severity: "minor", re: /href\s*=\s*["']#["']/ },
  { id: "alert_coming_soon", severity: "major", re: /Alert\.alert\([^)]*(?:coming soon|not yet|placeholder|unavailable)/i },
  { id: "todo_marker", severity: "info", re: /\b(?:TODO|FIXME|XXX|HACK)\b(?:\([^)]*\))?[:\s-]*([^\n]{0,100})/ },
  { id: "fixture_fallback", severity: "minor", re: /\b(?:fixtureFallbackEnabled|MOCK_[A-Z0-9_]+|DEMO_[A-Z0-9_]+|FAKE_[A-Z0-9_]+)\b/ },
  { id: "explicit_stub_response", severity: "major", re: /\b(?:not_implemented|NOT_IMPLEMENTED|501\b|stubbed\b)/ },
  { id: "redirect_only_page", severity: "info", re: /^\s*export\s+default\s+(?:async\s+)?function\s+\w+\([^)]*\)\s*\{\s*redirect\(/m },
];

function resolveLocalImport(fromFile, spec) {
  let base = null;
  if (spec.startsWith("./") || spec.startsWith("../")) {
    base = path.resolve(path.dirname(fromFile), spec);
  } else if (spec.startsWith("@/")) {
    // Determine app root (apps/<name>/src)
    const rel = path.relative(ROOT, fromFile);
    const parts = rel.split(path.sep);
    if (parts[0] === "apps" && parts[1]) {
      base = path.join(ROOT, "apps", parts[1], "src", spec.slice(2));
    }
  } else if (spec.startsWith("@mobile/")) {
    base = path.join(ROOT, "apps", "mobile", "src", spec.slice("@mobile/".length));
  }
  if (!base) return null;
  const candidates = [
    base,
    `${base}.tsx`,
    `${base}.ts`,
    path.join(base, "index.tsx"),
    path.join(base, "index.ts"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

function extractLocalImports(fromFile, code) {
  const out = [];
  const re = /from\s+["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(code)) !== null) {
    const resolved = resolveLocalImport(fromFile, m[1]);
    if (resolved) out.push(resolved);
  }
  return [...new Set(out)];
}

function scanCode(relPath, code) {
  const hits = [];
  const lines = code.split(/\r?\n/);
  for (const pat of PATTERNS) {
    if (pat.id === "redirect_only_page") {
      if (pat.re.test(code) && lines.length <= 25) {
        hits.push({ pattern: pat.id, severity: pat.severity, file: relPath, line: 1, snippet: "Thin redirect page" });
      }
      continue;
    }
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Ignore pure type definitions or comments for non-todo checks if needed, but keep TODOs
      if (pat.id !== "todo_marker" && /^\s*(\/\/|\*|\/\*)/.test(line)) continue;
      const m = pat.re.exec(line);
      if (m) {
        hits.push({
          pattern: pat.id,
          severity: pat.severity,
          file: relPath,
          line: i + 1,
          snippet: line.trim().slice(0, 140),
        });
      }
    }
  }
  return hits;
}

function scanScreen(screen) {
  const full = path.join(ROOT, screen.file);
  const code = fs.readFileSync(full, "utf8");
  const hits = [...scanCode(screen.file, code)];
  // Scan 1-hop imported client/view components (exclude generic primitives/ui/lib/contracts)
  const localImports = extractLocalImports(full, code).filter((imp) => {
    const r = path.relative(ROOT, imp);
    return !r.includes("/primitives/") && !r.includes("/contracts/") && !r.includes("/lib/cn");
  });
  for (const imp of localImports.slice(0, 12)) {
    const relImp = path.relative(ROOT, imp);
    const impCode = fs.readFileSync(imp, "utf8");
    const impHits = scanCode(relImp, impCode).filter((h) => h.pattern !== "redirect_only_page");
    hits.push(...impHits);
  }
  // Detect whether screen uses next-intl / translations or has hardcoded JSX strings (sampled)
  const usesTranslations = /\b(useTranslations|getTranslations)\b/.test(code);
  const isUnmountedMobile = screen.app === "apps/mobile" && screen.imported_in_app === false;
  return {
    app: screen.app,
    route_or_screen: screen.route_or_screen,
    file: screen.file,
    usesTranslations,
    isUnmountedMobile,
    hitCount: hits.length,
    hits: hits.slice(0, 25),
  };
}

function scanApiRoute(api) {
  const full = path.join(ROOT, api.file);
  const code = fs.readFileSync(full, "utf8");
  const hits = scanCode(api.file, code).filter((h) => h.pattern !== "redirect_only_page");
  const returns501 = /\bstatus\s*:\s*501\b|fail\([^)]*501\)/.test(code);
  const usesFixtureFallback = /\bfixtureFallbackEnabled\b/.test(code);
  return {
    app: api.app,
    route: api.route,
    file: api.file,
    returns501,
    usesFixtureFallback,
    hits: hits.slice(0, 15),
  };
}

function walkFiles(dir, exts, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "dist" || e.name === "__pycache__" || e.name === ".venv") continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(f, exts, acc);
    else if (exts.some((x) => e.name.endsWith(x)) && !e.name.includes(".test.") && !e.name.includes(".spec.")) acc.push(f);
  }
  return acc;
}

function scanServices() {
  const svcRoot = path.join(ROOT, "services");
  const findings = [];
  for (const d of fs.readdirSync(svcRoot, { withFileTypes: true }).filter((x) => x.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
    const files = walkFiles(path.join(svcRoot, d.name), [".ts", ".py"]);
    let todos = 0;
    let stubs = 0;
    const samples = [];
    for (const f of files) {
      const code = fs.readFileSync(f, "utf8");
      const rel = path.relative(ROOT, f);
      const lines = code.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/\b(?:TODO|FIXME)\b/.test(line)) {
          todos++;
          if (samples.length < 10) samples.push({ type: "todo", file: rel, line: i + 1, snippet: line.trim().slice(0, 120) });
        }
        if (/\b(?:501|NotImplementedError|not_implemented|STUB|mock_response)\b/.test(line) && !/^\s*(\/\/|#|\*)/.test(line)) {
          stubs++;
          if (samples.length < 10) samples.push({ type: "stub", file: rel, line: i + 1, snippet: line.trim().slice(0, 120) });
        }
      }
    }
    findings.push({ service: d.name, filesScanned: files.length, todos, stubs, samples });
  }
  return findings;
}

const screenResults = inventory.screens.map(scanScreen);
const apiResults = inventory.apiRoutes.map(scanApiRoute);
const serviceResults = scanServices();

const byPattern = {};
for (const s of screenResults) {
  for (const h of s.hits) {
    byPattern[h.pattern] = (byPattern[h.pattern] ?? 0) + 1;
  }
}

const out = {
  generatedAt: new Date().toISOString(),
  summary: {
    screensScanned: screenResults.length,
    screensWithHits: screenResults.filter((s) => s.hitCount > 0).length,
    unmountedMobileScreens: screenResults.filter((s) => s.isUnmountedMobile).map((s) => s.route_or_screen),
    screenHitsByPattern: byPattern,
    apiRoutesScanned: apiResults.length,
    apiRoutesReturning501: apiResults.filter((a) => a.returns501).map((a) => `${a.app} ${a.route}`),
    apiRoutesWithFixtureFallback: apiResults.filter((a) => a.usesFixtureFallback).length,
    servicesScanned: serviceResults.length,
    servicesWithStubs: serviceResults.filter((s) => s.stubs > 0).map((s) => ({ service: s.service, stubs: s.stubs, todos: s.todos })),
  },
  screens: screenResults.filter((s) => s.hitCount > 0 || s.isUnmountedMobile),
  apiRoutesWithFindings: apiResults.filter((a) => a.returns501 || a.usesFixtureFallback || a.hits.length > 0),
  services: serviceResults,
};

fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.summary, null, 2));
