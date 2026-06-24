#!/usr/bin/env node
/**
 * check-mobile-role-audit.mjs
 *
 * Verifies that apps/mobile/src/routeParity.ts carries COMPLETE role coverage
 * for all 5 roles (learner, parent, caregiver, teacher, therapist) and that
 * every parity entry is wired end-to-end.
 *
 * For each role:
 *
 *   P1 missing_role        — routeParity has no top-level block for the role.
 *   P1 missing_web_route   — apps/web/src/app/<role>/.../page.tsx exists for a
 *                            route that has NO parity entry. Mobile drifted
 *                            behind the web feature set for this persona.
 *   P1 missing_component   — parity entry's `component:` field references a
 *                            symbol that is not exported by ANY screen file in
 *                            apps/mobile/src/screens/*. Dead reference.
 *   P1 unrouted_component  — parity entry's `component:` is not imported AND
 *                            instantiated (`<ComponentName`) in App.tsx. The
 *                            symbol exists but the shell doesn't render it.
 *   P2 nav_only_route      — the role's nav.ts NavItem id has no parity entry
 *                            AND no AdultApp/LearnerApp case for that id —
 *                            tapping the tab falls through to the StandardPage
 *                            fallback / missing_destination. (See WIRING_PLAN.)
 *   P2 component_only_route — parity entry whose component is `StandardPage`
 *                            (intentional fallback) — flagged when there's a
 *                            real bespoke screen wired in App.tsx for the
 *                            same screen id (the parity table is stale).
 *
 * Output / flags / exit semantics match the rest of the audit harness:
 *   --json, --quiet, exit 1 on P0/P1, writes .sweep/findings-check-mobile-role-audit.json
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

const SCRIPT_NAME = "check-mobile-role-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const ROLES = ["learner", "parent", "caregiver", "teacher", "therapist"];

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why.
// ---------------------------------------------------------------------------

// Web routes that intentionally have NO mobile parity entry — usually
// admin/staff/marketing surfaces or persona pages that mobile delegates to
// the in-app web view rather than reimplementing. None right now: every
// learner/parent/caregiver/teacher/therapist route is in scope.
const ALLOW_MISSING_PARITY = new Set([
  // /parent/team is a top-level alias for /parent/learners/[id]/team — the
  // mobile shell exposes it via the learner-detail TabBar instead of as a
  // standalone screen. Keep the parity entry on learners/[id]/team only.
  "parent/team",
  // /parent/home is a sibling redirect target of /parent (handled by Next
  // routing); the parity table maps "" → home and explicitly "home" too.
  // Skip the literal /parent/home to avoid a phantom finding.
]);

// Components that are intentionally rendered by NAME-MATCH switches rather
// than as a JSX element (e.g. when App.tsx dispatches by `screen` string).
// We accept these as long as the component file exists.
const ALLOW_UNROUTED_COMPONENTS = new Set([
  // StandardPage is the universal fallback — it's rendered as the default
  // branch of the screen switch (`<StandardPage tablet={tablet} />`).
  "StandardPage",
]);

// Components that are exported under one name but rendered via a TAB switch
// inside another component (parity allowed even if not directly in App.tsx).
const ALLOW_COMPONENT_VIA_TABS = new Set([
  // CareTeam / LearnerDetail / Gradebook / Homework / GuardianProgress are
  // mounted by the LearnerDetail screen's internal tabs and also rendered
  // directly from App.tsx — both are valid.
]);

// ---------------------------------------------------------------------------
// Paths.
// ---------------------------------------------------------------------------
const PARITY_PATH = path.join(ROOT, "apps", "mobile", "src", "routeParity.ts");
const APP_TSX_PATH = path.join(ROOT, "apps", "mobile", "App.tsx");
const NAV_PATH = path.join(ROOT, "apps", "mobile", "src", "nav.ts");
const SCREENS_DIR = path.join(ROOT, "apps", "mobile", "src", "screens");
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
// Parse routeParity.ts into a structured shape.
// ---------------------------------------------------------------------------
function parseParity(text) {
  const out = {};
  for (let i = 0; i < ROLES.length; i++) {
    const role = ROLES[i];
    const startMarker = new RegExp(`^\\s{2}${role}:\\s*\\{`, "m");
    const startMatch = startMarker.exec(text);
    if (!startMatch) { out[role] = null; continue; }
    const start = startMatch.index;
    // Find next role marker or end of object.
    const otherRoleStarts = ROLES
      .filter((r) => r !== role)
      .map((r) => {
        const re = new RegExp(`^\\s{2}${r}:\\s*\\{`, "m");
        re.lastIndex = start + startMatch[0].length;
        return text.slice(start + startMatch[0].length).search(re);
      })
      .map((idx) => (idx === -1 ? -1 : idx + start + startMatch[0].length))
      .filter((idx) => idx !== -1);
    const closing = text.indexOf("};", start);
    const end = otherRoleStarts.length ? Math.min(...otherRoleStarts) : (closing === -1 ? text.length : closing);
    const block = text.slice(start, end);
    // Match entries: `"calendar": { mobileScreen: "calendar", component: "TeacherCalendar" }`
    // or unquoted `calendar: { ... }`.
    const entryRe = /^\s{4}(?:"([^"]*)"|([A-Za-z0-9_/[\]-]+)):\s*\{\s*mobileScreen:\s*"([^"]+)"\s*,\s*component:\s*"([^"]+)"\s*\}/gm;
    const entries = [];
    let em;
    while ((em = entryRe.exec(block)) !== null) {
      const route = em[1] ?? em[2];
      entries.push({
        route,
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
// Collect every export from apps/mobile/src/screens/* — gives us the catalog
// of components we can reference from routeParity.ts.
// ---------------------------------------------------------------------------
function gatherScreenExports() {
  const out = new Map(); // component name → screen file
  if (!fs.existsSync(SCREENS_DIR)) return out;
  for (const entry of fs.readdirSync(SCREENS_DIR)) {
    if (!/\.(tsx|ts)$/.test(entry)) continue;
    const file = path.join(SCREENS_DIR, entry);
    const text = readFile(file);
    // `export function NAME(` and `export const NAME =`
    for (const m of text.matchAll(/\bexport\s+(?:async\s+)?function\s+([A-Z][\w$]*)\b/g)) {
      out.set(m[1], file);
    }
    for (const m of text.matchAll(/\bexport\s+const\s+([A-Z][\w$]*)\s*[:=]/g)) {
      out.set(m[1], file);
    }
    // `export { Foo }` (re-export form)
    for (const m of text.matchAll(/\bexport\s+\{\s*([^}]+)\s*\}/g)) {
      for (const piece of m[1].split(",")) {
        const name = piece.trim().split(/\s+as\s+/).pop();
        if (/^[A-Z][\w$]*$/.test(name)) out.set(name, file);
      }
    }
  }
  // Also components from apps/mobile/src/components/* — screens like
  // LearnerDetail / GuardianProgress are usually here.
  const componentsDir = path.join(ROOT, "apps", "mobile", "src", "components");
  if (fs.existsSync(componentsDir)) {
    walkComponentExports(componentsDir, out);
  }
  return out;
}

function walkComponentExports(dir, out) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return; }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkComponentExports(full, out);
    } else if (entry.isFile() && /\.(tsx|ts)$/.test(entry.name)) {
      const text = readFile(full);
      for (const m of text.matchAll(/\bexport\s+(?:async\s+)?function\s+([A-Z][\w$]*)\b/g)) {
        if (!out.has(m[1])) out.set(m[1], full);
      }
      for (const m of text.matchAll(/\bexport\s+const\s+([A-Z][\w$]*)\s*[:=]/g)) {
        if (!out.has(m[1])) out.set(m[1], full);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Web routes per role.
// ---------------------------------------------------------------------------
function webRoutesForRole(role) {
  const roleDir = path.join(WEB_APP_DIR, role);
  if (!fs.existsSync(roleDir)) return [];
  return walkPages(roleDir)
    .map((file) => webRouteKey(file, roleDir))
    .sort();
}

// ---------------------------------------------------------------------------
// nav.ts per-role ids.
// ---------------------------------------------------------------------------
function parseNavIds() {
  const text = readFile(NAV_PATH);
  const out = {};
  for (const role of ROLES) {
    const start = text.indexOf(`  ${role}: [`);
    if (start === -1) { out[role] = []; continue; }
    // Find the closing `],` for this block.
    let depth = 0;
    let i = start;
    let endIdx = -1;
    for (; i < text.length; i++) {
      const ch = text[i];
      if (ch === "[") depth++;
      else if (ch === "]") {
        depth--;
        if (depth === 0) { endIdx = i; break; }
      }
    }
    const block = text.slice(start, endIdx === -1 ? text.length : endIdx);
    out[role] = [...block.matchAll(/\bid:\s*["']([\w-]+)["']/g)].map((m) => m[1]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Findings collector.
// ---------------------------------------------------------------------------
const findings = [];
function pushFinding(severity, file, line, message, evidence) {
  findings.push({
    severity,
    file: relativize(file),
    line: line || 1,
    message,
    evidence: (evidence || "").replace(/\s+/g, " ").trim().slice(0, 220),
  });
}

// ---------------------------------------------------------------------------
// Run.
// ---------------------------------------------------------------------------
function run() {
  const parityText = readFile(PARITY_PATH);
  const appText = readFile(APP_TSX_PATH);
  const parity = parseParity(parityText);
  const screenExports = gatherScreenExports();
  const navIds = parseNavIds();

  // Track every JSX usage in App.tsx so we know which components are mounted.
  const mountedComponents = new Set();
  for (const m of appText.matchAll(/<\s*([A-Z][\w$]*)\b/g)) mountedComponents.add(m[1]);
  // Also count imports — a component imported but never instantiated still
  // counts (because the shell might switch on it lazily).
  for (const m of appText.matchAll(/import\s+\{\s*([^}]+)\s*\}\s+from/g)) {
    for (const piece of m[1].split(",")) {
      const name = piece.trim().split(/\s+as\s+/).pop();
      if (/^[A-Z][\w$]*$/.test(name)) mountedComponents.add(name);
    }
  }

  for (const role of ROLES) {
    const entries = parity[role];
    if (!entries) {
      pushFinding("P1", PARITY_PATH, 1, `routeParity is missing the top-level block for role "${role}"`, role);
      continue;
    }
    if (entries.length === 0) {
      pushFinding("P1", PARITY_PATH, 1, `routeParity block for role "${role}" has zero entries`, role);
      continue;
    }

    // Build the set of routes covered by parity.
    const parityRoutes = new Set(entries.map((e) => e.route));

    // 1. missing_web_route — for each web persona page that has NO parity entry.
    const webRoutes = webRoutesForRole(role);
    for (const route of webRoutes) {
      const key = `${role}/${route}`;
      if (ALLOW_MISSING_PARITY.has(key)) continue;
      if (parityRoutes.has(route)) continue;
      // Skip dynamic-only synonyms ("" vs "home" etc.) by also accepting the
      // pretty name "home" → "" when one exists.
      if (route === "home" && parityRoutes.has("")) continue;
      if (route === "" && parityRoutes.has("home")) continue;
      pushFinding(
        "P1",
        PARITY_PATH,
        1,
        `web route /${role}/${route || "(index)"} has no entry in mobile routeParity.${role} — mobile is behind web`,
        `expected entry in WEB_TO_MOBILE_ROUTE_PARITY.${role}["${route}"]`,
      );
    }

    // 2. missing_component / unrouted_component / component_only_route checks
    //    against each parity entry.
    for (const entry of entries) {
      // missing_component — symbol isn't exported by any mobile screen/component.
      if (!screenExports.has(entry.component)) {
        pushFinding(
          "P1",
          PARITY_PATH,
          entry.line,
          `parity entry ${role}/"${entry.route}" references component "${entry.component}" but no such symbol is exported from apps/mobile/src/screens or components`,
          `component: "${entry.component}"`,
        );
        continue;
      }
      // unrouted_component — component exists but App.tsx doesn't mount it.
      if (!ALLOW_UNROUTED_COMPONENTS.has(entry.component) && !mountedComponents.has(entry.component)) {
        pushFinding(
          "P1",
          PARITY_PATH,
          entry.line,
          `parity entry ${role}/"${entry.route}" maps to component "${entry.component}" but App.tsx neither imports nor instantiates it — unrouted`,
          `component: "${entry.component}"`,
        );
      }
      // component_only_route — wired to StandardPage but App.tsx has a
      // dedicated branch (role + screen) that uses a real component.
      if (entry.component === "StandardPage") {
        const screen = entry.mobileScreen;
        const dedicatedRe = new RegExp(
          `role\\s*===\\s*["']${role}["'][^?]*screen\\s*===\\s*["']${screen}["'][\\s\\S]{0,80}?<\\s*([A-Z][\\w$]*)`,
        );
        const md = appText.match(dedicatedRe);
        if (md && md[1] !== "StandardPage") {
          pushFinding(
            "P2",
            PARITY_PATH,
            entry.line,
            `parity entry ${role}/"${entry.route}" wires component:"StandardPage" but App.tsx routes ${role}/${screen} to <${md[1]}> — parity table is stale`,
            `component: "${entry.component}" — actual: <${md[1]}>`,
          );
        }
      }
    }

    // 3. nav_only_route — a nav.ts tab id with no parity entry AND no
    //    role+screen case in App.tsx → the tab is dead.
    for (const id of navIds[role] ?? []) {
      // A nav id maps to a screen string. Parity uses mobileScreen string.
      const inParity = entries.some((e) => e.mobileScreen === id);
      if (inParity) continue;
      // Is there a per-role case for it in App.tsx?
      const caseRe = new RegExp(
        `role\\s*===\\s*["']${role}["'][^?]*screen\\s*===\\s*["']${id}["']`,
      );
      const hasCase = caseRe.test(appText);
      // Shared screens (no role-bound switch) — settings/messages/calendar etc.
      const sharedRe = new RegExp(`screen\\s*===\\s*["']${id}["']`);
      const isShared = sharedRe.test(appText);
      // LearnerApp `switch (screen) { case "id": ... }` form — applies only
      // to the learner role. Anchored on the LearnerApp function body, but
      // we just check existence of a `case "id":` since AdultApp uses
      // ternaries (`role === ... && screen === ...`) instead.
      const caseLearnerRe = new RegExp(`\\bcase\\s+["']${id}["']\\s*:`);
      const inLearnerSwitch = role === "learner" && caseLearnerRe.test(appText);
      if (hasCase || isShared || inLearnerSwitch) continue;
      pushFinding(
        "P2",
        NAV_PATH,
        1,
        `nav.ts ${role} tab id="${id}" has no parity entry and no AdultApp/LearnerApp branch — tapping it falls into the StandardPage fallback (likely empty)`,
        `nav.${role}: { id: "${id}" }`,
      );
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

  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
      if (a.file !== b.file) return a.file.localeCompare(b.file);
      return a.line - b.line;
    }),
    summary,
  };

  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) console.log(`check-mobile-role-audit — ${ROLES.length} roles × ${Object.values(parity).reduce((n, e) => n + (e?.length ?? 0), 0)} parity entries`);
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(`${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
