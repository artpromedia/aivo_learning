import { expect, it } from "vitest";
import { generateMuseSegment } from "../../src/teaching/domains/muse.js";
import { compositionModelSchema } from "../../src/teaching/domains/muse-composition.js";
import { MUSE_TOPIC_MAP } from "../../src/teaching/domains/muse-topic-map.js";

it("tags every generated guided and fresh task as supported practice", () => {
  let generated = 0;
  for (const row of MUSE_TOPIC_MAP) {
    const segment = generateMuseSegment(row, { segmentId: "evidence/" + row.skillId });
    if (!segment) continue;
    generated++;
    const model = segment.model as { guided: { stage: string; purpose: string }; misconception: { fresh: { stage: string; purpose: string } } };
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.stage).toBe("guided");
      expect(task.purpose).toBe("practice");
    }
  }
  expect(generated).toBe(135);
});

it("normalizes legacy tasks and rejects empty or independent-purpose tags", () => {
  const segment = generateMuseSegment({ kind: "composition_canvas", focus: "overlap", scenario: "garden", gradeBand: "35" }, { segmentId: "legacy-evidence" })!;
  const model = JSON.parse(JSON.stringify(segment.model));
  delete model.guided.stage;
  delete model.guided.purpose;
  expect(compositionModelSchema.parse(model).guided.stage).toBe("guided");
  for (const [key, value] of [["stage", ""], ["stage", "transfer"], ["purpose", "independent_check"]]) {
    const bad = JSON.parse(JSON.stringify(segment.model));
    bad.guided[key] = value;
    expect(compositionModelSchema.safeParse(bad).success).toBe(false);
  }
});
