#!/usr/bin/env node
/**
 * Generic production-gap detector for the web app (apps/web).
 *
 * Three dimensions, all derived from the actual filesystem (NO shell-outs):
 *
 *   1. Nav config → missing page.tsx (P1)
 *      Every navigable route must resolve to a real Next page
 *      (apps/web/src/app/<path>/page.tsx). Routes come from TWO sources:
 *      packages/nav-registry (the cross-platform destination registry that
 *      drives every shell) and the admin group still declared inline in
 *      apps/web/src/components/shell/nav-config.tsx.
 *
 *   2. Persona pages NOT referenced in any nav block (P2 — orphan pages)
 *      Top-level pages under apps/web/src/app/{admin,parent,teacher,therapist,
 *      caregiver,learner} that no NAV entry points at and that no other source
 *      file <Link href=> / router.push() / redirect() points at either.
 *
 *   3. apps/web/src/app/api/** route handlers nobody calls (P2 — orphan API)
 *      Any /api/<...> route.ts file whose URL path string is not present in
 *      any client / server source under apps/web/src, apps/mobile/src or
 *      services/* /src.
 *
 * Conventions: see scripts/check-admin-e2e-wiring.mjs for the in-repo style
 *              this script extends (plain ESM, node-only, deterministic output).
 *
 * Flags:
 *   --json    write the findings JSON to stdout instead of human format
 *   --quiet   omit the leading banner line
 *
 * Exit codes: 1 if any P0/P1 finding, 0 otherwise.
 *
 * Always writes machine-readable findings to .sweep/findings-prod-gaps.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const FINDINGS_OUT = path.join(root, ".sweep", "findings-prod-gaps.json");

// Exclusions — never scan or flag matches inside these (production-only scope).
const EXCLUDE_DIRS = new Set([
  "node_modules", ".next", ".turbo", "dist", "build", ".git", "coverage",
  "__tests__", "__mocks__", ".storybook", ".sweep",
  "e2e", "docs", "design_handoff_aivo_lms", "ops", ".github",
]);
const EXCLUDE_NAME_RE = /(\.test|\.spec|\.stories)\.(ts|tsx|js|jsx|mjs|cjs)$/;
const SCRIPTS_DIR_RE = /(^|\/)scripts\/check-[^/]+\.mjs$/;
const NESTED_SCRIPTS_RE = /(^|\/)(?:packages|apps|services)\/[^/]+\/scripts\//;

// Inline allowlist for nav-href routes that legitimately have no page.tsx (none
// today — but keep the seam: a route here is an explicit "we know this is wired
// elsewhere"). Add WITH a justifying comment, NEVER a suspect.json finding.
const NAV_HREF_ALLOWLIST = new Set([
  // (intentionally empty)
]);

// Pages that intentionally exist outside the nav (e.g. role-detail subpages
// reached only via in-page navigation). One entry == one absolute web route.
// "/admin" and persona index pages are auto-allowed by the algorithm below.
const ORPHAN_PAGE_ALLOWLIST = new Set([
  // (intentionally empty — orphan-page detection only flags TOP-LEVEL persona
  // dirs; nested dynamic detail routes are not flagged in the first place.)
]);

// API routes that are NEVER referenced from app source by design — health probes,
// gateway proxies, public webhook receivers. Each entry == /api/<path>.
const ORPHAN_API_ALLOWLIST = new Set([
  "/api/bff",        // the BFF proxy is called via a constructed URL (/api/bff/<svc>/...)
  "/api/health",     // liveness probe hit by infra, not by app code
  "/api/billing/webhook", // gateway webhook receiver — called by the payment gateway, not us
  "/api/brain/health",   // model-drift monitoring probe (computeDrift) — scraped by infra/monitoring, not app code
  // Served-artifact identity marker (A12/M01): read by
  // scripts/ci/verify-release-identity.sh from the deploy workflow to prove
  // the live site is the intended SHA — ops tooling outside this auditor's
  // app-source scope by design, never app UI.
  "/api/release",
  // Deployed auth-capability preflight: read by
  // scripts/ci/deployed-capability-preflight.mjs (deploy-staging.yml,
  // seed-clerk-vault.yml convergence) and the e2e SMS helper diagnostic.
  "/api/auth/capabilities",
  // Protected read-only observer; scripts/release/collect-serving-enrollment.mjs
  // addresses each frozen serving pod directly, never through an app UI.
  "/api/internal/enrollment-runtime",
  "/api/devices/ota",    // OTA update-ring push (MDM) — invoked by device-management/ops tooling, not the app UI
  // Operator funnel reporting (docs/privacy/product-analytics.md §reporting):
  // consumed by scripts/ops/product-analytics-funnel.mjs — ops tooling
  // outside this auditor's app-source scope by design, never app UI. The
  // route itself is authorize("audit:read")-guarded.
  "/api/product-analytics/funnel",
  // Staging fixture-control seams (mobile E2E final delta, gaps A/C): called
  // by the staging fixture controller (scripts/ops/staging-fixture-controller
  // .mts — outside this auditor's app-source scope by design), never by app
  // UI code. Triple-gated in the routes themselves (WEB_TEST_MODE +
  // AIVO_DEPLOY_ENV != production + x-fixture-auth); production serves 404.
  // The handlers live under /api/e2e-fixtures (the App Router treats
  // _-prefixed folders as private and never routes them); the PUBLIC contract
  // stays /api/__test__/* via a next.config rewrite, so no app source ever
  // names the internal path.
  "/api/__test__",
  "/api/e2e-fixtures",
]);

const PERSONA_DIRS = ["admin", "parent", "teacher", "therapist", "caregiver", "learner"];

const rel = (...parts) => path.join(root, ...parts);
const fromRoot = (abs) => path.relative(root, abs).split(path.sep).join("/");

// ----- single shared filesystem walker (memoized) --------------------------------

const walkCache = new Map();
function walk(dir) {
  if (walkCache.has(dir)) return walkCache.get(dir);
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { walkCache.set(dir, out); return out; }
  for (const e of entries) {
    if (EXCLUDE_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...walk(full));
    } else if (e.isFile()) {
      if (EXCLUDE_NAME_RE.test(e.name)) continue;
      const r = fromRoot(full);
      if (SCRIPTS_DIR_RE.test(r) || NESTED_SCRIPTS_RE.test(r)) continue;
      out.push(full);
    }
  }
  walkCache.set(dir, out);
  return out;
}

const readCache = new Map();
function readText(file) {
  if (readCache.has(file)) return readCache.get(file);
  let t = "";
  try { t = fs.readFileSync(file, "utf8"); } catch { t = ""; }
  readCache.set(file, t);
  return t;
}

const findings = [];
function add(severity, file, line, message, evidence = "") {
  findings.push({ severity, file: fromRoot(file), line, message, evidence: evidence.slice(0, 240) });
}

// ----- 1) nav-config href ↔ Next page.tsx -----------------------------------------

const navFile = rel("apps/web/src/components/shell/nav-config.tsx");
// The four product roles navigate from the shared registry; only the admin
// consoles still declare their hrefs inline. Both are nav for this gate's
// purposes — reading just one of them would report every registry-driven page
// as an orphan.
const navRegistryFile = rel("packages/nav-registry/src/registry.ts");

// nav-config entries look like `{ key: "...", href: "/path", icon: Foo }`;
// registry entries like `route: "/parent/home"`. Capture both with their line
// numbers so a finding can point at the exact entry.
const navEntries = [];
for (const [file, pattern] of [
  [navFile, /href:\s*"([^"]+)"/g],
  [navRegistryFile, /route:\s*"([^"]+)"/g],
]) {
  if (!fs.existsSync(file)) continue;
  readText(file)
    .split("\n")
    .forEach((line, i) => {
      pattern.lastIndex = 0;
      let m;
      while ((m = pattern.exec(line)) !== null) {
        // A registry row for a native-only destination carries route: "".
        if (m[1]) navEntries.push({ href: m[1], line: i + 1, file });
      }
    });
}

function pageForRoute(route) {
  // "/admin" → apps/web/src/app/admin/page.tsx
  // "/admin/district/schools" → apps/web/src/app/admin/district/schools/page.tsx
  const parts = route.split("/").filter(Boolean);
  return rel("apps/web/src/app", ...parts, "page.tsx");
}

// URL route → does a page.tsx exist for it, accounting for Next.js route
// groups ("(app)", "(auth)") which organize files without appearing in URLs.
const urlRouteIndex = (() => {
  const routes = new Set();
  const appRoot = rel("apps/web/src/app");
  const walk = (dir, segs) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (!e.isDirectory()) {
        if (e.name === "page.tsx") routes.add("/" + segs.join("/"));
        // A route.ts handler is a real route target too — W6 §9 alias
        // redirects (e.g. /staff/school → the canonical admin center) are
        // routes a nav href may legitimately point at.
        if (e.name === "route.ts") routes.add("/" + segs.join("/"));
        continue;
      }
      const isGroup = e.name.startsWith("(") && e.name.endsWith(")");
      walk(path.join(dir, e.name), isGroup ? segs : [...segs, e.name]);
    }
  };
  walk(appRoot, []);
  return routes;
})();
const hasPageForRoute = (route) =>
  fs.existsSync(pageForRoute(route)) || urlRouteIndex.has(route === "/" ? "/" : route.replace(/\/$/, ""));

const navRouteSet = new Set();
for (const { href, line, file } of navEntries) {
  navRouteSet.add(href);
  if (NAV_HREF_ALLOWLIST.has(href)) continue;
  // Learner-scoped registry routes carry a [learnerId] segment resolved at
  // render time; the page exists under the dynamic directory of that name.
  if (!hasPageForRoute(href)) {
    const page = pageForRoute(href);
    add("P1", file, line, `nav href "${href}" has no matching page.tsx`, `expected ${fromRoot(page)}`);
  }
}

// ----- 2) orphan persona top-level pages -----------------------------------------

// Walk every source file once to extract URL strings that look like persona
// pages: href="/parent/x", router.push("/admin/y"), redirect("/teacher/z"),
// notFound() catches, etc. The shared role-task destination manifest is also
// a canonical referrer. Anything mentioned counts as "referenced".
const webSrc = rel("apps/web/src");
const mobileSrc = rel("apps/mobile/src");
const roleTasksSrc = rel("packages/role-tasks/src");
const servicesGlob = rel("services");

const allSources = [];
for (const base of [webSrc, mobileSrc, roleTasksSrc]) {
  if (fs.existsSync(base)) {
    allSources.push(...walk(base).filter((f) => /\.(ts|tsx|js|jsx)$/.test(f)));
  }
}

// Build the referenced-route haystack ONCE so per-page checks are O(1).
const refSet = new Set(navRouteSet);
const stringLitRoute = /["'`](\/(?:admin|parent|teacher|therapist|caregiver|learner)(?:\/[A-Za-z0-9_\-[\]:.]+)*)(?=["'`?#])/g;
for (const f of allSources) {
  if (f === navFile || f === navRegistryFile) continue; // nav itself doesn't count as a referrer of its own routes
  const text = readText(f);
  let m;
  while ((m = stringLitRoute.exec(text)) !== null) refSet.add(m[1]);
}

for (const persona of PERSONA_DIRS) {
  const personaDir = rel("apps/web/src/app", persona);
  if (!fs.existsSync(personaDir)) continue;
  for (const entry of fs.readdirSync(personaDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith("[")) continue; // dynamic segments are reached programmatically
    if (entry.name.startsWith("(")) continue; // route groups don't add a URL segment
    const childPage = path.join(personaDir, entry.name, "page.tsx");
    if (!fs.existsSync(childPage)) continue;
    const route = `/${persona}/${entry.name}`;
    if (ORPHAN_PAGE_ALLOWLIST.has(route)) continue;
    if (refSet.has(route)) continue;
    add("P2", childPage, 1, `persona page ${route} is not referenced by any nav, link, push, or redirect`,
      `no NAV[].href, no "${route}" string literal across apps/web/src, apps/mobile/src, or packages/role-tasks/src`);
  }
}

// ----- 3) orphan api/** route handlers --------------------------------------------

const apiRoot = rel("apps/web/src/app/api");
const routeFiles = walk(apiRoot).filter((f) => /\/route\.(ts|tsx)$/.test(f));

// Convert a route.ts path into the canonical "/api/<segments>" URL the rest of
// the codebase calls. Drop the trailing /route.ts/x; convert "[seg]" → "{seg}"
// only when no real call ever uses the bracketed form (we keep the raw [seg]
// for matching since callers fetch with the literal id in place — we strip
// segments greedily and accept either a literal /api/foo or a /api/foo/<seg>
// occurrence as a referrer).
function routePathFor(routeFile) {
  const rel = fromRoot(routeFile).replace(/^apps\/web\/src\/app/, "").replace(/\/route\.(ts|tsx)$/, "");
  return rel || "/";
}

// Build base prefixes for referrer matching: a route /api/foo/[bar]/baz is
// "referenced" if any source contains the substring "/api/foo" — looser, but
// since orphan APIs are P2 (informational) the conservative bias avoids noise.
function basePrefixFor(routePath) {
  // strip everything from the first "[" onwards so dynamic segments don't
  // require a literal-text match. /api/foo/[id] → /api/foo.
  const idx = routePath.indexOf("[");
  return idx === -1 ? routePath : routePath.slice(0, idx).replace(/\/$/, "");
}

// One-time scan of every candidate referrer for the full set of api strings.
const apiHaystack = [];
const SOURCE_GLOBS = [webSrc, mobileSrc, servicesGlob];
for (const base of SOURCE_GLOBS) {
  if (!fs.existsSync(base)) continue;
  for (const f of walk(base)) {
    if (!/\.(ts|tsx|js|jsx|mjs)$/.test(f)) continue;
    // Skip the route file itself and the api index that defines the call.
    apiHaystack.push(f);
  }
}

// Pre-merge into a single string for fast substring search.
let mergedSrc = "";
for (const f of apiHaystack) mergedSrc += " " + readText(f);

for (const routeFile of routeFiles) {
  const route = routePathFor(routeFile);
  const base = basePrefixFor(route);
  if (!base) continue;
  // Skip explicit allowlist (proxies / webhooks / health).
  if ([...ORPHAN_API_ALLOWLIST].some((a) => route === a || route.startsWith(a + "/") || route.startsWith(a))) continue;
  // The route file shouldn't count as a referrer of its own path.
  const ownText = " " + readText(routeFile);
  const hayWithoutOwn = mergedSrc.replace(ownText, "");
  if (hayWithoutOwn.includes(base)) continue;
  add("P2", routeFile, 1, `API route ${route} is defined but no source file references "${base}"`,
    `no caller in apps/web/src, apps/mobile/src, or services/*/src`);
}

// ----- emit findings --------------------------------------------------------------

findings.sort((a, b) => {
  const sev = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (sev[a.severity] !== sev[b.severity]) return sev[a.severity] - sev[b.severity];
  if (a.file !== b.file) return a.file < b.file ? -1 : 1;
  return a.line - b.line;
});

const counts = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) counts[f.severity.toLowerCase()] += 1;

const payload = { script: "check-prod-gaps", ran_at: null, findings, summary: counts };

fs.mkdirSync(path.dirname(FINDINGS_OUT), { recursive: true });
fs.writeFileSync(FINDINGS_OUT, JSON.stringify(payload, null, 2) + "\n");

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
} else {
  if (!QUIET) console.log(`[check-prod-gaps] scanning ${apiHaystack.length} source files, ${routeFiles.length} api routes, ${navEntries.length} nav entries`);
  for (const f of findings) {
    console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
    if (f.evidence) console.log(`    > ${f.evidence}`);
  }
  const blocking = counts.p0 + counts.p1;
  const status = blocking ? "FAIL" : "PASS";
  console.log(`\n${status}: ${counts.total} finding(s) — P0=${counts.p0} P1=${counts.p1} P2=${counts.p2} P3=${counts.p3}. Written ${fromRoot(FINDINGS_OUT)}.`);
}

process.exit(counts.p0 + counts.p1 > 0 ? 1 : 0);
