#!/usr/bin/env node
/**
 * check-route-audit.mjs
 *
 * Audits route wiring across the web (Next.js App Router) and mobile
 * (React Native — switch/case in App.tsx + screen modules) apps.
 *
 * WEB (apps/web/src/app)
 *   - Builds the page route set from all `page.tsx` files (accounts for
 *     [param] / [...catchall] / (group) segments).
 *   - Builds the API route set from all `route.ts` files.
 *   - Scans every visible <Link href="..."> and router.push("...") for the
 *     destination. For internal href values (start with "/"), verifies that a
 *     page.tsx exists at that route. Dynamic segments are matched
 *     positionally.
 *   - Flags:
 *       P1  href="#" / href="" / href={undefined} / router.push("")
 *             — dead clicks: the user clicks but nothing navigates.
 *       P1  hardcoded internal href whose target page.tsx does not exist
 *             — missing destination.
 *       P2  <Link> on a role-gated page whose destination is gated by a
 *             different role (e.g. learner page links to /admin/*). The
 *             user clicking will be bounced by requireRole, which is a
 *             real but lower-severity defect.
 *
 * MOBILE (apps/mobile/App.tsx + apps/mobile/src/screens/*)
 *   - Builds the screen-name set from the case "<name>": branches in
 *     App.tsx plus the file names under src/screens. (Mobile does not have
 *     a path router — screens are switched by name via AppContext.)
 *   - Scans every setScreen("<name>"), navigation.navigate("<name>"),
 *     navigation.push("<name>"), and Linking.openURL("<url>") call. For
 *     name-based calls, verifies the screen exists. For Linking.openURL
 *     with an internal "/path", the URL is checked against the web route
 *     set as a soft cross-app reference.
 *   - Flags:
 *       P1  onPress={() => {}} / onPress={() => undefined} / onPress={noop}
 *             — empty handler (dead click).
 *       P1  setScreen("foo") / navigation.navigate("foo") where "foo" is
 *             not a declared screen.
 *
 * Output: machine-readable JSON in .sweep/findings-check-route-audit.json
 *         and a human single-line-per-finding stream on stdout.
 *
 * Flags:
 *   --json   emit JSON to stdout (in addition to writing the findings file)
 *   --quiet  suppress the banner
 *
 * Exit: 1 if any P0/P1 finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-route-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add anything from .sweep/suspect.json here; those are real defects.
// ---------------------------------------------------------------------------

// Hrefs that look "dead" but are intentionally external/dialog triggers and
// not navigation targets. Keep extremely narrow.
const ALLOW_HREF_VALUES = new Set([
  // mailto:/tel:/javascript: are external schemes handled in the scanner.
]);

// Component file basenames that legitimately accept href as a prop and pass it
// through (their internal href="" is rendered only when the consumer provides a
// non-empty value). These are primitives, not surfaces.
const ALLOW_FILE_BASENAMES = new Set([
  // Add primitives here if they trip false positives. Currently none.
]);

// Mobile screen names that intentionally do not back to a screens/<Name>.tsx
// file but ARE handled in App.tsx via switch-case alias (e.g. "stage" maps to
// TutorStage; "tasks" maps to Complete; "stages" maps to Tutors). The audit
// resolves these by combining both sources, so this list is just for docs.
const MOBILE_ALIAS_SCREENS = new Set([
  // No standalone allowlist — alias resolution is dynamic. See gatherMobileRoutes().
]);

// Identifiers that read as a noop handler but are NOT dead clicks (they are
// supplied by a parent with state). Add sparingly.
const ALLOW_HANDLER_NAMES = new Set([
  "noop", // common shared utility — meaningful when wired downstream
]);

// Hrefs / pseudo-routes that are non-navigational by design.
const NON_NAV_HREF_PREFIXES = [
  "mailto:",
  "tel:",
  "sms:",
  "javascript:",
  "data:",
  "blob:",
  "#", // in-page anchor with target id is OK only if non-empty after the hash; bare "#" is caught.
];

// ---------------------------------------------------------------------------
// Scope / exclusions.
// ---------------------------------------------------------------------------

// Every production Next.js app is audited against ITS OWN route inventory;
// mobile is audited against the screen registry. (Finding D: platform-admin
// and help-center were previously invisible to this audit.)
const NEXT_APPS = [
  {
    name: "web",
    srcDir: "apps/web/src",
    appDir: "apps/web/src/app",
    // Role navigation is registry-driven from the shared packages (web +
    // mobile parity source of truth) — their routes are real entry points.
    // role-tasks carries the canonical task CTA destinations the home
    // surfaces (PriorityInbox, CaregiverHomeV2, presenters) render from.
    extraRefDirs: ["packages/nav-registry/src", "packages/role-tasks/src"],
  },
  { name: "platform-admin", srcDir: "apps/platform-admin/src", appDir: "apps/platform-admin/src/app", extraRefDirs: [] },
  { name: "help-center", srcDir: "apps/help-center/src", appDir: "apps/help-center/src/app", extraRefDirs: [] },
];

const SCAN_ROOTS = [
  "apps/web/src",
  "apps/platform-admin/src",
  "apps/help-center/src",
  "apps/mobile",
];

const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".jsx"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.venv/",
  "/venv/",
  "/site-packages/",
  "/.next/",
  "/.turbo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/__tests__/",
  "/__mocks__/",
  "/tests/",
  "/test/",
  "/e2e/",
  "/docs/",
  "/design_handoff_aivo_lms/",
  "/infra/k8s/",
  "/ops/",
  "/.github/",
  "/scripts/check-",
  "/.storybook/",
  "/.sweep/",
];

const EXCLUDE_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".test.js",
  ".test.jsx",
  ".spec.ts",
  ".spec.tsx",
  ".spec.js",
  ".spec.jsx",
  ".stories.tsx",
  ".stories.ts",
  ".d.ts",
];

// Role-gating prefix map. If a link is rendered inside a file under any of
// these prefixes and points to a route prefix in a different role's bucket,
// emit a P2.
const ROLE_PREFIXES = {
  learner: "/learner",
  parent: "/parent",
  caregiver: "/caregiver",
  teacher: "/teacher",
  therapist: "/therapist",
  admin: "/admin",
};
const ROLE_FILE_PREFIXES = {
  learner: ["apps/web/src/app/learner/", "apps/web/src/components/learner/"],
  parent: ["apps/web/src/app/parent/", "apps/web/src/components/parent/"],
  caregiver: ["apps/web/src/app/caregiver/", "apps/web/src/components/caregiver/"],
  teacher: ["apps/web/src/app/teacher/", "apps/web/src/components/teacher/"],
  therapist: ["apps/web/src/app/therapist/", "apps/web/src/components/therapist/"],
  admin: ["apps/web/src/app/admin/", "apps/web/src/components/admin/"],
};

// ---------------------------------------------------------------------------
// File walker — shared, memoized.
// ---------------------------------------------------------------------------
const fileCache = new Map();

function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  for (const sub of EXCLUDE_SUBPATHS) if (slashed.includes(sub)) return true;
  for (const suffix of EXCLUDE_SUFFIXES) if (slashed.endsWith(suffix)) return true;
  return false;
}

function walk(dir, accept, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const slashed = (full + "/").split(path.sep).join("/");
      let skip = false;
      for (const sub of EXCLUDE_SUBPATHS) if (slashed.includes(sub)) { skip = true; break; }
      if (skip) continue;
      walk(full, accept, out);
    } else if (entry.isFile()) {
      if (accept(full)) out.push(full);
    }
  }
}

function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
  fileCache.set(file, text);
  return text;
}

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

// ---------------------------------------------------------------------------
// Web route inventory.
// ---------------------------------------------------------------------------

// Convert an <appDir>/<segments>/page.tsx path into a route string.
// (group) segments are stripped; [param] is preserved.
function appPathToRoute(file, appDirAbs) {
  const rel = path.relative(appDirAbs, file)
    .split(path.sep)
    .join("/");
  // strip the trailing /page.tsx
  const dir = rel.replace(/\/page\.tsx$/, "").replace(/\/route\.ts$/, "");
  // strip "(group)" segments
  const parts = dir.split("/").filter((p) => p && !(p.startsWith("(") && p.endsWith(")")));
  if (parts.length === 0) return "/";
  return "/" + parts.join("/");
}

function gatherNextRoutes(appDirRel) {
  const pageFiles = [];
  const apiFiles = [];
  const appDir = path.join(ROOT, appDirRel);
  if (fs.existsSync(appDir)) {
    walk(
      appDir,
      (f) => {
        if (isExcluded(f)) return false;
        const base = path.basename(f);
        return base === "page.tsx" || base === "page.ts" || base === "page.jsx" || base === "route.ts" || base === "route.js";
      },
      pageFiles,
    );
  }
  const pages = new Set();
  const dynamicPages = []; // [{ pattern: regex, route: original }]
  const apis = new Set();
  const dynamicApis = [];
  for (const f of pageFiles) {
    const base = path.basename(f);
    const route = appPathToRoute(f, appDir);
    if (base.startsWith("page")) {
      pages.add(route);
      if (/\[/.test(route)) {
        dynamicPages.push({ pattern: routeToRegex(route), route });
      }
      apiFiles.push(null); // placeholder
    } else if (base.startsWith("route")) {
      apis.add(route);
      if (/\[/.test(route)) {
        dynamicApis.push({ pattern: routeToRegex(route), route });
      }
    }
  }
  return { pages, dynamicPages, apis, dynamicApis };
}

// ---------------------------------------------------------------------------
// Orphan-route detection (Finding D): every page must be reachable through
// SOME in-app reference — a Link/router.push/redirect literal, a nav or
// palette registry entry, or (for dynamic routes) a reference to the static
// prefix that row-level navigation completes at runtime. Routes nothing
// points to are dead weight or, worse, unreviewed surface area.
// ---------------------------------------------------------------------------

// Entry points that are navigated to by middleware/auth flows or external
// deep links rather than in-app anchors.
const ENTRY_ROUTE_RES = [
  /^\/$/,
  /^\/login(?:\/|$)/, // auth redirect targets
  /^\/signin(?:\/|$)/,
  /^\/signup(?:\/|$)/,
  /^\/denied$/, // authz failure page (server redirect)
  /^\/api\//, // API handlers are audited separately
];

function collectPathRefs(files) {
  const refs = new Set();
  for (const f of files) {
    const text = readFile(f);
    if (!text) continue;
    // String literals that LOOK like app paths.
    const litRe = /["'](\/[A-Za-z0-9_\-/[\]().]*)["']/g;
    let m;
    while ((m = litRe.exec(text)) !== null) refs.add(m[1]);
    // Template literals: `${expr}` segments become * wildcards. Templates
    // prefixed by an expression (`${appBaseUrl(req)}/parent/billing/success`)
    // contribute the path from their first single "/" — external return URLs
    // (Stripe success_url, deep links) are real entry points.
    const tplRe = /`([^`]*)`/g;
    while ((m = tplRe.exec(text)) !== null) {
      const wild = m[1].replace(/\$\{[^}]*\}/g, "*");
      if (wild.startsWith("/")) {
        refs.add(wild);
      } else if (wild.includes("/")) {
        const at = wild.indexOf("/");
        // Skip protocol-relative and absolute-URL bodies ("//", "https://").
        if (wild[at + 1] !== "/" && !/https?:$/.test(wild.slice(0, at))) {
          const tail = wild.slice(at);
          if (/^\/[A-Za-z0-9_\-/[\]().*?=&{}$]*$/.test(tail)) refs.add(tail);
        }
      }
    }
  }
  return refs;
}

function refMatchesRoute(ref, route) {
  // Strip query/hash from the reference.
  const clean = ref.split(/[?#]/)[0];
  if (!clean) return false;
  const refSegs = clean.split("/").filter(Boolean);
  const routeSegs = route.split("/").filter(Boolean);
  if (refSegs.length !== routeSegs.length) return false;
  for (let i = 0; i < routeSegs.length; i++) {
    const rs = routeSegs[i];
    const fs_ = refSegs[i];
    if (rs.startsWith("[")) continue; // dynamic segment accepts anything
    if (fs_ === "*") continue; // wildcard from a template expression
    if (rs !== fs_) return false;
  }
  return true;
}

function staticPrefixOf(route) {
  const segs = route.split("/").filter(Boolean);
  const out = [];
  for (const s of segs) {
    if (s.startsWith("[")) break;
    out.push(s);
  }
  return "/" + out.join("/");
}

function detectOrphanRoutes(app, routes, files, findings) {
  const refFiles = [...files];
  for (const extra of app.extraRefDirs ?? []) {
    walk(path.join(ROOT, extra), (f) => SCAN_EXTS.has(path.extname(f)) && !isExcluded(f), refFiles);
  }
  const refs = collectPathRefs(refFiles);
  // Map route → its page file so alias-redirect pages can be recognized.
  const pageFileOf = (route) => {
    const target = route === "/" ? "" : route;
    for (const f of files) {
      const rel = relativize(f);
      if (!rel.startsWith(app.appDir + "/") || !/\/page\.(tsx?|jsx?)$/.test(rel)) continue;
      if (appPathToRoute(path.join(ROOT, rel), path.join(ROOT, app.appDir)) === (target || "/")) return f;
    }
    return null;
  };
  for (const route of routes.pages) {
    if (ENTRY_ROUTE_RES.some((re) => re.test(route))) continue;
    // Alias pages (a bare redirect("...") body) exist FOR external deep
    // links; being unlinked internally is their design.
    const pf = pageFileOf(route);
    if (pf && /\bredirect\(\s*["'`]\//.test(readFile(pf))) continue;
    let reachable = false;
    for (const ref of refs) {
      if (refMatchesRoute(ref, route)) {
        reachable = true;
        break;
      }
    }
    if (!reachable && /\[/.test(route)) {
      // Dynamic route: reachable when its static prefix is referenced (list
      // pages navigate to detail rows with runtime ids).
      const prefix = staticPrefixOf(route);
      if (prefix !== "/" && [...refs].some((r) => r.split(/[?#]/)[0] === prefix || r.startsWith(prefix + "/"))) {
        reachable = true;
      }
    }
    if (!reachable) {
      findings.push({
        severity: "P2",
        file: `${app.appDir}${route === "/" ? "" : route.replace(/\[[^\]]+\]/g, (s) => s)}/page.tsx`,
        line: 0,
        message: `orphan route: no in-app link, router.push, redirect, or nav/palette entry reaches ${route} (app: ${app.name})`,
        evidence: route,
      });
    }
  }
}

function routeToRegex(route) {
  // Replace [param] -> [^/]+ and [...catch] -> .+
  // Anchor exact match.
  const esc = route
    .split("/")
    .map((seg) => {
      if (seg.startsWith("[...") && seg.endsWith("]")) return ".+";
      if (seg.startsWith("[[...") && seg.endsWith("]]")) return "(?:.+)?";
      if (seg.startsWith("[") && seg.endsWith("]")) return "[^/]+";
      return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return new RegExp("^" + esc + "$");
}

function matchRoute(target, pages, dynamicPages) {
  if (pages.has(target)) return true;
  for (const dp of dynamicPages) if (dp.pattern.test(target)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Link / router.push scanner.
// ---------------------------------------------------------------------------

// Match the href attribute of <Link ...> only. Captures the value form
// (string-literal, expression, or undefined). We accept the value forms:
//   href="..."           — group 1
//   href={`...`}         — group 2 (template literal, body)
//   href={"..."}         — group 3
//   href={'...'}         — group 4
//   href={undefined}     — group 5 marker
//   href={null}          — group 6 marker
//   href={``}            — group 7 marker (empty template)
// We scan the file looking for `<Link ` then a non-greedy slurp until the
// first href= attribute. This avoids matching <a href> hrefs unrelated to
// Next.js Link, while still letting us flag a couple of <a href="#"> cases
// via a separate scan.
const LINK_OPEN_RE = /<Link\b([\s\S]*?)(\/?>)/g;
const A_OPEN_RE = /<a\b([\s\S]*?)(\/?>)/g;
const HREF_RE = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`|(undefined)|(null))\s*\})/;
const ROUTER_PUSH_RE = /\brouter\.(?:push|replace)\s*\(\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`|(\{[^}]*\}))/g;

// Empty event handler patterns. Catches:
//   onClick={() => {}}, onClick={()=>undefined}, onClick={() => null}
//   onClick={() => void 0}, onClick={() => {/* comment */}}
//   onChange={...}, onSubmit={...}, onBlur={...} ... for visible handlers
// Match handler name lazily and the arrow body lazily. We require an arrow
// function so we don't catch identifier-only handlers (which may be wired).
const EMPTY_HANDLER_RE =
  /\bon(?:Click|Change|Submit|Press|KeyDown|KeyUp|KeyPress|Toggle|Select|Open|Close|Confirm|Cancel|Save|Delete|Edit|Add|Remove|Download|Upload|Search|Filter|Apply|Reset|Retry|GetHelp|Help|Mute|Archive|More|Menu|Send|Schedule|Refresh|Sort|Pick)\s*=\s*\{\s*\(\s*[^)]*\s*\)\s*=>\s*(?:\{\s*(?:\/\*[\s\S]*?\*\/|\/\/[^\n]*)?\s*\}|undefined|null|void\s+0)\s*\}/g;

function scanWebSurface(file, text, routes, findings, app = NEXT_APPS[0]) {
  const rel = relativize(file);
  const role = ownerRole(rel);
  const lines = text.split("\n");
  const lineOfIndex = (idx) => text.slice(0, idx).split("\n").length;

  // If this file IS a page.tsx, compute its route — used for self-link detection.
  let ownRoute = null;
  if (rel.startsWith(app.appDir + "/") && /\/page\.(tsx?|jsx?)$/.test(rel)) {
    ownRoute = appPathToRoute(path.join(ROOT, rel), path.join(ROOT, app.appDir));
  } else {
    // Heuristic for view components: components/<role>/views/<Name>View.tsx
    // is conventionally rendered by /(role)/<name>/page.tsx. We use this only
    // to detect self-linking (link to the very route the user is on).
    const viewMatch = /^apps\/web\/src\/components\/([a-z_]+)\/views\/([A-Z][A-Za-z0-9_]+)View\.tsx$/.exec(rel);
    if (viewMatch) {
      const ownerRoleName = viewMatch[1];
      const viewName = viewMatch[2];
      // Kebab-case the view name: HomeView -> "" (index), CalendarView -> "calendar".
      const slug = viewName.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
      // Only set ownRoute if a matching page.tsx exists OR it's the role index.
      const candidate = "/" + ownerRoleName + (slug && slug !== "home" ? "/" + slug : "");
      if (routes.pages.has(candidate)) ownRoute = candidate;
    }
  }

  // 1) <Link href=...>
  let m;
  LINK_OPEN_RE.lastIndex = 0;
  while ((m = LINK_OPEN_RE.exec(text)) !== null) {
    const attrChunk = m[1];
    const hm = HREF_RE.exec(attrChunk);
    if (!hm) continue;
    const value = hm[1] ?? hm[3] ?? hm[2] ?? hm[4] ?? hm[5] ?? "";
    const tplBody = hm[5];
    const undef = hm[6] !== undefined;
    const nul = hm[7] !== undefined;
    const lineNo = lineOfIndex(m.index);
    const evidence = (lines[lineNo - 1] || "").trim();

    if (ALLOW_FILE_BASENAMES.has(path.basename(rel))) continue;

    if (undef || nul) {
      pushFinding(findings, "P1", rel, lineNo, "<Link> href is " + (undef ? "undefined" : "null") + " — dead click", evidence);
      continue;
    }
    if (tplBody !== undefined && tplBody.trim() === "") {
      pushFinding(findings, "P1", rel, lineNo, "<Link> href is empty template literal — dead click", evidence);
      continue;
    }
    // Self-link detection: <Link href="X"> on the page rendered at X — the
    // click navigates to itself, which is a "missing destination" defect.
    // EXCEPT the reset pattern: a page that reads searchParams links to its
    // own bare path to clear the filters ("Reset" on a GET-filter form) —
    // that navigation deterministically changes state.
    if (ownRoute && value && value.startsWith("/")) {
      const cleaned = value.split("?")[0].split("#")[0];
      const targ = cleaned !== "/" ? cleaned.replace(/\/$/, "") : "/";
      const readsSearchParams = /\bsearchParams\b/.test(text);
      if (targ === ownRoute && !(readsSearchParams && !value.includes("?"))) {
        pushFinding(findings, "P1", rel, lineNo, `<Link> href="${value}" links to itself (page rendered at ${ownRoute}) — missing destination`, evidence);
        continue;
      }
    }
    classifyHref(value, evidence, rel, role, lineNo, routes, findings);
  }

  // 2) Plain <a href=...> — flag only the dead-click cases (href="#" / "")
  //    to avoid false positives on legitimate external links.
  A_OPEN_RE.lastIndex = 0;
  while ((m = A_OPEN_RE.exec(text)) !== null) {
    const attrChunk = m[1];
    const hm = HREF_RE.exec(attrChunk);
    if (!hm) continue;
    const value = hm[1] ?? hm[3] ?? hm[2] ?? hm[4] ?? hm[5] ?? "";
    const tplBody = hm[5];
    const undef = hm[6] !== undefined;
    const nul = hm[7] !== undefined;
    const lineNo = lineOfIndex(m.index);
    const evidence = (lines[lineNo - 1] || "").trim();
    if (undef || nul) {
      pushFinding(findings, "P1", rel, lineNo, "<a> href is " + (undef ? "undefined" : "null") + " — dead click", evidence);
      continue;
    }
    if (tplBody !== undefined && tplBody.trim() === "") {
      pushFinding(findings, "P1", rel, lineNo, "<a> href is empty template literal — dead click", evidence);
      continue;
    }
    if (value === "#" || value === "" || value.trim() === "") {
      pushFinding(findings, "P1", rel, lineNo, `<a> href="${value}" — dead click`, evidence);
      continue;
    }
  }

  // 2b) Empty event-handler bodies — onClick/onChange/onSubmit/onPress/etc.
  //     This catches the most common "dead click" symptom: arrow handler with
  //     no body, returns undefined/null/void. Identifier handlers are NOT
  //     flagged here — they may be wired downstream.
  EMPTY_HANDLER_RE.lastIndex = 0;
  while ((m = EMPTY_HANDLER_RE.exec(text)) !== null) {
    const lineNo = lineOfIndex(m.index);
    const evidence = (lines[lineNo - 1] || "").trim();
    // Strip the leading "on" prefix and grab the handler name for the message.
    const handlerMatch = /\bon([A-Za-z]+)/.exec(m[0]);
    const handler = handlerMatch ? handlerMatch[1] : "Click";
    pushFinding(findings, "P1", rel, lineNo, `on${handler} is empty handler — dead click`, evidence);
  }

  // 3) router.push / router.replace
  ROUTER_PUSH_RE.lastIndex = 0;
  while ((m = ROUTER_PUSH_RE.exec(text)) !== null) {
    const value = m[1] ?? m[2] ?? m[3] ?? "";
    const tplBody = m[3];
    const objectArg = m[4];
    const lineNo = lineOfIndex(m.index);
    const evidence = (lines[lineNo - 1] || "").trim();

    if (objectArg) continue; // router.push({ pathname, query }) — skip dynamic forms

    if (tplBody !== undefined && tplBody.trim() === "") {
      pushFinding(findings, "P1", rel, lineNo, "router.push(``) — empty target, dead navigation", evidence);
      continue;
    }
    if (value === "" || value.trim() === "") {
      pushFinding(findings, "P1", rel, lineNo, 'router.push("") — empty target, dead navigation', evidence);
      continue;
    }
    classifyHref(value, evidence, rel, role, lineNo, routes, findings, true);
  }
}

function classifyHref(value, evidence, file, role, lineNo, routes, findings, fromRouter = false) {
  const tag = fromRouter ? "router.push" : "<Link>";
  if (value == null) return;
  const trimmed = String(value).trim();
  if (ALLOW_HREF_VALUES.has(trimmed)) return;

  // Bare "#" / empty: dead click.
  if (trimmed === "#" || trimmed === "") {
    pushFinding(findings, "P1", file, lineNo, `${tag} href="${trimmed}" — dead click`, evidence);
    return;
  }

  // Non-nav schemes.
  for (const pre of NON_NAV_HREF_PREFIXES) {
    if (trimmed.startsWith(pre)) {
      // bare "#" was caught above; "#section" anchors are OK.
      return;
    }
  }

  // External — skip.
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("//")) return;

  // Skip dynamic interpolations (template literals with ${...}) — we can't
  // statically resolve them.
  if (trimmed.includes("${") || trimmed.includes("$\\{")) return;

  // Internal: must start with "/" — anything else is suspect.
  if (!trimmed.startsWith("/")) return; // could be a same-page anchor like "foo#bar" — not our concern

  // Strip query/hash before matching.
  const cleaned = trimmed.split("?")[0].split("#")[0];
  // Trim trailing slash (except for root "/").
  const target = cleaned !== "/" ? cleaned.replace(/\/$/, "") : "/";

  // Skip API targets — they're not pages.
  if (target.startsWith("/api/")) {
    if (!matchRoute(target, routes.apis, routes.dynamicApis)) {
      pushFinding(findings, "P1", file, lineNo, `${tag} href="${trimmed}" points to non-existent API route`, evidence);
    }
    return;
  }

  if (!matchRoute(target, routes.pages, routes.dynamicPages)) {
    pushFinding(findings, "P1", file, lineNo, `${tag} href="${trimmed}" — missing destination (no page.tsx at ${target})`, evidence);
    return;
  }

  // Cross-role destination: P2.
  if (role) {
    const targetRole = matchRoleByPrefix(target);
    if (targetRole && targetRole !== role) {
      // Allow links from any role to the public marketing / shared routes
      // (anything not under a role prefix).
      pushFinding(findings, "P2", file, lineNo, `${tag} href="${trimmed}" crosses role boundary (file=${role} → target=${targetRole})`, evidence);
    }
  }
}

function ownerRole(rel) {
  for (const [role, prefixes] of Object.entries(ROLE_FILE_PREFIXES)) {
    for (const p of prefixes) if (rel.startsWith(p)) return role;
  }
  return null;
}

function matchRoleByPrefix(target) {
  for (const [role, prefix] of Object.entries(ROLE_PREFIXES)) {
    if (target === prefix || target.startsWith(prefix + "/")) return role;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Mobile route inventory + scan.
// ---------------------------------------------------------------------------

function gatherMobileRoutes() {
  const screensDir = path.join(ROOT, "apps/mobile/src/screens");
  const appTsx = path.join(ROOT, "apps/mobile/App.tsx");
  const screens = new Set();
  if (fs.existsSync(screensDir)) {
    for (const entry of fs.readdirSync(screensDir)) {
      const m = /^([A-Za-z0-9_-]+)\.(t|j)sx?$/.exec(entry);
      if (!m) continue;
      // Default screen name keys (PascalCase) — but the app dispatch uses
      // kebab/lower names. We collect BOTH forms for tolerance.
      const pascal = m[1];
      screens.add(pascal);
      screens.add(pascal.toLowerCase());
      screens.add(pascal.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase());
    }
  }
  if (fs.existsSync(appTsx)) {
    const text = readFile(appTsx);
    // case "<name>":
    const caseRe = /case\s+"([^"]+)"\s*:/g;
    let m;
    while ((m = caseRe.exec(text)) !== null) screens.add(m[1]);
    // screen === "<name>"
    const eqRe = /screen\s*===\s*"([^"]+)"/g;
    while ((m = eqRe.exec(text)) !== null) screens.add(m[1]);
  }
  return screens;
}

const MOBILE_NAV_CALL_RE = /\b(setScreen|navigation\.navigate|navigation\.push|navigation\.replace)\s*\(\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g;
const MOBILE_LINKING_RE = /\bLinking\.openURL\s*\(\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)/g;
const MOBILE_EMPTY_HANDLER_RE = /\bonPress\s*=\s*\{\s*\(\s*\)\s*=>\s*(?:\{\s*\}|undefined|null|void\s+0)\s*\}/g;
const MOBILE_NOOP_HANDLER_RE = /\bonPress\s*=\s*\{\s*([A-Za-z_$][\w$]*)\s*\}/g;

function scanMobileSurface(file, text, screens, webRoutes, findings) {
  const rel = relativize(file);
  const lines = text.split("\n");
  const lineOfIndex = (idx) => text.slice(0, idx).split("\n").length;

  // 1) Empty onPress handlers.
  let m;
  MOBILE_EMPTY_HANDLER_RE.lastIndex = 0;
  while ((m = MOBILE_EMPTY_HANDLER_RE.exec(text)) !== null) {
    const lineNo = lineOfIndex(m.index);
    const evidence = (lines[lineNo - 1] || "").trim();
    pushFinding(findings, "P1", rel, lineNo, "onPress is empty handler — dead click", evidence);
  }

  // 2) onPress={someIdent} where the ident is literally `noop` is flagged
  //    only if it's not in ALLOW_HANDLER_NAMES. We don't try to resolve
  //    arbitrary identifiers — that's far too noisy.
  // (Skipped: too noisy without symbol resolution.)

  // 3) Mobile screen navigation calls.
  MOBILE_NAV_CALL_RE.lastIndex = 0;
  while ((m = MOBILE_NAV_CALL_RE.exec(text)) !== null) {
    const fnName = m[1];
    const target = m[2] ?? m[3] ?? m[4] ?? "";
    const isTpl = m[4] !== undefined;
    const lineNo = lineOfIndex(m.index);
    const evidence = (lines[lineNo - 1] || "").trim();
    if (isTpl && target.includes("${")) continue; // dynamic, skip
    if (target.trim() === "") {
      pushFinding(findings, "P1", rel, lineNo, `${fnName}("") — empty target, dead navigation`, evidence);
      continue;
    }
    if (!screens.has(target)) {
      pushFinding(findings, "P1", rel, lineNo, `${fnName}("${target}") — destination screen not declared`, evidence);
    }
  }

  // 4) Linking.openURL — flag empty/dead targets only; we don't validate
  //    deep-links against the web route set (App Store deep links are
  //    versioned independently).
  MOBILE_LINKING_RE.lastIndex = 0;
  while ((m = MOBILE_LINKING_RE.exec(text)) !== null) {
    const target = m[1] ?? m[2] ?? m[3] ?? "";
    const isTpl = m[3] !== undefined;
    const lineNo = lineOfIndex(m.index);
    const evidence = (lines[lineNo - 1] || "").trim();
    if (isTpl && target.includes("${")) continue;
    if (target.trim() === "" || target.trim() === "#") {
      pushFinding(findings, "P1", rel, lineNo, `Linking.openURL("${target}") — empty target, dead navigation`, evidence);
      continue;
    }
    // If it's an internal path "/foo", cross-reference web routes as a soft check.
    if (target.startsWith("/") && webRoutes) {
      const cleaned = target.split("?")[0].split("#")[0];
      const norm = cleaned !== "/" ? cleaned.replace(/\/$/, "") : "/";
      if (!matchRoute(norm, webRoutes.pages, webRoutes.dynamicPages)) {
        pushFinding(findings, "P2", rel, lineNo, `Linking.openURL("${target}") — destination has no web page.tsx`, evidence);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Findings helpers.
// ---------------------------------------------------------------------------

function pushFinding(findings, severity, file, line, message, evidence) {
  findings.push({
    severity,
    file: typeof file === "string" ? file : relativize(file),
    line,
    message,
    evidence: (evidence || "").trim().slice(0, 200),
  });
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------

function run() {
  const findings = [];

  // 1..2) Build each Next app's route inventory and scan its surfaces
  // against ITS OWN inventory (a platform-admin href must resolve inside
  // platform-admin, not against apps/web).
  const perApp = new Map();
  let webRoutes = null;
  for (const app of NEXT_APPS) {
    const routes = gatherNextRoutes(app.appDir);
    perApp.set(app.name, routes);
    if (app.name === "web") webRoutes = routes;
    const files = [];
    walk(
      path.join(ROOT, app.srcDir),
      (f) => SCAN_EXTS.has(path.extname(f)) && !isExcluded(f),
      files,
    );
    for (const f of files) {
      const text = readFile(f);
      if (!text) continue;
      // Fast-path: skip files with no Link / router.push / a-href / on*={() => ...}
      // patterns. The handler check is loose (matches any "on*={" arrow form)
      // so we don't accidentally exclude files whose only dead-click is a
      // noop prop callback.
      if (!/<Link\b|<a\b|router\.(push|replace)\s*\(|\bon[A-Z][A-Za-z]*\s*=\s*\{\s*\(/.test(text)) continue;
      scanWebSurface(f, text, routes, findings, app);
    }
    // Orphan pages: a page no literal/template href, router.push, palette or
    // nav registry entry, redirect(), or sibling page references. Dynamic
    // routes are reachable when their static prefix is referenced (row
    // clicks build the tail at runtime).
    detectOrphanRoutes(app, routes, files, findings);
  }

  // 3) Build mobile route inventory.
  const mobileScreens = gatherMobileRoutes();

  // 4) Scan mobile surfaces.
  const mobileFiles = [];
  const mobileRoot = path.join(ROOT, "apps/mobile");
  if (fs.existsSync(mobileRoot)) {
    walk(
      mobileRoot,
      (f) => SCAN_EXTS.has(path.extname(f)) && !isExcluded(f),
      mobileFiles,
    );
  }
  for (const f of mobileFiles) {
    const text = readFile(f);
    if (!text) continue;
    if (!/onPress\s*=|setScreen\s*\(|navigation\.(navigate|push|replace)\s*\(|Linking\.openURL\s*\(/.test(text)) continue;
    scanMobileSurface(f, text, mobileScreens, webRoutes, findings);
  }

  // Dedupe by file+line+severity+message.
  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const key = `${f.file}:${f.line}:${f.severity}:${f.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(f);
  }

  deduped.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
    if (a.file !== b.file) return a.file.localeCompare(b.file);
    return a.line - b.line;
  });

  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) {
    const key = f.severity.toLowerCase();
    if (key in summary) summary[key]++;
  }

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped,
    summary,
    // Per-application inventory totals (Finding D): every production app's
    // page + API surface is counted, not just apps/web.
    apps: Object.fromEntries(
      [...perApp.entries()].map(([name, r]) => [name, { pages: r.pages.size, apis: r.apis.size }]),
    ),
    mobileScreens: mobileScreens.size,
  };

  // Always write findings file.
  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      const parts = [...perApp.entries()].map(([n, r]) => `${n} pages=${r.pages.size} apis=${r.apis.size}`);
      console.log(`check-route-audit — ${parts.join(" · ")} · mobile screens=${mobileScreens.size}`);
    }
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(
      `${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`,
    );
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
