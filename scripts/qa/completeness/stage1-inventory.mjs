#!/usr/bin/env node
/**
 * Stage 1a — Automated Inventory for AIVO Learning (release/completeness).
 *
 * Enumerates every screen across all five apps (apps/web, apps/mobile,
 * apps/platform-admin, apps/shop, apps/help-center), plus API routes and
 * backend services, annotating each with:
 *   - canonical route or screen name
 *   - source file path
 *   - inferred roles and journey bucket
 *   - source branch attribution (main, codex/auth-launch-access, fix/lesson-prepare-compatibility)
 *   - feature flags referenced in the screen or its route policy
 *   - whether a mobile screen is mounted/imported in App.tsx or reachable from navigation
 *
 * Writes docs/qa/completeness/inventory.json.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..", "..");
const OUT_FILE = path.join(ROOT, "docs", "qa", "completeness", "inventory.json");

function walk(dir, filterFn, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, filterFn, acc);
    } else if (filterFn(full, entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

function nextRouteFromPageFile(appDir, filePath) {
  const rel = path.relative(path.join(appDir, "src", "app"), filePath);
  const dir = path.dirname(rel);
  if (dir === ".") return "/";
  const segments = dir
    .split(path.sep)
    .filter((s) => !(s.startsWith("(") && s.endsWith(")")));
  return "/" + segments.join("/");
}

function gitChangedFiles(baseRef, headRef) {
  try {
    const out = execFileSync("git", ["diff", "--name-only", `${baseRef}..${headRef}`], {
      cwd: ROOT,
      encoding: "utf8",
    });
    return new Set(out.split(/\r?\n/).filter(Boolean));
  } catch {
    return new Set();
  }
}

const authFiles = gitChangedFiles("origin/main", "origin/codex/auth-launch-access");
const lessonFiles = gitChangedFiles("origin/main", "origin/fix/lesson-prepare-compatibility");

function attributeSourceBranch(relPath) {
  const branches = [];
  if (authFiles.has(relPath)) branches.push("codex/auth-launch-access");
  if (lessonFiles.has(relPath)) branches.push("fix/lesson-prepare-compatibility");
  if (branches.length === 0) return "main";
  return branches.join("+");
}

const KNOWN_FLAGS = [
  "AIVO_AUTH_ENTRY_V2",
  "accessEntryEnabled",
  "EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2",
  "EXPO_PUBLIC_ACTIVATION_V2",
  "accountEntryEnabled",
  "activationV2Enabled",
  "iep_canonical_cutover",
  "isUnshippedWholeLearnerRoute",
  "focusReleaseEnabled",
  "NEXT_PUBLIC_AUTH_PROVIDER",
  "AUTH_PROVIDER",
  "NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK",
  "NEXT_PUBLIC_ENABLE_",
];

function detectFlags(code, routePath) {
  const found = new Set();
  for (const flag of KNOWN_FLAGS) {
    if (code.includes(flag)) {
      if (flag === "accessEntryEnabled") found.add("AIVO_AUTH_ENTRY_V2");
      else if (flag === "accountEntryEnabled") found.add("EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2");
      else if (flag === "activationV2Enabled") found.add("EXPO_PUBLIC_ACTIVATION_V2");
      else found.add(flag);
    }
  }
  if (routePath && (routePath === "/signin" || routePath.startsWith("/signin/") || routePath === "/signup" || routePath === "/forgot-password" || routePath === "/reset-password")) {
    found.add("AIVO_AUTH_ENTRY_V2");
  }
  return [...found].sort();
}

function classifyWebScreen(route) {
  if (route === "/signin" || route.startsWith("/signin/") || route === "/signup" || route.startsWith("/signup/") || route.startsWith("/invite") || route.startsWith("/accept-invite") || route.startsWith("/district-access") || route === "/context" || route.startsWith("/welcome") || route === "/start" || route === "/verify-email" || route === "/forgot-password" || route === "/reset-password" || route === "/platform-handoff" || route === "/onboarding" || route.startsWith("/onboarding/")) {
    return { roles: ["public", "adult", "learner"], journey: "auth_onboarding" };
  }
  if (route === "/learner" || route.startsWith("/learner/") || route.startsWith("/learn") || route.startsWith("/assessment") || route.startsWith("/student/")) {
    return { roles: ["learner"], journey: "learner_learning" };
  }
  if (route.startsWith("/parent")) {
    return { roles: ["parent", "second_parent"], journey: "parent_family" };
  }
  if (route.startsWith("/caregiver")) {
    return { roles: ["caregiver"], journey: "caregiver" };
  }
  if (route.startsWith("/therapist")) {
    return { roles: ["therapist"], journey: "therapist" };
  }
  if (route.startsWith("/teacher") || route.startsWith("/staff/teacher")) {
    return { roles: ["teacher"], journey: "teacher_classroom" };
  }
  if (route.startsWith("/admin/school") || route.startsWith("/staff/school")) {
    return { roles: ["school_admin"], journey: "school_admin" };
  }
  if (route.startsWith("/admin/district") || route.startsWith("/district")) {
    return { roles: ["district_admin"], journey: "district_admin" };
  }
  if (route.startsWith("/admin/sponsor") || route.startsWith("/sponsor")) {
    return { roles: ["sponsor_admin"], journey: "sponsor_org" };
  }
  if (route === "/admin" || route.startsWith("/admin/")) {
    return { roles: ["school_admin", "district_admin", "sponsor_admin"], journey: "org_admin" };
  }
  if (route.startsWith("/adult-workspace") || route.startsWith("/account") || route.startsWith("/settings") || route.startsWith("/discovery-preparation") || route.startsWith("/prelearner") || route.startsWith("/assessment-request")) {
    return { roles: ["parent", "second_parent", "caregiver", "therapist", "teacher"], journey: "adult_shared" };
  }
  return { roles: ["public"], journey: "marketing_public" };
}

function classifyMobileScreen(screenName, code) {
  const n = screenName.toLowerCase();
  if (n.includes("auth") || n.includes("accountentry") || n.includes("clerk") || n.includes("signin") || n.includes("login") || n.includes("invite") || n.includes("onboard") || n.includes("welcome") || n.includes("password") || n.includes("stepup") || n.includes("security") || n.includes("pinreset") || n.includes("entrycheck")) {
    return { roles: ["public", "adult", "learner"], journey: "auth_onboarding" };
  }
  if (n.includes("caregiver")) return { roles: ["caregiver"], journey: "caregiver" };
  if (n.includes("therapist")) return { roles: ["therapist"], journey: "therapist" };
  if (n.includes("teacher") || n.includes("classwork") || n.includes("gradebook")) return { roles: ["teacher"], journey: "teacher_classroom" };
  if (n.includes("parent") || n.includes("guardian") || n.includes("billing") || n.includes("careteam") || n.includes("editlearner") || n.includes("adultjourney") || n.includes("accessscope") || n.includes("subscription")) {
    return { roles: ["parent", "second_parent"], journey: "parent_family" };
  }
  if (n.includes("iep")) return { roles: ["parent", "teacher", "therapist"], journey: "iep_support" };
  if (n.includes("learner") || n.includes("lesson") || n.includes("homework") || n.includes("today") || n.includes("brain") || n.includes("calm") || n.includes("badge") || n.includes("baseline") || n.includes("assessment") || n.includes("practice") || n.includes("tutor") || n.includes("focus") || n.includes("sensory") || n.includes("complete") || n.includes("progress") || n.includes("math") || n.includes("reading")) {
    return { roles: ["learner"], journey: "learner_learning" };
  }
  if (code.includes("parent")) return { roles: ["parent", "learner"], journey: "shared_mobile" };
  return { roles: ["learner", "parent"], journey: "shared_mobile" };
}

function classifyPlatformAdminScreen(route) {
  if (route === "/login" || route.startsWith("/auth") || route.startsWith("/sso")) {
    return { roles: ["public", "staff_all"], journey: "staff_auth" };
  }
  if (route.includes("finance") || route.includes("billing") || route.includes("invoice") || route.includes("revenue") || route.includes("payment") || route.includes("contract") || route.includes("license")) {
    return { roles: ["staff_sys", "staff_finance", "staff_sales"], journey: "staff_finance_sales" };
  }
  if (route.includes("privacy") || route.includes("dsar") || route.includes("retention") || route.includes("deletion") || route.includes("compliance")) {
    return { roles: ["staff_sys", "staff_privacy", "staff_audit"], journey: "staff_privacy_audit" };
  }
  if (route.includes("audit") || route.includes("security") || route.includes("review")) {
    return { roles: ["staff_sys", "staff_audit"], journey: "staff_audit" };
  }
  if (route.includes("support") || route.includes("ticket") || route.includes("case") || route.includes("impersonat")) {
    return { roles: ["staff_sys", "staff_support"], journey: "staff_support" };
  }
  if (route.includes("marketing") || route.includes("campaign") || route.includes("lead") || route.includes("blog") || route.includes("seo")) {
    return { roles: ["staff_sys", "staff_marketing"], journey: "staff_marketing" };
  }
  if (route.includes("sales") || route.includes("trial") || route.includes("deal") || route.includes("pipeline")) {
    return { roles: ["staff_sys", "staff_sales"], journey: "staff_sales" };
  }
  return { roles: ["staff_sys", "staff_ops"], journey: "staff_ops" };
}

function collectNextApp(appName, appRelDir, classifyFn) {
  const appDir = path.join(ROOT, appRelDir);
  const pageFiles = walk(path.join(appDir, "src", "app"), (_, name) => name === "page.tsx").sort();
  const apiFiles = walk(path.join(appDir, "src", "app", "api"), (_, name) => name === "route.ts").sort();
  const screens = pageFiles.map((full) => {
    const rel = path.relative(ROOT, full);
    const route = nextRouteFromPageFile(appDir, full);
    const code = fs.readFileSync(full, "utf8");
    const { roles, journey } = classifyFn(route, code);
    return {
      app: appName,
      platform: "web",
      route_or_screen: route,
      file: rel,
      roles,
      journey,
      source_branch: attributeSourceBranch(rel),
      feature_flags: detectFlags(code, route),
      is_dynamic: route.includes("["),
    };
  });
  const apiRoutes = apiFiles.map((full) => {
    const rel = path.relative(ROOT, full);
    const dir = path.dirname(path.relative(path.join(appDir, "src", "app"), full));
    return {
      app: appName,
      route: "/" + dir.split(path.sep).join("/"),
      file: rel,
      source_branch: attributeSourceBranch(rel),
    };
  });
  return { screens, apiRoutes };
}

function collectMobileApp() {
  const mobileDir = path.join(ROOT, "apps", "mobile");
  const appTsx = fs.readFileSync(path.join(mobileDir, "App.tsx"), "utf8");
  const allMobileSrc = walk(path.join(mobileDir, "src"), (full, name) =>
    (name.endsWith(".ts") || name.endsWith(".tsx")) && !name.includes(".test.") && !name.includes(".spec."),
  );
  const allSrcIndex = new Map();
  for (const f of allMobileSrc) {
    allSrcIndex.set(f, fs.readFileSync(f, "utf8"));
  }
  allSrcIndex.set(path.join(mobileDir, "App.tsx"), appTsx);

  const screenFiles = walk(
    path.join(mobileDir, "src", "screens"),
    (_, name) => name.endsWith(".tsx") && !name.includes(".test.") && !name.includes(".spec."),
  ).sort();

  const screens = screenFiles.map((full) => {
    const rel = path.relative(ROOT, full);
    const base = path.basename(full, ".tsx");
    const code = fs.readFileSync(full, "utf8");
    // Check whether any OTHER mobile source file imports this screen basename
    let importedElsewhere = false;
    const importRegex = new RegExp(`['"][^'"]*/${base}['"]|['"]\\./${base}['"]`);
    for (const [otherPath, otherCode] of allSrcIndex.entries()) {
      if (otherPath === full) continue;
      if (importRegex.test(otherCode)) {
        importedElsewhere = true;
        break;
      }
    }
    const { roles, journey } = classifyMobileScreen(base, code);
    const flags = detectFlags(code, null);
    if (base === "AccountEntry" || base === "ClerkAuth" || base === "AuthScreens" || base === "AccountInvitation") {
      if (!flags.includes("EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2")) flags.push("EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2");
    }
    return {
      app: "apps/mobile",
      platform: "ios,android",
      route_or_screen: `mobile:${base}`,
      file: rel,
      roles,
      journey,
      source_branch: attributeSourceBranch(rel),
      feature_flags: [...new Set(flags)].sort(),
      is_dynamic: false,
      imported_in_app: importedElsewhere,
    };
  });
  return { screens };
}

function collectServices() {
  const svcRoot = path.join(ROOT, "services");
  const dirs = fs.readdirSync(svcRoot, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  return dirs.map((name) => {
    const full = path.join(svcRoot, name);
    const isTs = fs.existsSync(path.join(full, "src", "index.ts"));
    const isPy = fs.existsSync(path.join(full, "pyproject.toml")) || fs.existsSync(path.join(full, "requirements.txt")) || fs.existsSync(path.join(full, "app", "main.py"));
    const routeFiles = isTs
      ? walk(path.join(full, "src", "routes"), (_, n) => n.endsWith(".ts") && !n.includes(".test."))
      : walk(path.join(full, "app"), (_, n) => n.endsWith(".py") && !n.startsWith("test_"));
    return {
      service: name,
      runtime: isTs ? "typescript" : isPy ? "python" : "other",
      routeFiles: routeFiles.length,
    };
  });
}

const web = collectNextApp("apps/web", "apps/web", classifyWebScreen);
const platformAdmin = collectNextApp("apps/platform-admin", "apps/platform-admin", classifyPlatformAdminScreen);
const shop = collectNextApp("apps/shop", "apps/shop", () => ({ roles: ["public", "parent"], journey: "shop" }));
const helpCenter = collectNextApp("apps/help-center", "apps/help-center", () => ({ roles: ["public"], journey: "help_center" }));
const mobile = collectMobileApp();
const services = collectServices();

const allScreens = [
  ...web.screens,
  ...mobile.screens,
  ...platformAdmin.screens,
  ...shop.screens,
  ...helpCenter.screens,
];

const summary = {
  generatedAt: new Date().toISOString(),
  headSha: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(),
  counts: {
    totalScreens: allScreens.length,
    byApp: {
      "apps/web": web.screens.length,
      "apps/mobile": mobile.screens.length,
      "apps/platform-admin": platformAdmin.screens.length,
      "apps/shop": shop.screens.length,
      "apps/help-center": helpCenter.screens.length,
    },
    apiRoutes: {
      "apps/web": web.apiRoutes.length,
      "apps/platform-admin": platformAdmin.apiRoutes.length,
      "apps/shop": shop.apiRoutes.length,
      "apps/help-center": helpCenter.apiRoutes.length,
    },
    services: services.length,
    unmountedMobileScreens: mobile.screens.filter((s) => !s.imported_in_app).map((s) => s.route_or_screen),
  },
  screens: allScreens,
  apiRoutes: [...web.apiRoutes, ...platformAdmin.apiRoutes, ...shop.apiRoutes, ...helpCenter.apiRoutes],
  services,
};

fs.writeFileSync(OUT_FILE, JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify(summary.counts, null, 2));
