import { describe, expect, it } from "vitest";
import { CHRONO_TOPIC_MAP } from "../../src/teaching/domains/chrono-topic-map.js";
import { generateChronoTopicSegment } from "../../src/teaching/domains/chrono-generators.js";
import { chronoDisplaySchema, chronoTaskPresentationSchema } from "../../src/teaching/domains/chrono-display-schema.js";
import { presentChronoModel } from "../../src/teaching/domains/chrono-presentation.js";
import { chronoSourceFacts } from "../../src/teaching/domains/chrono-source-inquiry.js";

describe("chrono serialized display contract", () => {
  it("materializes all mapped segments without exposing evaluated choices in task states", () => {
    for (const row of CHRONO_TOPIC_MAP) {
      if (row.status !== "mapped") continue;
      const model = generateChronoTopicSegment(row, { segmentId: "display" })!.model;
      expect(presentChronoModel(model)).toEqual(model);
      for (const beat of [...model.beats, ...model.misconception.reteach]) expect(chronoDisplaySchema.safeParse(beat.state.display).success, row.canonicalSkillId).toBe(true);
      for (const task of [model.guided, model.fresh]) {
        expect(chronoDisplaySchema.safeParse(task.state.display).success).toBe(true);
        expect(chronoTaskPresentationSchema.safeParse(task.presentation).success).toBe(true);
        expect(task.presentation!.responses.some((response) => response.accepted)).toBe(true);
        expect(task.presentation!.responses.some((response) => !response.accepted)).toBe(true);
        expect(task.presentation!.choices.map((entry) => entry.id)).toEqual(task.presentation!.responses.map((entry) => entry.id));
        expect(JSON.stringify(task.state.display)).not.toMatch(/"(?:accepted|earliest|winnerIds|supportedIds|answer|correct)":/);
        expect(task.state).not.toHaveProperty("presentation");
        const visibleHeadings = [...task.state.display!.sources.map((source) => source.title), ...task.state.display!.lanes.map((lane) => lane.label)];
        if (model.kind === "chrono-economic-choice") visibleHeadings.push(task.state.display!.title);
        if ("statement" in task && task.statement) visibleHeadings.push(task.statement);
        for (const choice of task.presentation!.choices) {
          for (const heading of visibleHeadings) expect(heading.toLowerCase().includes(choice.label.toLowerCase()), `${row.canonicalSkillId}: caption or heading repeats a choice`).toBe(false);
        }
      }
      if (model.kind === "chrono-source-inquiry") {
        const facts = chronoSourceFacts(model.beats[0]!.state);
        expect(model.beats[0]!.state.display!.sources.map((entry) => entry.original)).toEqual(facts.sources.map((entry) => entry.original));
        expect(model.guided.state.display!.notes).toEqual([]);
        expect(model.guided.state.display!.context).toBeUndefined();
        expect(model.fresh.state.display!.context).toBeUndefined();
      }
      if (model.kind === "chrono-economic-choice") expect(model.guided.state.display!.notes).toEqual([]);
    }
  });
  it("rejects missing display titles and answer-marked choices", () => {
    expect(chronoDisplaySchema.safeParse({ title: "", notes: [], rows: [], sources: [], lanes: [] }).success).toBe(false);
    expect(chronoTaskPresentationSchema.safeParse({ choices: [], responses: [] }).success).toBe(false);
    expect(chronoTaskPresentationSchema.safeParse({ choices: [{ id: "x", label: "An option", correct: true }], responses: [{ id: "x", explanation: "A reason" }] }).success).toBe(false);
  });
});
