/**
 * `teaching-contract/1` builder. These tests pin what the contract exists
 * to guarantee, and they produce the shared golden corpus the Python twin
 * (ai-svc `tests/test_teaching_contract_parity.py`) is checked against:
 *
 *  - every Pre-K spelling a producer emits is PRE_K, never K, and an
 *    unknown age is null — never a substituted grade;
 *  - K and Pre-K, and grade 6 and grade 12, are distinct contracts;
 *  - reading and writing (one tutor) and executive function and life skills
 *    (one tutor) are distinct subjects with their own levels;
 *  - a prerequisite bridge names its prerequisite AND keeps the grade-level
 *    target, and presentation stays at the enrolled grade;
 *  - a required support is carried with its authority, is never dropped,
 *    and one that cannot be delivered refuses the contract;
 *  - an unresolved grade or objective makes scoring unavailable.
 *
 * Regenerate the corpus after an intended change:
 *   UPDATE_TEACHING_CONTRACT_GOLDEN=1 pnpm --filter @aivo/pedagogy test
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  COURSE_REVIEW_STATUSES,
  ENROLLED_GRADE_SOURCES,
  EXACT_GRADES,
  PRIOR_RESPONSE_CLASSES,
  TEACHING_CONTRACT_ISSUE_CODES,
  TEACHING_OBJECTIVE_KINDS,
  TEACHING_PLAN_STATUSES,
  TEACHING_SCORING_MODES,
  TEACHING_SCORING_REASONS,
  TEACHING_SUBJECT_SOURCES,
  TEACHING_SUPPORT_AUTHORITIES,
  TEACHING_SUPPORT_ENFORCEMENTS,
  TUTOR_SUBJECTS,
  computeTeachingContractDigest,
  computeTeachingSupportsFingerprint,
  normalizeExactGrade,
  operationalBandForExactGrade,
  teachingContractCacheScope,
  teachingContractChanges,
  teachingContractIssues,
  teachingContractModelView,
  teachingContractReceiptView,
  isTeachingContractFresh,
  type TeachingContract,
} from "@aivo/aivo-intelligence-contracts";
import type { DomainPlacement } from "../adaptive/types.js";
import {
  resolveSubjectInstructionalContext,
  type GoverningProfileRevisionInput,
} from "../adaptive/instructional-context.js";
import {
  buildTeachingContract,
  unmappedSupportRef,
  type BuildTeachingContractInput,
} from "../adaptive/teaching-contract.js";

const AT = "2026-11-19T09:00:00Z";
const REVISION_ID = "6f1d3c2b-8a4e-4b7f-9c0d-1e2f3a4b5c6d";
const GOLDEN = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../aivo-intelligence-contracts/schemas/golden/teaching-contract.cases.json",
);

function placement(level: string, targetGrade: string): DomainPlacement {
  return {
    targetGrade,
    currentInstructionalLevel: level,
    currentIndependentLevel: level,
    currentSupportedLevel: level,
    confidence: null,
    evidenceSources: ["baseline"],
    lastUpdatedAt: AT,
  };
}

const sufficient = (domain: string) => ({
  domain,
  independentContexts: 3,
  contributorRoles: [],
  hasDirectEvidence: true,
  recencyDays: 5,
  level: "sufficient" as const,
});

interface Learner {
  /** Raw stored spelling of the enrolled grade (as a producer emits it). */
  storedGrade: string | null;
  placements?: Record<string, string>;
  access?: GoverningProfileRevisionInput["accessProfile"];
  approved?: boolean;
  required?: Array<{ token: string; authority: string }>;
  noneOnFileRequired?: Array<{ token: string; authority: string }>;
}

/** Resolve the v1 context exactly as a service loader would, then build. */
function build(
  learner: Learner,
  requestedSubject: string,
  extra: Partial<BuildTeachingContractInput> & { tutorKey?: string; objectiveSubject?: string } = {},
) {
  const approved = learner.approved !== false;
  const enrolledBand = learner.storedGrade ?? null;
  const targetGrade = normalizeExactGrade(enrolledBand);
  const band = targetGrade ? operationalBandForExactGrade(targetGrade) : null;
  const placements = Object.fromEntries(
    Object.entries(learner.placements ?? {}).map(([k, level]) => [k, placement(level, band ?? "K")]),
  );
  const revision: GoverningProfileRevisionInput | null = approved
    ? {
        id: REVISION_ID,
        profileVersion: 4,
        enrolledGrade: enrolledBand,
        targetCurriculumGrade: band,
        curriculumFramework: "US-CCSS",
        academicPlacements: placements,
        accessProfile: learner.access ?? { responseMode: "touch" },
        synthesisProfile: { evidenceSufficiency: Object.keys(placements).map(sufficient) },
      }
    : null;
  const context = resolveSubjectInstructionalContext({
    requestedSubject: extra.objectiveSubject ?? requestedSubject,
    learnerGradeLevel: enrolledBand,
    curriculumAlignment: band ? { grade_band: band, delivery_levels: learner.placements ?? {} } : null,
    governingRevision: revision,
    functioningLevel: "STANDARD",
    activeAccommodations: (learner.required ?? []).map((r) => r.token),
  });
  const { tutorKey, objectiveSubject, ...rest } = extra;
  return buildTeachingContract({
    resolvedAt: AT,
    context,
    subject: { requested: requestedSubject, tutorKey: tutorKey ?? null, objectiveSubject: objectiveSubject ?? null },
    enrolledGradeCandidates: [
      { value: revision?.enrolledGrade, source: "governed_revision" },
      { value: learner.storedGrade, source: "learner_record" },
    ],
    plan: approved
      ? { status: "approved", revisionId: REVISION_ID, profileVersion: 4, required: learner.required ?? [] }
      : { status: "none_on_file", ...(learner.noneOnFileRequired ? { required: learner.noneOnFileRequired } : {}) },
    ...rest,
  });
}

function ok(result: ReturnType<typeof build>): TeachingContract {
  if (!result.ok) throw new Error(`expected a contract, got ${result.code}: ${result.detail}`);
  return result.contract;
}

const MS_TARGET = "aivo.sci.g7.ecosystems-matter-energy";
const G5_PREREQ = "ngss.5-PS1-1";

/* ------------------------------ The corpus ----------------------------- */

const CASES: Array<{ id: string; description: string; contract: TeachingContract }> = [
  {
    id: "prek-art-play-observed",
    description: "Pre-K stored as `PreK`: enrolled PRE_K is preserved, delivery is the explicit K projection, nothing is scored without an objective.",
    contract: ok(build({ storedGrade: "PreK", approved: false }, "art", { tutorKey: "muse" })),
  },
  {
    id: "k-music-objective",
    description: "Kindergarten is not Pre-K: enrolled K with a bound curriculum objective is scored.",
    contract: ok(
      build({ storedGrade: "K" }, "music", {
        tutorKey: "cadence",
        objective: { kind: "enrolled_curriculum", targetObjectiveId: "u.music.aivo.dynamics.k.loud-soft", framework: "AIVO", jurisdiction: "US" },
      }),
    ),
  },
  {
    id: "g6-math-equations",
    description: "Grade 6 math at its own measured placement.",
    contract: ok(
      build({ storedGrade: "6", placements: { math: "6" } }, "math", {
        tutorKey: "nova",
        objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-math.6.EE.B.7", standardCode: "CCSS.MATH.CONTENT.6.EE.B.7", framework: "US-CCSS", jurisdiction: "US" },
      }),
    ),
  },
  {
    id: "g12-reading-argument",
    description: "Grade 12 reading: a different grade, subject and objective from grade 6 math.",
    contract: ok(
      build({ storedGrade: "12", placements: { reading: "12" } }, "reading", {
        tutorKey: "sage",
        objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-ela.11-12.RI.8", standardCode: "CCSS.ELA-LITERACY.RI.11-12.8", framework: "US-CCSS", jurisdiction: "US" },
        course: { id: "course.ela.english-12", version: "2026.1", reviewStatus: "unreviewed" },
      }),
    ),
  },
  {
    id: "g7-sage-reading-level-4",
    description: "One grade 7 learner, reading at level 4 (Sage).",
    contract: ok(build({ storedGrade: "7", placements: { reading: "4", writing: "6" } }, "reading", { tutorKey: "sage" })),
  },
  {
    id: "g7-sage-writing-level-6",
    description: "The SAME learner and tutor, writing at level 6: a separate subject with its own level.",
    contract: ok(build({ storedGrade: "7", placements: { reading: "4", writing: "6" } }, "writing", { tutorKey: "sage" })),
  },
  {
    id: "g7-sage-umbrella-label-requested",
    description: "The stored Sage umbrella label \"reading & writing\" is a legacy alias for reading: a request-sourced contract both languages must accept.",
    contract: ok(build({ storedGrade: "7", placements: { reading: "4", writing: "6" } }, "reading & writing", { tutorKey: "sage" })),
  },
  {
    id: "g8-compass-life",
    description: "Compass teaching life skills.",
    contract: ok(build({ storedGrade: "8" }, "life", { tutorKey: "compass" })),
  },
  {
    id: "g8-compass-executive-function",
    description: "Compass teaching executive function: not folded into life skills.",
    contract: ok(build({ storedGrade: "8" }, "executive-function", { tutorKey: "compass" })),
  },
  {
    id: "g7-science-bridge-to-g5",
    description: "Grade 7 science with a grade 5 prerequisite bridge: the prerequisite is taught, the grade 7 target and presentation are unchanged.",
    contract: ok(
      build({ storedGrade: "7" }, "science", {
        tutorKey: "spark",
        objective: {
          kind: "prerequisite_bridge",
          targetObjectiveId: MS_TARGET,
          prerequisiteId: G5_PREREQ,
          standardCode: "MS-LS2-3",
          framework: "NGSS",
          jurisdiction: "US",
          packId: "bundle.science.ecosystems.matter-energy",
          packVersion: "1",
          sourceDigest: `sha256:${"a".repeat(64)}`,
        },
        priorResponse: { class: "misconception", misconceptionId: "sci.matter.disappears" },
      }),
    ),
  },
  {
    id: "g7-science-return-to-target",
    description: "The same learner after the bridge: the grade 7 objective itself is taught and scored.",
    contract: ok(
      build({ storedGrade: "7" }, "science", {
        tutorKey: "spark",
        objective: {
          kind: "enrolled_curriculum",
          targetObjectiveId: MS_TARGET,
          standardCode: "MS-LS2-3",
          framework: "NGSS",
          jurisdiction: "US",
          packId: "bundle.science.ecosystems.matter-energy",
          packVersion: "1",
          sourceDigest: `sha256:${"a".repeat(64)}`,
        },
      }),
    ),
  },
  {
    id: "g11-social-studies-reading-support-g5",
    description: "Grade 11 learner with grade 5 reading demand: the high-school objective and presentation stay at grade 11.",
    contract: ok(
      build(
        { storedGrade: "11", placements: { reading: "5" }, access: { readingAccessLevel: "5", languageComplexityLevel: "5", audioSupportRequired: true, responseMode: "typing" }, required: [{ token: "read_aloud", authority: "iep" }] },
        "social-studies",
        { tutorKey: "chrono", objective: { kind: "enrolled_curriculum", targetObjectiveId: "c3.d2.his.14.9-12", standardCode: "D2.His.14.9-12", framework: "C3", jurisdiction: "US" } },
      ),
    ),
  },
  {
    id: "g4-approved-individualized-objective",
    description: "An explicitly approved individualized objective, attributed to its authority.",
    contract: ok(
      build({ storedGrade: "4", placements: { math: "2" } }, "math", {
        tutorKey: "nova",
        objective: { kind: "approved_individualized", targetObjectiveId: "iep.goal.math.add-within-100", individualizedAuthority: "iep" },
      }),
    ),
  },
  {
    id: "g3-required-aac-and-visual",
    description: "Required AAC, visual supports and reduced choices, each with its authority; AAC is deliverable through the allowed modes.",
    contract: ok(
      build(
        {
          storedGrade: "3",
          placements: { math: "3" },
          access: { responseMode: "aac", choiceCountMax: 2, visualSupportLevel: "high" },
          required: [
            { token: "aac", authority: "iep" },
            { token: "visual_supports", authority: "therapist" },
            { token: "reduced_choices", authority: "iep" },
            { token: "reduced_choices", authority: "teacher" },
          ],
        },
        "math",
        { tutorKey: "nova", objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-math.3.NF.A.3a" } },
      ),
    ),
  },
  {
    id: "unknown-age-no-plan",
    description: "No grade anywhere and no plan on file: enrolled grade is null and instructional proof is unavailable.",
    contract: ok(build({ storedGrade: null, approved: false }, "math", { tutorKey: "nova", objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-math.3.NF.A.3a" } })),
  },
  {
    id: "g5-science-unmeasured-subject",
    description: "A subject with no measured placement: not_applicable placement, delivered at the enrolled-grade policy band.",
    contract: ok(build({ storedGrade: "5", placements: { math: "3" } }, "science", { tutorKey: "spark" })),
  },
  {
    id: "g2-spanish-requested-english-served",
    description: "Spanish instruction requested, English served: both are recorded with the reason.",
    contract: ok(
      build({ storedGrade: "2" }, "reading", {
        tutorKey: "sage",
        language: { requestedInstruction: "es", actualInstruction: "en", requestedResponse: "es", actualResponse: "es", fallbackReason: "locale_not_qualified", englishProficiency: "wida-2" },
      }),
    ),
  },
  {
    id: "g1-starting-probe",
    description: "A policy-approved starting probe is served and never scored.",
    contract: ok(build({ storedGrade: "1" }, "math", { tutorKey: "nova", objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-math.1.OA.C.6" }, startingProbe: true })),
  },
  {
    id: "none-on-file-confirmed-iep-switch",
    description: "No approved profile on file, IEP-confirmed switch_access delivered on a compatible surface.",
    contract: ok(
      build(
        { storedGrade: "5", approved: false, noneOnFileRequired: [{ token: "switch_access", authority: "iep" }] },
        "math",
        { tutorKey: "nova", offeredResponseModes: ["touch", "switch"] },
      ),
    ),
  },
  {
    id: "none-on-file-confirmed-parent-aac",
    description: "No approved profile on file, parent-confirmed AAC delivered on a compatible surface.",
    contract: ok(
      build(
        { storedGrade: "4", approved: false, noneOnFileRequired: [{ token: "aac", authority: "parent" }] },
        "reading",
        { tutorKey: "sage", offeredResponseModes: ["touch", "aac"] },
      ),
    ),
  },
  {
    id: "none-on-file-mixed-mapped-and-unmapped",
    description: "No approved profile on file, confirmed mapped (read_aloud) and unmapped (visual_timer, first_then) supports carried together.",
    contract: ok(
      build(
        {
          storedGrade: "6",
          approved: false,
          noneOnFileRequired: [
            { token: "read_aloud", authority: "iep" },
            { token: "visual_timer", authority: "iep" },
            { token: "first_then", authority: "parent" },
          ],
        },
        "reading",
        { tutorKey: "sage", offeredResponseModes: ["touch", "typing"] },
      ),
    ),
  },
];

const byId = (id: string) => CASES.find((c) => c.id === id)!.contract;

/** Re-seal a mutated contract so only the intended rule fails. */
function mutate(base: TeachingContract, change: (draft: TeachingContract) => void, opts: { reseal?: boolean } = {}): TeachingContract {
  const draft = JSON.parse(JSON.stringify(base)) as TeachingContract;
  change(draft);
  if (opts.reseal !== false) {
    draft.supports.fingerprint = computeTeachingSupportsFingerprint(draft.supports);
    draft.digest = computeTeachingContractDigest(draft);
  }
  return draft;
}

const REJECT_CASES: Array<{ id: string; description: string; rule: string; contract: unknown }> = [
  {
    id: "tampered-after-sealing",
    description: "A delivery band edited after the digest was computed.",
    rule: "digest_mismatch",
    contract: mutate(byId("g6-math-equations"), (d) => void (d.grade.delivery = "3"), { reseal: false }),
  },
  {
    id: "presentation-lowered-to-delivery",
    description: "Grade 11 learner presented as grade 5 because the reading demand is 5.",
    rule: "presentation_not_enrolled_grade",
    contract: mutate(byId("g11-social-studies-reading-support-g5"), (d) => void (d.grade.presentation = "5")),
  },
  {
    id: "bridge-replaces-the-target",
    description: "A bridge whose return target is the prerequisite: the grade-level goal was dropped.",
    rule: "bridge_target_inconsistent",
    contract: mutate(byId("g7-science-bridge-to-g5"), (d) => void (d.objective.returnToTargetId = G5_PREREQ)),
  },
  {
    id: "bridge-without-prerequisite",
    description: "A bridge that names no prerequisite.",
    rule: "bridge_target_inconsistent",
    contract: mutate(byId("g7-science-bridge-to-g5"), (d) => void (d.objective.prerequisiteId = null)),
  },
  {
    id: "required-support-with-no-plan",
    description: "An unconfirmed (non-IEP/non-parent) required support on a contract with no approved plan to require it.",
    rule: "required_support_without_approved_plan",
    contract: mutate(byId("unknown-age-no-plan"), (d) => void d.supports.required.push({ key: "read_aloud", authorities: ["baseline"], enforcement: "client_acknowledged" })),
  },
  {
    id: "required-aac-with-typing-only",
    description: "AAC is required but typing is the only allowed response mode.",
    rule: "required_mode_unsupported",
    contract: mutate(byId("g3-required-aac-and-visual"), (d) => void (d.communication.allowedResponseModes = ["typing"])),
  },
  {
    id: "support-removed-fingerprint-kept",
    description: "A required support dropped while the old supports fingerprint is kept.",
    rule: "supports_fingerprint_mismatch",
    contract: (() => {
      const d = JSON.parse(JSON.stringify(byId("g3-required-aac-and-visual"))) as TeachingContract;
      d.supports.required = d.supports.required.filter((s) => s.key !== "visual_supports");
      d.digest = computeTeachingContractDigest(d);
      return d;
    })(),
  },
  {
    id: "individualized-objective-without-authority",
    description: "An individualized objective that names no approving authority.",
    rule: "individualized_objective_unauthorized",
    contract: mutate(byId("g4-approved-individualized-objective"), (d) => void (d.objective.individualizedAuthority = null)),
  },
  {
    id: "scored-with-unknown-age",
    description: "Scored evidence claimed for a learner whose enrolled grade is unresolved.",
    rule: "scoring_mode_inconsistent",
    contract: mutate(byId("unknown-age-no-plan"), (d) => void (d.scoring = { mode: "scored", reason: null })),
  },
  {
    id: "scored-without-objective",
    description: "Scored evidence claimed with no objective bound.",
    rule: "scoring_mode_inconsistent",
    contract: mutate(byId("g7-sage-reading-level-4"), (d) => void (d.scoring = { mode: "scored", reason: null })),
  },
  {
    id: "wrong-locale-unexplained",
    description: "Spanish requested, English served, no reason recorded.",
    rule: "language_fallback_unexplained",
    contract: mutate(byId("g2-spanish-requested-english-served"), (d) => void (d.language.fallbackReason = null)),
  },
  {
    id: "sage-teaching-math",
    description: "A tutor delivering a subject it does not own.",
    rule: "subject_not_owned_by_tutor",
    contract: mutate(byId("g6-math-equations"), (d) => void (d.subject.tutorKey = "sage")),
  },
  {
    id: "approved-plan-without-revision",
    description: "An approved plan that pins no revision.",
    rule: "plan_pin_mismatch",
    contract: mutate(byId("g6-math-equations"), (d) => void (d.plan.revisionId = null)),
  },
  {
    id: "free-text-in-support-key",
    description: "A sentence where a support catalogue key belongs: free text is rejected by shape.",
    rule: "structure_invalid",
    contract: mutate(byId("g3-required-aac-and-visual"), (d) => void (d.supports.required[0]!.key = "needs AAC because of her diagnosis")),
  },
  {
    id: "learner-name-smuggled",
    description: "An extra field carrying a learner name.",
    rule: "structure_invalid",
    contract: { ...byId("g6-math-equations"), learnerName: "Maya Patel" },
  },
  {
    id: "fractional-delivery-band",
    description: "A fractional delivery band is never an operational band.",
    rule: "structure_invalid",
    contract: mutate(byId("g6-math-equations"), (d) => void ((d.grade as { delivery: string }).delivery = "5.5")),
  },
];

/** Every Pre-K (and neighbouring) spelling found at a producer, with its exact grade. */
const GRADE_NORMALIZATIONS: Array<{ input: string | number | null; exactGrade: string | null }> = [
  ...["PRE_K", "PreK", "preK", "prek", "Pre-K", "pre-k", "PRE-K", "PK", "pk", "pre k", "Pre K", "preschool", "pre_k", "Pre-Kindergarten", "prekindergarten"].map((input) => ({ input, exactGrade: "PRE_K" })),
  ...["K", "k", "0", "Kindergarten", "KINDERGARTEN", "TK", "tk"].map((input) => ({ input, exactGrade: "K" })),
  { input: 0, exactGrade: "K" },
  { input: "1", exactGrade: "1" },
  { input: 3, exactGrade: "3" },
  { input: "Grade 7", exactGrade: "7" },
  { input: "grade 7", exactGrade: "7" },
  { input: "7th", exactGrade: "7" },
  { input: "7th grade", exactGrade: "7" },
  { input: "FIRST", exactGrade: "1" },
  { input: "twelfth", exactGrade: "12" },
  { input: "12", exactGrade: "12" },
  { input: " 6 ", exactGrade: "6" },
  { input: "13", exactGrade: null },
  { input: "5.5", exactGrade: null },
  { input: "", exactGrade: null },
  { input: null, exactGrade: null },
  { input: "unknown", exactGrade: null },
  { input: "SIXTH_PLUS", exactGrade: null },
  { input: "3-5", exactGrade: null },
  { input: "adult", exactGrade: null },
];

const CORPUS = {
  $comment:
    "Parity corpus for teaching-contract/1. Every cases[].contract must be accepted by teachingContractIssues (TypeScript) and by the Python twin; every rejectCases[].contract must be rejected with its `rule`; every gradeNormalizations row must normalize identically in both. Generated by packages/pedagogy/src/__tests__/teaching-contract.test.ts from real builder output — do not edit by hand.",
  version: 1,
  contractVersion: "teaching-contract/1",
  // The closed vocabularies, so a twin that restates them is diffed here.
  vocabulary: {
    exactGrades: EXACT_GRADES,
    subjectSources: TEACHING_SUBJECT_SOURCES,
    enrolledGradeSources: ENROLLED_GRADE_SOURCES,
    objectiveKinds: TEACHING_OBJECTIVE_KINDS,
    scoringModes: TEACHING_SCORING_MODES,
    scoringReasons: TEACHING_SCORING_REASONS,
    planStatuses: TEACHING_PLAN_STATUSES,
    supportAuthorities: TEACHING_SUPPORT_AUTHORITIES,
    supportEnforcements: TEACHING_SUPPORT_ENFORCEMENTS,
    priorResponseClasses: PRIOR_RESPONSE_CLASSES,
    courseReviewStatuses: COURSE_REVIEW_STATUSES,
    issueCodes: TEACHING_CONTRACT_ISSUE_CODES,
    tutorSubjects: TUTOR_SUBJECTS,
  },
  cases: CASES,
  rejectCases: REJECT_CASES,
  gradeNormalizations: GRADE_NORMALIZATIONS,
};

/* -------------------------------- Tests -------------------------------- */

describe("teaching contract — shared golden corpus", () => {
  it("every corpus case is a valid, self-sealed contract", () => {
    for (const c of CASES) {
      expect(teachingContractIssues(c.contract), c.id).toEqual([]);
      expect(c.contract.digest).toBe(computeTeachingContractDigest(c.contract));
      expect(c.contract.grade.presentation).toBe(c.contract.grade.enrolled);
    }
  });

  it("every reject case is rejected with exactly its rule", () => {
    for (const r of REJECT_CASES) {
      const codes = [...new Set(teachingContractIssues(r.contract).map((i) => i.code))];
      expect(codes, r.id).toEqual([r.rule]);
    }
  });

  it("matches the committed corpus the Python twin is pinned to", () => {
    const body = `${JSON.stringify(CORPUS, null, 2)}\n`;
    if (process.env.UPDATE_TEACHING_CONTRACT_GOLDEN === "1") writeFileSync(GOLDEN, body);
    expect(existsSync(GOLDEN), "run with UPDATE_TEACHING_CONTRACT_GOLDEN=1 to create the corpus").toBe(true);
    expect(readFileSync(GOLDEN, "utf8")).toBe(body);
  });
});

describe("exact grade — Pre-K aliases and unknown age", () => {
  it("normalizes every producer spelling of Pre-K to PRE_K, never to K", () => {
    for (const row of GRADE_NORMALIZATIONS) {
      expect(normalizeExactGrade(row.input), JSON.stringify(row.input)).toBe(row.exactGrade);
    }
  });

  it("returns null for an unknown age instead of a default grade", () => {
    for (const input of [null, undefined, "", "   ", "unknown", "13", "-1", {}, []]) {
      expect(normalizeExactGrade(input)).toBeNull();
    }
  });

  it("covers 14 individual grades and projects only Pre-K onto K for delivery", () => {
    expect(EXACT_GRADES).toHaveLength(14);
    expect(operationalBandForExactGrade("PRE_K")).toBe("K");
    for (const g of EXACT_GRADES.filter((x) => x !== "PRE_K")) expect(operationalBandForExactGrade(g)).toBe(g);
  });

  it("K and Pre-K are different contracts with the same delivery band", () => {
    const prek = ok(build({ storedGrade: "PRE_K", approved: false }, "art", { tutorKey: "muse" }));
    const k = ok(build({ storedGrade: "K", approved: false }, "art", { tutorKey: "muse" }));
    expect(prek.grade.enrolled).toBe("PRE_K");
    expect(k.grade.enrolled).toBe("K");
    expect(prek.grade.delivery).toBe("K");
    expect(k.grade.delivery).toBe("K");
    expect(prek.digest).not.toBe(k.digest);
    expect(teachingContractCacheScope(prek)).not.toBe(teachingContractCacheScope(k));
  });

  it("resolves the same exact grade from every stored Pre-K spelling", () => {
    const digests = ["PRE_K", "PreK", "Pre-K", "PK", "prek"].map((g) => ok(build({ storedGrade: g, approved: false }, "art", { tutorKey: "muse" })).grade.enrolled);
    expect(new Set(digests)).toEqual(new Set(["PRE_K"]));
  });

  it("an unknown age yields a contract whose instructional proof is unavailable", () => {
    const c = byId("unknown-age-no-plan");
    expect(c.grade.enrolled).toBeNull();
    expect(c.grade.enrolledSource).toBe("none");
    expect(c.scoring).toEqual({ mode: "unavailable", reason: "enrolled_grade_unresolved" });
  });
});

describe("subject — never derived from tutor identity", () => {
  it("keeps reading and writing separate for one learner and one tutor", () => {
    const reading = byId("g7-sage-reading-level-4");
    const writing = byId("g7-sage-writing-level-6");
    expect(reading.subject.id).toBe("reading");
    expect(writing.subject.id).toBe("writing");
    expect(reading.subject.tutorKey).toBe("sage");
    expect(writing.subject.tutorKey).toBe("sage");
    expect(reading.grade.enrolled).toBe("7");
    expect(writing.grade.enrolled).toBe("7");
    expect(reading.grade.delivery).toBe("4");
    expect(writing.grade.delivery).toBe("6");
    expect(teachingContractCacheScope(reading)).not.toBe(teachingContractCacheScope(writing));
  });

  it("keeps executive function and life skills separate", () => {
    expect(byId("g8-compass-life").subject.id).toBe("life");
    expect(byId("g8-compass-executive-function").subject.id).toBe("executive-function");
  });

  it("lets the objective's subject win over the request and the tutor default", () => {
    const c = ok(build({ storedGrade: "7", placements: { reading: "4", writing: "6" } }, "ela", { tutorKey: "sage", objectiveSubject: "writing" }));
    expect(c.subject).toMatchObject({ id: "writing", source: "objective", requested: "ela" });
  });

  it("labels a tutor default as a default", () => {
    const c = ok(build({ storedGrade: "7" }, "Marine Biology 101", { tutorKey: "sage" }));
    expect(c.subject).toMatchObject({ id: "reading", source: "tutor_default" });
  });

  it("refuses when no subject can be resolved", () => {
    const r = build({ storedGrade: "7" }, "Marine Biology 101");
    expect(r).toMatchObject({ ok: false, code: "subject_unresolved" });
  });
});

describe("grade 6 vs grade 12, and age-appropriate presentation", () => {
  it("produces distinct contracts for grade 6 and grade 12", () => {
    const g6 = byId("g6-math-equations");
    const g12 = byId("g12-reading-argument");
    expect(g6.grade.enrolled).toBe("6");
    expect(g12.grade.enrolled).toBe("12");
    expect(g6.objective.targetObjectiveId).not.toBe(g12.objective.targetObjectiveId);
    expect(teachingContractCacheScope(g6)).not.toBe(teachingContractCacheScope(g12));
  });

  it("keeps a grade 11 learner at grade 11 while the reading demand is grade 5", () => {
    const c = byId("g11-social-studies-reading-support-g5");
    expect(c.grade.enrolled).toBe("11");
    expect(c.grade.presentation).toBe("11");
    expect(c.grade.readingDemand).toBe("5");
    expect(c.objective.targetObjectiveId).toBe("c3.d2.his.14.9-12");
    expect(teachingContractModelView(c)).toMatchObject({ enrolledGrade: "11", readingDemand: "5", deliveryGrade: "11" });
  });
});

describe("prerequisite bridge — the grade-level target does not move", () => {
  it("names the prerequisite and returns to the unchanged grade 7 target", () => {
    const bridge = byId("g7-science-bridge-to-g5");
    expect(bridge.objective).toMatchObject({ kind: "prerequisite_bridge", prerequisiteId: G5_PREREQ, targetObjectiveId: MS_TARGET, returnToTargetId: MS_TARGET });
    expect(bridge.grade.enrolled).toBe("7");
    expect(bridge.grade.presentation).toBe("7");
    expect(teachingContractModelView(bridge)).toMatchObject({ prerequisiteId: G5_PREREQ, returnToTargetId: MS_TARGET, priorResponseClass: "misconception" });
  });

  it("the return phase is a different contract bound to the target itself", () => {
    const bridge = byId("g7-science-bridge-to-g5");
    const target = byId("g7-science-return-to-target");
    expect(target.objective).toMatchObject({ kind: "enrolled_curriculum", targetObjectiveId: MS_TARGET, prerequisiteId: null, returnToTargetId: null });
    expect(teachingContractCacheScope(bridge)).not.toBe(teachingContractCacheScope(target));
    expect(teachingContractChanges(bridge, target)).toContain("objective");
  });
});

describe("required supports — carried with authority, never weakened", () => {
  it("carries every required support with the authorities that require it", () => {
    const c = byId("g3-required-aac-and-visual");
    expect(c.supports.required).toEqual([
      { key: "aac", authorities: ["iep"], enforcement: "client_acknowledged" },
      { key: "reduced_choices", authorities: ["iep", "teacher"], enforcement: "text_checkable" },
      { key: "visual_supports", authorities: ["therapist"], enforcement: "client_acknowledged" },
    ]);
    expect(c.supports.floor.maxChoices).toBe(2);
    expect(c.communication.allowedResponseModes).toContain("aac");
  });

  it("refuses the contract when a required input support cannot be delivered", () => {
    const r = build(
      { storedGrade: "3", access: { responseMode: "aac" }, required: [{ token: "aac", authority: "iep" }] },
      "math",
      { tutorKey: "nova", offeredResponseModes: ["typing", "speech"] },
    );
    expect(r).toMatchObject({ ok: false, code: "required_mode_unsupported", undeliverable: ["aac"] });
  });

  it("carries an unrecognised required token as an opaque reference, not as text", () => {
    const c = ok(build({ storedGrade: "3", required: [{ token: "Weighted lap pad during seat work", authority: "therapist" }] }, "math", { tutorKey: "nova" }));
    expect(c.supports.required).toEqual([]);
    expect(c.supports.unmappedRequired).toEqual([unmappedSupportRef("Weighted lap pad during seat work")]);
    expect(JSON.stringify(c)).not.toContain("lap pad");
  });

  it("B6.7: maps confirmed visual_timer and first_then into supports.required for approved and none_on_file contracts", () => {
    const approved = ok(
      build(
        {
          storedGrade: "4",
          required: [
            { token: "visual_timer", authority: "iep" },
            { token: "first_then", authority: "parent" },
          ],
        },
        "math",
        { tutorKey: "nova" },
      ),
    );
    expect(approved.supports.unmappedRequired).toEqual([]);
    expect(approved.supports.required).toEqual([
      { key: "first_then", authorities: ["parent"], enforcement: "client_acknowledged" },
      { key: "visual_timer", authorities: ["iep"], enforcement: "client_acknowledged" },
    ]);

    const noneOnFile = byId("none-on-file-mixed-mapped-and-unmapped");
    expect(noneOnFile.supports.unmappedRequired).toEqual([]);
    expect(noneOnFile.supports.required).toEqual([
      { key: "first_then", authorities: ["parent"], enforcement: "client_acknowledged" },
      { key: "read_aloud", authorities: ["iep"], enforcement: "client_acknowledged" },
      { key: "visual_timer", authorities: ["iep"], enforcement: "client_acknowledged" },
    ]);
  });

  it("treats none-on-file as a legitimate contract with no required supports", () => {
    const c = ok(build({ storedGrade: "5", approved: false, required: [{ token: "read_aloud", authority: "iep" }] }, "math", { tutorKey: "nova" }));
    expect(c.plan).toMatchObject({ status: "none_on_file", revisionId: null, profileVersion: null });
    expect(c.supports.required).toEqual([]);
  });

  it("detects a corrected revision and an added support as changes, and an identical retry as none", () => {
    const held = byId("g6-math-equations");
    expect(teachingContractChanges(held, JSON.parse(JSON.stringify(held)))).toEqual(["none"]);
    const withSupport = ok(
      build({ storedGrade: "6", placements: { math: "6" }, required: [{ token: "extended_time", authority: "iep" }] }, "math", {
        tutorKey: "nova",
        objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-math.6.EE.B.7", standardCode: "CCSS.MATH.CONTENT.6.EE.B.7", framework: "US-CCSS", jurisdiction: "US" },
      }),
    );
    expect(teachingContractChanges(held, withSupport)).toEqual(["required_supports"]);
    const newRevision = mutate(held, (d) => void (d.plan.profileVersion = 5));
    expect(teachingContractChanges(held, newRevision)).toEqual(["plan_revision"]);
  });

  it("gives a paired learner with different supports a different cache scope for the same objective", () => {
    const plain = byId("g6-math-equations");
    const supported = ok(
      build({ storedGrade: "6", placements: { math: "6" }, required: [{ token: "simplified_language", authority: "iep" }] }, "math", {
        tutorKey: "nova",
        objective: { kind: "enrolled_curriculum", targetObjectiveId: "ccss-math.6.EE.B.7", standardCode: "CCSS.MATH.CONTENT.6.EE.B.7", framework: "US-CCSS", jurisdiction: "US" },
      }),
    );
    expect(plain.objective.targetObjectiveId).toBe(supported.objective.targetObjectiveId);
    expect(teachingContractCacheScope(plain)).not.toBe(teachingContractCacheScope(supported));
  });
});

describe("what leaves the service", () => {
  it("keeps the plan revision, authorities and timestamps out of the model view", () => {
    const c = byId("g3-required-aac-and-visual");
    const view = JSON.stringify(teachingContractModelView(c));
    expect(view).not.toContain(REVISION_ID);
    expect(view).not.toContain("iep");
    expect(view).not.toContain("therapist");
    expect(view).not.toContain(AT);
    expect(teachingContractModelView(c).requiredSupports).toEqual(["aac", "reduced_choices", "visual_supports"]);
  });

  it("shares a cache scope across learners with the same effective policy and never includes an identifier", () => {
    const a = byId("g6-math-equations");
    const b = mutate(a, (d) => {
      d.plan.revisionId = "0b0b0b0b-1111-4222-8333-444444444444";
      d.plan.resolvedAt = "2026-11-20T10:00:00Z";
    });
    expect(a.digest).not.toBe(b.digest);
    expect(teachingContractCacheScope(a)).toBe(teachingContractCacheScope(b));
  });

  it("the receipt view names exact grade, subject, locale and supports", () => {
    const view = teachingContractReceiptView(byId("g11-social-studies-reading-support-g5"));
    expect(view).toMatchObject({ subject: "social-studies", enrolledGrade: "11", instructionLanguage: "en", requiredSupports: ["read_aloud"], scoringMode: "scored" });
  });
});

describe("freshness", () => {
  it("is fresh inside its window and stale after it, before it, or when unreadable", () => {
    const c = byId("g6-math-equations");
    expect(isTeachingContractFresh(c, new Date("2026-11-19T09:04:59Z"))).toBe(true);
    expect(isTeachingContractFresh(c, new Date("2026-11-19T09:05:01Z"))).toBe(false);
    expect(isTeachingContractFresh(c, new Date("2026-11-19T08:59:00Z"))).toBe(false);
    expect(isTeachingContractFresh({ plan: { ...c.plan, resolvedAt: "not-a-date" } }, new Date(AT))).toBe(false);
  });
});
