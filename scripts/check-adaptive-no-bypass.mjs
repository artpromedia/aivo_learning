#!/usr/bin/env node
/**
 * Adaptive no-bypass release gate (Correction Initiative §21 Phase 8).
 *
 * The promise dies quietly when a lesson path stops consulting the adaptive
 * planner — a refactor drops one call and every learner silently gets
 * static, unleveled content again. This gate makes that a CI failure, not
 * an archaeology finding.
 *
 * Checks are deliberately structural (source invariants), not behavioural —
 * behaviour is covered by the golden-path suite; this catches the wiring
 * being deleted.
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// fileURLToPath, not URL.pathname: on Windows the latter yields "/C:/…" which
// path.resolve treats as relative-to-drive-root, so ROOT pointed nowhere and
// every guarded file was reported MISSING.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_NAME = "check-adaptive-no-bypass";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const failures = [];
const findings = [];

function mustContain(file, needles, why) {
  const p = path.join(ROOT, file);
  if (!existsSync(p)) {
    failures.push(`${file}: MISSING FILE — ${why}`);
    findings.push({ severity: "P1", file, line: 1, message: `MISSING FILE — ${why}` });
    return;
  }
  const src = readFileSync(p, "utf8");
  for (const needle of needles) {
    if (!src.includes(needle)) {
      failures.push(`${file}: missing \`${needle}\` — ${why}`);
      findings.push({ severity: "P1", file, line: 1, message: `missing \`${needle}\` — ${why}` });
    }
  }
}

// 1. The lesson-shell prepare path must run the adaptive planner and hand
//    its scaffold rung to composition, and forward the access plan to
//    generation. No lesson-mode path may bypass the planner.
mustContain(
  "services/learning-svc/src/routes/lesson-shell.ts",
  ["planAdaptiveLesson(", "persistAdaptiveLessonPlan(", "scaffold: { level: scaffoldLevel }", "access_plan: adaptivePlan.accessPlan", "persistMasteryEvidence("],
  "every lesson must flow through the adaptive planner, persist its plan, and record honest mastery evidence",
);

// 2. The planner must be assembled from the canonical resolvers — the
//    three-concept separation is not optional.
mustContain(
  "services/learning-svc/src/services/adaptive-lesson-planner.ts",
  ["resolveAccessLevel(", "resolveCurriculumTarget(", "adaptiveExplainabilityEvents", "classifyMasteryOutcome"],
  "the planner is the assembly of curriculum target × access plan × mastery evidence with persisted explanations",
);

// 3. The curriculum target resolver must remain constructionally unable to
//    lower the target from access evidence.
mustContain(
  "packages/pedagogy/src/adaptive/curriculum-target.ts",
  ["authorizedModifiedTarget", "input.targetGrade ?? input.enrolledGrade"],
  "only an authorized modification may move the target off the enrolled grade",
);

// 4. The generated-lesson pipeline must keep the two-axis instruction and
//    forced skill codes (the LLM never picks the standard).
mustContain(
  "services/learning-svc/src/services/lesson-script-generator.ts",
  ["validateGeneratedTemplate", "skillCode: cell.skillCode"],
  "generated scripts are schema-validated and the standard is forced, never model-chosen",
);
mustContain(
  "services/ai-svc/src/ai_svc/services/prompt_builder.py",
  ["Aligned to {grade_target} grade objectives", "Delivered at {delivery_level} comprehension level"],
  "the two-axis leveling instruction is the promise itself",
);

// 5. The executable definition of done must exist and pin the canonical
//    scenario's key assertions.
mustContain(
  "services/learning-svc/tests/golden-path-adaptive.test.ts",
  ['grade_target, "4"', 'delivery_level, "2"'],
  "the canonical Grade-4-target / Grade-2-access scenario must stay executable",
);

// 6. The negative guarantees must stay tested.
mustContain(
  "packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts",
  ["no input by which access evidence can lower the target", "AAC response mode never reduces"],
  "the never-lower and AAC-is-not-comprehension guarantees must stay pinned",
);

// Production entry points, not only the service's planner import.
mustContain("apps/web/src/lib/api/lesson-shell.ts",
  ['if (svcPath.startsWith("/api/learning/lesson-shell/")) return viaSvc;'],
  "web and mobile must never change session authority after transport loss");
mustContain("apps/web/src/app/api/lesson-shell/prepare/route.ts", ["canonicalPrepare(req"], "local prepare must forward to canonical planning");
mustContain("apps/web/src/server/services/lesson-shell/local-runtime.ts", ['["development", "test"]', "canonical_learning_required"], "local runtime must explicitly prohibit production even if flags are enabled");
function filesUnder(dir) {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? filesUnder(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]);
}
for (const file of filesUnder("apps/web/src/app/api/lesson-shell")) {
  if (file.endsWith("/route.ts") && !file.endsWith("/prepare/route.ts")) {
    mustContain(file, ["assertLocalLessonRuntime();"], "every legacy local route must fail closed before accessing local sessions");
  }
}
mustContain("apps/mobile/babel.config.js", ['"@": "../../apps/web/src"'], "mobile must resolve the shared canonical transport");
mustContain("apps/mobile/src/screens/TutorStage.tsx", ['from "@/lib/lesson-shell/useLessonSession"', "prepareIntentStore: secureKeyValueStore", "session.recovery.kind"], "mobile must use the real recovery state machine and durable prepare identity");
for (const file of filesUnder("apps/mobile/src").filter(file => /\.[jt]sx?$/.test(file))) {
  const src = readFileSync(path.join(ROOT, file), "utf8");
  if (/(?:from\s*|import\s*\()["'][^"']*(?:server\/services\/lesson-shell|adaptive-lesson-planner|derive-adaptation-profile)[^"']*["']/.test(src)) {
    failures.push(`${file}: mobile imports a server/local planner`);
    findings.push({ severity: "P1", file, line: 1, message: "Mobile cannot own local planning or learning evidence" });
  }
}

const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings, summary }, null, 2) + "\n");

if (failures.length > 0) {
  console.error("✗ adaptive no-bypass gate FAILED:\n");
  for (const f of failures) console.error("  - " + f);
  console.error(
    "\nA lesson path appears to have been disconnected from the adaptive planner " +
      "(or a guarantee test was removed). This gate protects the core product " +
      "promise — fix the wiring, do not delete the check.",
  );
  process.exit(1);
}
console.log("✓ adaptive no-bypass gate passed (planner wiring, resolver guarantees, canonical scenario intact)");
