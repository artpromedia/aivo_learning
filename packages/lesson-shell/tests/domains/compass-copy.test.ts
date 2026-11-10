import { describe, expect, it } from "vitest";
import { COMPASS_TOPIC_MAP } from "../../src/teaching/domains/compass-topic-map.js";
import { generateCompassSegment } from "../../src/teaching/domains/compass.js";
import { compassLearnerCopy } from "../../src/teaching/domains/compass-copy.js";

describe("compass catalogue copy lint", () => {
  for (const row of COMPASS_TOPIC_MAP) it(row.skillId, () => {
    const segment = generateCompassSegment(row, { segmentId: `copy/${row.skillId}`.slice(0, 80) });
    expect(segment).not.toBeNull();
    const model = segment!.model, copy = compassLearnerCopy(model).join("\n");
    expect(copy).not.toMatch(/COM-[EL]\d+|aivo\.|u\.life\.|u\.executive-function\.|cec\.|\b[a-z]+_[a-z_]+\b|\b[a-z]+[A-Z][a-zA-Z0-9]*\b/);
    expect(copy).not.toMatch(/undefined|\bNaN\b|\ba (8|11|18|8\d)\b/i);
    expect(copy).not.toMatch(/\b(?:ADHD|autism|disorder|IEP|deficit|score|mastery|points|xp)\b|diagnos/i);
    for (const task of [model.guided, model.misconception.fresh]) {
      const answer = task.choices[task.correct]!.label.toLowerCase();
      for (const [i, choice] of task.choices.entries()) if (i !== task.correct) expect(choice.feedback!.toLowerCase()).not.toContain(answer);
    }
    expect(model.beats.some(b => b.why)).toBe(true);
    expect(JSON.stringify(model.apply)).not.toContain('"correct"');
    for (const beat of model.beats) expect(beat.caption.length).toBeLessThanOrEqual(280);
    if (model.kind === "compass_sort_rules") expect(model.beats.every(b => !b.caption.includes("Its border is not the rule"))).toBe(true);
    if (model.kind === "compass_safe_choice") expect(model.beats.every(b => !b.caption.includes("proposed"))).toBe(true);
  });
});
