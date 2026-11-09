import { describe, expect, it } from "vitest";
import { generatePixelSegment } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { commandGridModelSchema } from "../../src/teaching/domains/pixel-grid-model.js";
import { pixelLearnerCopy } from "../../src/teaching/domains/pixel-dump.js";

describe("pixel learner copy", () => {
  it("keeps every C01 script concrete, readable and free of internal identifiers", () => {
    for (const row of PIXEL_TOPIC_MAP.filter(row => row.kind === "command_grid")) {
      const model = commandGridModelSchema.parse(generatePixelSegment(row, { segmentId: row.skillId })!.model);
      for (const copy of pixelLearnerCopy(model)) {
        expect(copy.trim().length, row.skillId).toBeGreaterThan(0);
        expect(copy, row.skillId).not.toMatch(/_|worked-example|csta\.|placeholder|TODO|C01|command_grid|follow-cards|precise-steps|improve-route|compare-routes|turn-moves/);
        expect(copy, row.skillId).not.toMatch(/\b(?:mastery|points|score|passed|failed)\b/i);
        if (row.status === "mapped" && row.spec.gradeBand === "prek2") for (const sentence of copy.split(/[.!?]+/).filter(Boolean)) expect(sentence.trim().split(/\s+/).length, copy).toBeLessThanOrEqual(20);
      }
      for (const task of [model.guided, model.misconception.fresh]) {
        expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
        for (const choice of task.choices.filter(c => c.feedback)) expect(choice.feedback).toMatch(/card|turn|Part 1|wait/);
      }
    }
  });
});
