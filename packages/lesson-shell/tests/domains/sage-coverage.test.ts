import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { teachingSegmentSchema, isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import { generateSageSegment, sageModel } from "../../src/teaching/domains/sage-generators.js";
import { SAGE_TOPIC_MAP, resolveSageTopic } from "../../src/teaching/domains/sage-topic-map.js";
import { SAGE_KINDS } from "../../src/teaching/domains/sage-engine.js";
import { sageCopyIssues, sageWhyIssues } from "../../src/teaching/domains/sage-copy-lint.js";
import { withoutPreKObservationSkills } from "../helpers/prek-observation-skills.js";

export const PENDING_KINDS = new Set<string>();

export function lintSageCopy(segment: NonNullable<ReturnType<typeof generateSageSegment>>) {
  const model = sageModel(segment);
  const tasks = [model.guided, model.misconception.fresh];
  const beats = [...model.beats, ...model.misconception.reteach];
  expect(sageWhyIssues(beats)).toEqual([]);
  for (const state of [...beats.map((beat) => beat.state), ...tasks.map((task) => task.state), ...(model.themes?.map((theme) => theme.state) ?? [])]) {
    const board = state.board;
    const displayed = [...(state.passages?.flatMap((passage) => [passage.title, ...passage.sentences]) ?? []), ...(board ? [board.heading, board.goal ?? "", ...board.rows.flatMap((row) => [row.label, row.text]), ...board.checklist, board.before ?? "", board.after ?? "", board.source?.title ?? "", board.source?.quote ?? ""] : [])];
    for (const text of displayed) expect(sageCopyIssues(text)).toEqual([]);
  }
  const copy = [...beats.flatMap((beat) => [beat.caption, beat.why ?? ""]), ...tasks.flatMap((task) => [task.prompt, task.right, ...task.hints, ...task.choices.map((choice) => choice.label)]), model.misconception.prompt, model.misconception.feedbackYes, model.misconception.feedbackNo];
  for (const text of copy) {
    expect(text).not.toMatch(/undefined|NaN|\[object|READ-\d|WRITE-\d|[a-z]_[a-z]|\b[a-z]+[A-Z][a-z]+\b|\b(?:score|points|mastered)\b/);
    expect(text.length).toBeLessThanOrEqual(280);
    expect(sageCopyIssues(text)).toEqual([]);
  }
  if (!model.grade || !Number.isFinite(Number(model.grade)) || Number(model.grade) <= 2) for (const beat of beats) {
    expect(sageCopyIssues(beat.caption, true)).toEqual([]);
  }
  for (const task of tasks) {
    expect(task.prompt).toMatch(/[?.!]$/);
    expect(task.prompt.length).toBeLessThanOrEqual(200);
    for (const choice of task.choices) expect(choice.label).not.toMatch(/\(correct\)|correct answer|✓|\(answer\)/i);
  }
}

it("maps every catalogue skill and validates implemented scripts", () => {
  const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as { skills: { id: string; subject: string; universeRefs?: string[] }[] });
  const skills = catalogue.skills.filter((skill) => ["reading", "writing"].includes(skill.subject));
  expect(skills).toHaveLength(795);
  expect(SAGE_TOPIC_MAP).toHaveLength(skills.length);
  expect(new Set(SAGE_TOPIC_MAP.map((row) => row.skillId)).size).toBe(skills.length);
  let passing = 0;
  let pending = 0;
  for (const skill of skills) {
    const row = SAGE_TOPIC_MAP.find((topic) => topic.skillId === skill.id);
    expect(row, skill.id).toBeDefined();
    expect(row!.universeRefs).toEqual(skill.universeRefs ?? []);
    expect(resolveSageTopic([skill.id.toUpperCase()])?.skillId).toBe(skill.id);
    if (PENDING_KINDS.has(row!.kind)) { pending++; continue; }
    const segment = generateSageSegment(row!.spec, { segmentId: "sage-coverage" });
    expect(segment, `${skill.id}: ${row!.mode}`).not.toBeNull();
    expect(teachingSegmentSchema.safeParse(segment).success, skill.id).toBe(true);
    expect(isRenderableTeachingSegment(segment, SAGE_KINDS)).toBe(true);
    lintSageCopy(segment!);
    passing++;
  }
  expect(passing + pending).toBe(795);
  console.info(`SAGE topic coverage: ${passing} passing; ${pending} pending rows.`);
});
