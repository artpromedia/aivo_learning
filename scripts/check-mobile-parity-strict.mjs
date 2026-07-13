#!/usr/bin/env node
/**
 * check-mobile-parity-strict.mjs
 *
 * Strict version of check-mobile-web-parity.mjs. Goes beyond the loose
 * "every web route has a parity entry" check and verifies that each parity
 * entry is actually consistent end-to-end:
 *
 *   P1 missing_dynamic_route   — A web route with a [param] segment exists but
 *                                the parity table doesn't carry the literal
 *                                "[param]" form. (The looser check accepted
 *                                covering "" only.)
 *
 *   P1 component_file_missing  — Parity entry's component cannot be found in
 *                                any apps/mobile/src/screens/* or
 *                                apps/mobile/src/components/* file.
 *
 *   P1 no_default_export       — Component file exists but does not export
 *                                the symbol as a function/const that returns
 *                                JSX (best-effort heuristic: `export function`
 *                                or `export const X = ` followed by JSX).
 *
 *   P2 title_drift             — Web page's <h1>/<title>/page-title constant
 *                                doesn't textually overlap the mobile
 *                                screen's title-styled <Text> headings.
 *                                Best-effort token compare; flagged when
 *                                neither side shares a content token of 4+
 *                                letters with the other.
 *
 *   P2 api_drift               — Web page (plus every component it imports,
 *                                one hop, under apps/web/src, excluding lib/)
 *                                uses a read-shaped api.<method>(...) that the
 *                                mobile screen does NOT call, or vice versa.
 *                                Read-shaped = list-, get-, fetch-, load-,
 *                                search-, count-, read-, find-prefixed methods
 *                                — divergence on a primary
 *                                fetch is a defect. Mutating api.* methods may
 *                                legitimately differ (web uses server actions).
 *
 * REVIEWED BASELINE (scripts/mobile-parity-baseline.json) — the ONLY accepted
 * divergence mechanism. There are NO inline allowlists. Every P2 finding is
 * either fixed or carried in the baseline with a classification, evidence
 * (file:line on the platform that provides the equivalent capability), and a
 * review date. The baseline is RATCHETED, mirroring scripts/i18n-audit-baseline.json:
 *
 *   • a live P2 finding NOT covered by a baseline entry FAILS the gate
 *     (exit 1) — new divergence must be fixed or explicitly reviewed in;
 *   • a baseline entry whose evidence file no longer exists → P1
 *     baseline_evidence_missing (FAILS);
 *   • an api_drift baseline entry none of whose evidence files still mention
 *     the method → P1 baseline_evidence_stale (FAILS);
 *   • a baseline entry that no longer matches any live finding → P1
 *     baseline_entry_stale (FAILS) — the baseline may only shrink (delete the
 *     entry) or carry updated evidence, never accumulate dead weight.
 *
 * Flags / output / exit semantics match the rest of the audit harness:
 *   --json, --quiet, writes .sweep/findings-check-mobile-parity-strict.json.
 *   Exit 1 on any P0/P1 OR any unbaselined P2 (the ratchet).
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

const SCRIPT_NAME = "check-mobile-parity-strict";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const BASELINE_FILE = path.join(ROOT, "scripts", "mobile-parity-baseline.json");

const ROLES = ["learner", "parent", "caregiver", "teacher", "therapist"];

// ---------------------------------------------------------------------------
// Paths.
// ---------------------------------------------------------------------------
const PARITY_PATH = path.join(ROOT, "apps", "mobile", "src", "routeParity.ts");
const SCREENS_DIR = path.join(ROOT, "apps", "mobile", "src", "screens");
const COMPONENTS_DIR = path.join(ROOT, "apps", "mobile", "src", "components");
const WEB_APP_DIR = path.join(ROOT, "apps", "web", "src", "app");

// ---------------------------------------------------------------------------
// Utilities.
// ---------------------------------------------------------------------------
function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

const fileCache = new Map();
function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
  fileCache.set(file, text);
  return text;
}

function lineOf(text, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

function existsSafe(p) {
  try { return fs.existsSync(p); } catch { return false; }
}

function walkPages(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkPages(full));
    else if (e.name === "page.tsx") out.push(full);
  }
  return out;
}

function webRouteKey(file, roleDir) {
  const rel = path.relative(roleDir, path.dirname(file)).split(path.sep).join("/");
  return rel === "" ? "" : rel;
}

// ---------------------------------------------------------------------------
// Reviewed baseline — load + validate (see header for ratchet semantics).
// ---------------------------------------------------------------------------
function loadBaseline() {
  if (!existsSafe(BASELINE_FILE)) return { entries: [] };
  try {
    const doc = JSON.parse(readFile(BASELINE_FILE));
    if (!Array.isArray(doc.entries)) return { entries: [], parseError: "entries is not an array" };
    return doc;
  } catch (err) {
    return { entries: [], parseError: err.message };
  }
}

/** Evidence ref = "path/relative/to/root.tsx:123" (line optional). */
function evidenceFileOf(ref) {
  const m = /^(.*?)(?::(\d+))?$/.exec(ref);
  return m ? m[1] : ref;
}

// ---------------------------------------------------------------------------
// Build a catalog of every exported component name → file path (screens +
// components). Used for component existence + JSX-default-export check.
// ---------------------------------------------------------------------------
const componentToFile = new Map();
function indexExports(dir) {
  if (!existsSafe(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { indexExports(full); continue; }
    if (!entry.isFile() || !/\.(tsx|ts)$/.test(entry.name)) continue;
    const text = readFile(full);
    for (const m of text.matchAll(/\bexport\s+(?:async\s+)?function\s+([A-Z][\w$]*)\b/g)) {
      if (!componentToFile.has(m[1])) componentToFile.set(m[1], full);
    }
    for (const m of text.matchAll(/\bexport\s+const\s+([A-Z][\w$]*)\s*[:=]/g)) {
      if (!componentToFile.has(m[1])) componentToFile.set(m[1], full);
    }
    for (const m of text.matchAll(/\bexport\s+\{\s*([^}]+)\s*\}/g)) {
      for (const piece of m[1].split(",")) {
        const name = piece.trim().split(/\s+as\s+/).pop();
        if (/^[A-Z][\w$]*$/.test(name) && !componentToFile.has(name)) {
          componentToFile.set(name, full);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Parse routeParity.ts — same shape as the role-audit script.
// ---------------------------------------------------------------------------
function parseParity(text) {
  const out = {};
  for (const role of ROLES) {
    const startMarker = new RegExp(`^\\s{2}${role}:\\s*\\{`, "m");
    const startMatch = startMarker.exec(text);
    if (!startMatch) { out[role] = []; continue; }
    const start = startMatch.index;
    const otherRoleStarts = ROLES
      .filter((r) => r !== role)
      .map((r) => {
        const re = new RegExp(`^\\s{2}${r}:\\s*\\{`, "m");
        const idx = text.slice(start + startMatch[0].length).search(re);
        return idx === -1 ? -1 : idx + start + startMatch[0].length;
      })
      .filter((idx) => idx !== -1);
    const closing = text.indexOf("};", start);
    const end = otherRoleStarts.length ? Math.min(...otherRoleStarts) : (closing === -1 ? text.length : closing);
    const block = text.slice(start, end);
    const entryRe = /^\s{4}(?:"([^"]*)"|([A-Za-z0-9_/[\]-]+)):\s*\{\s*mobileScreen:\s*"([^"]+)"\s*,\s*component:\s*"([^"]+)"\s*\}/gm;
    const entries = [];
    let em;
    while ((em = entryRe.exec(block)) !== null) {
      entries.push({
        route: em[1] ?? em[2],
        mobileScreen: em[3],
        component: em[4],
        line: lineOf(text, start + em.index),
      });
    }
    out[role] = entries;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Web routes per role — collected once.
// ---------------------------------------------------------------------------
function webRoutesForRole(role) {
  const roleDir = path.join(WEB_APP_DIR, role);
  if (!existsSafe(roleDir)) return [];
  const out = [];
  for (const file of walkPages(roleDir)) {
    out.push({ route: webRouteKey(file, roleDir), file });
  }
  out.sort((a, b) => a.route.localeCompare(b.route));
  return out;
}

// ---------------------------------------------------------------------------
// Web page → primary "page title". We try in order:
//   1. <h1>…</h1>     — first textual <h1> child (anchor inside the page or
//                       inside a same-file view component)
//   2. export const PAGE_TITLE = "…"
//   3. <title>…</title>
//   4. metadata title.
// We also follow a `<RoleView ... />` JSX call back to its source file once,
// since most role pages are thin shells that delegate to a View.
// ---------------------------------------------------------------------------
function readTitleSignal(file) {
  const text = readFile(file);
  // Direct title in this file.
  const inFile = extractTitleSignal(text);
  if (inFile) return inFile;
  // Follow the imported View component once (e.g. ParentHomeView).
  const importedView = text.match(/\bimport\s+\{\s*([A-Z][\w$]*View)\s*\}\s+from\s+["']([^"']+)["']/);
  if (importedView) {
    const importPath = importedView[2];
    const resolved = resolveImport(file, importPath);
    if (resolved) {
      const t2 = readFile(resolved);
      const fromView = extractTitleSignal(t2);
      if (fromView) return fromView;
    }
  }
  return null;
}

/**
 * A stripped <h1> that still contains code punctuation is an extraction
 * artifact (e.g. a multi-line i18n ternary that stripJsx couldn't reduce —
 * `") : t("titleGeneric")}"`). Comparing garbage against a real mobile heading
 * produces false title_drift, so treat it as "no signal" instead.
 */
function looksLikeCodeArtifact(s) {
  return /[(){}<>;`]|["']/.test(s) || !/^[A-Za-z0-9]/.test(s);
}

function extractTitleSignal(text) {
  // <h1 ...> CHILD </h1>
  const h1 = text.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/);
  if (h1) {
    const inner = stripJsx(h1[1]).trim();
    if (inner && !looksLikeCodeArtifact(inner)) return inner;
  }
  // const PAGE_TITLE = "..." or const title = "..."
  const c1 = text.match(/\bconst\s+(?:PAGE_TITLE|pageTitle|title)\s*=\s*["']([^"']+)["']/);
  if (c1) return c1[1].trim();
  // <title>...</title>
  const tg = text.match(/<title[^>]*>([^<]+)<\/title>/);
  if (tg) return tg[1].trim();
  // metadata: { title: "..." }
  const md = text.match(/\btitle\s*:\s*["']([^"']+)["']/);
  if (md) return md[1].trim();
  return null;
}

function stripJsx(s) {
  return s
    .replace(/<[^>]+>/g, " ")  // strip tags
    .replace(/\{[^}]*\}/g, " ") // strip expressions
    .replace(/\s+/g, " ")
    .trim();
}

function resolveImport(fromFile, importPath) {
  if (importPath.startsWith(".")) {
    const base = path.resolve(path.dirname(fromFile), importPath);
    const cands = [
      base + ".tsx", base + ".ts",
      path.join(base, "index.tsx"), path.join(base, "index.ts"),
    ];
    for (const c of cands) if (existsSafe(c)) return c;
    return null;
  }
  if (importPath.startsWith("@/")) {
    const base = path.resolve(path.join(ROOT, "apps", "web", "src"), importPath.slice(2));
    const cands = [
      base + ".tsx", base + ".ts",
      path.join(base, "index.tsx"), path.join(base, "index.ts"),
    ];
    for (const c of cands) if (existsSafe(c)) return c;
    return null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Mobile screen → primary heading signal.
//   1. <Text style={[s.title*, ...]}>...</Text>
//   2. <Text style={s.h1}>...</Text>
//   3. <Text style={s.brand}>...</Text>
//   4. First static-string <Text>…</Text>
// ---------------------------------------------------------------------------
// Localized screens render their heading as `{t("key")}` rather than a static
// literal; resolve those against the English catalog (via the screen's
// `useTranslations("ns")` namespace) so heading-drift compares real copy, not a
// stray downstream literal like a status badge.
let _enCatalogCache;
function enCatalog() {
  if (_enCatalogCache === undefined) {
    try { _enCatalogCache = JSON.parse(readFile(path.join(ROOT, "apps/web/messages/en.json"))); }
    catch { _enCatalogCache = null; }
  }
  return _enCatalogCache;
}
function catalogLookup(dotted) {
  let node = enCatalog();
  for (const part of dotted.split(".")) {
    if (node && typeof node === "object") node = node[part];
    else return null;
  }
  return typeof node === "string" ? node : null;
}
function resolveT(text, key) {
  const ns = text.match(/useTranslations\(\s*["']([^"']+)["']/);
  return ns ? catalogLookup(`${ns[1]}.${key}`) : null;
}

function readMobileTitleSignal(file) {
  const text = readFile(file);
  // Title-styled <Text> whose child is a localized {t("key")} → resolve via catalog.
  const t1 = text.match(/<Text[^>]*style\s*=\s*\{[^}]*\b(?:title|h1|heading|brand)\b[^}]*\}[^>]*>\s*\{\s*t\(\s*["']([^"']+)["']/i);
  if (t1) { const r = resolveT(text, t1[1]); if (r) return r; }
  // <Text style={... title-shaped ...}>STATIC</Text>
  const m1 = text.match(/<Text[^>]*style\s*=\s*\{[^}]*\b(?:title|h1|heading|brand)\b[^}]*\}[^>]*>([^<{]+)<\/Text>/i);
  if (m1) return m1[1].trim();
  // First localized <Text>{t("key")}</Text>
  const t2 = text.match(/<Text[^>]*>\s*\{\s*t\(\s*["']([^"']+)["']/);
  if (t2) { const r = resolveT(text, t2[1]); if (r) return r; }
  // First static <Text>…</Text>
  const m2 = text.match(/<Text[^>]*>([A-Za-z][^<{]{2,60})<\/Text>/);
  if (m2) return m2[1].trim();
  return null;
}

// A screen may render more than one title-styled heading across its states
// (e.g. a "add a learner" form and a "{name} is added" success confirmation).
// Collect ALL of them (localized keys resolved via catalog) so heading-drift
// only fires when NONE of a screen's headings matches the web page's title.
function readMobileTitleCandidates(file) {
  const text = readFile(file);
  const out = [];
  for (const m of text.matchAll(/<Text[^>]*style\s*=\s*\{[^}]*\b(?:title|h1|heading|brand)\b[^}]*\}[^>]*>\s*\{\s*t\(\s*["']([^"']+)["']/gi)) {
    const r = resolveT(text, m[1]);
    if (r) out.push(r);
  }
  for (const m of text.matchAll(/<Text[^>]*style\s*=\s*\{[^}]*\b(?:title|h1|heading|brand)\b[^}]*\}[^>]*>([^<{]+)<\/Text>/gi)) {
    out.push(m[1].trim());
  }
  if (out.length) return out;
  const single = readMobileTitleSignal(file);
  return single ? [single] : [];
}

// Tokenize a heading into 4+ letter words for overlap comparison.
function tokens(s) {
  return new Set(
    (s ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
  );
}
const STOPWORDS = new Set([
  "page", "view", "tab", "open", "show", "your", "from", "with", "into",
  "back", "next", "more", "less", "this", "that", "have", "been", "will",
  "tablet", "mobile",
]);

function overlaps(a, b) {
  for (const t of a) if (b.has(t)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// api.* call extraction.
// ---------------------------------------------------------------------------
function apiCalls(text) {
  const out = new Set();
  for (const m of text.matchAll(/\bapi\.([a-zA-Z_$]\w*)\s*\(/g)) {
    out.add("api." + m[1]);
  }
  return out;
}

// Read-shaped calls: list*, get*, fetch*, load*, search*, count*.
function isReadShaped(method) {
  const m = method.replace(/^api\./, "");
  return /^(list|get|fetch|load|search|count|read|find)/i.test(m);
}

/**
 * Reads a web page performs = the page file itself PLUS every component it
 * imports (ONE hop, resolved under apps/web/src, excluding lib/). Role pages
 * are thin shells that delegate to one or more surface components, and those
 * components' names follow no single convention (SettingsView, RoleMessages,
 * LearnerPlanManager, CaregiverHome, …) — following ALL first-hop imports sees
 * the real read set instead of guessing by suffix. lib/ is excluded because
 * lib/api defines every method: including it would union the entire API
 * surface into every page. One hop (not a full closure) keeps the comparison
 * anchored to components the page actually renders, not barrel-file siblings.
 */
function webReadsForPage(webPage) {
  const webText = readFile(webPage);
  let combined = webText;
  for (const im of webText.matchAll(/\bimport\s[^;]*?from\s+["']([^"']+)["']/g)) {
    const resolved = resolveImport(webPage, im[1]);
    if (resolved && relativize(resolved).startsWith("apps/web/src/") && !relativize(resolved).includes("/lib/")) {
      combined += "\n" + readFile(resolved);
    }
  }
  return new Set([...apiCalls(combined)].filter(isReadShaped));
}

// ---------------------------------------------------------------------------
// Findings collector.
// ---------------------------------------------------------------------------
const findings = [];
function pushFinding(severity, file, line, message, evidence, id) {
  findings.push({
    severity,
    file: relativize(file),
    line: line || 1,
    message,
    evidence: (evidence || "").replace(/\s+/g, " ").trim().slice(0, 220),
    ...(id ? { id } : {}),
  });
}

// ---------------------------------------------------------------------------
// Heuristic: does this exported symbol look like a React component?
// (i.e. its body returns JSX). Cheap: check the function body for `<` start
// or `React.createElement` inside the first 1200 chars after the opening.
// ---------------------------------------------------------------------------
function exportLooksLikeComponent(file, name) {
  const text = readFile(file);
  // `export function Name(...)` — locate the body opening `{` (walking past
  // destructured args and the type annotation) and scan for JSX inside the
  // matching braces.
  const fnRe = new RegExp(`\\bexport\\s+(?:default\\s+)?(?:async\\s+)?function\\s+${name}\\b`);
  const fm = fnRe.exec(text);
  if (fm) {
    let i = fm.index + fm[0].length;
    // Skip whitespace, then the args (...). Walk balanced parens.
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] === "(") {
      let depth = 1; i++;
      while (i < text.length && depth > 0) {
        const ch = text[i];
        if (ch === "(") depth++;
        else if (ch === ")") depth--;
        i++;
      }
    }
    // Walk to the function body `{`.
    while (i < text.length && text[i] !== "{") i++;
    if (text[i] === "{") {
      // Walk matching braces to find the body end (brace-only — strings
      // skipped to avoid `{` in template literals breaking the count).
      const bodyStart = i;
      let depth = 1; i++;
      let inStr = null;
      while (i < text.length && depth > 0) {
        const ch = text[i];
        if (inStr) {
          if (ch === "\\") { i += 2; continue; }
          if (ch === inStr) inStr = null;
          i++;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") { inStr = ch; i++; continue; }
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
        i++;
      }
      const body = text.slice(bodyStart, i);
      if (/\breturn\b[\s\S]*?</.test(body)) return true;
      if (/React\.createElement/.test(body)) return true;
    }
  }
  // `export const Name = (args) => ...` arrow form.
  const arrowRe = new RegExp(`\\bexport\\s+const\\s+${name}\\b[\\s\\S]{0,600}?=>`);
  const am = arrowRe.exec(text);
  if (am) {
    const slice = text.slice(am.index + am[0].length, am.index + am[0].length + 2500);
    if (/[(<]/.test(slice)) return true;
  }
  // Re-export form — accept by name (the upstream definition was already
  // catalogued in `componentToFile`).
  const reExport = new RegExp(`\\bexport\\s+\\{[^}]*\\b${name}\\b`);
  if (reExport.test(text)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Run.
// ---------------------------------------------------------------------------
function run() {
  const parityText = readFile(PARITY_PATH);
  const parity = parseParity(parityText);
  indexExports(SCREENS_DIR);
  indexExports(COMPONENTS_DIR);

  for (const role of ROLES) {
    const entries = parity[role] ?? [];
    const parityRoutes = new Set(entries.map((e) => e.route));
    const webRoutes = webRoutesForRole(role);

    // 1. missing_dynamic_route — every web route that includes "[" is dynamic.
    //    Mobile parity MUST carry the literal "[param]" form.
    for (const { route, file } of webRoutes) {
      if (!route.includes("[")) continue;
      if (parityRoutes.has(route)) continue;
      pushFinding(
        "P1",
        PARITY_PATH,
        1,
        `dynamic web route /${role}/${route} has no literal "${route}" parity entry — mobile deep link drift`,
        `web page: ${relativize(file)}`,
      );
    }

    // 2. component_file_missing  +  3. no_default_export
    for (const entry of entries) {
      const file = componentToFile.get(entry.component);
      if (!file) {
        pushFinding(
          "P1",
          PARITY_PATH,
          entry.line,
          `parity entry ${role}/"${entry.route}" references component "${entry.component}" but no file exports it`,
          `component: "${entry.component}"`,
        );
        continue;
      }
      if (!exportLooksLikeComponent(file, entry.component)) {
        pushFinding(
          "P1",
          PARITY_PATH,
          entry.line,
          `component "${entry.component}" is exported from ${relativize(file)} but doesn't look like a React component (no JSX return)`,
          `expected: export function ${entry.component}(): JSX.Element`,
        );
      }
    }

    // 4. title_drift — per route (each web page has its own heading).
    const seenDrift = new Set();
    for (const entry of entries) {
      const driftKey = `${role}/${entry.route}`;
      const webPage = webRoutes.find((r) => r.route === entry.route)?.file;
      const compFile = componentToFile.get(entry.component);
      if (!webPage || !compFile) continue;
      const webTitle = readTitleSignal(webPage);
      const mobileTitles = readMobileTitleCandidates(compFile);
      if (webTitle && mobileTitles.length) {
        const wt = tokens(webTitle);
        const tokenized = mobileTitles.map((m) => tokens(m)).filter((s) => s.size);
        // Drift only when the web title has tokens, the mobile screen has at least
        // one tokenizable heading, and NONE of the mobile headings overlaps.
        if (wt.size && tokenized.length && !tokenized.some((mt) => overlaps(wt, mt))) {
          const k = `title:${entry.component}:${driftKey}`;
          if (!seenDrift.has(k)) {
            seenDrift.add(k);
            const mobileTitle = mobileTitles[0];
            pushFinding(
              "P2",
              compFile,
              1,
              `mobile heading "${mobileTitle.slice(0, 60)}" doesn't share any content tokens with web title "${webTitle.slice(0, 60)}" at /${role}/${entry.route} — visual heading drift`,
              `web: ${webTitle.slice(0, 80)} | mobile: ${mobileTitles.join(" / ").slice(0, 80)}`,
              `title_drift:${driftKey}:${entry.component}`,
            );
          }
        }
      }
    }

    // 5. api_drift (read-shaped only) — UNION per mobile component.
    // A single mobile screen often consolidates several web routes (e.g.
    // CaregiverHome ↔ /caregiver AND /caregiver/learners; ParentHome ↔
    // parent/"" + parent/home + parent/learners). Comparing it against each
    // route in isolation is wrong: a read that lives on the data route would be
    // re-flagged as "over-fetching" vs the thin index route, so the screen can
    // never satisfy both. We therefore compare the screen against the UNION of
    // the reads of EVERY route that maps to it.
    const compRoutes = new Map(); // component -> { compFile, webReads:Set, firstRoute, firstWebPage }
    for (const entry of entries) {
      const webPage = webRoutes.find((r) => r.route === entry.route)?.file;
      const compFile = componentToFile.get(entry.component);
      if (!webPage || !compFile) continue;
      let g = compRoutes.get(entry.component);
      if (!g) { g = { compFile, webReads: new Set(), firstRoute: entry.route, firstWebPage: webPage }; compRoutes.set(entry.component, g); }
      for (const m of webReadsForPage(webPage)) g.webReads.add(m);
    }
    for (const [component, g] of compRoutes) {
      const mobileReadOnly = new Set([...apiCalls(readFile(g.compFile))].filter(isReadShaped));
      for (const m of g.webReads) {
        if (mobileReadOnly.has(m)) continue;
        const k = `web-only:${component}:${m}`;
        if (seenDrift.has(k)) continue;
        seenDrift.add(k);
        pushFinding(
          "P2",
          g.compFile,
          1,
          `web /${role}/${g.firstRoute} calls ${m}(...) for its read but the mobile screen "${component}" never does — read divergence`,
          `web: ${m}(); mobile: (none)`,
          `api_drift:web-only:${component}:${m}`,
        );
      }
      for (const m of mobileReadOnly) {
        if (g.webReads.has(m)) continue;
        const k = `mobile-only:${component}:${m}`;
        if (seenDrift.has(k)) continue;
        seenDrift.add(k);
        pushFinding(
          "P2",
          g.firstWebPage,
          1,
          `mobile "${component}" calls ${m}(...) but the web /${role}/${g.firstRoute} page never does — read divergence`,
          `mobile: ${m}(); web: (none)`,
          `api_drift:mobile-only:${component}:${m}`,
        );
      }
    }
  }

  // Dedupe.
  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const key = `${f.file}:${f.line}:${f.severity}:${f.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(f);
  }

  // ---------------------------------------------------------------------------
  // Reviewed-baseline partition + ratchet enforcement.
  // ---------------------------------------------------------------------------
  const baselineDoc = loadBaseline();
  const open = [];
  const baselined = [];
  const matchedIds = new Set();
  const entryById = new Map((baselineDoc.entries ?? []).map((e) => [e.id, e]));

  if (baselineDoc.parseError) {
    open.push({
      severity: "P1",
      file: relativize(BASELINE_FILE),
      line: 1,
      message: `baseline_unreadable: ${baselineDoc.parseError}`,
      evidence: "",
    });
  }

  for (const f of deduped) {
    const entry = f.id ? entryById.get(f.id) : undefined;
    if (entry) {
      matchedIds.add(entry.id);
      baselined.push({ ...f, classification: entry.classification, reviewed: entry.reviewed });
    } else {
      open.push(f);
    }
  }

  // Ratchet 1+2: every baseline entry's evidence must still hold.
  for (const entry of baselineDoc.entries ?? []) {
    const refs = Array.isArray(entry.evidence) ? entry.evidence : [];
    const files = refs.map(evidenceFileOf);
    const missing = files.filter((f) => !existsSafe(path.join(ROOT, f)));
    if (refs.length === 0 || missing.length > 0) {
      open.push({
        severity: "P1",
        file: relativize(BASELINE_FILE),
        line: 1,
        message: `baseline_evidence_missing: entry "${entry.id}" ${refs.length === 0 ? "carries no evidence" : `cites missing file(s): ${missing.join(", ")}`} — update the evidence or remove the entry`,
        evidence: refs.join(" | "),
      });
      continue;
    }
    const apiMatch = /^api_drift:(?:mobile-only|web-only):[^:]+:api\.(\w+)$/.exec(entry.id);
    if (apiMatch) {
      const method = apiMatch[1];
      const stillCited = files.some((f) => readFile(path.join(ROOT, f)).includes(method));
      if (!stillCited) {
        open.push({
          severity: "P1",
          file: relativize(BASELINE_FILE),
          line: 1,
          message: `baseline_evidence_stale: entry "${entry.id}" — none of its evidence files still mention ${method} — update the evidence or remove the entry`,
          evidence: refs.join(" | "),
        });
      }
    }
  }

  // Ratchet 3: the baseline may only shrink — an entry matching no live
  // finding is dead weight and must be deleted.
  for (const entry of baselineDoc.entries ?? []) {
    if (!matchedIds.has(entry.id)) {
      open.push({
        severity: "P1",
        file: relativize(BASELINE_FILE),
        line: 1,
        message: `baseline_entry_stale: entry "${entry.id}" no longer matches any live finding — the baseline may only shrink; delete the entry`,
        evidence: (entry.evidence ?? []).join(" | "),
      });
    }
  }

  const summary = { total: open.length, p0: 0, p1: 0, p2: 0, p3: 0, baselined: baselined.length };
  for (const f of open) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: open.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
      if (a.file !== b.file) return a.file.localeCompare(b.file);
      return a.line - b.line;
    }),
    baselined: baselined.sort((a, b) => (a.id ?? "").localeCompare(b.id ?? "")),
    summary,
  };

  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  // The ratchet: any open P2 (unbaselined divergence) blocks, exactly like
  // P0/P1 — new drift must be fixed or explicitly reviewed into the baseline.
  const fail = summary.p0 + summary.p1 + summary.p2 > 0;

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      const total = Object.values(parity).reduce((n, e) => n + (e?.length ?? 0), 0);
      console.log(`check-mobile-parity-strict — ${ROLES.length} roles × ${total} parity entries · ${baselined.length} reviewed-baseline divergences (scripts/mobile-parity-baseline.json)`);
    }
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const verdict = fail ? "FAIL" : "PASS";
    console.log(`${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3} baselined=${summary.baselined}`);
  }

  process.exit(fail ? 1 : 0);
}

run();
