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
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stageAdaptiveFindings } from "./learner-stage-guardrails.mjs";
import process from "node:process";
import { fileURLToPath } from "node:url";

// fileURLToPath, not URL.pathname: on Windows the latter yields "/C:/…" which
// path.resolve treats as relative-to-drive-root, so ROOT pointed nowhere and
// every guarded file was reported MISSING.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_NAME = "check-adaptive-no-bypass";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const findings = stageAdaptiveFindings();
const failures = findings.map((finding) => `${finding.file}: ${finding.message}`);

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

// 7. Devin mission WS1/WS3/WS4/WS5 (red-team review Oct 2026, R02–R07): the
//    ONE instruction contract is built BEFORE content selection, every serve
//    is checked against it, the resolver reports a truthful target status,
//    authored selection is objective-first, the generator forwards the
//    contract to ai-svc and keys the cache on its grounding bundle, the
//    sequencer reads the canonical per-skill evidence state, and the
//    web-local lesson mirror is gated out of production.
mustContain(
  "services/learning-svc/src/routes/lesson-shell.ts",
  [
    "buildLessonInstructionContract(",
    "checkLessonConformance(",
    "deriveSkillEvidenceState(",
    "masteredSkillIdsFrom(",
    // CC4: the completion's snapshot scores moved into the shared
    // completion-effects module (Shell, Studio and the reconciler); the Shell
    // must still call it, and the module must still read the evidence state.
    "deriveRecommendationSignalContext(",
    "instructionContract,",
    "objective: instructionContract",
  ],
  "every lesson is bound to a LessonInstructionContract before selection, checked against it, and sequenced on the canonical per-skill evidence state (no any-session>=70 / best-ever shortcuts)",
);
mustContain(
  "services/learning-svc/src/services/lesson-completion-effects.ts",
  ["deriveSkillEvidenceState(", "snapshotScoresFrom("],
  "completion snapshot scores come from the canonical per-skill evidence state (no any-session>=70 / best-ever shortcuts)",
);
mustContain(
  "packages/pedagogy/src/adaptive/curriculum-target.ts",
  ['targetStatus = "bridge_only"', "creditsTargetGrade: targetStatus === \"validated\""],
  "the resolver must label a below-target skill as a bridge, never relabel it as the target-grade objective (R02)",
);
mustContain(
  "services/learning-svc/src/services/adaptive-lesson-planner.ts",
  ['curriculumTarget?.targetStatus === "bridge_only"', "instructionContract: args.instructionContract"],
  "the planner lists a bridge_only skill as a bridge and persists the contract on the plan row",
);
mustContain(
  "packages/lesson-shell/src/select.ts",
  ["skillCodeMatchesSkill(", 'objectiveBinding: objective ? "unbound" : "no_contract"'],
  "authored selection is objective-first and labels a band-only pick as unbound (tutor + band is not alignment)",
);
mustContain(
  "services/learning-svc/src/services/lesson-script-generator.ts",
  ["export function scriptGroundingKey(", "curriculumContextFor(cell)", "eq(generatedLessonScripts.groundingKey, scriptGroundingKey(cell))", "cached_inputs_mismatch", "required_sources_missing"],
  "generation forwards the contract's curriculum context to ai-svc, keys the cache on the grounding bundle, verifies cache hits against original inputs, and refuses required-sources cells with nothing pinned (R03/R04)",
);
mustContain(
  "services/learning-svc/src/services/scaffold-fading.ts",
  ["FADE_MIN_ITEMS_PER_SESSION", "PROGRESSION_POLICY"],
  "scaffold fading reads the shared progression policy and requires a minimum evidence volume (R07)",
);
mustContain(
  "services/brain-svc/src/brain_svc/services/inbox.py",
  ["FADE_MIN_ITEMS_PER_SESSION", "FADE_MIN_ITEMS_ACROSS_STREAK"],
  "the brain-svc owner fold mirrors the same evidence floor as learning-svc (one policy, two runtimes)",
);
mustContain(
  "apps/web/src/server/services/lesson-shell/store.ts",
  ["webLocalLessonServeDecision()", "learning_service_unavailable"],
  "the web-local lesson mirror (no planner / no contract) must refuse production learners unless an operator explicitly opted in (R05)",
);
mustContain(
  "packages/pedagogy/src/__tests__/r02-target-bridge-relabel.test.ts",
  ['expect(target.targetStatus).toBe("bridge_only")'],
  "the R02 reproduction must stay executable",
);
mustContain(
  "services/learning-svc/tests/r07-skill-evidence-state.test.ts",
  ['assert.equal(fractions.status, "regressed")'],
  "the R07 regression reproduction must stay executable",
);

// 8. Child-Profile Adaptive Teaching pack (Oct 2026, A01–A07):
//    - A01/R6: the per-serve qualification decision replaces the global-only
//      enforcement check, and an invalid setting fails CLOSED;
//    - A04: homework runs the same planner/contract path (planHomeworkSupport
//      — the contract block is no longer gated on lesson mode);
//    - A05: the sequencer treats missing graph nodes as unresolved and the
//      planner bridges through the bounded prerequisite walk;
//    - A06/R4: help signals resolve through the deterministic action policy
//      and the /adapt route persists versioned revisions;
//    - A07: the governing profile lookup is typed (temporary failure is a
//      recoverable state, never "planning without accommodations").
mustContain(
  "services/learning-svc/src/routes/lesson-shell.ts",
  [
    "decideServingQualification(",
    "lookupGoverningProfile(",
    "planHomeworkSupport(",
    "profile_temporarily_unavailable",
    "persistPrerequisiteFrontier(",
    "/api/learning/lesson-shell/:sessionId/adapt",
    "decideAdaptiveAction(",
    "lessonShellPlanRevisions",
  ],
  "every serve (lesson and homework) is planned from a typed governing-profile lookup, checked under the per-serve qualification policy, persists its prerequisite frontier, and help signals change instruction through the versioned action policy",
);
mustContain(
  "services/learning-svc/src/services/instruction-contract-enforcement.ts",
  ['return { mode: "enforce", source: "invalid" }', "qualified_cell_always_enforces"],
  "an invalid enforcement value fails closed, and a qualified cell always enforces (A01)",
);
mustContain(
  "services/learning-svc/src/services/skill-sequencer.ts",
  ['if (!p) return "unresolved";', '"prerequisite-assumed-provisional"'],
  "a missing graph node is unresolved, never satisfied, and a below-band assumption is recorded as provisional (A05)",
);
mustContain(
  "services/learning-svc/src/services/adaptive-lesson-planner.ts",
  ["walkPrerequisites(", "prerequisiteWalk"],
  "the planner bridges through the bounded, evidence-driven prerequisite walk (A05)",
);
mustContain(
  "services/learning-svc/tests/a05-prerequisite-walk-planner.test.ts",
  ['assert.equal(teach[0], "aivo.sci.living-things")'],
  "the J3 below-band drill-down reproduction must stay executable",
);

// 6. The negative guarantees must stay tested.
mustContain(
  "packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts",
  ["no input by which access evidence can lower the target", "AAC response mode never reduces"],
  "the never-lower and AAC-is-not-comprehension guarantees must stay pinned",
);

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
