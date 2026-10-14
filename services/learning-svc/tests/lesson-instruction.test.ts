import { test } from "node:test";
import assert from "node:assert/strict";
import { contentInstructionKey, instructionContractIssues, lessonInstructionDigest, matchesInstructionScope,
  type LessonInstructionScope } from "@aivo/aivo-intelligence-contracts";
import { resolveCurriculumTarget } from "@aivo/pedagogy";
import { composeLesson, deriveAdaptationProfile, conformLessonToInstruction, independentMasteryEstimate, type LessonTemplate } from "@aivo/lesson-shell";
import { planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";
import { graphsForSubject } from "../src/services/skill-sequencer.js";
import { validateGeneratedTemplate } from "../src/services/lesson-script-generator.js";

export const scopeFixture = (): LessonInstructionScope => ({
  profileRevision: { id: "revision-1", version: 1 },
  consent: { id: "consent-1", tenantId: "tenant-1", subjectId: "learner-1", granted: true, revokedAt: null,
    purpose: "runtime-personalization", effectiveFrom: "2026-01-01T00:00:00.000Z" },
  curriculum: { authority: "synthetic-test-authority", versionId: "version-1", digest: `sha256:${"a".repeat(64)}`,
    unitId: "unit-1", objectiveId: "objective-1", standardCodes: ["6.RP.A.2"], path: "enrolled", authorization: null },
  instructionLanguage: "en", targetLanguage: null,
  domain: { state: "not_assessed", estimate: null, uncertainty: null, sufficiency: null, observedAt: null, freshness: "unknown", evidenceIds: [] },
  requiredSources: [{ id: "source-1", digest: "sha256:fixture", authority: "synthetic-test-authority" }],
  qualification: { scope: "math:6:en", status: "unqualified", evidenceId: null },
  decidedAt: "2026-10-14T00:00:00.000Z",
});

export function planFixture(overrides: Record<string, unknown> = {}) {
  return planAdaptiveLesson({ learnerId: "learner-1", tenantId: "tenant-1", tutorSlug: "nova", subject: "math",
    alignment: { grade_band: "6", delivery_levels: { math: "4" } }, learnerGradeLevel: "6", functioningLevel: "STANDARD",
    activeAccommodations: ["directions_read_aloud"], scaffoldLevels: null, masteredSkillIds: new Set(), recentSkillIds: new Set(),
    accessProfile: { readingAccessLevel: "2" }, profileRevision: { id: "revision-1", profileVersion: 1 },
    canonicalCurriculumTarget: { curriculumVersionId: "version-1", unitId: "unit-1", objectiveId: "objective-1", objectiveText: "Find unit rates", gradeTarget: "6", framework: "US-CCSS", standardCodes: ["6.RP.A.2"], skillRefs: [] },
    instructionScope: scopeFixture(), ...overrides,
  } as any)!;
}

test("R02: lower-grade graph objective cannot be relabelled as an enrolled-grade target", () => {
  assert.throws(() => resolveCurriculumTarget({ subjectId: "math", enrolledGrade: "6", skill: {
    id: "fractions-4", title: "Equivalent fractions", gradeBand: "4", frameworkRefs: [{ framework: "US-CCSS", code: "4.NF.A.1" }],
  } }), /curriculum_target_unresolved/);
});

test("planner constructs bound contract with separate reading demand before content selection", () => {
  const p = planFixture();
  assert.ok(p.instructionContract, JSON.stringify(p.unresolved));
  assert.equal(p.instructionContract.target.grade, "6");
  assert.equal(p.instructionContract.access.readingDemand, "2");
  assert.equal(p.instructionContract.target.objective, "Find unit rates");
  assert.deepEqual(instructionContractIssues(p.instructionContract), []);
});

test("missing target or authorization produces actionable unresolved state, not authored credit", () => {
  const p = planFixture({ canonicalCurriculumTarget: null, subject: "unmapped-subject" });
  assert.equal(p.instructionContract, null);
  assert.ok(p.unresolved?.reasons.includes("validated_target_missing"));
  assert.match(p.unresolved!.remediation, /published/);
  assert.equal(planFixture({ instructionScope: null }).instructionContract, null);
  assert.equal(planFixture({ canonicalCurriculumTarget: null }).instructionContract, null);
  assert.deepEqual(instructionContractIssues({} as any), ["malformed_contract"]);
});

test("digest deterministic across JSON persistence/key order and identity-bound", () => {
  const c = planFixture().instructionContract!;
  assert.equal(lessonInstructionDigest(JSON.parse(JSON.stringify(c))), c.digest);
  assert.equal(lessonInstructionDigest(Object.fromEntries(Object.entries(c).reverse()) as any), c.digest);
  for (const changed of [{ ...c, tenantId: "other" }, { ...c, learnerId: "other" },
    { ...c, scope: { ...c.scope, profileRevision: { id: "new", version: 2 } } }]) {
    assert.notEqual(lessonInstructionDigest(changed), c.digest);
  }
  assert.equal(matchesInstructionScope(c, { tenantId: c.tenantId, learnerId: c.learnerId, profileRevisionId: "revision-1", profileRevisionVersion: 1, consentId: "consent-1" }, "2026-10-14T00:00:00.000Z"), true);
  assert.equal(matchesInstructionScope(c, { tenantId: "other", learnerId: c.learnerId, profileRevisionId: "revision-1", profileRevisionVersion: 1, consentId: "consent-1" }, c.scope.decidedAt), false);
  assert.equal(matchesInstructionScope(c, { tenantId: c.tenantId, learnerId: c.learnerId, profileRevisionId: "revision-1", profileRevisionVersion: 2, consentId: "consent-1" }, c.scope.decidedAt), false);
});

test("consent expiry/revocation, wrong profile/learner/tenant cannot bind a contract", () => {
  for (const consent of [{ granted: false }, { revokedAt: "2026-10-13T00:00:00.000Z" }, { tenantId: "wrong" },
    { subjectId: "wrong" }, { effectiveUntil: "2026-10-13T00:00:00.000Z" }, { effectiveFrom: "invalid" }]) {
    const s = scopeFixture(); Object.assign(s.consent, consent);
    assert.equal(planFixture({ instructionScope: s }).instructionContract, null);
  }
  assert.equal(planFixture({ profileRevision: { id: "wrong", profileVersion: 1 } }).instructionContract, null);
});

test("modified target is distinguishable and requires an adult authorization record", () => {
  const s = scopeFixture(); s.curriculum.path = "authorized_modified";
  const canonical = { ...planFixture().curriculumTarget, curriculumVersionId: "version-1", unitId: "unit-1", objectiveId: "objective-1", objectiveText: "Find unit rates", standardCodes: ["6.RP.A.2"], gradeTarget: "4" };
  assert.equal(planFixture({ instructionScope: s, canonicalCurriculumTarget: canonical }).instructionContract, null);
  s.curriculum.authorization = { id: "authorization-1", actorId: "adult-1", kind: "iep", reason: "Synthetic authorized alternate objective fixture" };
  const c = planFixture({ instructionScope: s, canonicalCurriculumTarget: canonical }).instructionContract!;
  assert.ok(c);
  assert.equal(c.target.grade, "4"); assert.equal(c.scope.curriculum.path, "authorized_modified");
  assert.equal(c.scope.curriculum.authorization?.actorId, "adult-1");
});

test("prerequisite bridge does not replace graph target and never earns target credit", () => {
  const target = graphsForSubject("math").flatMap(g => g.skills).find(s => s.prerequisites?.length && s.gradeBand !== "PRE_K")!;
  assert.ok(target);
  const s = scopeFixture(); s.curriculum.standardCodes = [target.frameworkRefs?.[0]?.code ?? target.id];
  const p = planFixture({ alignment: { grade_band: target.gradeBand }, learnerGradeLevel: target.gradeBand, instructionScope: s,
    canonicalCurriculumTarget: { curriculumVersionId: "version-1", unitId: "unit-1", objectiveId: "objective-1", objectiveText: target.title,
      gradeTarget: target.gradeBand, standardCodes: s.curriculum.standardCodes, skillRefs: [target.id] } });
  assert.equal(p.instructionContract?.target.skillId, target.id, JSON.stringify(p.unresolved));
  assert.ok(p.prerequisiteBridge.length);
  assert.ok(p.instructionContract!.objectives.filter(o => o.role === "bridge").every(o => !o.targetCredit && o.skillId !== target.id));
  assert.equal(independentMasteryEstimate({ steps: [{ id: "bridge", instruction: { role: "bridge" } }] } as any,
    { masteryStart: 0, outcomes: [{ stepId: "bridge", masteryDelta: 25, result: "correct" }] } as any), 0);
});

test("content identity changes for objective/digest/access/language, not learner identity", () => {
  const c = planFixture().instructionContract!;
  assert.equal(contentInstructionKey({ ...c, learnerId: "another" }), contentInstructionKey(c));
  const modified = { ...c, scope: { ...c.scope, curriculum: { ...c.scope.curriculum, path: "authorized_modified" as const,
    authorization: { id: "a1", actorId: "adult-1", kind: "parent" as const, reason: "Private authorization reason" } } } };
  assert.notEqual(contentInstructionKey({ ...modified, scope: { ...modified.scope, curriculum: { ...modified.scope.curriculum,
    authorization: { ...modified.scope.curriculum.authorization, id: "a2", actorId: "adult-2", reason: "Another private reason" } } } }), contentInstructionKey(modified));
  for (const changed of [{ ...c, tenantId: "private-source-other-tenant" }, { ...c, target: { ...c.target, objective: "Different objective" } },
    { ...c, access: { ...c.access, responseModes: ["switch"] } },
    { ...c, scope: { ...c.scope, curriculum: { ...c.scope.curriculum, digest: "changed" } } },
    { ...c, scope: { ...c.scope, targetLanguage: "es" } }]) assert.notEqual(contentInstructionKey(changed), contentInstructionKey(c));
});

test("generated legacy/unbound template cannot be stamped with a contract", () => {
  const c = planFixture().instructionContract!;
  assert.equal(validateGeneratedTemplate({ skillCode: c.target.skillId }, { instructionContract: c } as any), null);
  assert.equal(conformLessonToInstruction({ skillCode: c.target.skillId, lesson: { steps: [] } } as any, c), null);
});

test("ordered bridge objectives keep zero target credit and visible labels after composition", () => {
  const c = planFixture().instructionContract!;
  c.objectives.unshift({ role: "bridge", skillId: "prerequisite", objective: "Share equally", targetCredit: false });
  c.digest = lessonInstructionDigest(c);
  const template: LessonTemplate = { id: "fixture", tutorSlug: "nova", skillCode: c.target.skillId, version: 1, difficultyBand: "below_grade",
    instructionKey: contentInstructionKey(c), lesson: { title: "Rates", why: "Share books.", already: [], byEnd: "Find a rate.", objective: c.target.objective,
      skillCode: c.target.skillId, nextUp: "Try again.", homeworkTie: null, steps: [
        { id: "welcome", kind: "welcome", stage: "ready", prompt: "Let's find a rate.", hints: [] },
        { id: "bridge", kind: "mcq", stage: "practice", prompt: "Share books.", simplePrompt: "Share.", difficultyTier: "challenge", hints: [], choices: [{ t: "2", correct: true }],
          masteryDelta: 20, isCheck: true, instruction: { role: "bridge", skillId: "prerequisite", objectiveId: "prerequisite" } },
        { id: "target", kind: "mcq", stage: "show", prompt: "Find a rate.", hints: [], choices: [{ t: "4", correct: true }], isCheck: true,
          instruction: { role: "target", skillId: c.target.skillId, objectiveId: c.scope.curriculum.objectiveId } },
        { id: "reflect", kind: "reflect", stage: "reflect", prompt: "How did it feel?", hints: [] },
      ] } };
  const composed = composeLesson({ template: conformLessonToInstruction(template, c)!, adaptation: deriveAdaptationProfile({ learnerTenantId: "tenant-1", tutorSlug: "nova", brain: { functioning_level_profile: { level: "SUPPORTED" } } }), mode: "lesson", scaffold: { level: 3 } });
  const final = conformLessonToInstruction({ ...template, lesson: composed.lesson }, c)!;
  assert.ok(final.lesson.steps[1].prompt.startsWith("Bridge: "));
  assert.equal(final.lesson.steps[1].masteryDelta, 0);
  assert.equal(final.lesson.steps[1].isCheck, false);
  assert.equal(conformLessonToInstruction({ ...template, lesson: { ...template.lesson, steps: [...template.lesson.steps].reverse() } }, c), null);
});
