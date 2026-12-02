#!/usr/bin/env node
// =============================================================================
// check-platform-admin-no-fixtures — the control plane must never invent numbers
// =============================================================================
// Platform Admin is an INTERNAL CONTROL PLANE. An operator reading "412 tenants"
// or "$2.18M MRR" has no way to tell an invented number from a real one, and will
// make decisions on it. Fake data here is worse than an error state.
//
// Two failure modes this guard closes:
//
//   1. NEXT_PUBLIC_PLATFORM_FIXTURES is inlined at BUILD time. A production build
//      with it set would bake the fixture KPIs into the shipped bundle. So
//      platform-api/server.ts must AND the flag with a NODE_ENV !== "production"
//      check, and no build/deploy config may enable it.
//
//   2. Any other source file reading the flag (the browser client, API routes)
//      must carry the same NODE_ENV guard in the same expression.
//
//   3. Hardcoded display constants in the nav/shell (a real regression: an older
//      branch shipped NAV_BADGES = { tenants: "412", learners: "186K",
//      billing: "$2.18M", ... } — pure literals with no env gate at all).
//
// Usage: node scripts/check-platform-admin-no-fixtures.mjs   (exit 1 on finding)
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";

// CHECK_PLATFORM_ADMIN_ROOT lets the self-test point the guard at a scratch tree.
const ROOT =
  process.env.CHECK_PLATFORM_ADMIN_ROOT ??
  new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const APP = join(ROOT, "apps", "platform-admin");
const SCRIPT_NAME = "check-platform-admin-no-fixtures";
const FINDINGS_FILE = join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const findings = [];

// --- 1. The fixture gate must be production-proof -----------------------------
const SERVER = join(APP, "src", "lib", "platform-api", "server.ts");
if (!existsSync(SERVER)) {
  findings.push({ file: "apps/platform-admin/src/lib/platform-api/server.ts", why: "missing — cannot verify the fixture gate" });
} else {
  const src = readFileSync(SERVER, "utf8");
  const decl = src.match(/const\s+FIXTURES\s*=([^;]*);/s);
  if (!decl) {
    findings.push({ file: "src/lib/platform-api/server.ts", why: "no `const FIXTURES = ...` declaration found — the fixture gate moved or was removed" });
  } else if (!/NODE_ENV\s*!==\s*["']production["']/.test(decl[1])) {
    findings.push({
      file: "src/lib/platform-api/server.ts",
      why: "FIXTURES is not gated on NODE_ENV !== 'production'. NEXT_PUBLIC_* is inlined at build time, so a production build could ship fixture KPIs.",
    });
  }
}

// --- 1b. Every other read of the flag must carry the same guard ---------------
// The browser client and API routes once read the flag alone, so a mis-set
// public env var would have shown fixtures in production (G-085).
const walkSrc = (dir) => {
  if (!existsSync(dir)) return [];
  return readListedDir(dir).flatMap((n) => {
    const p = join(dir, n);
    const st = statListed(p);
    if (!st) return []; // listed, then removed
    return st.isDirectory() ? (n === "__tests__" || n === "node_modules" ? [] : walkSrc(p)) : [p];
  });
};
for (const file of walkSrc(join(APP, "src"))) {
  if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
  const text = readListedFile(file);
  if (text === null) continue; // listed, then removed: nothing to scan
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (!/process\.env\.NEXT_PUBLIC_PLATFORM_FIXTURES/.test(line)) return;
    if (/^\s*(\/\/|\*)/.test(line)) return;
    const stmt = lines.slice(Math.max(0, i - 1), i + 2).join(" ");
    if (!/NODE_ENV\s*!==\s*["']production["']/.test(stmt)) {
      findings.push({
        file: relative(ROOT, file).replace(/\\/g, "/"),
        line: i + 1,
        why: "reads NEXT_PUBLIC_PLATFORM_FIXTURES without `&& process.env.NODE_ENV !== \"production\"` — a mis-set flag would ship fixtures in a production build",
      });
    }
  });
}

// --- 2. No build/deploy config may enable fixtures -----------------------------
const CONFIGS = [
  "apps/platform-admin/Dockerfile",
  "infra/k8s/web/platform-admin/base/web-platform-admin.yaml",
  "infra/k8s/web/platform-admin/overlays/production/kustomization.yaml",
  "infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml",
  ".github/workflows/platform-admin-image.yml",
];
for (const rel of CONFIGS) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) continue;
  const txt = readFileSync(p, "utf8");
  if (/NEXT_PUBLIC_PLATFORM_FIXTURES\s*[:=]\s*["']?true/i.test(txt)) {
    findings.push({ file: rel, why: "enables NEXT_PUBLIC_PLATFORM_FIXTURES=true — fixture data would ship" });
  }
}

// --- 3. No hardcoded display constants in the chrome ---------------------------
// Money, big round counts, compact-notation counts, and invented deployment facts
// (cloud region / version) rendered as literals. All were real regressions:
// NAV_BADGES = { tenants: "412", learners: "186K", billing: "$2.18M" } and
// "us-east-1 · v3.2" both shipped to the production control plane.
const SUSPECT = [
  { re: /\$\s?\d[\d,.]*\s?[MKB]\b/, label: "hardcoded currency figure (e.g. $2.18M)" },
  { re: /\b\d+(?:\.\d+)?[MK]\b/, label: "hardcoded compact count (e.g. 186K)" },
  { re: /\bNAV_BADGES\b/, label: "NAV_BADGES literal badge table" },
  { re: /\b(?:us|eu|ap|sa|ca|me|af)-(?:east|west|north|south|central|northeast|southeast)-\d\b/, label: "hardcoded cloud region — state it from the deployment, or not at all" },
  { re: /["'>\s]v\d+\.\d+(?:\.\d+)?["'<\s·]/, label: "hardcoded version string — the build does not know this" },
];
const SHELL_DIRS = [
  join(APP, "src", "components", "nav"),
  join(APP, "src", "components", "shell"),
  join(APP, "src", "app", "login"),
];
const walk = (dir) => {
  if (!existsSync(dir)) return [];
  return readListedDir(dir).flatMap((n) => {
    const p = join(dir, n);
    const st = statListed(p);
    if (!st) return []; // listed, then removed
    return st.isDirectory() ? walk(p) : [p];
  });
};
for (const file of SHELL_DIRS.flatMap(walk)) {
  if (!/\.tsx?$/.test(file)) continue;
  const text = readListedFile(file);
  if (text === null) continue; // listed, then removed: nothing to scan
  const lines = text.split("\n");
  // Comments describe regressions (they quote the very literals we ban), so they
  // must not be scanned. Track block comments — JSX uses {/* ... */} across lines.
  let inBlock = false;
  lines.forEach((raw, i) => {
    let line = raw;
    if (inBlock) {
      const end = line.indexOf("*/");
      if (end === -1) return;
      inBlock = false;
      line = line.slice(end + 2);
    }
    // Strip complete block comments, then open an unterminated one.
    line = line.replace(/\{?\/\*[\s\S]*?\*\/\}?/g, "");
    const open = line.indexOf("/*");
    if (open !== -1) {
      inBlock = true;
      line = line.slice(0, open);
    }
    line = line.replace(/\/\/.*$/, ""); // line comments
    if (!line.trim()) return;
    if (/className|tracking-|max-w-|w-\[|h-\[|text-\[/.test(line)) return; // tailwind sizing
    for (const { re, label } of SUSPECT) {
      if (re.test(line)) {
        findings.push({ file: relative(ROOT, file).replace(/\\/g, "/"), line: i + 1, why: `${label}: ${line.trim().slice(0, 80)}` });
      }
    }
  });
}

const reportFindings = findings.map((f) => ({
  severity: "P1",
  file: f.file,
  line: f.line ?? 1,
  message: f.why,
}));
const summary = { total: reportFindings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of reportFindings) summary[f.severity.toLowerCase()]++;
mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings: reportFindings, summary }, null, 2) + "\n");

if (findings.length === 0) {
  console.log("check-platform-admin-no-fixtures: PASS — control plane cannot ship invented numbers");
  process.exit(0);
}
console.error(`check-platform-admin-no-fixtures: FAIL — ${findings.length} finding(s)`);
for (const f of findings) {
  console.error(`  [P1] ${f.file}${f.line ? ":" + f.line : ""}`);
  console.error(`       ${f.why}`);
}
console.error(
  "\nThe Platform Admin console is an internal control plane. An operator cannot tell an\n" +
    "invented number from a real one. Fixtures must be impossible in a production build,\n" +
    "and nav/shell must never render hardcoded counts.",
);
process.exit(1);
