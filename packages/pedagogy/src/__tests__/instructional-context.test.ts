/**
 * The ONE per-subject instructional-context resolver (four-area Discovery, P04,
 * contract §2.5). These tests pin the non-negotiables:
 *  - every resolved context validates against the shipped contract
 *    (`instructionalContextIssues` empty) and its fingerprint recomputes;
 *  - Math and ELA get their OWN band — there is no global minimum;
 *  - an aggregate delivery band is never copied into an academic level;
 *  - Speech/SEL never get a grade; missing evidence stays unknown, never
 *    borrowed from academic;
 *  - AAC / supported response retains supports without lowering ability;
 *  - subject aliases resolve, and SEL is never social-studies;
 *  - a fractional stored level (5.5) never becomes an operational band.
 */
import { describe, it, expect } from "vitest";
import {
  computeInstructionalContextFingerprint,
  instructionalContextIssues,
} from "@aivo/aivo-intelligence-contracts";
import type { DomainPlacement } from "../adaptive/types.js";
import {
  resolveSubjectInstructionalContext,
  canonicalContextJson,
  type GoverningProfileRevisionInput,
  type ResolveInstructionalContextInput,
} from "../adaptive/instructional-context.js";
import { supportKeyForToken } from "../adaptive/support-requirements.js";
import {
  mayaSupportProfileFixture,
  tomiSupportProfileFixture,
  typicalSupportProfileFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";

const AT = "2026-09-20T15:05:00Z";

function placement(overrides: Partial<DomainPlacement> & { level: string }): DomainPlacement {
  const { level, ...rest } = overrides;
  return {
    targetGrade: "7",
    currentInstructionalLevel: level,
    currentIndependentLevel: level,
    currentSupportedLevel: level,
    confidence: null,
    evidenceSources: ["baseline"],
    lastUpdatedAt: AT,
    ...rest,
  };
}

/**
 * The synthetic Grade-7 learner from the P04 acceptance set:
 *  - Math band 5 (provisional), reading band 4 (measured), writing band 6
 *    (measured, distinct from reading);
 *  - reading access level 3; Speech NOT assessed; SEL observed with supports.
 */
const G7_REVISION: GoverningProfileRevisionInput = {
  id: "6f1d3c2b-8a4e-4b7f-9c0d-1e2f3a4b5c6d",
  profileVersion: 7,
  enrolledGrade: "7",
  targetCurriculumGrade: "7",
  curriculumFramework: "AIVO",
  academicPlacements: {
    math: placement({ level: "5" }),
    reading: placement({ level: "4" }),
    writing: placement({ level: "6" }),
  },
  accessProfile: {
    readingAccessLevel: "3",
    languageComplexityLevel: "5",
    visualSupportLevel: "moderate",
    audioSupportRequired: true,
    responseMode: "touch",
    choiceCountMax: 3,
  },
  synthesisProfile: {
    communicationProfile: null,
    strengths: ["Names feelings with a visual scale"],
    regulationSupports: ["Movement break every 15 minutes", "Advance warning before transitions"],
    evidenceSufficiency: [
      { domain: "math", independentContexts: 2, contributorRoles: [], hasDirectEvidence: true, recencyDays: 5, level: "provisional" },
      { domain: "reading", independentContexts: 3, contributorRoles: [], hasDirectEvidence: true, recencyDays: 5, level: "sufficient" },
      { domain: "writing", independentContexts: 3, contributorRoles: [], hasDirectEvidence: true, recencyDays: 5, level: "sufficient" },
      { domain: "sel", independentContexts: 2, contributorRoles: [], hasDirectEvidence: true, recencyDays: 5, level: "sufficient" },
    ],
  },
};

// The aggregate delivery-policy/1 band (θ) the baseline finalizer wrote.
const G7_ALIGNMENT = {
  grade_band: "7",
  delivery_level: "5",
  delivery_levels: { math: "5", reading: "4", writing: "6" },
  framework: "AIVO",
};

function g7(requestedSubject: string, extra: Partial<ResolveInstructionalContextInput> = {}) {
  return resolveSubjectInstructionalContext({
    requestedSubject,
    learnerGradeLevel: "7",
    curriculumAlignment: G7_ALIGNMENT,
    governingRevision: G7_REVISION,
    functioningLevel: "STANDARD",
    ...extra,
  });
}

describe("resolveSubjectInstructionalContext — always valid", () => {
  const subjects = [
    "math",
    "reading",
    "writing",
    "ela",
    "English Language Arts",
    "speech",
    "sel",
    "science",
    "social_studies",
    "Marine Biology 101",
  ];
  it("produces a schema-valid, self-consistent context for every subject", () => {
    for (const s of subjects) {
      const ctx = g7(s);
      expect(instructionalContextIssues(ctx), `issues for ${s}`).toEqual([]);
      expect(ctx.fingerprint).toBe(computeInstructionalContextFingerprint(ctx));
      expect(ctx.classObjective.enrolledGrade).toBe("7"); // never lowered
      expect(ctx.classObjective.targetCurriculumGrade).toBe("7");
    }
  });

  it("is pure: identical inputs give an identical fingerprint", () => {
    expect(g7("math").fingerprint).toBe(g7("math").fingerprint);
    expect(canonicalContextJson(g7("math"))).toBe(canonicalContextJson(g7("math")));
  });
});

describe("academic placement — subject-specific, never a global minimum", () => {
  it("delivers Math at its own placement band", () => {
    const ctx = g7("math");
    expect(ctx.area).toBe("math");
    expect(ctx.academic.state).toBe("provisional");
    expect(ctx.academic.instructionalBand).toBe("5");
    expect(ctx.academic.claimKind).toBe("policy_band");
    expect(ctx.operational.deliveryBand).toBe("5");
    expect(ctx.operational.deliveryBandSource).toBe("subject_placement");
  });

  it("delivers reading at its own band (4), distinct from Math (5) — no global min", () => {
    const reading = g7("reading");
    const math = g7("math");
    expect(reading.area).toBe("ela");
    expect(reading.subdomain).toBe("reading");
    expect(reading.academic.state).toBe("measured");
    expect(reading.operational.deliveryBand).toBe("4");
    expect(reading.operational.deliveryBandSource).toBe("subject_placement");
    // Different subjects → different bands from the SAME revision.
    expect(reading.operational.deliveryBand).not.toBe(math.operational.deliveryBand);
    expect(reading.governedProfileRevisionId).toBe(math.governedProfileRevisionId);
  });

  it("delivers writing at its own distinct band (6), never borrowed from reading", () => {
    const ctx = g7("writing");
    expect(ctx.subdomain).toBe("writing");
    expect(ctx.academic.instructionalBand).toBe("6");
    expect(ctx.operational.deliveryBand).toBe("6");
  });

  it("resolves the ELA umbrella to the minimum of the evidenced subdomains (reading 4)", () => {
    const ctx = g7("English Language Arts");
    expect(ctx.area).toBe("ela");
    expect(ctx.subdomain).toBeNull();
    expect(ctx.subjectCanonical).toBeNull(); // umbrella has no single subject
    expect(ctx.academic.instructionalBand).toBe("4");
    expect(ctx.operational.deliveryBand).toBe("4");
    expect(ctx.operational.deliveryBandSource).toBe("ela_evidenced_minimum");
  });

  it("never copies the aggregate delivery band into an academic level for a non-baseline subject", () => {
    const ctx = g7("science");
    expect(ctx.area).toBeNull();
    expect(ctx.academic.state).toBe("not_applicable");
    expect(ctx.academic.instructionalBand).toBeNull();
    // Delivered at the aggregate band (5), labelled — objective stays at 7.
    expect(ctx.operational.deliveryBand).toBe("5");
    expect(ctx.operational.deliveryBandSource).toBe("aggregate_policy");
    expect(ctx.classObjective.targetCurriculumGrade).toBe("7");
  });
});

describe("Speech and SEL — supports, never a grade", () => {
  it("keeps Speech not_assessed and lists it as missing, with no academic band", () => {
    const ctx = g7("Speech & Language Therapy");
    expect(ctx.area).toBe("speech");
    expect(ctx.academic.state).toBe("not_applicable");
    expect(ctx.communication.state).toBe("not_assessed");
    expect(ctx.missingEvidence).toContain("speech");
  });

  it("carries SEL observed supports and strengths, never a score", () => {
    const ctx = g7("sel");
    expect(ctx.area).toBe("sel");
    expect(ctx.subjectCanonical).toBe("social");
    expect(ctx.academic.state).toBe("not_applicable");
    expect(ctx.sel.state).toBe("evidenced");
    expect(ctx.sel.supports).toEqual([
      "Movement break every 15 minutes",
      "Advance warning before transitions",
    ]);
    expect(ctx.sel.strengths).toEqual(["Names feelings with a visual scale"]);
    expect(ctx.missingEvidence).not.toContain("sel");
  });

  it("SEL is never social-studies", () => {
    const sel = g7("sel");
    const socialStudies = g7("social_studies");
    expect(sel.subjectCanonical).toBe("social");
    expect(sel.area).toBe("sel");
    expect(socialStudies.subjectCanonical).toBe("social-studies");
    expect(socialStudies.area).toBeNull();
  });
});

describe("missing Speech/SEL stays unknown, never copied", () => {
  const bareRevision: GoverningProfileRevisionInput = {
    ...G7_REVISION,
    synthesisProfile: {
      communicationProfile: null,
      strengths: [],
      regulationSupports: [],
      evidenceSufficiency: G7_REVISION.synthesisProfile!.evidenceSufficiency,
    },
  };
  it("renders not_assessed for Speech and SEL when the revision has neither", () => {
    const ctx = resolveSubjectInstructionalContext({
      requestedSubject: "math",
      learnerGradeLevel: "7",
      curriculumAlignment: G7_ALIGNMENT,
      governingRevision: bareRevision,
    });
    expect(ctx.communication.state).toBe("not_assessed");
    expect(ctx.communication.accessMode).toBeNull();
    expect(ctx.communication.supports).toEqual([]);
    expect(ctx.sel.state).toBe("not_assessed");
    expect(ctx.sel.supports).toEqual([]);
    expect(ctx.missingEvidence).toContain("speech");
    expect(ctx.missingEvidence).toContain("sel");
    expect(instructionalContextIssues(ctx)).toEqual([]);
  });
});

describe("access plan — supports retained, ability never lowered", () => {
  it("keeps AAC / supported response modes without changing the academic band", () => {
    const aacRevision: GoverningProfileRevisionInput = {
      ...G7_REVISION,
      accessProfile: { ...G7_REVISION.accessProfile, responseMode: "aac", requiresAAC: true },
    };
    const ctx = resolveSubjectInstructionalContext({
      requestedSubject: "math",
      learnerGradeLevel: "7",
      curriculumAlignment: G7_ALIGNMENT,
      governingRevision: aacRevision,
    });
    expect(ctx.access.responseModes).toContain("aac");
    expect(ctx.access.accessPlan?.responseMode).toBe("aac");
    // Ability is unchanged by the access mode.
    expect(ctx.academic.instructionalBand).toBe("5");
    expect(ctx.operational.deliveryBand).toBe("5");
    expect(instructionalContextIssues(ctx)).toEqual([]);
  });

  it("floors reading demand to the reading access level without touching the objective", () => {
    const ctx = g7("math");
    // reading access 3 floors reading demand below the language band (5).
    expect(ctx.operational.readingDemandBand).toBe("3");
    expect(ctx.access.accessPlan?.readingDemand).toBe("3");
    expect(ctx.classObjective.targetCurriculumGrade).toBe("7");
  });
});

describe("subject aliases resolve", () => {
  it("maps brand and legacy spellings onto the right area", () => {
    expect(g7("Mathematics").area).toBe("math");
    expect(g7("Mathematics").subjectCanonical).toBe("math");
    expect(g7("Reading").subdomain).toBe("reading");
    expect(g7("social_emotional").area).toBe("sel");
    expect(g7("Social-Emotional Learning").area).toBe("sel");
    expect(g7("Social Studies").subjectCanonical).toBe("social-studies");
  });
});

describe("N-C: legacy social/speech delivery bands are never used operationally", () => {
  it("delivers SEL and Speech at the aggregate band, ignoring legacy delivery_levels[social|speech]", () => {
    const alignmentWithLegacyBands = {
      ...G7_ALIGNMENT,
      // A pre-P02 finalizer left academic-looking bands on non-academic
      // subjects; these must never drive an operational band.
      delivery_levels: { ...G7_ALIGNMENT.delivery_levels, social: "2", speech: "1" },
    };
    const sel = g7("sel", { curriculumAlignment: alignmentWithLegacyBands });
    const speech = g7("Speech & Language Therapy", { curriculumAlignment: alignmentWithLegacyBands });
    for (const ctx of [sel, speech]) {
      expect(ctx.academic.state).toBe("not_applicable");
      // The aggregate delivery-policy band (5), never the legacy 2/1 band.
      expect(ctx.operational.deliveryBand).toBe("5");
      expect(ctx.operational.deliveryBandSource).toBe("aggregate_policy");
      expect(instructionalContextIssues(ctx)).toEqual([]);
    }
  });
});

describe("no governing profile — enrolled grade is the only anchor", () => {
  it("measures nothing and invents nothing", () => {
    const ctx = resolveSubjectInstructionalContext({
      requestedSubject: "math",
      learnerGradeLevel: "3",
      curriculumAlignment: { grade_band: "3" },
      governingRevision: null,
    });
    expect(ctx.governedProfileRevisionId).toBeNull();
    expect(ctx.profileVersion).toBeNull();
    expect(ctx.academic.state).toBe("not_assessed");
    expect(ctx.operational.deliveryBand).toBe("3");
    expect(ctx.operational.deliveryBandSource).toBe("enrolled_grade_policy");
    expect(ctx.access.accessPlan).toBeNull();
    expect(ctx.missingEvidence).toEqual(["math", "ela.reading", "ela.writing", "speech", "sel"]);
    expect(instructionalContextIssues(ctx)).toEqual([]);
  });
});

describe("legacy revision — stored levels labelled, never presented as calibrated", () => {
  const legacyRevision: GoverningProfileRevisionInput = {
    id: "2c4e6a8b-0d1f-4a3c-9e5b-7d9f1b3d5f70",
    profileVersion: 2,
    enrolledGrade: "6",
    targetCurriculumGrade: "6",
    curriculumFramework: "AIVO",
    academicPlacements: {
      math: placement({ level: "4", currentSupportedLevel: "5", targetGrade: "6", lastUpdatedAt: AT }),
    },
    accessProfile: { responseMode: "typing", readingAccessLevel: "6", languageComplexityLevel: "6" },
    synthesisProfile: {
      communicationProfile: { expressiveForms: ["spoken"], aacAvailable: false, bySetting: [] },
      strengths: [],
      regulationSupports: ["Quiet space for breaks"],
      evidenceSufficiency: [], // pre-1.6: no synthesized sufficiency
    },
  };
  it("labels stored Math as legacy_uncalibrated and Speech/SEL as reported", () => {
    const ctx = resolveSubjectInstructionalContext({
      requestedSubject: "Mathematics",
      learnerGradeLevel: "6",
      curriculumAlignment: { grade_band: "6", delivery_level: "5", delivery_levels: { math: "4" } },
      governingRevision: legacyRevision,
    });
    expect(ctx.academic.state).toBe("legacy_uncalibrated");
    expect(ctx.academic.claimKind).toBe("legacy_uncalibrated");
    expect(ctx.academic.sufficiency).toBeNull();
    expect(ctx.communication.state).toBe("reported");
    expect(ctx.sel.state).toBe("reported");
    expect(instructionalContextIssues(ctx)).toEqual([]);
  });
});

describe("fractional stored level never becomes an operational band", () => {
  it("does not surface a 5.5 as a band; delivers from the aggregate instead", () => {
    const fractional: GoverningProfileRevisionInput = {
      ...G7_REVISION,
      academicPlacements: { math: placement({ level: "5.5" }) },
      synthesisProfile: {
        ...G7_REVISION.synthesisProfile,
        evidenceSufficiency: [
          { domain: "math", independentContexts: 2, contributorRoles: [], hasDirectEvidence: true, recencyDays: 5, level: "provisional" },
        ],
      },
    };
    const ctx = resolveSubjectInstructionalContext({
      requestedSubject: "math",
      learnerGradeLevel: "7",
      curriculumAlignment: G7_ALIGNMENT,
      governingRevision: fractional,
    });
    // 5.5 cannot be a whole-grade band → the section is not surfaced as measured.
    expect(ctx.academic.state).toBe("not_assessed");
    expect(ctx.academic.instructionalBand).toBeNull();
    expect(ctx.operational.deliveryBand).toBe("5"); // aggregate, whole grade
    expect(ctx.operational.deliveryBandSource).toBe("aggregate_policy");
    expect(instructionalContextIssues(ctx)).toEqual([]);
  });
});

describe("approved self-regulation supports reach SEL from synthesisProfile.regulationSupports (D-F)", () => {
  // recommendation-svc writes an approved self_regulation_support_add onto the
  // governing revision's synthesisProfile.regulationSupports, in the
  // synthesizer's own REG-01/REG-02 vocabulary (its regulation-supports.ts).
  const approved: GoverningProfileRevisionInput = {
    ...G7_REVISION,
    synthesisProfile: {
      ...G7_REVISION.synthesisProfile,
      strengths: [],
      regulationSupports: ["Quiet space", "Breaks before hard tasks", "Doing it together first", "Movement breaks"],
    },
  };
  it("surfaces every approved support on sel.supports", () => {
    const ctx = resolveSubjectInstructionalContext({
      requestedSubject: "math",
      learnerGradeLevel: "7",
      curriculumAlignment: G7_ALIGNMENT,
      governingRevision: approved,
    });
    expect(ctx.sel.supports).toEqual(["Quiet space", "Breaks before hard tasks", "Doing it together first", "Movement breaks"]);
    expect(ctx.sel.state).not.toBe("not_assessed");
    expect(instructionalContextIssues(ctx)).toEqual([]);
  });
  it("the pre-fix write (accessProfile.regulationSupports = ['on']) never reached SEL", () => {
    const preFix = {
      ...G7_REVISION,
      accessProfile: { ...G7_REVISION.accessProfile, regulationSupports: ["on"] },
      synthesisProfile: { ...G7_REVISION.synthesisProfile, strengths: [], regulationSupports: [] },
    } as GoverningProfileRevisionInput;
    const ctx = resolveSubjectInstructionalContext({
      requestedSubject: "math",
      learnerGradeLevel: "7",
      curriculumAlignment: G7_ALIGNMENT,
      governingRevision: preFix,
    });
    expect(ctx.sel).toEqual({ state: "not_assessed", supports: [], strengths: [] });
  });
  it("the placeholder default 'Movement breaks' is also a support-catalog token (breaks)", () => {
    expect(supportKeyForToken("Movement breaks")).toBe("breaks");
  });
});

describe("resolveSubjectInstructionalContext: support profile (CC5)", () => {
  it("passes the support profile to the access plan; only an unplaced early stage reduces it", () => {
    const none = g7("science").access.accessPlan;
    const typical = g7("science", { supportProfile: typicalSupportProfileFixture }).access.accessPlan;
    const maya = g7("science", { supportProfile: mayaSupportProfileFixture }).access.accessPlan;
    const tomi = g7("science", { supportProfile: tomiSupportProfileFixture }).access.accessPlan;
    expect(none).not.toBeNull();
    expect(typical).toEqual(none);
    // An AAC user keeps the full choice load, step size and visual support.
    expect(maya?.choiceCount).toBe(none?.choiceCount);
    expect(maya?.stepSize).toBe(none?.stepSize);
    expect(maya?.visualSupport).toBe(none?.visualSupport);
    // An assessed early stage with no placement: fewer choices, audio, smaller
    // steps. The adult-entered visual support level still wins.
    expect(tomi?.choiceCount).toBe(2);
    expect(tomi?.audioSupport).toBe(true);
    expect(tomi?.stepSize).toBe("micro");
    expect(tomi?.visualSupport).toBe(none?.visualSupport);
  });

  it("never moves the academic band", () => {
    for (const subject of ["math", "reading", "writing", "science"]) {
      const base = g7(subject).academic;
      const tomi = g7(subject, { supportProfile: tomiSupportProfileFixture }).academic;
      expect(tomi, subject).toEqual(base);
    }
  });
});
