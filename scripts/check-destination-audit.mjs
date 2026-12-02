#!/usr/bin/env node
/**
 * Destination audit — every navigable destination the two ADMIN apps can
 * offer must resolve to a real route or an explicitly approved external
 * target (enterprise release certification, Prompt 6 item 1/2).
 *
 * `check-route-audit.mjs` scans rendered links (<Link>, router.push) and
 * `destination-parity.test.ts` covers the web admin NAV registry + palette —
 * but four destination classes stayed uncovered: the platform-admin
 * registries (nav / palette actions / create intents / operator menu item),
 * the web admin-dashboard builders' ~66 literal hrefs, redirect
 * destinations, and the external-URL policy. This gate closes them, one
 * source class at a time:
 *
 *   1. Navigation registries      web nav-config.tsx (NAV.admin,
 *                                 ADMIN_GROUP_DEFS, ADMIN_PHONE_TABS) and
 *                                 platform PLATFORM_NAV + OPERATOR_MENU_ITEM
 *   2. Command-palette actions    web AdminJumpPalette.tsx literals and
 *                                 platform PALETTE_ACTIONS
 *   3. Entity-result href builders  the palette's /admin/... template hrefs
 *                                 and the admin-dashboard builders
 *                                 (quickActions / drill / console / rows)
 *   4. Breadcrumb registries      web admin has none; platform breadcrumbs
 *                                 derive from PLATFORM_NAV + OPERATOR_MENU_ITEM
 *                                 (both audited here) — nothing else to audit
 *   5. Create-intent registries   platform CREATE_INTENTS (web has none)
 *   6. Redirect destinations      apps/web next.config redirects() and
 *                                 redirect("…") literals in both app trees
 *   7. Feature-flagged routes     neither admin app flag-gates a route
 *                                 (gating is role-based); destinations are
 *                                 audited from REGISTRY SOURCE, so a flag
 *                                 state can never hide a dead destination
 *
 * External policy: an external destination is allowed only when its host is
 * in APPROVED_EXTERNAL_HOSTS. Anything else is a P0.
 *
 * Harvest-rot guard: each harvester must find at least its historical floor
 * of destinations — a refactor that silently breaks a regex turns the audit
 * vacuous, and a vacuous audit is itself a P0 (nothing here may silently
 * skip).
 *
 * Wired as `pnpm destinations:audit` and into the release gate
 * (scripts/run-all-audits.mjs). Exit 1 on any finding; findings written to
 * .sweep/findings-destination-audit.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedFile } from "./ci/listed-files.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SWEEP_DIR = path.join(ROOT, ".sweep");

const APPROVED_EXTERNAL_HOSTS = new Set([
  // The help center is the one sanctioned external destination reachable
  // from admin chrome (MoreMenu) and the /help/* redirects.
  "help.aivolearning.com",
]);

/** @type {{severity:string, rule:string, detail:string, file?:string}[]} */
const findings = [];
function add(severity, rule, detail, file) {
  findings.push({ severity, rule, detail, ...(file ? { file } : {}) });
}

const read = (rel) => {
  try {
    return fs.readFileSync(path.join(ROOT, rel), "utf8");
  } catch {
    add("P0", "source-missing", `destination source file is missing: ${rel}`, rel);
    return "";
  }
};

// ---------------------------------------------------------------------------
// Route enumeration (same conversion rules as check-route-audit.mjs).
// ---------------------------------------------------------------------------
function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      walk(full, out);
    } else if (/^page\.(tsx|ts|jsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
}

function appPathToRoute(file, appDirAbs) {
  const rel = path.relative(appDirAbs, file).split(path.sep).join("/");
  const dir = rel.replace(/\/page\.(tsx|ts|jsx)$/, "");
  const parts = dir.split("/").filter((p) => p && !(p.startsWith("(") && p.endsWith(")")));
  if (parts.length === 0 || dir === rel) return "/";
  return "/" + parts.join("/");
}

function routeToRegex(route) {
  const esc = route
    .split("/")
    .map((seg) => {
      if (seg.startsWith("[[...") && seg.endsWith("]]")) return "(?:.+)?";
      if (seg.startsWith("[...") && seg.endsWith("]")) return ".+";
      if (seg.startsWith("[") && seg.endsWith("]")) return "[^/]+";
      return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    })
    .join("/");
  return new RegExp("^" + esc + "$");
}

function gatherRoutes(appDirRel) {
  const appDir = path.join(ROOT, appDirRel);
  const files = [];
  walk(appDir, files);
  const pages = new Set();
  const dynamicPages = [];
  for (const f of files) {
    const route = appPathToRoute(f, appDir);
    pages.add(route);
    if (route.includes("[")) dynamicPages.push({ pattern: routeToRegex(route), route });
  }
  return { pages, dynamicPages, count: files.length };
}

/** A destination resolves when its path (query/hash stripped, dynamic
 *  placeholders normalized) matches a static page or a dynamic pattern. */
function resolves(rawHref, routes) {
  let href = rawHref.split(/[?#]/)[0];
  if (href.length > 1 && href.endsWith("/")) href = href.slice(0, -1);
  if (href === "") href = "/";
  // Template placeholders (`${…}` already normalized by harvesters) and
  // next.config `:param` / `:param*` segments count as dynamic segments.
  const normalized = href
    .split("/")
    .map((seg) => (seg === "__dynamic__" || /^:/.test(seg) ? "[dyn]" : seg))
    .join("/");
  if (!normalized.includes("[dyn]")) {
    if (routes.pages.has(normalized)) return true;
    for (const dp of routes.dynamicPages) if (dp.pattern.test(normalized)) return true;
    return false;
  }
  const probe = normalized.replaceAll("[dyn]", "__seg__");
  if (routes.pages.has(probe)) return false; // literal __seg__ page would be absurd
  for (const dp of routes.dynamicPages) if (dp.pattern.test(probe)) return true;
  // A dynamic TAIL (:path*) may also legitimately fan out over many static
  // pages — accept when the static prefix itself is a page or a directory
  // of pages.
  const prefix = normalized.split("/[dyn]")[0] || "/";
  if (routes.pages.has(prefix)) return true;
  for (const p of routes.pages) if (p.startsWith(prefix + "/")) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Harvesters. Every harvester normalizes template interpolation to
// `__dynamic__` BEFORE extracting, so `/admin/x/${id}` audits as a dynamic
// destination instead of vanishing.
// ---------------------------------------------------------------------------
function harvestInternal(source, prefix) {
  const normalized = source.replace(/\$\{[^}]*\}/g, "__dynamic__");
  const re = new RegExp(String.raw`["'\`](${prefix}(?:/[^"'\`\s]*)?)["'\`]`, "g");
  const hits = [];
  for (const m of normalized.matchAll(re)) hits.push(m[1]);
  return hits;
}

function harvestExternal(source) {
  const hits = [];
  for (const m of source.matchAll(/["'`](https?:\/\/[^"'`\s]+)["'`]/g)) hits.push(m[1]);
  return hits;
}

function auditBatch({ label, file, hrefs, routes, floor, rule }) {
  if (hrefs.length < floor) {
    add(
      "P0",
      "harvest-rot",
      `${label}: harvested only ${hrefs.length} destination(s) (floor ${floor}) — the audit went vacuous; fix the harvester, do not lower the floor without review`,
      file,
    );
  }
  for (const href of new Set(hrefs)) {
    if (!resolves(href, routes)) {
      add("P0", rule, `${label}: destination "${href}" resolves to no route`, file);
    }
  }
}

// ---------------------------------------------------------------------------
// apps/web — customer admin estate.
// ---------------------------------------------------------------------------
const webRoutes = gatherRoutes("apps/web/src/app");
if (webRoutes.count < 100) {
  add("P0", "harvest-rot", `apps/web route enumeration found only ${webRoutes.count} pages — enumerator broken`);
}

// 1. Navigation registries (flat NAV.admin + grouped defs + phone tabs).
{
  const file = "apps/web/src/components/shell/nav-config.tsx";
  const src = read(file);
  const all = harvestInternal(src, "/admin");
  auditBatch({ label: "web nav registry", file, hrefs: all, routes: webRoutes, floor: 30, rule: "nav-dead-destination" });

  // Fail-open drift guard: adminNavGroups() looks ADMIN_GROUP_DEFS hrefs up
  // in the NAV.admin set and SILENTLY DROPS misses — a typo there removes a
  // console from grouped navigation without any 404 to notice. Same for
  // ADMIN_PHONE_TABS. Pin both subsets here.
  const navBlock = src.match(/admin:\s*\[([\s\S]*?)\],\s*};/);
  if (!navBlock) {
    add("P0", "harvest-rot", "web nav registry: NAV.admin block regex no longer matches nav-config.tsx", file);
  } else {
    const navHrefs = new Set(harvestInternal(navBlock[1], "/admin"));
    const groupBlock = src.match(/ADMIN_GROUP_DEFS[\s\S]*?=\s*({[\s\S]*?});/);
    const tabsBlock = src.match(/ADMIN_PHONE_TABS[\s\S]*?=\s*({[\s\S]*?});/);
    for (const [name, block] of [["ADMIN_GROUP_DEFS", groupBlock], ["ADMIN_PHONE_TABS", tabsBlock]]) {
      if (!block) {
        add("P0", "harvest-rot", `web nav registry: ${name} block regex no longer matches nav-config.tsx`, file);
        continue;
      }
      for (const href of new Set(harvestInternal(block[1], "/admin"))) {
        if (!navHrefs.has(href)) {
          add(
            "P1",
            "nav-group-drift",
            `${name} references "${href}" which is not in NAV.admin — adminNavGroups()/adminPhoneLayout() silently drop it, hiding the console from navigation`,
            file,
          );
        }
      }
    }
  }
}

// 2+3. Command palette (entity href builders included — its hits construct
// /admin/... hrefs from search results).
{
  const file = "apps/web/src/components/shell/AdminJumpPalette.tsx";
  const hrefs = harvestInternal(read(file), "/admin");
  auditBatch({ label: "web command palette", file, hrefs, routes: webRoutes, floor: 4, rule: "palette-dead-destination" });
}

// 3. Admin-dashboard builders — quickActions, setup CTAs, drill targets,
// console links, queue-row hrefs. The largest previously-unaudited source.
{
  const builderFiles = [
    "apps/web/src/lib/admin-dashboard/district-builders.ts",
    "apps/web/src/lib/admin-dashboard/school-builders.ts",
    "apps/web/src/lib/admin-dashboard/sped-builders.ts",
  ];
  let total = 0;
  for (const file of builderFiles) {
    const hrefs = harvestInternal(read(file), "/admin");
    total += hrefs.length;
    auditBatch({ label: `dashboard builders (${path.basename(file)})`, file, hrefs, routes: webRoutes, floor: 5, rule: "dashboard-dead-destination" });
  }
  if (total < 40) {
    add("P0", "harvest-rot", `dashboard builders: harvested only ${total} destinations across the three builder files (floor 40)`);
  }
}

// Post-auth landing / settings targets.
{
  const file = "apps/web/src/lib/auth/roles.ts";
  const hrefs = harvestInternal(read(file), "/admin");
  auditBatch({ label: "auth role landings", file, hrefs, routes: webRoutes, floor: 1, rule: "landing-dead-destination" });
}

// 6a. next.config redirect destinations. Parsed textually (importing the
// config would execute app code); `${HELP_CENTER_URL}` resolves to its
// committed default so the external policy sees the real host.
{
  const file = "apps/web/next.config.mjs";
  const src = read(file);
  const defMatch = src.match(/HELP_CENTER_URL\s*=\s*\(process\.env\.[A-Z_]+\s*\?\?\s*"([^"]+)"\)/);
  const helpCenter = defMatch ? defMatch[1].replace(/\/$/, "") : "https://help.aivolearning.com";
  // Only redirects() — rewrites() target internal handlers (route.ts), not
  // navigable pages, and are covered by the BFF/API contract tests.
  const redirectsBlock = src.match(/async redirects\(\)\s*{([\s\S]*?)\n  }/);
  if (!redirectsBlock) {
    add("P0", "harvest-rot", "next.config redirects(): block regex no longer matches next.config.mjs", file);
  }
  const destinations = [];
  for (const m of (redirectsBlock?.[1] ?? "").matchAll(/destination:\s*(?:"([^"]*)"|`([^`]*)`)/g)) {
    destinations.push((m[1] ?? m[2]).replaceAll("${HELP_CENTER_URL}", helpCenter));
  }
  if (destinations.length < 15) {
    add("P0", "harvest-rot", `next.config redirects: harvested only ${destinations.length} destinations (floor 15)`, file);
  }
  for (const dest of new Set(destinations)) {
    if (/^https?:\/\//.test(dest)) {
      const host = new URL(dest.replace(/:[a-zA-Z0-9_]+\*?/g, "x")).host;
      if (!APPROVED_EXTERNAL_HOSTS.has(host)) {
        add("P0", "unapproved-external", `next.config redirect targets unapproved external host "${host}" (${dest})`, file);
      }
    } else if (!resolves(dest, webRoutes)) {
      add("P0", "redirect-dead-destination", `next.config redirect destination "${dest}" resolves to no route`, file);
    }
  }
}

// 6b. redirect("…") literals inside both admin app trees.
for (const [appDirRel, routes, label] of [
  ["apps/web/src/app/admin", webRoutes, "web admin redirect()"],
]) {
  const files = [];
  walkAll(path.join(ROOT, appDirRel), files);
  for (const f of files) {
    const rel = path.relative(ROOT, f).split(path.sep).join("/");
    const raw = readListedFile(f);
    if (raw === null) continue; // listed, then removed: nothing to scan
    const src = raw.replace(/\$\{[^}]*\}/g, "__dynamic__");
    for (const m of src.matchAll(/redirect\(\s*["'`](\/[^"'`]*)["'`]/g)) {
      if (!resolves(m[1], routes)) {
        add("P0", "redirect-dead-destination", `${label}: redirect target "${m[1]}" resolves to no route`, rel);
      }
    }
  }
}

function walkAll(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      walkAll(full, out);
    } else if (/\.(tsx|ts)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
      out.push(full);
    }
  }
}

// ---------------------------------------------------------------------------
// apps/platform-admin — the isolated control plane. Previously had NO
// destination-parity coverage at all.
// ---------------------------------------------------------------------------
const platRoutes = gatherRoutes("apps/platform-admin/src/app");
if (platRoutes.count < 30) {
  add("P0", "harvest-rot", `apps/platform-admin route enumeration found only ${platRoutes.count} pages — enumerator broken`);
}

// 1+2+4+5. One registry file carries the nav groups, the operator menu item,
// the palette actions AND the create intents; breadcrumbs derive from the
// same rows. Harvest every /platform literal in it.
{
  const file = "apps/platform-admin/src/components/nav/platform-admin-nav.ts";
  const hrefs = harvestInternal(read(file), "/platform");
  auditBatch({ label: "platform nav/palette/intent registry", file, hrefs, routes: platRoutes, floor: 40, rule: "platform-dead-destination" });
}

// 6b. redirect() + NextResponse.redirect(new URL("…")) literals.
{
  const files = [];
  walkAll(path.join(ROOT, "apps/platform-admin/src/app"), files);
  let seen = 0;
  for (const f of files) {
    const rel = path.relative(ROOT, f).split(path.sep).join("/");
    const raw = readListedFile(f);
    if (raw === null) continue; // listed, then removed: nothing to scan
    const src = raw.replace(/\$\{[^}]*\}/g, "__dynamic__");
    for (const m of src.matchAll(/(?:redirect\(\s*|new URL\(\s*)["'`](\/[^"'`]*)["'`](\s*,\s*process\.env\.\w+)?/g)) {
      // `new URL(path, process.env.*_SVC_URL)` is a server-side fetch target
      // on ANOTHER service's origin (e.g. identity-svc's /api/staff/v1/auth/*
      // workforce routes), never a browser redirect into this app — those
      // paths can't resolve against platform-admin's route table by design.
      // The base argument is harvested only when it is an env-var origin, so
      // every real redirect (new URL("/login", resolveOrigin(req)) etc.)
      // still lands in the audit.
      if (m[2]) continue;
      seen += 1;
      if (!resolves(m[1], platRoutes)) {
        add("P0", "redirect-dead-destination", `platform redirect target "${m[1]}" resolves to no route`, rel);
      }
    }
  }
  if (seen < 3) {
    add("P0", "harvest-rot", `platform redirects: harvested only ${seen} redirect literals (floor 3)`);
  }
}

// ---------------------------------------------------------------------------
// External-URL policy over the admin destination sources.
// ---------------------------------------------------------------------------
{
  const externalSources = [
    "apps/web/src/components/shell/nav-config.tsx",
    "apps/web/src/components/shell/MoreMenu.tsx",
    "apps/web/src/components/shell/AdminJumpPalette.tsx",
    "apps/platform-admin/src/components/nav/platform-admin-nav.ts",
  ];
  for (const file of externalSources) {
    for (const raw of new Set(harvestExternal(read(file)))) {
      let host;
      try {
        host = new URL(raw).host;
      } catch {
        add("P0", "unapproved-external", `${file}: unparseable external URL "${raw}"`, file);
        continue;
      }
      if (!APPROVED_EXTERNAL_HOSTS.has(host)) {
        add("P0", "unapproved-external", `external destination host "${host}" is not in the approved list (${raw})`, file);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Emit.
// ---------------------------------------------------------------------------
if (!fs.existsSync(SWEEP_DIR)) fs.mkdirSync(SWEEP_DIR, { recursive: true });
const report = {
  gate: "destination-audit",
  generatedAt: new Date().toISOString(),
  summary: {
    total: findings.length,
    P0: findings.filter((f) => f.severity === "P0").length,
    P1: findings.filter((f) => f.severity === "P1").length,
    routes: { web: webRoutes.count, platformAdmin: platRoutes.count },
  },
  findings,
};
fs.writeFileSync(path.join(SWEEP_DIR, "findings-destination-audit.json"), JSON.stringify(report, null, 2));

if (findings.length === 0) {
  console.log(
    `✓ destination-audit: every audited destination resolves (web: ${webRoutes.count} routes, platform-admin: ${platRoutes.count} routes) and externals are approved.`,
  );
  process.exit(0);
}
console.error(`✗ destination-audit: ${findings.length} finding(s):`);
for (const f of findings) console.error(`  [${f.severity}] ${f.rule}: ${f.detail}${f.file ? ` (${f.file})` : ""}`);
process.exit(1);
