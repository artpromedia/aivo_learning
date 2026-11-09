import { expect, it } from "vitest";
import { ECHO_TOPIC_MAP, generateEchoTeachingSegment } from "../../src/teaching/domains/echo.js";

export function echoCopy(): string[] {
  return ECHO_TOPIC_MAP.filter(r => r.binding === "mapped").flatMap(row => {
    const m = generateEchoTeachingSegment(row.kind!, row.spec!, { segmentId: row.skillId })!.model;
    const tasks = [m.guided, m.misconception.fresh];
    return [...m.beats, ...m.misconception.reteach].flatMap(b => [b.caption, b.why ?? "", b.state.situation])
      .concat(tasks.flatMap(g => [g.prompt, g.right, ...g.hints, ...g.choices.map(c => c.label)]), [m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo], m.bridges?.map(b => b.caption) ?? []);
  });
}
it("keeps learner copy plain, safe and free of internal identifiers", () => {
  for (const copy of echoCopy()) {
    expect(copy).not.toMatch(/aivo\.|asha\.|echo-\d|aac_board|request_vs_comment|[a-z]_[a-z]|✓|correct answer|disorder|impaired|wrong accent|you must (say|speak)/i);
    expect(copy.length).toBeLessThanOrEqual(280);
  }
});
