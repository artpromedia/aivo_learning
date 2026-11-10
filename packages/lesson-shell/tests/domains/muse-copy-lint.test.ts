import { expect, it } from "vitest";
import { MUSE_TOPIC_MAP } from "../../src/teaching/domains/muse-topic-map.js";
import { generateMuseSegment } from "../../src/teaching/domains/muse.js";
import type { MuseModel } from "../../src/teaching/domains/muse-schema.js";

it("keeps identifiers, placeholders, long copy and answers out of learner instructions", () => {
  for (const row of MUSE_TOPIC_MAP) {
    const segment = generateMuseSegment(row, { segmentId: "copy" }); if (!segment) continue;
    const m = segment.model as unknown as MuseModel<{ title: string }>;
    const copy = [m.construct, ...m.beats.flatMap(b => [b.caption, b.why ?? ""]), m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...m.misconception.reteach.flatMap(b => [b.caption, b.why ?? ""]), m.create.prompt, ...m.create.options.map(o => o.label), ...m.create.reflectionStems];
    for (const t of [m.guided, m.misconception.fresh]) {
      copy.push(t.prompt, ...t.hints, t.right, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""]));
      for (const c of t.choices.filter((_, i) => i !== t.correct)) expect(c.feedback).toContain(t.state.title.toLowerCase());
      for (const text of [t.prompt, ...t.hints]) expect(text.toLowerCase()).not.toContain(t.choices[t.correct]!.label.toLowerCase());
    }
    for (const text of copy) { expect(text.length).toBeLessThanOrEqual(280); expect(text).not.toMatch(/_|aivo\.|u\.art\.|TODO|TBD|placeholder|composition_canvas|color_lab/); }
  }
});
