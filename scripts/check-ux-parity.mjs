#!/usr/bin/env node
/**
 * UX parity audit (production-readiness).
 *
 * For every web route under apps/web/src/app/{learner,parent,caregiver,teacher,therapist}
 * that ships a page.tsx, we verify three things:
 *
 *   1. apps/mobile/src/routeParity.ts declares the same route key for that role.
 *      Missing key → P1 mobile_route_missing.
 *
 *   2. The mobile screen referenced by the parity entry actually exists at
 *      apps/mobile/src/screens/<Component>.tsx AND is imported in apps/mobile/App.tsx.
 *      Missing screen / not imported → P1 mobile_screen_missing /
 *      mobile_screen_not_routed.
 *
 *   3. The page's visible heading copy (extracted from `t("…")` calls on the
 *      page or its primary View component, resolved against apps/web/messages/en.json)
 *      has a counterpart string in the mobile screen — either the SAME i18n key OR
 *      the resolved English heading text appears in the mobile source.
 *      No match → P2 copy_divergence.
 *
 * Severity:
 *   - Missing mobile parity for a "shared" route (the parity map declares both
 *     sides) → P1.
 *   - Missing screen / import → P1 (it's a wired-but-broken handoff).
 *   - Minor copy divergence → P2 (visual-only, no functional gap).
 *
 * Flags:
 *   --json    Machine-readable output to stdout.
 *   --quiet   Suppress the banner.
 *
 * Exit code: 1 if any P0 or P1 finding, else 0.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const ARG_JSON = process.argv.includes("--json");
const ARG_QUIET = process.argv.includes("--quiet");

const ROLES = ["learner", "parent", "caregiver", "teacher", "therapist"];
const WEB_APP_DIR = path.join(ROOT, "apps/web/src/app");
const WEB_COMP_DIR = path.join(ROOT, "apps/web/src/components");
const PARITY_FILE = path.join(ROOT, "apps/mobile/src/routeParity.ts");
const APP_TSX = path.join(ROOT, "apps/mobile/App.tsx");
const MOBILE_SCREENS_DIR = path.join(ROOT, "apps/mobile/src/screens");
const EN_MESSAGES = path.join(ROOT, "apps/web/messages/en.json");

// -- Allowlist ----------------------------------------------------------------
// Web routes the spec INTENTIONALLY does not mirror on mobile (kept here so a
// new web-only page doesn't immediately fail the audit). Each MUST include a
// reason — never add a route just because it noisily fails.
const ALLOW_WEB_ONLY = new Set([
  // Edit forms / wizards are surfaced via the parent learner-detail screen on
  // mobile rather than a dedicated route — documented in routeParity.ts.
  "parent/learners/[learnerId]/edit",
  "parent/learners/new",
  "learner/onboarding",
  // Notifications inbox: served via in-screen modal on mobile (no route key).
  "teacher/notifications",
  "therapist/notifications",
  // Web admin & content tools live on a desktop-first surface.
  // (Caregiver/therapist `access` & `notes` are wired in mobile via subroutes.)
  "caregiver/access",
  "caregiver/assignments",
  "caregiver/notifications",
  "caregiver/goals",
  "therapist/access",
  "therapist/caseload",
  "therapist/notes",
]);
// Mobile screens allowed to be generic placeholder shells (skip the
// file-exists + copy checks). Empty on purpose: the generic StandardPage
// catalog shell was deleted — every parity entry must now name a real,
// data-backed screen. Never repopulate this to silence a failure.
const ALLOW_GENERIC_MOBILE_SCREENS = new Set([]);

const EXCLUDED_DIR_NAMES = new Set([
  "node_modules", ".next", ".turbo", "dist", "build", ".git", "coverage",
  "__tests__", "test", "tests", "__mocks__", ".storybook", ".sweep",
  "e2e", "docs", "design_handoff_aivo_lms", "ops",
]);
const EXCLUDED_FILE_RE = /\.(test|spec|stories)\.(ts|tsx|js|jsx|mjs|cjs)$/;

// -- File walker -------------------------------------------------------------
function walk(dir, predicate = () => true) {
  const out = [];
  if (!existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let entries;
    try { entries = readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (EXCLUDED_DIR_NAMES.has(entry.name)) continue;
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (!EXCLUDED_FILE_RE.test(entry.name) && predicate(full, entry.name)) out.push(full);
    }
  }
  return out;
}

// -- Step 1: enumerate web role pages ----------------------------------------
// Returns Map<role, Map<routeKey, absPagePath>> where routeKey is path RELATIVE
// to the role dir (e.g. "" for index, "messages", "learners/[learnerId]/iep").
function enumerateWebRoutes() {
  const out = new Map();
  for (const role of ROLES) {
    const roleDir = path.join(WEB_APP_DIR, role);
    if (!existsSync(roleDir)) { out.set(role, new Map()); continue; }
    const pages = walk(roleDir, (_full, name) => name === "page.tsx");
    const map = new Map();
    for (const page of pages) {
      const relDir = path
        .relative(roleDir, path.dirname(page))
        .split(path.sep)
        // Next.js route groups — "(app)", "(auth)" — never appear in URLs,
        // so parity keys must not contain them either.
        .filter((seg) => !(seg.startsWith("(") && seg.endsWith(")")))
        .join("/");
      const routeKey = relDir === "" ? "" : relDir;
      map.set(routeKey, page);
    }
    out.set(role, map);
  }
  return out;
}

// -- Step 2: parse routeParity.ts --------------------------------------------
// Returns Map<role, Map<routeKey, { mobileScreen: string, component: string, blockLine: number }>>
function parseParity() {
  const text = readFileSync(PARITY_FILE, "utf8");
  const lines = text.split("\n");
  const out = new Map();
  for (const role of ROLES) {
    const map = new Map();
    // Find the role block: `  <role>: { ... }` (4-space indentation, may include "name").
    const headerIdx = lines.findIndex((ln) => new RegExp(`^\\s{2}${role}:\\s*\\{`).test(ln));
    if (headerIdx === -1) { out.set(role, map); continue; }
    // Track depth — close the role block when we return to base indentation.
    let depth = 0;
    for (let i = headerIdx; i < lines.length; i++) {
      for (const ch of lines[i]) {
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
      }
      if (i > headerIdx && depth === 0) break;
      // Parse `    "key": { mobileScreen: "x", component: "Y" },` (or unquoted key)
      // Rows may carry context metadata beyond the screen/component pair
      // (subview / mode / queryKeys / fragments — ADR 0021).
      const m = lines[i].match(/^\s{4}(?:"([^"]*)"|([A-Za-z0-9_/-]+)):\s*\{\s*mobileScreen:\s*"([^"]+)"\s*,\s*component:\s*"([^"]+)"/);
      if (m) {
        const key = m[1] !== undefined ? m[1] : m[2];
        map.set(key, { mobileScreen: m[3], component: m[4], blockLine: i + 1 });
      }
    }
    out.set(role, map);
  }
  return out;
}

// -- Step 3: collect imports in apps/mobile/App.tsx --------------------------
// Pre-auth surfaces (learner PIN gate, reset-password, the signed-out invite
// path) are hosted by the Login screen rather than the authenticated shell,
// so Login.tsx counts as a routing root alongside App.tsx (same carve-out
// check-mobile-web-parity.mjs makes).
function parseAppTsx() {
  const text = [APP_TSX, path.join(ROOT, "apps/mobile/src/screens/Login.tsx")]
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const imports = new Set(
    [...text.matchAll(/\bimport\s*\{\s*([^}]+)\s*\}\s*from\s*["'][^"']+\/screens\/[^"']+["']/g)]
      .flatMap((m) => m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]))
  );
  // Also detect `<Component`-style usage so we don't miss components mounted as JSX.
  const jsxUsed = new Set(
    [...text.matchAll(/<([A-Z][A-Za-z0-9_]+)\b/g)].map((m) => m[1])
  );
  return { imports, jsxUsed, raw: text };
}

// -- Step 4: load English messages once and walk by dotted key --------------
let _msgs;
function loadMessages() {
  if (_msgs) return _msgs;
  _msgs = JSON.parse(readFileSync(EN_MESSAGES, "utf8"));
  return _msgs;
}
function lookupMsg(namespace, key) {
  // namespace = "parent.messages", key = "title" → walk into messages tree.
  const root = loadMessages();
  const dotted = `${namespace}.${key}`;
  const parts = dotted.split(".");
  let cur = root;
  for (const part of parts) {
    if (cur && typeof cur === "object" && part in cur) cur = cur[part];
    else return undefined;
  }
  return typeof cur === "string" ? cur : undefined;
}

// -- Step 5: extract the "heading text" from a web page ---------------------
// We look at the page.tsx; if it just re-exports a view component, we follow
// the import into that view component and parse it. We then find the FIRST
// `<h1>{t("title")}` style call or a className-tagged title using t(...).
// Returns { ns, key, english } or null.
function findHeadingForPage(pagePath) {
  const visited = new Set();
  const tryFile = (file) => {
    if (visited.has(file) || !existsSync(file)) return null;
    visited.add(file);
    const text = readFileSync(file, "utf8");
    // Find the active translation namespace bindings: `const t = useTranslations("X.Y")`
    // OR `const t = await getTranslations("X.Y")`.
    const tBindings = new Map(); // localVarName -> namespace
    for (const m of text.matchAll(/\bconst\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\s*\(\s*["']([^"']+)["']\s*\)/g)) {
      tBindings.set(m[1], m[2]);
    }
    // Look for the FIRST heading-ish element with a t() call.
    // Patterns: <h1 ...>{t("...")}</h1>  |  <h1 ...>{t("title")}<...>
    // Or aria-label={t("...")}.
    const hMatch = text.match(/<h1\b[^>]*>\s*\{\s*(\w+)\s*\(\s*["']([^"']+)["']/);
    if (hMatch && tBindings.has(hMatch[1])) {
      const ns = tBindings.get(hMatch[1]);
      const english = lookupMsg(ns, hMatch[2]);
      if (english) return { ns, key: hMatch[2], english };
    }
    // aria-label fallback
    const aMatch = text.match(/aria-label\s*=\s*\{\s*(\w+)\s*\(\s*["']([^"']+)["']/);
    if (aMatch && tBindings.has(aMatch[1])) {
      const ns = tBindings.get(aMatch[1]);
      const english = lookupMsg(ns, aMatch[2]);
      if (english) return { ns, key: aMatch[2], english };
    }
    // Title var pattern: `const title = t("title");` then later `<h1>{title}</h1>`.
    const tvMatch = text.match(/\bconst\s+title\s*=\s*(\w+)\s*\(\s*["']([^"']+)["']/);
    if (tvMatch && tBindings.has(tvMatch[1])) {
      const ns = tBindings.get(tvMatch[1]);
      const english = lookupMsg(ns, tvMatch[2]);
      if (english) return { ns, key: tvMatch[2], english };
    }
    // Otherwise follow the FIRST exported view component import.
    // `import { XView } from "@/components/<...>/XView"` or relative.
    const importRe = /import\s*\{\s*([A-Z]\w*View|[A-Z]\w*Client|[A-Z]\w*Page)\s*(?:,\s*\w+\s*)*\s*\}\s*from\s*["']([^"']+)["']/g;
    let im;
    while ((im = importRe.exec(text)) !== null) {
      const compName = im[1];
      const importPath = im[2];
      // Resolve to absolute file path.
      let candidate;
      if (importPath.startsWith("@/")) {
        candidate = path.join(ROOT, "apps/web/src", importPath.slice(2));
      } else if (importPath.startsWith(".")) {
        candidate = path.resolve(path.dirname(file), importPath);
      } else continue;
      // try .tsx, .ts, /index.tsx
      const tries = [candidate + ".tsx", candidate + ".ts", path.join(candidate, "index.tsx"), path.join(candidate, "index.ts")];
      for (const t of tries) {
        if (existsSync(t)) {
          const res = tryFile(t);
          if (res) return res;
          break;
        }
      }
    }
    return null;
  };
  return tryFile(pagePath);
}

// -- Step 6: check mobile screen for matching copy --------------------------
// Heuristics (in order):
//   1. Mobile screen uses the same i18n key (e.g. `t("title")` from same NS) → match.
//   2. Mobile source includes the English string LITERALLY (case-insensitive,
//      with leading/trailing whitespace trimmed). → match.
//   3. Mobile source includes a "close" variant — the SAME first word and same
//      length tier (within ±5 chars). → match (treat as parity).
// Localized mobile screens render copy via `t("key")` rather than literals; the
// visible English lives in the catalog under the screen's own namespace(s).
// Append those resolved strings so heading parity still matches after a screen
// is localized (the literal simply moved into apps/web/messages).
function augmentWithResolvedCopy(mobileSrc) {
  const nss = [...mobileSrc.matchAll(/useTranslations\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]);
  if (!nss.length) return mobileSrc;
  const extra = [];
  for (const m of mobileSrc.matchAll(/\bt\s*\(\s*["'`]([^"'`]+)["'`]/g)) {
    for (const ns of nss) {
      const v = lookupMsg(ns, m[1]);
      if (typeof v === "string") { extra.push(v); break; }
    }
  }
  return extra.length ? `${mobileSrc}\n${extra.join("\n")}` : mobileSrc;
}

function mobileMentionsCopy(mobileSrc, heading) {
  if (!heading) return true; // nothing to compare → don't penalize
  mobileSrc = augmentWithResolvedCopy(mobileSrc);
  // (1) exact key
  const keyRe = new RegExp(`\\bt\\s*\\(\\s*["'\`]${escapeRe(heading.key)}["'\`]`);
  if (keyRe.test(mobileSrc)) return true;
  const eng = heading.english.trim();
  if (!eng) return true;
  // Drop interpolation placeholders ({name}, {count}) — they make exact matches fail.
  const engBare = eng.replace(/\{[^}]+\}/g, "").replace(/\s+/g, " ").trim();
  if (!engBare) return true;
  // (2) exact substring
  const lower = mobileSrc.toLowerCase();
  if (lower.includes(engBare.toLowerCase())) return true;
  // (3) Any "signature" word ≥5 chars from the heading appears in the mobile
  // source. This handles greetings (Hi {name}!) and emoji-only fragments.
  // We try the LONGEST words first — they're the most distinctive.
  const words = engBare.split(/\s+/)
    .map((w) => w.replace(/[^A-Za-z]/g, ""))
    .filter((w) => w.length >= 5)
    .sort((a, b) => b.length - a.length);
  for (const w of words) {
    const re = new RegExp(`\\b${escapeRe(w)}\\b`, "i");
    if (re.test(mobileSrc)) return true;
  }
  // (4) Very short headings (e.g. "Hi {name}!", "Messages"): require an exact
  // case-insensitive match on the first word — those are real visual identity
  // copy so we accept a 2-char "Hi"/"OK" etc. when present.
  const firstWord = engBare.split(/\s+/)[0]?.replace(/[^A-Za-z]/g, "");
  if (firstWord && firstWord.length >= 2) {
    const re = new RegExp(`\\b${escapeRe(firstWord)}\\b`, "i");
    if (re.test(mobileSrc)) return true;
  }
  return false;
}
function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// -- Driver ------------------------------------------------------------------
function main() {
  if (!ARG_QUIET) process.stderr.write("check-ux-parity: scanning role pages…\n");
  const findings = [];

  let webRoutes, parity, appTsx;
  try {
    webRoutes = enumerateWebRoutes();
    parity = parseParity();
    appTsx = parseAppTsx();
  } catch (err) {
    findings.push({
      severity: "P0", file: path.relative(ROOT, PARITY_FILE), line: 0,
      message: `Failed to parse parity inputs: ${err.message}`,
      evidence: err.stack ? err.stack.split("\n")[0] : "",
    });
    return emit(findings);
  }

  for (const role of ROLES) {
    const webMap = webRoutes.get(role) || new Map();
    const parityMap = parity.get(role) || new Map();

    for (const [routeKey, pagePath] of webMap) {
      const allowKey = `${role}/${routeKey || ""}`.replace(/\/$/, "");
      if (ALLOW_WEB_ONLY.has(allowKey)) continue;

      const relPage = path.relative(ROOT, pagePath);
      const parityEntry = parityMap.get(routeKey);

      // (1) parity entry exists?
      if (!parityEntry) {
        findings.push({
          severity: "P1",
          file: relPage,
          line: 1,
          message: `mobile_route_missing: ${role}/${routeKey || "(index)"} has no entry in routeParity.ts`,
          evidence: `web page exists; no parity declaration for ${role} → "${routeKey}"`,
        });
        continue;
      }

      // (2) mobile screen file exists?
      const screenFile = path.join(MOBILE_SCREENS_DIR, parityEntry.component + ".tsx");
      const isGeneric = ALLOW_GENERIC_MOBILE_SCREENS.has(parityEntry.component);
      let screenSrc = "";
      if (isGeneric) {
        // generic placeholder — accepted, skip the file-exists check
      } else if (!existsSync(screenFile)) {
        findings.push({
          severity: "P1",
          file: path.relative(ROOT, PARITY_FILE),
          line: parityEntry.blockLine,
          message: `mobile_screen_missing: parity says ${role}/${routeKey} → ${parityEntry.component}, but ${path.relative(ROOT, screenFile)} does not exist`,
          evidence: `mobileScreen=${parityEntry.mobileScreen}, component=${parityEntry.component}`,
        });
      } else {
        screenSrc = readFileSync(screenFile, "utf8");
      }

      // (3) imported / routed in App.tsx?
      if (!isGeneric && !appTsx.imports.has(parityEntry.component) && !appTsx.jsxUsed.has(parityEntry.component)) {
        findings.push({
          severity: "P1",
          file: path.relative(ROOT, APP_TSX),
          line: 1,
          message: `mobile_screen_not_routed: parity component ${parityEntry.component} (for ${role}/${routeKey}) is not imported or mounted in App.tsx`,
          evidence: `routeParity ${role}.${routeKey} = ${parityEntry.component}`,
        });
      }

      // (4) copy divergence — only when we successfully resolved a heading AND the screen source exists.
      if (screenSrc) {
        const heading = findHeadingForPage(pagePath);
        if (heading && !mobileMentionsCopy(screenSrc, heading)) {
          findings.push({
            severity: "P2",
            file: path.relative(ROOT, screenFile),
            line: 1,
            message: `copy_divergence: web ${role}/${routeKey} heading "${heading.english}" (${heading.ns}.${heading.key}) has no counterpart in ${parityEntry.component}`,
            evidence: `web key=${heading.ns}.${heading.key}, english="${heading.english}"`,
          });
        }
      }
    }

    // Also: parity declares a route that has NO web page (drift in the other direction).
    for (const [routeKey, parityEntry] of parityMap) {
      if (!webMap.has(routeKey)) {
        findings.push({
          severity: "P2",
          file: path.relative(ROOT, PARITY_FILE),
          line: parityEntry.blockLine,
          message: `web_route_missing: routeParity declares ${role}/${routeKey} but no web page.tsx exists`,
          evidence: `mobileScreen=${parityEntry.mobileScreen}, component=${parityEntry.component}`,
        });
      }
    }
  }

  return emit(findings);
}

function summarize(findings) {
  const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of findings) summary[f.severity.toLowerCase()]++;
  return summary;
}

function emit(findings) {
  const summary = summarize(findings);
  const payload = {
    script: "check-ux-parity",
    ran_at: null,
    findings,
    summary,
  };
  const sweepDir = path.join(ROOT, ".sweep");
  if (!existsSync(sweepDir)) mkdirSync(sweepDir, { recursive: true });
  const outFile = path.join(sweepDir, "findings-ux-parity.json");
  writeFileSync(outFile, JSON.stringify(payload, null, 2) + "\n", "utf8");

  if (ARG_JSON) {
    process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
  } else {
    if (!ARG_QUIET) process.stderr.write(`check-ux-parity: ${findings.length} findings → ${path.relative(ROOT, outFile)}\n`);
    for (const f of findings) {
      process.stdout.write(`[${f.severity}] ${f.file}:${f.line}  ${f.message}\n`);
      if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
    }
  }

  const fail = (summary.p0 + summary.p1) > 0;
  if (!ARG_JSON) {
    process.stdout.write(fail
      ? `\nFAIL: ux-parity (P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3})\n`
      : `\nPASS: ux-parity (no P0/P1 findings)\n`);
  }
  process.exit(fail ? 1 : 0);
}

main();
