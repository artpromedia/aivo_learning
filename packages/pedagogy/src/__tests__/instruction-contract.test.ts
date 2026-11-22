/**
 * LessonInstructionContract — pure, deterministic, digestable; conformance
 * is a verdict per check, never an implied pass (Devin mission WS1).
 */
import { describe, it, expect } from "vitest";
import {
  buildLessonInstructionContract,
  checkLessonConformance,
  contentAccessFingerprint,
  graphSkillIdsMatchSkill,
  skillCodeMatchesSkill,
  type BuildLessonInstructionContractInput,
} from "../adaptive/instruction-contract.js";
import { resolveCurriculumTarget } from "../adaptive/curriculum-target.js";
import type { AccessPlan } from "../adaptive/types.js";

const PLAN: AccessPlan = {
  languageComplexity: "4",
  readingDemand: "4",
  visualSupport: "moderate",
  audioSupport: true,
  responseMode: "touch",
  choiceCount: 3,
  stepSize: "small",
  examplesRequired: 2,
  hintPolicy: "after_first_error",
  promptHierarchy: ["model", "prompt", "independent"],
  breakPolicy: "frequent",
  estimatedSessionLengthMinutes: 15,
  scaffoldLevel: "moderate",
};

const RATIOS = {
  id: "ccss-math.6.RP.A.2",
  title: "Understand unit rate",
  description: "Use ratio reasoning to solve unit-rate problems.",
  gradeBand: "6",
  prerequisites: ["ccss-math.4.NF.A.1"],
  frameworkRefs: [{ framework: "CCSS-Math", code: "6.RP.A.2" }],
};
const FRACTIONS4 = {
  id: "ccss-math.4.NF.A.1",
  title: "Explain equivalent fractions using visual models",
  gradeBand: "4",
  prerequisites: [],
  frameworkRefs: [{ framework: "CCSS-Math", code: "4.NF.A.1" }],
};

function baseInput(overrides: Partial<BuildLessonInstructionContractInput> = {}): BuildLessonInstructionContractInput {
  const target = resolveCurriculumTarget({ subjectId: "Mathematics", enrolledGrade: "6", skill: RATIOS, graphFramework: "CCSS-Math" });
  return {
    builtAt: "2026-10-15T10:00:00.000Z",
    scope: {
      tenantId: "t1", learnerId: "l1", tutorSlug: "nova", subject: "Math", subjectKey: "math", mode: "lesson",
      profileRevisionId: "rev-1", profileVersion: 3, profileReviewStatus: "approved",
      brainStateId: "b1", brainVersion: 7, brainApprovalStatus: "approved", consentEffective: true,
    },
    curriculum: { target, enrolledGrade: "6", targetGrade: "6", deliveryLevel: "4", gradeTargetSource: "alignment_subject" },
    skills: {
      targetSkill: { id: RATIOS.id, title: RATIOS.title, gradeBand: "6", standardCode: "6.RP.A.2" },
      bridgeSkills: [{ id: FRACTIONS4.id, title: FRACTIONS4.title, gradeBand: "4", standardCode: "4.NF.A.1", reason: "needed for Understand unit rate" }],
    },
    knowledge: { state: "provisional", independentBand: "4", supportedBand: "5", instructionalBand: "4", sufficiency: "provisional", assessedAt: "2026-10-01T00:00:00.000Z" },
    access: { plan: PLAN, requiredAccommodations: ["read_aloud"], activeAccommodations: ["read_aloud", "extra_time"], scaffoldRung: 2 },
    language: { instructionLanguage: "en", requestedInstructionLanguage: "es", fallbackApplied: true, fallbackReason: "not_certified" },
    sequence: { scoringMode: "graded" },
    provenance: { plannerVersion: "adaptive-planner/1", sequencerVersion: "skill-sequencer/2", selectionReasonCodes: ["in-window"], scriptMode: "authored_only" },
    ...overrides,
  };
}

describe("buildLessonInstructionContract", () => {
  it("is deterministic: same inputs → same digest; any bound field changes it", () => {
    const a = buildLessonInstructionContract(baseInput());
    const b = buildLessonInstructionContract(baseInput());
    expect(a.digest).toBe(b.digest);
    expect(a.digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    const c = buildLessonInstructionContract(baseInput({ curriculum: { ...baseInput().curriculum, curriculumVersionId: "cv-2" } }));
    expect(c.digest).not.toBe(a.digest);
    const d = buildLessonInstructionContract(baseInput({ access: { ...baseInput().access, plan: { ...PLAN, readingDemand: "2" } } }));
    expect(d.digest).not.toBe(a.digest);
  });

  it("keeps target and bridge objectives separate; only the target credits the grade", () => {
    const c = buildLessonInstructionContract(baseInput());
    expect(c.curriculum.targetStatus).toBe("validated");
    expect(c.sequence.objectives.map((o) => o.kind)).toEqual(["bridge", "target"]);
    expect(c.sequence.objectives[0]!.creditsTarget).toBe(false);
    expect(c.sequence.objectives[1]!.creditsTarget).toBe(true);
    expect(c.sequence.objectives[1]!.gradeBand).toBe("6");
  });

  it("R02: a bridge_only target lists the bound skill as a bridge and binds NO target objective", () => {
    const target = resolveCurriculumTarget({ subjectId: "Mathematics", enrolledGrade: "6", skill: FRACTIONS4, graphFramework: "CCSS-Math" });
    const c = buildLessonInstructionContract(
      baseInput({
        curriculum: { target, enrolledGrade: "6", targetGrade: "6", deliveryLevel: "4", gradeTargetSource: "alignment" },
        skills: { targetSkill: { id: FRACTIONS4.id, title: FRACTIONS4.title, gradeBand: "4", standardCode: "4.NF.A.1" }, bridgeSkills: [] },
      }),
    );
    expect(c.curriculum.targetStatus).toBe("bridge_only");
    expect(c.curriculum.targetGrade).toBe("6");
    expect(c.curriculum.objectiveGradeBand).toBe("4");
    expect(c.skills.bridgeSkills.map((b) => b.id)).toEqual([FRACTIONS4.id]);
    expect(c.sequence.objectives.every((o) => o.kind === "bridge" && !o.creditsTarget)).toBe(true);
    expect(c.curriculum.remediation).toBe("pin_canonical_objective_or_sequence_on_grade_skill");
  });

  it("separates reading demand, knowledge estimate, language of instruction and target language", () => {
    const c = buildLessonInstructionContract(baseInput({ language: { instructionLanguage: "en", targetLanguage: "es" } }));
    expect(c.access.readingDemand).toBe("4");
    expect(c.curriculum.targetGrade).toBe("6");
    expect(c.knowledge.state).toBe("provisional");
    expect(c.knowledge.freshnessDays).toBe(14);
    expect(c.language.languagePair).toBe("en->es");
    expect(c.access.requiredAccommodations).toEqual(["read_aloud"]);
    expect(c.sequence.progressionPolicy.approvalStatus).toBe("pending_owner_approval");
  });

  it("content access fingerprint ignores composition-only fields and carries no learner identity", () => {
    const a = contentAccessFingerprint(PLAN);
    const b = contentAccessFingerprint({ ...PLAN, breakPolicy: "minimal", estimatedSessionLengthMinutes: 40, scaffoldLevel: "light" });
    expect(a).toBe(b);
    expect(contentAccessFingerprint({ ...PLAN, responseMode: "aac" })).not.toBe(a);
  });
});

describe("checkLessonConformance", () => {
  it("passes a served target in the instruction language; bridge serve gets no target credit", () => {
    const c = buildLessonInstructionContract(baseInput());
    const target = checkLessonConformance(c, { skillCode: "6.RP.A.2 — Unit rate", locale: "en", contentSource: "authored", measuredReadabilityGrade: 4.2 });
    expect(target.servedRole).toBe("target");
    expect(target.hardFailure).toBe(false);
    expect(target.checks.find((k) => k.check === "target_grade_credit")?.verdict).toBe("pass");
    const bridge = checkLessonConformance(c, { skillCode: "ccss-math.4.NF.A.1", locale: "en", contentSource: "authored", measuredReadabilityGrade: 3.9 });
    expect(bridge.servedRole).toBe("bridge");
    expect(bridge.checks.find((k) => k.check === "target_grade_credit")?.verdict).toBe("not_applicable");
  });

  it("fails an unrelated authored skill (tutor + band is not objective alignment) and a wrong language", () => {
    const c = buildLessonInstructionContract(baseInput());
    const r = checkLessonConformance(c, { skillCode: "3.NF.d", locale: "es", contentSource: "authored", measuredReadabilityGrade: 4 });
    expect(r.servedRole).toBe("unbound");
    expect(r.hardFailure).toBe(true);
    expect(r.checks.find((k) => k.check === "objective_binding")?.verdict).toBe("fail");
    expect(r.checks.find((k) => k.check === "instruction_language")?.verdict).toBe("fail");
  });

  it("missing checks are unresolved, never passes: unmeasured readability, canonical objective, required sources", () => {
    const c = buildLessonInstructionContract(
      baseInput({
        curriculum: { ...baseInput().curriculum, curriculumVersionId: "cv-1", objectiveId: "obj-1" },
        sources: { required: true, pinned: [{ sourceId: "chunk-1", contentHash: "sha256:" + "a".repeat(64) }], authorizationScope: "tenant", qualification: { cellState: "unsupported", cellRef: null } },
      }),
    );
    const r = checkLessonConformance(c, { skillCode: "6.RP.A.2", locale: "en", contentSource: "generated" });
    const by = Object.fromEntries(r.checks.map((k) => [k.check, k.verdict]));
    expect(by.reading_demand).toBe("unresolved");
    expect(by.objective_equivalence).toBe("unresolved");
    expect(by.required_sources).toBe("unresolved");
    expect(r.hardFailure).toBe(false);
    expect(r.fullyVerified).toBe(false);
  });

  it("skill-code matching understands authored '<code> — title', graph ids and standard codes", () => {
    const skill = { id: "ccss-math.4.NF.A.1", title: "x", gradeBand: "4", standardCode: "4.NF.A.1" };
    expect(skillCodeMatchesSkill("4.NF.A.1 — Equivalent fractions", skill)).toBe(true);
    expect(skillCodeMatchesSkill("ccss-math.4.NF.A.1", skill)).toBe(true);
    expect(skillCodeMatchesSkill("4.nf.a.1", skill)).toBe(true);
    expect(skillCodeMatchesSkill("3.NF.d", skill)).toBe(false);
  });

  it("BX01: a template's declared graphSkillIds bind as target even when the display skillCode does not", () => {
    const c = buildLessonInstructionContract(baseInput());
    // Display code matches nothing; the declared graph id IS the bound target.
    const r = checkLessonConformance(c, {
      skillCode: "ELA.3.R.7",
      graphSkillIds: ["ccss-math.6.RP.A.2"],
      locale: "en",
      contentSource: "authored",
      measuredReadabilityGrade: 4.2,
    });
    expect(r.servedRole).toBe("target");
    expect(r.checks.find((k) => k.check === "objective_binding")?.verdict).toBe("pass");
    // A graph id naming a bridge binds as bridge.
    const b = checkLessonConformance(c, {
      skillCode: "ELA.3.R.7",
      graphSkillIds: ["ccss-math.4.NF.A.1"],
      locale: "en",
      contentSource: "authored",
      measuredReadabilityGrade: 4.2,
    });
    expect(b.servedRole).toBe("bridge");
    // Unrelated graph ids stay honestly unbound.
    const u = checkLessonConformance(c, {
      skillCode: "ELA.3.R.7",
      graphSkillIds: ["ngss.3-LS1-1"],
      locale: "en",
      contentSource: "authored",
      measuredReadabilityGrade: 4.2,
    });
    expect(u.servedRole).toBe("unbound");
  });

  it("graphSkillIdsMatchSkill is exact-id or standard-code equality, never a suffix heuristic", () => {
    const skill = { id: "ccss-math.4.NF.A.1", title: "x", gradeBand: "4", standardCode: "4.NF.A.1" };
    expect(graphSkillIdsMatchSkill(["ccss-math.4.NF.A.1"], skill)).toBe(true);
    expect(graphSkillIdsMatchSkill(["CCSS-MATH.4.NF.A.1"], skill)).toBe(true);
    expect(graphSkillIdsMatchSkill(["4.NF.A.1"], skill)).toBe(true); // standard code
    expect(graphSkillIdsMatchSkill(["other.4.NF.A.1.x"], skill)).toBe(false);
    expect(graphSkillIdsMatchSkill([], skill)).toBe(false);
    expect(graphSkillIdsMatchSkill(null, skill)).toBe(false);
  });

  it("the hyphenated namespace spelling binds the catalogue's dotted id (and only the first segment is read that way)", () => {
    const catalogue = { id: "ccss.math.1.nbt.a.1", title: "x", gradeBand: "1", standardCode: null };
    expect(graphSkillIdsMatchSkill(["ccss-math.1.NBT.A.1"], catalogue)).toBe(true);
    expect(graphSkillIdsMatchSkill(["ccss-math.1.NBT.A.2"], catalogue)).toBe(false);
    const dotted = { id: "aivo.art.k.mix-two-primaries", title: "x", gradeBand: "K", standardCode: null };
    expect(graphSkillIdsMatchSkill(["aivo.art.k.mix.two-primaries"], dotted)).toBe(false);
    expect(graphSkillIdsMatchSkill(["AIVO.art.k.mix-two-primaries"], dotted)).toBe(true);
  });
});
