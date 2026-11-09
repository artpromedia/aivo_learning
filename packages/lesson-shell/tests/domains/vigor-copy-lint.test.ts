import { expect, it } from "vitest";
import { VIGOR_TOPIC_MAP } from "../../src/teaching/domains/vigor-topic-map.js";
import { generateVigorSegment } from "../../src/teaching/domains/vigor.js";
import type { VigorModel } from "../../src/teaching/domains/vigor-schema.js";

it("keeps identifiers, placeholders, long copy and answers out of learner instructions", () => {
  for (const row of VIGOR_TOPIC_MAP) {
    const segment = generateVigorSegment(row, { segmentId: "copy" }); if (!segment) continue;
    const m = segment.model as unknown as VigorModel<{ title: string }>;
    const copy = [m.construct, ...m.beats.flatMap(b => [b.caption, b.why ?? ""]), m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...m.misconception.reteach.flatMap(b => [b.caption, b.why ?? ""]), m.apply.prompt, ...m.apply.options.map(o => o.label), ...m.apply.reflectionStems];
    for (const t of [m.guided, m.misconception.fresh]) {
      copy.push(t.prompt, ...t.hints, t.right, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""]));
      for (const c of t.choices.filter((_, i) => i !== t.correct)) expect(c.feedback).toContain(t.state.title);
      for (const text of [t.prompt, ...t.hints]) expect(text.toLowerCase()).not.toContain(t.choices[t.correct]!.label.toLowerCase());
    }
    for (const text of copy) { expect(text.length).toBeLessThanOrEqual(280); expect(text).not.toMatch(/_|aivo\.|u\.physical-education\.|TODO|TBD|placeholder|movement_pathway|label_compare|as fast as|seconds|speed target/); }
  }
});
