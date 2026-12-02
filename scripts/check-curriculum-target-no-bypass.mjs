#!/usr/bin/env node
/**
 * Curriculum-target no-bypass release gate (syllabus-sync WS16).
 *
 * The syllabus-sync promise dies quietly when any lesson path stops
 * consulting the canonical instructional-target plane — a refactor drops
 * one call and learners silently get generic content labeled as
 * class-aligned again. This gate makes that a CI failure, not an
 * archaeology finding. Checks are structural (source invariants);
 * behaviour is covered by the DB-backed suites
 * (lesson-shell-curriculum.test.ts, instructional-target parity tests,
 * brain-svc resolver hardening).
 *
 * The eight structural requirements:
 *   1. the primary Lesson Shell resolves the canonical instructional
 *      target BEFORE lesson selection;
 *   2. the exact canonical target reaches the adaptive planner (and the
 *      planner preserves it — never replaces it with a generic next skill);
 *   3. the Lesson Shell persists curriculum version/unit/objectives,
 *      pacing, effective-date, and the resolution hash;
 *   4. web and mobile drive the SAME Lesson Shell prepare contract
 *      (the shared useLessonSession machine);
 *   5. general sessions and the Lesson Shell share ONE decision plane
 *      (services/instructional-target.ts);
 *   6. no NEW runtime call site reads legacy curriculum_uploads as
 *      authoritative (allowlisted legacy/deprecation sites only);
 *   7. learner-facing "class plan" claims derive from curriculumSource
 *      vocabulary, never from mere school affiliation;
 *   8. holiday-plan activities launch through the canonical Lesson Shell
 *      with the item pinned server-side.
 */
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_NAME = "check-curriculum-target-no-bypass";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const failures = [];
const findings = [];

function fail(file, message) {
  failures.push(`${file}: ${message}`);
  findings.push({ severity: "P1", file, line: 1, message });
}

function mustContain(file, needles, why) {
  const p = path.join(ROOT, file);
  if (!existsSync(p)) {
    fail(file, `MISSING FILE — ${why}`);
    return;
  }
  const src = readFileSync(p, "utf8");
  for (const needle of needles) {
    if (!src.includes(needle)) fail(file, `missing \`${needle}\` — ${why}`);
  }
}

// ---------------------------------------------------------------------------
// 1 + 2 — the Lesson Shell resolves the canonical target first and hands the
// EXACT target to the planner; the pedagogy resolver preserves it.
// ---------------------------------------------------------------------------
mustContain(
  "services/learning-svc/src/routes/lesson-shell.ts",
  ["resolveInstructionalTarget(", "canonicalCurriculumTarget:", "canonicalForPlanner"],
  "the primary Lesson Shell must resolve the canonical instructional target before selection and pass it to the adaptive planner",
);
mustContain(
  "packages/pedagogy/src/adaptive/curriculum-target.ts",
  [
    // The preserve rule: a supplied canonical target survives; internal
    // graph resolution enriches, never replaces.
    "const canonicalGrade = canonicalUsable ? (canonical?.gradeTarget ?? null) : null;",
    "modified?.grade ?? canonicalGrade ?? input.targetGrade ?? input.enrolledGrade;",
  ],
  "resolveCurriculumTarget must PRESERVE a supplied canonical target (enrich, never replace)",
);

// ---------------------------------------------------------------------------
// 3 — persisted provenance pins (all ten curriculum columns + the hash).
// ---------------------------------------------------------------------------
mustContain(
  "services/learning-svc/src/routes/lesson-shell.ts",
  [
    "schoolingMode: targetBundle.provenance.schoolingMode",
    "deliveryMode: targetBundle.provenance.deliveryMode",
    "pacingPlanId: targetBundle.provenance.pacingPlanId",
    "pacingWeekId: targetBundle.provenance.pacingWeekId",
    "effectiveDate: targetBundle.provenance.effectiveDate",
    "curriculumVersionId",
    "curriculumUnitId",
    "curriculumObjectiveIds",
    "curriculumSource",
    "curriculumProvenance",
  ],
  "every Lesson Shell session must persist the full curriculum/pacing/effective-date provenance",
);
mustContain(
  "services/learning-svc/src/services/instructional-target.ts",
  ["resolutionHash"],
  "the resolution hash must be stamped so the exact decision can be reconciled later",
);

// ---------------------------------------------------------------------------
// 4 — web and mobile drive the same prepare contract.
// ---------------------------------------------------------------------------
mustContain(
  "apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx",
  ['import { useLessonSession } from "@/lib/lesson-shell/useLessonSession";'],
  "the web Lesson Shell must use the shared useLessonSession prepare contract",
);
mustContain(
  "apps/mobile/src/screens/TutorStage.tsx",
  ['import { useLearnerStageSession as useLessonSession } from "@/lib/lesson-shell/useLearnerStageSession";'],
  "the mobile TutorStage must use the SAME shared useLessonSession prepare contract as web",
);
mustContain(
  "apps/web/src/lib/lesson-shell/useLearnerStageSession.ts",
  ['import { useLessonSession } from "./useLessonSession";', "const authority = useLessonSession("],
  "the presentation adapter must delegate to the canonical Lesson Shell authority",
);

// ---------------------------------------------------------------------------
// 5 — one decision plane: sessions.ts and lesson-shell.ts both import the
// shared instructional-target service (no divergent local precedence).
// ---------------------------------------------------------------------------
mustContain(
  "services/learning-svc/src/routes/sessions.ts",
  ['from "../services/instructional-target.js"'],
  "general sessions must share the ONE instructional-target decision plane",
);
mustContain(
  "services/learning-svc/src/routes/lesson-shell.ts",
  ['from "../services/instructional-target.js"'],
  "the Lesson Shell must share the ONE instructional-target decision plane",
);

// ---------------------------------------------------------------------------
// 6 — no NEW runtime call site treats legacy curriculum_uploads as
// authoritative. The allowlist is the documented legacy surface: the
// deprecated write/read APIs (sunset headers), the flag-gated tutor
// fallback, the reconciliation tooling, and storage-usage accounting.
// Any other production reference is a regression.
// ---------------------------------------------------------------------------
const LEGACY_ALLOWLIST = new Set([
  "services/tutor-svc/src/routes/curriculum.ts", // deprecated write APIs (Deprecation/Sunset headers)
  "services/tutor-svc/src/lib/curriculum-context.ts", // flag-gated legacy fallback (legacy_supplemental)
  "services/tutor-svc/src/routes/chat.ts", // resolver-first; legacy read behind the fallback flag
  "services/tutor-svc/src/routes/homework.ts", // resolver-first; legacy read behind the fallback flag
  "services/family-svc/src/routes/curriculum-hub.ts", // hub labels the legacy tier, never "connected"
  "services/identity-svc/src/routes/district.ts", // storage-usage byte accounting only
  "packages/db/scripts/curriculum-legacy-reconcile.mjs", // the reconciliation tool itself
]);

// The caller checks each root exists. A path below it came from a listing and
// may have been removed since (scripts/ci/listed-files.mjs).
function* walk(dir, list = readdirSync) {
  for (const entry of list(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry.startsWith(".")) continue;
    const p = path.join(dir, entry);
    const st = statListed(p);
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) yield* walk(p, readListedDir);
    else if (/\.(ts|tsx|mjs)$/.test(entry) && !/\.(test|spec)\./.test(entry) && !p.includes(`${path.sep}test`)) yield p;
  }
}

for (const base of ["services", "apps"]) {
  const abs = path.join(ROOT, base);
  if (!existsSync(abs)) continue;
  for (const file of walk(abs)) {
    const rel = path.relative(ROOT, file).split(path.sep).join("/");
    if (LEGACY_ALLOWLIST.has(rel)) continue;
    const src = readListedFile(file);
    if (src === null) continue; // listed, then removed: nothing to scan
    if (src.includes("curriculumUploads") || src.includes("curriculum_uploads")) {
      // Comments that merely DESCRIBE the legacy cutover are fine; code
      // references are not. Strip comments before judging.
      const code = src
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "")
        .replace(/^\s*\*.*$/gm, "");
      if (code.includes("curriculumUploads") || code.includes("curriculum_uploads")) {
        fail(rel, "references legacy curriculum_uploads outside the documented legacy allowlist — the canonical curriculum lifecycle is the only authoritative store");
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 7 — "class plan" claims derive from curriculumSource vocabulary, never
// from school affiliation alone. The learner-safe source whitelist is the
// structural anchor on BOTH platforms (drift-locked mirrors).
// ---------------------------------------------------------------------------
mustContain(
  "apps/web/src/components/learner/lesson-shell/WhyLessonChip.tsx",
  ["CLASS_PLAN_SOURCES"],
  "learner class-plan claims must derive from the curriculumSource whitelist, never school affiliation",
);
mustContain(
  "apps/mobile/src/lib/whyLessonChip.ts",
  ["CLASS_PLAN_SOURCES"],
  "the mobile mirror must keep the same curriculumSource whitelist",
);

// ---------------------------------------------------------------------------
// 8 — holiday-plan activities launch through the canonical Lesson Shell
// with the item validated and pinned SERVER-side, and completion commits
// the durable mark before any celebration.
// ---------------------------------------------------------------------------
mustContain(
  "services/learning-svc/src/routes/lesson-shell.ts",
  ["holidayPlanItemId", "markHolidayPlanItem("],
  "holiday launches must pin the parent-approved item server-side and auto-mark completion durably",
);
mustContain(
  "apps/web/src/components/learner/HolidayTodayCard.tsx",
  ["/learner/stage/", "holidayItem="],
  "the web holiday card must launch through the canonical Lesson Shell route",
);
mustContain(
  "apps/mobile/src/components/HolidayTodayCard.tsx",
  ['navigate("stage"', "holidayItem: item.id"],
  "the mobile holiday card must launch through the canonical TutorStage with the item pinned",
);

// ---------------------------------------------------------------------------
// Findings + verdict (house convention: findings file + zero-tolerance exit).
// ---------------------------------------------------------------------------
const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings, summary }, null, 2) + "\n");

if (failures.length > 0) {
  console.error("✗ curriculum-target no-bypass gate FAILED:\n");
  for (const f of failures) console.error("  - " + f);
  console.error(
    "\nA lesson path appears to have been disconnected from the canonical " +
      "instructional-target plane (or a provenance pin / legacy guard was " +
      "removed). Fix the wiring, do not delete the check.",
  );
  process.exit(1);
}
console.log(
  "✓ curriculum-target no-bypass gate passed (canonical resolution, planner preservation, provenance pins, one decision plane, web/mobile parity, legacy guard, honest claims, holiday launches)",
);
