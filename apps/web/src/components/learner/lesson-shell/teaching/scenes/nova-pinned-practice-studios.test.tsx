/**
 * Nova's two pinned-studio practice lessons (finance_ledger for
 * ccss-math.7.RP.A.3, logic_graph for ccss-math.HSF.BF.A.2) on the web
 * client: the authored segment their model step carries, projected for the
 * client exactly as the prepare route sends it, dispatches to Nova's studio
 * and renders the intended workspace with the pinned spec's numbers. The
 * registry tests cover dispatch by (domain, kind); this holds the actual
 * compiled segments of these two lessons to it.
 */
import * as React from "react";
import { renderToStaticMarkup as renderMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import en from "../../../../../../messages/en.json";
import { describe, expect, it } from "vitest";
import { composeLesson, getStudioPracticeTemplates, projectLessonForClient, type TutorAdaptationProfile } from "@aivo/lesson-shell";
import { TEACHING_STUDIO_DOMAINS_BY_TUTOR, getTeachingStudioForSegment } from "../domains/registry";
import { BATCH_TWO_SCENES } from "./index";

/** Scenes label their SVG through the catalog; render them as the app does, under the en catalog. */
const renderToStaticMarkup = (ui: React.ReactElement) =>
  renderMarkup(React.createElement(NextIntlClientProvider, { locale: "en", timeZone: "UTC", messages: en as never, children: ui }));

const adaptation = {
  learnerTenantId: "t", tutorSlug: "nova", subject: "math", gradeLevel: null, targetGradeLevel: null,
  currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {}, strengths: [], needs: [],
  accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
  provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
} as unknown as TutorAdaptationProfile;

const PINNED = [
  { kind: "finance_ledger", skillId: "ccss-math.7.RP.A.3", shows: "$40.00" },
  { kind: "logic_graph", skillId: "ccss-math.HSF.BF.A.2", shows: "a₁ = 3" },
] as const;

describe("Nova pinned-studio practice lessons (web)", () => {
  it.each(PINNED)("$kind: the served authored segment mounts Nova's $kind workspace", ({ kind, skillId, shows }) => {
    const template = getStudioPracticeTemplates("nova").find((t) => t.studioPractice?.kind === kind);
    expect(template, kind).toBeTruthy();
    expect(template!.graphSkillIds).toEqual([skillId]);
    const { lesson, teachingAttachment } = composeLesson({ template: template!, adaptation, mode: "lesson", objective: { skillId, role: "target" } });
    expect(teachingAttachment).toMatchObject({ reason: "authored_step_model", modelSource: "authored", kind });
    const wire = projectLessonForClient(lesson);
    const segment = wire.steps.find((step) => step.id === "sp-model")?.teaching;
    expect(segment, kind).toBeTruthy();
    expect(segment!.model.kind).toBe(kind);
    expect(getTeachingStudioForSegment(segment!)).toBe(TEACHING_STUDIO_DOMAINS_BY_TUTOR.nova.Studio);
    const model = segment!.model as { beats: { caption: string; state: unknown }[] };
    const html = renderToStaticMarkup(React.createElement(BATCH_TWO_SCENES[kind], { state: model.beats[0]!.state } as never));
    expect(html).toContain("<svg");
    expect(model.beats.map((beat) => beat.caption).join(" ")).toContain(shows);
    expect(JSON.stringify(wire)).not.toMatch(/"correct":\s*true/);
  });
});
