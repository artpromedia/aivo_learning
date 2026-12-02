import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile } from "./ci/listed-files.mjs";

const SCRIPT_NAME = "check-admin-e2e-wiring";
const FINDINGS_FILE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  ".sweep",
  `findings-${SCRIPT_NAME}.json`,
);

const root = process.cwd();
const rel = (...parts) => path.join(root, ...parts);
const read = (...parts) => fs.readFileSync(rel(...parts), "utf8");
const exists = (...parts) => fs.existsSync(rel(...parts));

const errors = [];
const fail = (message) => errors.push(message);

function routeToPage(route) {
  if (route === "/admin") return rel("apps/web/src/app/admin/page.tsx");
  return rel("apps/web/src/app", ...route.split("/").filter(Boolean), "page.tsx");
}

const navSource = read("apps/web/src/components/shell/nav-config.tsx");
const adminNavBlock = navSource.match(/admin:\s*\[([\s\S]*?)\],\s*};/);
if (!adminNavBlock) {
  fail("Could not locate admin nav block in nav-config.tsx.");
} else {
  const navRoutes = [...adminNavBlock[1].matchAll(/href:\s*"([^"]+)"/g)].map((m) => m[1]);
  for (const route of navRoutes) {
    if (!exists(path.relative(root, routeToPage(route)))) {
      fail(`Admin nav route ${route} has no page.tsx.`);
    }
  }

  const adminDir = rel("apps/web/src/app/admin");
  const topLevelPages = fs.readdirSync(adminDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("["))
    .map((entry) => `/admin/${entry.name}`)
    .filter((route) => exists(path.relative(root, routeToPage(route))));
  topLevelPages.push("/admin");

  const navSet = new Set(navRoutes);
  for (const route of topLevelPages.sort()) {
    if (!navSet.has(route)) fail(`Top-level admin route ${route} is not in admin navigation.`);
  }
}

const englishMessages = JSON.parse(read("apps/web/messages/en.json"));
for (const key of [...navSource.matchAll(/key:\s*"admin\.nav\.([^"]+)"/g)].map((m) => m[1])) {
  if (!englishMessages.admin?.nav?.[key]) fail(`Missing English admin nav message for ${key}.`);
}

const adminSurfaceFiles = [
  rel("apps/web/src/app/admin"),
  rel("apps/web/src/components/admin"),
].flatMap((dir) => {
  const out = [];
  // The two roots must exist. A directory below them came from a listing and
  // may have been removed since (scripts/ci/listed-files.mjs).
  const walk = (current, list = fs.readdirSync) => {
    for (const entry of list(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full, readListedDir);
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
  };
  walk(dir);
  return out;
});

const bannedSurfacePatterns = [
  [/from\s+["']@\/lib\/api\/fixtures["']/, "admin UI imports fixture data"],
  [/\bsetTwoFactor\s*\(/, "admin UI calls personal MFA setter instead of admin MFA policy"],
  [/\bconnectAccount\s*\(/, "admin UI calls account-link backend for integrations"],
  [/\bimpersonateAction\b/, "admin UI uses mock impersonation action"],
  [/\badmin-root\b/, "admin UI contains hardcoded impersonation/session identity"],
  [/\bAlex Rivera\b/, "admin settings contains hardcoded profile name"],
  [/\balex@aivolearning\.com\b/, "admin settings contains hardcoded profile email"],
  [/\bmock-backed\b/i, "admin UI describes a mock-backed control"],
  [/\bone-shot stub\b/i, "admin UI contains a stub shortcut"],
];

for (const file of adminSurfaceFiles) {
  const source = readListedFile(file);
  if (source === null) continue; // listed, then removed: nothing to scan
  for (const [pattern, message] of bannedSurfacePatterns) {
    if (pattern.test(source)) fail(`${path.relative(root, file)}: ${message}.`);
  }
}

const apiSource = read("apps/web/src/lib/api/index.ts");
const adminApi = apiSource.match(/\/\/ ---------- admin ----------([\s\S]*?)\/\/ ---------- Living IEP/);
if (!adminApi) {
  fail("Could not locate admin API section in apps/web/src/lib/api/index.ts.");
} else {
  const slice = adminApi[1];
  const bannedApiPatterns = [
    [/\bfx\./, "admin API uses fixture data"],
    [/\bok\s*</, "admin API returns local success"],
    [/\bresolve\s*</, "admin API resolves local scenario data"],
    [/Date\.now\(/, "admin API creates local timestamp ids"],
    [/\/api\/admin-svc\/services/, "admin services list uses static service catalog instead of health endpoint"],
  ];
  for (const [pattern, message] of bannedApiPatterns) {
    if (pattern.test(slice)) fail(`Admin API section: ${message}.`);
  }
  if (!slice.includes("/api/admin-svc/platform/system-health")) fail("Admin API does not read platform system health.");
  if (!slice.includes("/api/admin-svc/settings/platform")) fail("Admin API does not read platform settings.");
  if (!slice.includes("/api/admin-svc/settings/admin-mfa-required")) fail("Admin API does not write admin MFA policy.");
  if (!slice.includes("/api/admin-svc/tenants/")) fail("Admin API tenant view is not backed by admin-svc tenant route.");
}

const settingsPage = read("apps/web/src/app/admin/settings/page.tsx");
if (settingsPage.includes('"use client"')) fail("Admin settings page must remain server-gated.");
if (!settingsPage.includes("requireRole")) fail("Admin settings page is not role-gated.");
if (!settingsPage.includes("AdminSettingsClient")) fail("Admin settings page is not wired to the settings client.");

const settingsClient = read("apps/web/src/components/admin/AdminSettingsClient.tsx");
if (!settingsClient.includes("api.getAdminSettings")) fail("Admin settings client does not load backend settings.");
if (!settingsClient.includes("api.setAdminMfaRequired")) fail("Admin settings client does not persist admin MFA policy.");
if (settingsClient.includes("api.setTwoFactor")) fail("Admin settings client still calls personal MFA setter.");

const adminSvcRoutes = read("services/admin-svc/src/routes/content-platform.ts");
if (!adminSvcRoutes.includes("/api/admin-svc/settings/platform")) fail("admin-svc is missing platform settings route.");
if (!adminSvcRoutes.includes("/api/admin-svc/settings/admin-mfa-required")) fail("admin-svc is missing admin MFA policy route.");

const findings = errors.map((message) => ({ severity: "P1", message }));
const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
fs.writeFileSync(FINDINGS_FILE, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings, summary }, null, 2) + "\n");

if (errors.length) {
  console.error("Admin E2E wiring check failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log("Admin E2E wiring check passed.");
