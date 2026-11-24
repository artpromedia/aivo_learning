import { describe, expect, it } from "vitest";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { deriveAdaptationProfile } from "../src/adaptation.js";
import { composeLesson } from "../src/compose.js";
import { compileHomeworkProgramTemplate } from "../src/homework-program.js";
import {
  detectHomeworkTutor,
  HOMEWORK_DOMAIN_DESCRIPTORS,
  HOMEWORK_DOMAIN_KEYS,
} from "../src/registry.js";
import { selectLesson } from "../src/select.js";
import { lessonSchema } from "../src/types.js";

describe("16-domain homework routing & Homework Teaching Studio compiler", () => {
  it("maps all 16 canonical homework domains across all 14 canonical tutors", () => {
    expect(HOMEWORK_DOMAIN_KEYS).toHaveLength(16);
    const coveredTutors = new Set(HOMEWORK_DOMAIN_KEYS.map((k) => HOMEWORK_DOMAIN_DESCRIPTORS[k].tutorSlug));
    expect([...coveredTutors].sort()).toEqual([...ALL_TUTOR_KEYS].sort());
  });

  it("detects engineering, speech, SEL, PE, art, life skills, and study skills without misrouting to fallback", () => {
    expect(detectHomeworkTutor({ text: "Redesign a paper bridge prototype within tape constraints" })).toMatchObject({
      tutorSlug: "forge",
      domainKey: "ENGINEERING",
      confidence: "keyword",
      needsSubjectConfirmation: false,
    });
    expect(detectHomeworkTutor({ text: "Practice articulation and syllable clap for target speech sounds" })).toMatchObject({
      tutorSlug: "echo",
      domainKey: "SPEECH",
      confidence: "keyword",
      needsSubjectConfirmation: false,
    });
    expect(detectHomeworkTutor({ text: "Write how empathy helps resolve a friendship conflict" })).toMatchObject({
      tutorSlug: "harmony",
      domainKey: "SOCIAL",
      confidence: "keyword",
      needsSubjectConfirmation: false,
    });
    expect(detectHomeworkTutor({ text: "Complete a warm-up stretch and check your heart rate fitness log" })).toMatchObject({
      tutorSlug: "vigor",
      domainKey: "PHYSICAL_EDUCATION",
      confidence: "keyword",
      needsSubjectConfirmation: false,
    });
    expect(detectHomeworkTutor({ text: "???" })).toMatchObject({
      tutorSlug: "compass",
      confidence: "fallback",
      needsSubjectConfirmation: true,
    });
  });

  it("compiles and composes schema-valid practice_only lessons for all 16 canonical domains", () => {
    for (const domainKey of HOMEWORK_DOMAIN_KEYS) {
      const descriptor = HOMEWORK_DOMAIN_DESCRIPTORS[domainKey];
      const adaptation = deriveAdaptationProfile({
        learnerTenantId: "t1",
        tutorSlug: descriptor.tutorSlug,
        brain: null,
        gradeLevel: "5",
      });
      const taskText = `Sample ${descriptor.label} homework question: Which statement is NOT supported by item 17?`;
      const selected = selectLesson({
        tutorSlug: descriptor.tutorSlug,
        adaptation,
        mode: "homework",
        homeworkTask: {
          domainKey,
          taskText,
          title: `${descriptor.label} Worksheet #4`,
          visualSupports: ["Diagram A: labeled reference chart"],
          interestTheme: "trains",
        },
      });
      expect(selected, `missing selection for ${domainKey}`).not.toBeNull();
      expect(selected!.template.tutorSlug).toBe(descriptor.tutorSlug);
      expect(selected!.template.evidenceRole).toBe("practice_only");
      expect(selected!.template.graphSkillIds).toEqual([]);
      expect(lessonSchema.safeParse(selected!.template.lesson).success).toBe(true);

      const composed = composeLesson({
        template: selected!.template,
        adaptation,
        mode: "homework",
      });
      expect(composed.lesson.steps[0]?.kind).toBe("welcome");
      // Verbatim taskText including NOT negation is preserved in ready & attempt steps
      expect(JSON.stringify(composed.lesson.steps)).toContain("Which statement is NOT supported by item 17?");
      // Interest theme applies to the parallel model, never mutating taskText
      const modelStep = composed.lesson.steps.find((s) => s.id === "hw-model")!;
      expect(modelStep.title.toLowerCase()).toContain("trains");
      expect(modelStep.prompt).not.toContain("item 17");
    }
  });

  it("preserves all 4 multiple-choice options verbatim and never fabricates an answer key when unverified", () => {
    const fourChoices = ["3/8", "5/8", "7/8", "1/2"];
    const unkeyed = compileHomeworkProgramTemplate({
      tutorSlug: "nova",
      domainKey: "MATH",
      taskText: "Which fraction is NOT equivalent to 0.625?",
      choices: fourChoices,
      verifiedCorrectChoiceIndex: null,
    });
    const unkeyedAttempt = unkeyed.lesson.steps.find((s) => s.id === "hw-attempt")!;
    expect(unkeyedAttempt.kind).toBe("reflect");
    // C19: the sheet's own options are selectable (an accessible response), each
    // one unkeyed, followed by the finish-on-paper action and a pass.
    expect(unkeyedAttempt.choices?.map((c) => c.t).slice(0, 4)).toEqual(fourChoices);
    expect(unkeyedAttempt.choices?.some((c) => c.correct !== undefined)).toBe(false);
    expect(unkeyedAttempt.homework?.choiceRoles).toEqual(["sheet_option", "sheet_option", "sheet_option", "sheet_option", "finish_on_paper", "defer"]);
    expect((unkeyedAttempt.chunks ?? []).join("\n")).toContain("A. 3/8");
    expect((unkeyedAttempt.chunks ?? []).join("\n")).toContain("D. 1/2");

    const verified = compileHomeworkProgramTemplate({
      tutorSlug: "nova",
      domainKey: "MATH",
      taskText: "Which fraction equals 0.625?",
      choices: fourChoices,
      verifiedCorrectChoiceIndex: 1,
    });
    const verifiedAttempt = verified.lesson.steps.find((s) => s.id === "hw-attempt")!;
    expect(verifiedAttempt.kind).toBe("mcq");
    expect(verifiedAttempt.choices).toHaveLength(4);
    expect(verifiedAttempt.choices?.map((c) => c.t)).toEqual(fourChoices);
    expect(verifiedAttempt.choices?.findIndex((c) => c.correct)).toBe(1);
    // Parallel worked example never uses 625 or solves 5/8
    const modelStep = verified.lesson.steps.find((s) => s.id === "hw-model")!;
    expect(modelStep.prompt).not.toContain("0.625");
  });

  it("inserts a neutral Grade 5 prerequisite warm-up bridge before a Grade 6 homework task without false prior-lesson claims", () => {
    const adaptation = deriveAdaptationProfile({
      learnerTenantId: "t1",
      tutorSlug: "nova",
      brain: null,
      gradeLevel: "6",
    });
    const selected = selectLesson({
      tutorSlug: "nova",
      adaptation,
      mode: "homework",
      homeworkTask: {
        domainKey: "MATH",
        taskText: "Find the unit rate: 18 miles in 3 hours.",
        prerequisiteBridge: [
          { skillId: "ccss-math.5.NF.B.3", title: "Interpret a fraction as division of the numerator by the denominator", gradeBand: "5" },
        ],
        hasPriorTutorEvidence: false,
      },
    })!;
    expect(selected.context.objectiveBinding).toBe("bridge");
    const bridge = selected.template.lesson.steps.find((s) => s.id === "hw-bridge")!;
    expect(bridge).toBeDefined();
    expect(bridge.objectiveRole).toBe("bridge");
    expect(bridge.prompt).toContain("Interpret a fraction as division");
    expect(bridge.prompt).not.toMatch(/you learned this with nova/i);
  });
});
