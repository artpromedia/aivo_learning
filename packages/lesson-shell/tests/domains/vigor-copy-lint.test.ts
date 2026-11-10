import { expect, it } from "vitest";
import { VIGOR_TOPIC_MAP } from "../../src/teaching/domains/vigor-topic-map.js";
import { generateVigorSegment } from "../../src/teaching/domains/vigor.js";
import type { VigorModel } from "../../src/teaching/domains/vigor-schema.js";
import { extractProseFromLesson, fleschKincaidGrade } from "@aivo/pedagogy";
import { deriveAdaptationProfile } from "../../src/adaptation.js";
import { composeLesson } from "../../src/compose.js";
import { getTemplateById } from "../../src/templates/index.js";

it("keeps identifiers, placeholders, long copy and answers out of learner instructions", () => {
  for (const row of VIGOR_TOPIC_MAP) {
    const segment = generateVigorSegment(row, { segmentId: "copy" }); expect(segment, row.skillId).not.toBeNull(); if (!segment) continue;
    const m = segment.model as unknown as VigorModel<{ title: string }>;
    const copy = [m.construct, ...m.beats.flatMap(b => [b.caption, b.why ?? ""]), m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...m.misconception.reteach.flatMap(b => [b.caption, b.why ?? ""]), m.apply.prompt, ...m.apply.options.map(o => o.label), ...m.apply.reflectionStems];
    for (const item of [...m.beats, ...m.misconception.reteach, m.guided, m.misconception.fresh, ...m.apply.options]) {
      const state = item.state as unknown as { title: string; steps?: { move: string; level: string }[]; positions?: { shape: string }[]; changes?: { label: string; position?: { shape: string } }[] };
      const extra = item.state as unknown as { target?: { label: string }; obstacle?: { label: string }; ownTeam?: { name: string }[]; opponents?: { name: string }[]; weeklyPlan?: { activity: string }[]; fittEdit?: { text: string }; derived?: { bodySignalText?: string; changes?: { label: string; plan?: { activity: string }[] }[] } };
      copy.push(extra.target?.label ?? "", extra.obstacle?.label ?? "", ...(extra.ownTeam?.map(p => p.name) ?? []), ...(extra.opponents?.map(p => p.name) ?? []), ...(extra.weeklyPlan?.map(c => c.activity) ?? []), extra.fittEdit?.text ?? "", extra.derived?.bodySignalText ?? "", ...(extra.derived?.changes?.flatMap(c => [c.label ?? "", ...(c.plan?.map(cell => cell.activity) ?? [])]) ?? []));
      copy.push(state.title, ...(state.steps?.flatMap(step => [step.move, step.level]) ?? []), ...(state.positions?.map(p => p.shape) ?? []), ...(state.changes?.flatMap(c => [c.label, c.position?.shape ?? ""]) ?? []));
    }
    copy.push(...m.access.alternatives, m.access.stopNote, ...m.safety, m.evidence.knowledge, m.evidence.performance);
    for (const t of [m.guided, m.misconception.fresh]) {
      if ("setting" in t.state) {
        const state = t.state as unknown as { setting: string; cues: { text: string }[]; options: { label: string }[] };
        copy.push(state.setting, ...state.cues.map(c => c.text), ...state.options.map(o => o.label));
      }
      const wrong = t.choices.filter((_, i) => i !== t.correct);
      expect(new Set(wrong.map(c => c.feedback)).size).toBe(wrong.length);
      copy.push(t.prompt, ...t.hints, t.right, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""]));
      for (const c of t.choices.filter((_, i) => i !== t.correct)) expect(c.feedback).toContain(t.state.title);
      for (const text of [t.prompt, ...t.hints]) expect(text.toLowerCase()).not.toContain(t.choices[t.correct]!.label.toLowerCase());
    }
    expect(m.misconception.feedbackYes).not.toBe(m.misconception.feedbackNo);
    for (const text of copy) { expect(text.length).toBeLessThanOrEqual(280); expect(text).not.toMatch(/_|aivo\.|u\.physical-education\.|TODO|TBD|placeholder|movement_pathway|label_compare|decision_scene|rhythm_sequence|balance_base|object_trajectory|tactics_board|effort_planner|Result:|labeled inputs|occupied cells|for this example|tell me about a time|share your (?:personal|private)|describe your experience|as fast as|seconds|speed target/); }
  }
});

it("keeps the composed grade-three effort planner within the instruction contract's reading ceiling", () => {
  const { lesson } = composeLesson({
    template: getTemplateById("vigor.march-at-your-pace.v1")!,
    adaptation: deriveAdaptationProfile({ learnerTenantId: "vigor-copy", tutorSlug: "vigor", gradeLevel: "3", brain: null }),
    mode: "lesson",
  });
  expect(lesson.steps.some((step) => step.teaching?.model.kind === "effort_planner")).toBe(true);
  expect(fleschKincaidGrade(extractProseFromLesson(lesson))).toBeLessThanOrEqual(4);
});
