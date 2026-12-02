#!/usr/bin/env node
// scripts/check-admin-separation.mjs
//
// Architecture boundary gate for the Platform Admin / Enterprise Admin split
// (docs/admin/platform-admin-separation.md §7). FAILS (P0) if Platform Admin
// code leaks back into the customer-facing enterprise app (apps/web), or if the
// two apps import each other. This is the regression guard that keeps the
// separation true over time.
//
// Writes .sweep/findings-admin-separation.json (consumed by run-all-audits.mjs)
// and exits non-zero on any P0 finding.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = dirname(dirname(__filename));
const WEB = join(REPO_ROOT, "apps", "web");
const PLATFORM = join(REPO_ROOT, "apps", "platform-admin");
const SWEEP_DIR = join(REPO_ROOT, ".sweep");

const findings = [];
function add(severity, rule, detail, file) {
  findings.push({ severity, rule, detail, file: file ? relative(REPO_ROOT, file) : undefined });
}

// Platform route segments that must NOT exist under apps/web/src/app/admin.
const FORBIDDEN_WEB_ROUTES = [
  "brain", "districts", "users", "learners", "billing", "devices", "integrations",
  "trust", "impersonation", "content", "blog", "reports",
];
// Platform-only components that must NOT exist under apps/web/src/components/admin.
const FORBIDDEN_WEB_COMPONENTS = [
  "PlatformOverview", "PlatformGate", "TenantsView", "PlatformUsers", "TrustSafety",
  "ContentStudio", "DeviceBilling", "IntegrationsView", "ImpersonationAudit",
  "BlogEditor", "StepUpImpersonateModal",
];

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readListedDir(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === "dist") continue;
    const full = join(dir, entry);
    const st = statListed(full);
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

// 1. No platform route directories in the enterprise app.
const webAdminApp = join(WEB, "src", "app", "admin");
for (const seg of FORBIDDEN_WEB_ROUTES) {
  const p = join(webAdminApp, seg);
  if (existsSync(p)) {
    add("P0", "no-platform-route-in-web", `Platform route /admin/${seg} must not exist in apps/web`, p);
  }
}

// 2. No platform-only components in the enterprise app.
const webAdminComponents = join(WEB, "src", "components", "admin");
for (const comp of FORBIDDEN_WEB_COMPONENTS) {
  const p = join(webAdminComponents, `${comp}.tsx`);
  if (existsSync(p)) {
    add("P0", "no-platform-component-in-web", `Platform component ${comp} must not exist in apps/web`, p);
  }
}

// 3. No platform navigation entries shipped to district/school browsers.
const navConfig = join(WEB, "src", "components", "shell", "nav-config.tsx");
if (existsSync(navConfig)) {
  const src = readFileSync(navConfig, "utf8");
  if (/roles:\s*\[\s*["']platform_admin["']/.test(src)) {
    add("P0", "no-platform-nav-in-web", "nav-config.tsx still ships platform_admin nav entries", navConfig);
  }
}

// 4. Enterprise app must not import the platform app or platform API namespace.
const webFiles = walk(join(WEB, "src")).filter((f) => /\.(ts|tsx)$/.test(f));
const WEB_IMPORT_BANS = [
  /from\s+["']@aivo\/platform-admin/,
  /from\s+["']@aivo\/admin-api\/platform/,
  /from\s+["'].*apps\/platform-admin/,
];
for (const f of webFiles) {
  const src = readListedFile(f);
  if (src === null) continue; // listed, then removed: nothing to scan
  for (const re of WEB_IMPORT_BANS) {
    if (re.test(src)) add("P0", "no-platform-import-in-web", `Enterprise file imports platform code (${re})`, f);
  }
}

// 5. Platform app must not import the customer-facing enterprise app.
const platformFiles = existsSync(PLATFORM) ? walk(join(PLATFORM, "src")).filter((f) => /\.(ts|tsx)$/.test(f)) : [];
const PLATFORM_IMPORT_BANS = [/from\s+["']@aivo\/web/, /from\s+["'].*apps\/web\//];
for (const f of platformFiles) {
  const src = readListedFile(f);
  if (src === null) continue; // listed, then removed: nothing to scan
  for (const re of PLATFORM_IMPORT_BANS) {
    if (re.test(src)) add("P0", "no-web-import-in-platform", `Platform file imports enterprise app code (${re})`, f);
  }
}

// 6. Positive assertion: the isolated platform app exists with a /platform tree.
if (!existsSync(join(PLATFORM, "src", "app", "platform"))) {
  add("P0", "platform-app-missing", "apps/platform-admin/src/app/platform is missing — the control plane must exist");
}

// --- emit ------------------------------------------------------------------
if (!existsSync(SWEEP_DIR)) mkdirSync(SWEEP_DIR, { recursive: true });
const report = {
  gate: "admin-separation",
  generatedAt: new Date().toISOString(),
  summary: { total: findings.length, P0: findings.filter((f) => f.severity === "P0").length },
  findings,
};
writeFileSync(join(SWEEP_DIR, "findings-admin-separation.json"), JSON.stringify(report, null, 2));

if (findings.length === 0) {
  console.log("✓ admin-separation: Platform Admin and Enterprise Admin are cleanly separated.");
  process.exit(0);
}
console.error(`✗ admin-separation: ${findings.length} violation(s) found:`);
for (const f of findings) console.error(`  [${f.severity}] ${f.rule}: ${f.detail}${f.file ? ` (${f.file})` : ""}`);
process.exit(1);
