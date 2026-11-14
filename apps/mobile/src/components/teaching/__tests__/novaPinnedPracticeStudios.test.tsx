/**
 * Nova's two pinned-studio practice lessons (finance_ledger for
 * ccss-math.7.RP.A.3, logic_graph for ccss-math.HSF.BF.A.2) on the native
 * client: the authored segment their model step carries, projected for the
 * client as the prepare route sends it, dispatches to Nova's native studio
 * and renders that kind's native workspace. The registry tests cover
 * dispatch by (domain, kind); this holds the actual compiled segments to it.
 */
import * as React from "react";
import { render } from "@testing-library/react-native";
import { composeLesson, getStudioPracticeTemplates, projectLessonForClient, type TutorAdaptationProfile } from "@aivo/lesson-shell";
import { TEACHING_STUDIO_DOMAINS_BY_TUTOR, getTeachingStudioForSegment } from "../domains/registry";
import { BATCH_TWO_NATIVE_SCENES } from "../../teaching-scenes";

const adaptation = {
  learnerTenantId: "t", tutorSlug: "nova", subject: "math", gradeLevel: null, targetGradeLevel: null,
  currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {}, strengths: [], needs: [],
  accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
  provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
} as unknown as TutorAdaptationProfile;

const PINNED = [
  { kind: "finance_ledger", skillId: "ccss-math.7.RP.A.3" },
  { kind: "logic_graph", skillId: "ccss-math.HSF.BF.A.2" },
] as const;

describe("Nova pinned-studio practice lessons (native)", () => {
  it.each(PINNED)("$kind: the served authored segment mounts Nova's native $kind workspace", ({ kind, skillId }) => {
    const template = getStudioPracticeTemplates("nova").find((t) => t.studioPractice?.kind === kind);
    expect(template).toBeTruthy();
    expect(template!.graphSkillIds).toEqual([skillId]);
    const { lesson, teachingAttachment } = composeLesson({ template: template!, adaptation, mode: "lesson", objective: { skillId, role: "target" } });
    expect(teachingAttachment).toMatchObject({ reason: "authored_step_model", modelSource: "authored", kind });
    const wire = projectLessonForClient(lesson);
    const segment = wire.steps.find((step) => step.id === "sp-model")?.teaching;
    expect(segment).toBeTruthy();
    expect(segment!.model.kind).toBe(kind);
    expect(getTeachingStudioForSegment(segment!)).toBe(TEACHING_STUDIO_DOMAINS_BY_TUTOR.nova.Studio);
    const Scene = BATCH_TWO_NATIVE_SCENES[kind] as React.ComponentType<{ state: unknown }>;
    const model = segment!.model as { beats: { state: unknown }[] };
    const view = render(<Scene state={model.beats[0]!.state} />);
    expect(view.toJSON()).toBeTruthy();
    expect(JSON.stringify(wire)).not.toMatch(/"correct":\s*true/);
  });
});
