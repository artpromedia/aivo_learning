#!/usr/bin/env node
/**
 * check-caregiver-scope.mjs  (gate key: caregiver:scope-runtime)
 *
 * RS-P0-01 regression gate. A caregiver's reach is defined by their ACCEPTED
 * access grants (the canonical CaregiverScope model), NEVER by a parent-roster
 * read keyed on the caregiver's own user id. This gate fails the release if any
 * caregiver-ROUTED mobile screen re-introduces the leak.
 *
 * It is a RUNTIME-topology check, not a text grep of the whole tree:
 *   1. Reads apps/mobile/src/nav.ts for the caregiver tab ids.
 *   2. Reads apps/mobile/App.tsx and resolves, for every caregiver-reachable
 *      `screen === "<id>"` branch, the screen component it renders and that
 *      component's source file (via App.tsx's import map).
 *   3. For each such file:
 *        P0 caregiver_roster_leak — the file calls `api.listLearnersForParent`
 *           (or bare `listLearnersForParent(`) directly. A caregiver-routed
 *           surface must resolve learners through the role-aware resolver
 *           (`useGuardianLearners`) or the grant resolver (`listCaregiverLearners`).
 *        P1 missing_canonical_resolver — a per-learner caregiver surface neither
 *           uses `useGuardianLearners` nor imports `@mobile/caregiverScope`, so
 *           its learner scope is unverifiable.
 *   4. Verifies the resolver itself (components/LearnerPicker.tsx) stays
 *      role-aware: it must branch on `isCaregiver`, resolve caregivers via
 *      `listCaregiverLearners`, and reach `listLearnersForParent` ONLY on the
 *      non-caregiver branch.
 *        P0 resolver_not_role_aware — the resolver lost its caregiver branch.
 *
 * Output / flags / exit semantics match the rest of the audit harness.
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

const SCRIPT_NAME = "check-caregiver-scope";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const MOBILE = "apps/mobile";
const NAV_PATH = `${MOBILE}/src/nav.ts`;
const APP_PATH = `${MOBILE}/App.tsx`;
const RESOLVER_PATH = `${MOBILE}/src/components/LearnerPicker.tsx`;

// The canonical role-aware resolver is ALLOWED to reach listLearnersForParent
// on its non-caregiver branch — that is its job. Every other caregiver-routed
// file must go through it. Keep this list to the single resolver.
const RESOLVER_ALLOWLIST = new Set([RESOLVER_PATH]);

// Per-learner caregiver surfaces that MUST show a canonical resolver. These are
// the screens that render learner-scoped data for caregivers; a screen that only
// shows account-level content (Settings, Messages) is not required to.
const PER_LEARNER_SURFACES = new Set([
  "ParentSessions",
  "ParentCalendar",
  "ParentNotifications",
  "GuardianProgress",
  "Resources",
  "RoleReports",
  "CaregiverHome",
  "CaregiverAssignments",
  "CaregiverGoals",
]);

const findings = [];
function push(severity, file, line, message, evidence) {
  findings.push({ severity, file, line, message, evidence: evidence || "" });
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function lineOf(text, idx) {
  return text.slice(0, idx).split("\n").length;
}

function run() {
  const navText = read(NAV_PATH);
  const appText = read(APP_PATH);

  // 1. caregiver tab ids
  const cgBlock = navText.match(/caregiver:\s*\[([\s\S]*?)\]/);
  const navIds = cgBlock ? [...cgBlock[1].matchAll(/id:\s*"([^"]+)"/g)].map((m) => m[1]) : [];

  // Also pick up any screen App.tsx routes for the caregiver role even if it is
  // not a top-level tab (e.g. notifications is reachable via deep link).
  const appCgIds = [
    ...appText.matchAll(/role\s*===\s*"caregiver"[^?]*?screen\s*===\s*"([^"]+)"/g),
  ].map((m) => m[1]);
  const appSharedCgIds = [
    ...appText.matchAll(
      /\(\s*role\s*===\s*"parent"\s*\|\|\s*role\s*===\s*"caregiver"\s*\)\s*&&\s*screen\s*===\s*"([^"]+)"/g,
    ),
  ].map((m) => m[1]);
  const ids = [...new Set([...navIds, ...appCgIds, ...appSharedCgIds])];

  // 2. App.tsx import map: symbol -> file
  const importMap = {};
  for (const m of appText.matchAll(
    /import\s+\{([^}]+)\}\s+from\s+"(@mobile\/(?:screens|components)\/[^"]+)"/g,
  )) {
    const file = m[2].replace("@mobile/", `${MOBILE}/src/`) + ".tsx";
    for (const sym of m[1].split(",").map((s) => s.trim()).filter(Boolean)) {
      importMap[sym] = file;
    }
  }

  // Resolve each caregiver-reachable id to its component file.
  const routed = new Map(); // file -> Set(component names)
  for (const id of ids) {
    // Find every `screen === "<id>"` branch reachable for caregiver.
    const re = new RegExp(
      `(role[^?\\n]*?)?screen\\s*===\\s*"${id}"\\s*\\?\\s*<([A-Z][A-Za-z0-9_]*)`,
      "g",
    );
    for (const m of appText.matchAll(re)) {
      const guard = m[1] || "";
      const comp = m[2];
      // reachable for caregiver iff: guard mentions caregiver, OR guard has no
      // role restriction at all (shared/unconditional route).
      const roleGuarded = /role\s*===/.test(guard);
      const mentionsCaregiver = /"caregiver"/.test(guard);
      if (roleGuarded && !mentionsCaregiver) continue;
      const file = importMap[comp];
      if (!file) continue;
      if (!routed.has(file)) routed.set(file, new Set());
      routed.get(file).add(comp);
    }
  }

  // 3. Inspect each caregiver-routed file.
  const surfacesSeen = new Set();
  for (const [file, comps] of routed) {
    for (const c of comps) surfacesSeen.add(c);
    let src;
    try {
      src = read(file);
    } catch {
      continue; // resolved to a non-existent file — mobile:role-audit owns that
    }
    if (!RESOLVER_ALLOWLIST.has(file)) {
      const leak = src.match(/\blistLearnersForParent\s*\(/);
      if (leak) {
        push(
          "P0",
          file,
          lineOf(src, leak.index),
          `caregiver-routed screen (${[...comps].join(", ")}) calls listLearnersForParent — a caregiver's learners must come from ACCEPTED access grants (useGuardianLearners / listCaregiverLearners), never the parent roster`,
          "listLearnersForParent(",
        );
      }
    }
    // PR3-P1-07: no silent first-item learner selection on caregiver-routed
    // surfaces. A grant/learner collection indexed at [0] to derive the active
    // learner is an implicit cross-learner read — the canonical policy
    // (useGuardianLearners) requires an EXPLICIT pick when multiple grants
    // exist. A single-grant auto-select (guarded by `length === 1` on the
    // same statement) is the one allowed shape.
    if (!RESOLVER_ALLOWLIST.has(file)) {
      for (const pin of src.matchAll(/\b(\w*[gG]rant\w*|list)\s*(?:\.data)?\??\.?\[0\][^;\n]*learnerId/g)) {
        const lineStart = src.lastIndexOf("\n", pin.index) + 1;
        const lineEnd = src.indexOf("\n", pin.index);
        const line = src.slice(lineStart, lineEnd < 0 ? undefined : lineEnd);
        if (/length\s*===\s*1/.test(line)) continue; // explicit single-grant auto-select
        push(
          "P1",
          file,
          lineOf(src, pin.index),
          `caregiver-routed screen (${[...comps].join(", ")}) silently pins the first granted learner (\`${pin[0].slice(0, 60)}\`) — multiple grants require an explicit selection via the canonical resolver/switcher`,
          pin[0].slice(0, 80),
        );
      }
    }
    // Per-learner caregiver surfaces must show a canonical resolver.
    for (const c of comps) {
      if (!PER_LEARNER_SURFACES.has(c)) continue;
      const usesResolver =
        /useGuardianLearners\s*\(/.test(src) ||
        /listCaregiverLearners/.test(src) ||
        /getCaregiverEffective/.test(src) ||
        /caregiverScope/.test(src);
      if (!usesResolver) {
        push(
          "P1",
          file,
          1,
          `per-learner caregiver surface ${c} does not use the canonical learner resolver (useGuardianLearners / caregiverScope) — its caregiver scope is unverifiable`,
          c,
        );
      }
    }
  }

  // 4. Resolver integrity.
  try {
    const resolver = read(RESOLVER_PATH);
    const hasCaregiverBranch = /listCaregiverLearners/.test(resolver) && /isCaregiver/.test(resolver);
    // listLearnersForParent must be reached only past an isCaregiver short-circuit.
    const safeParentBranch = /isCaregiver\s*\?[\s\S]{0,80}?:\s*api\.listLearnersForParent/.test(resolver);
    if (!hasCaregiverBranch || !safeParentBranch) {
      push(
        "P0",
        RESOLVER_PATH,
        1,
        "the role-aware learner resolver lost its caregiver branch — it must resolve caregivers via listCaregiverLearners and reach listLearnersForParent only on the non-caregiver branch",
        "useGuardianLearners",
      );
    }
  } catch {
    push("P0", RESOLVER_PATH, 1, "the canonical learner resolver (LearnerPicker.tsx) is missing");
  }

  // Report.
  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const k = `${f.file}:${f.line}:${f.severity}:${f.message}`;
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(f);
  }
  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped.sort((a, b) =>
      a.severity !== b.severity
        ? a.severity.localeCompare(b.severity)
        : a.file !== b.file
          ? a.file.localeCompare(b.file)
          : a.line - b.line,
    ),
    summary,
  };

  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      console.log(
        `check-caregiver-scope — ${ids.length} caregiver routes → ${routed.size} routed files, ${surfacesSeen.size} components inspected`,
      );
    }
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    console.log(`${fail ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
