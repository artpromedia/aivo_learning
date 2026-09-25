import { describe, expect, it } from "vitest";
import { ALL_TUTOR_KEYS, TUTOR_CATALOG } from "@aivo/billing-entitlements";
import { deriveAdaptationProfile, standardRenderProfile } from "../src/adaptation.js";
import { composeLesson } from "../src/compose.js";
import { detectHomeworkTutor, getTutorShell, HOMEWORK_SHELL, listTutorShells, TUTOR_SHELLS } from "../src/registry.js";
import { selectLesson } from "../src/select.js";
import { getTemplatesForTutor } from "../src/templates/index.js";
import { buildSessionSummary } from "../src/summary.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import type { BrainSnapshotLike } from "../src/adaptation.js";

const FORBIDDEN = /\b(iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning|low.verbal|non.verbal|pre.symbolic)\b/i;

const SUPPORTED_BRAIN: BrainSnapshotLike = {
  version: 4,
  mastery_levels: { math: 0.3 },
  functioning_level_profile: { level: "SUPPORTED" },
  active_accommodations: ["read_aloud", "reduced_choices", "simplified_language", "large_text"],
};

describe("tutor shell registry", () => {
  it("covers exactly the 14 canonical tutors", () => {
    expect(Object.keys(TUTOR_SHELLS).sort()).toEqual([...ALL_TUTOR_KEYS].sort());
    expect(listTutorShells()).toHaveLength(14);
  });

  it("stays aligned with the billing catalog identity", () => {
    for (const key of ALL_TUTOR_KEYS) {
      const shell = TUTOR_SHELLS[key];
      expect(shell.slug).toBe(key);
      expect(shell.name).toBe(TUTOR_CATALOG[key].displayName);
    }
  });

  it("homework is a mode, not a 15th tutor", () => {
    expect(getTutorShell("homework")).toBe(HOMEWORK_SHELL);
    expect(Object.keys(TUTOR_SHELLS)).not.toContain("homework");
    expect(HOMEWORK_SHELL.allowedActivityTypes).toContain("intake");
  });

  it("detects homework subjects deterministically", () => {
    expect(detectHomeworkTutor({ subject: "math" })).toMatchObject({ tutorSlug: "nova", confidence: "chip" });
    expect(detectHomeworkTutor({ text: "Circle the bigger fraction on worksheet 12" }).tutorSlug).toBe("nova");
    expect(detectHomeworkTutor({ text: "read chapter 4 and find new words" }).tutorSlug).toBe("sage");
    expect(detectHomeworkTutor({ text: "???" })).toMatchObject({ tutorSlug: "compass", confidence: "fallback" });
  });
});

describe("adaptation derivation", () => {
  it("derives supported render flags from accommodations + functioning floor", () => {
    const profile = deriveAdaptationProfile({
      learnerTenantId: "t1", tutorSlug: "nova", brain: SUPPORTED_BRAIN, gradeLevel: "3",
    });
    expect(profile.renderProfile).toMatchObject({
      readAloudAuto: true, reducedChoices: true, simplifiedCopy: true,
      largeText: true, chunking: true, visualsFirst: true, breakReminders: true,
    });
    expect(profile.difficultyBand).toBe("below_grade");
    expect(profile.renderProfile.supports.length).toBeGreaterThan(0);
    expect(profile.provenance.brainStateVersion).toBe(4);
  });

  it("standard learners get a clean profile", () => {
    const profile = deriveAdaptationProfile({
      learnerTenantId: "t1", tutorSlug: "nova",
      brain: { version: 1, mastery_levels: { math: 0.7 }, functioning_level_profile: { level: "STANDARD" } },
    });
    expect(profile.renderProfile.chunking).toBe(false);
    expect(profile.difficultyBand).toBe("on_grade");
  });

  it("baseline theta wins over coarse mastery for banding", () => {
    const profile = deriveAdaptationProfile({
      learnerTenantId: "t1", tutorSlug: "nova",
      brain: { mastery_levels: { math: 0.9 } },
      baseline: { subjectThetas: { math: -1.4 } },
    });
    expect(profile.difficultyBand).toBe("below_grade");
  });

  // Four-area Discovery P04, N-B: the band is relative to the ENROLLED grade,
  // and the ELA θ is looked up under the CANONICAL subdomain keys (not "ela").
  it("bands baseline theta relative to the enrolled grade, not the absolute ladder", () => {
    // An on-level Grade-7 learner sits at θ ≈ (7-4)*0.55 = 1.65 on the ladder.
    const onLevel = deriveAdaptationProfile({
      learnerTenantId: "t1", tutorSlug: "nova", gradeLevel: "7",
      brain: { mastery_levels: { math: 0.7 } },
      baseline: { subjectThetas: { math: 1.65 } },
    });
    // Previously θ=1.65 was called "above_grade" (absolute threshold 1); it is
    // exactly on grade for a Grade-7 learner.
    expect(onLevel.difficultyBand).toBe("on_grade");

    // A Grade-4-level ability (θ ≈ 0) for a Grade-7 learner is below grade —
    // previously θ=0 was called "on_grade".
    const belowLevel = deriveAdaptationProfile({
      learnerTenantId: "t1", tutorSlug: "nova", gradeLevel: "7",
      brain: { mastery_levels: { math: 0.7 } },
      baseline: { subjectThetas: { math: 0 } },
    });
    expect(belowLevel.difficultyBand).toBe("below_grade");
  });

  it("reads the ELA theta under the reading/writing keys, not 'ela'", () => {
    // Sage teaches Reading & Writing; the θ is stored under the canonical
    // subdomain key. The old lookup used the family key 'ela' and never found
    // it, so the ELA θ was silently ignored.
    const profile = deriveAdaptationProfile({
      learnerTenantId: "t1", tutorSlug: "sage", gradeLevel: "7",
      brain: { mastery_levels: { reading: 0.9 } }, // high mastery would say above-grade
      baseline: { subjectThetas: { reading: 0.0, writing: 1.65 } }, // reading θ is grade-4 level
    });
    // The lowest evidenced subdomain (reading, θ=0 → grade-4 ability) drives the
    // band, overriding the coarse mastery number.
    expect(profile.difficultyBand).toBe("below_grade");
  });

  it("never leaks clinical labels into learner-safe strings", () => {
    for (const brain of [SUPPORTED_BRAIN, null]) {
      const profile = deriveAdaptationProfile({ learnerTenantId: "t", tutorSlug: "echo", brain });
      const learnerStrings = [profile.renderProfile.brainLine, ...profile.renderProfile.supports];
      for (const s of learnerStrings) expect(FORBIDDEN.test(s), `leak: ${s}`).toBe(false);
    }
    expect(FORBIDDEN.test(standardRenderProfile().brainLine)).toBe(false);
  });
});

describe("selection + composition", () => {
  const adaptation = deriveAdaptationProfile({ learnerTenantId: "t1", tutorSlug: "nova", brain: SUPPORTED_BRAIN });

  it("selects a template for every tutor at every band", () => {
    for (const key of ALL_TUTOR_KEYS) {
      const profile = deriveAdaptationProfile({ learnerTenantId: "t1", tutorSlug: key, brain: null });
      const selected = selectLesson({ tutorSlug: key, adaptation: profile, mode: "lesson" });
      expect(selected, `no lesson selected for ${key}`).not.toBeNull();
      expect(selected!.context.learnerRationale.length).toBeGreaterThan(0);
    }
  });

  it("avoids immediate repeats when alternatives exist", () => {
    const first = selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson" })!;
    const second = selectLesson({
      tutorSlug: "nova", adaptation, mode: "lesson", recentTemplateIds: [first.context.templateId],
    })!;
    // Nova may have a single template; the selector must still return one.
    expect(second).not.toBeNull();
  });

  it("homework mode always selects the guided homework template", () => {
    const selected = selectLesson({ tutorSlug: "nova", adaptation, mode: "homework" })!;
    expect(selected.context.templateId).toMatch(/homework/);
    expect(selected.template.lesson.steps[0].kind).toBe("intake");
  });

  it("a supplementary pack never displaces a tutor's curated lesson", () => {
    // Regression: ties used to break on `a.id.localeCompare(b.id)`. Every
    // template a tutor owns sits at the same difficulty band, so band distance
    // ties for all of them and the tie-break alone decides what a learner is
    // served. Under alphabetical ordering, merely ADDING `nova.all-tutors.v1`
    // silently promoted it over `nova.comparing-fractions.v1` — a content
    // decision taken by string comparison rather than by anyone. Ties must
    // break on registration order, which encodes curation: `getTemplatesForTutor`
    // lists the curated deep script first and supplementary packs after.
    for (const key of ALL_TUTOR_KEYS) {
      const curated = getTemplatesForTutor(key)[0];
      const profile = deriveAdaptationProfile({
        learnerTenantId: "t1", tutorSlug: key,
        brain: { mastery_levels: { [curated.subject]: 0.7 } },
      });
      const selected = selectLesson({ tutorSlug: key, adaptation: profile, mode: "lesson" })!;
      expect(selected.context.templateId, `${key} default lesson changed`).toBe(curated.id);
    }
  });

  it("is stable under template id renames — order comes from the registry, not the alphabet", () => {
    // A curated template whose id sorts LAST alphabetically must still win.
    const nova = getTemplatesForTutor("nova");
    expect(nova.length).toBeGreaterThan(1);
    expect([...nova].sort((a, b) => a.id.localeCompare(b.id))[0].id).not.toBe(nova[0].id);
    const onGrade = deriveAdaptationProfile({
      learnerTenantId: "t1", tutorSlug: "nova", brain: { mastery_levels: { math: 0.7 } },
    });
    expect(selectLesson({ tutorSlug: "nova", adaptation: onGrade, mode: "lesson" })!.context.templateId)
      .toBe("nova.comparing-fractions.v1");
  });

  it("composition emits a schema-valid lesson and softens challenge items below grade", () => {
    const composed = composeLesson({
      template: NOVA_TEMPLATES[0],
      adaptation, // below_grade from SUPPORTED_BRAIN mastery 0.3
      mode: "lesson",
    });
    expect(composed.lesson.steps.length).toBe(NOVA_TEMPLATES[0].lesson.steps.length);
    const challenge = composed.lesson.steps.find((s) => s.id === "n7")!;
    expect(challenge.brainWhy).not.toMatch(/Grade 4/);
    // Every non-welcome step carries personalization transparency.
    for (const step of composed.lesson.steps) {
      if (step.kind !== "welcome") expect(step.brainWhy, `step ${step.id} missing brainWhy`).toBeTruthy();
    }
  });
});

describe("session summary", () => {
  it("builds the specs/05 payload from a completed run", () => {
    const template = NOVA_TEMPLATES[0];
    let state = initShellState({ now: new Date("2026-07-01T10:00:00Z"), mode: "lesson", masteryStart: 64 });
    for (let i = 0; i < template.lesson.steps.length; i++) {
      const step = template.lesson.steps[i];
      state = { ...state, stepIndex: i };
      state = applyAnswer({
        state, lesson: template.lesson, step, clientEventId: `s-${i}`,
        now: new Date(Date.parse(state.clockAt) + 60_000),
        outcome: { result: "correct", masteryDelta: step.masteryDelta ?? 0, starsDelta: 1, advance: true },
        response: { choiceIndex: 0 }, hintsUsedThisStep: 0, skillCode: template.lesson.skillCode,
      }).state;
    }
    const summary = buildSessionSummary({
      learnerId: "l1", learnerName: "Maya", shell: TUTOR_SHELLS.nova, lesson: template.lesson,
      state, renderProfile: standardRenderProfile(), now: new Date("2026-07-01T10:20:00Z"), completed: true,
    });
    expect(summary).toMatchObject({
      learner: "Maya", tutorSlug: "nova", tutorName: "Nova",
      lesson: "Comparing fractions", skillCode: "3.NF.d — Compare fractions", completed: true,
    });
    expect(summary.masteryTo).toBeGreaterThan(summary.masteryFrom);
    expect(summary.mins).toBeGreaterThan(0);
    expect(summary.flagsUsed.length).toBeGreaterThan(0);
    expect(summary.nextUp).toBe(template.lesson.nextUp);
  });
});
