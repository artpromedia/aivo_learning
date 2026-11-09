import { describe, expect, it } from "vitest";
import { CHRONO_HISTORY_TOPICS } from "../../src/teaching/domains/chrono-history-topics.js";
import { CHRONO_TOPIC_MAP, resolveChronoTopic } from "../../src/teaching/domains/chrono-topic-map.js";
import { generateChronoTopicSegment } from "../../src/teaching/domains/chrono-generators.js";
import { chronoSourceFacts, chronoSourceFeedback, chronoClassifySourceStatement } from "../../src/teaching/domains/chrono-source-inquiry.js";
import { chronoTimelineFacts, chronoSequenceFeedback } from "../../src/teaching/domains/chrono-timeline.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";

describe("chrono reviewed history examples", () => {
  for (const [id, topic] of Object.entries(CHRONO_HISTORY_TOPICS)) {
    it(`${id}: generates a deterministic, registered, unscored segment with new task content`, () => {
      const row = resolveChronoTopic([id])!;
      expect(row.status).toBe("mapped");
      const segment = generateChronoTopicSegment(row, { segmentId: "history-test" })!;
      expect(segment.model.kind).toBe(topic.kind);
      expect(isRenderableTeachingSegment(segment, [topic.kind])).toBe(true);
      expect(generateChronoTopicSegment(row, { segmentId: "history-test" })).toEqual(segment);
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|correct|answer)":/);
      if (segment.model.kind === "chrono-source-inquiry" && topic.kind === "chrono-source-inquiry") {
        const model = segment.model;
        expect(model.beats.some((beat) => beat.why === topic.example.teachingPoint)).toBe(true);
        for (const beat of model.beats) {
          expect(chronoSourceFacts(beat.state).sources.map((source) => source.original)).toEqual(topic.example.demo.sources.map((source) => source.original));
          expect(beat.state.sources.every((source) => source.provenance === "composed" && /made-up|composed/i.test(source.citation))).toBe(true);
        }
        for (const task of [model.guided, model.fresh]) {
          expect(task.state.view).toBe("source");
          if (task.action === "classify-statement" && task.statement) {
          const actual = chronoClassifySourceStatement(task.state, task.statement)!;
          expect(chronoSourceFeedback(task.state, task.statement, actual).accepted).toBe(true);
          expect(chronoSourceFeedback(task.state, task.statement, actual === "observation" ? "unknown" : "observation").accepted).toBe(false);
          } else {
            expect(task.statement).toBeUndefined();
          }
        }
        expect(model.fresh.state.sources[0]!.original).not.toBe(model.beats[0]!.state.sources[0]!.original);
      }
      if (segment.model.kind === "chrono-timeline") {
        const model = segment.model;
        for (const task of [model.guided, model.fresh]) {
          const facts = chronoTimelineFacts(task.state);
          expect(facts.events.every((event) => event.position === null && !event.focused)).toBe(true);
          expect(chronoSequenceFeedback(task.state, facts.earliest[0]!).accepted).toBe(true);
        }
        expect(model.fresh.state.events.every((event) => !model.beats[0]!.state.events.some((other) => other.label === event.label))).toBe(true);
      }
      const copy = [...segment.model.beats, ...segment.model.misconception.reteach].flatMap((beat) => [beat.caption, beat.why]).join("\n");
      expect(copy).not.toMatch(/undefined|NaN|CHR-\d|aivo\.|c3\./);
    });
  }

  it("derives concurrent dates across parallel lanes without inventing an order", () => {
    const row = resolveChronoTopic(["c3.3.d2.his.1.parallel-timelines"])!;
    const model = generateChronoTopicSegment(row, { segmentId: "parallel" })!.model;
    if (model.kind !== "chrono-timeline") throw new Error("Expected timeline");
    const facts = chronoTimelineFacts(model.beats[1]!.state);
    expect(facts.earliest).toHaveLength(2);
    expect(new Set(facts.events.map((event) => event.lane)).size).toBe(2);
    expect(model.beats[1]!.caption).toContain("share the earliest date");
    expect(model.beats[2]!.caption).toContain("share the latest date");
    expect(model.misconception.reteach[0]!.why).not.toContain("earlier than the other dates");
  });

  it("keeps explicitly unresolved rows from attaching a guessed history example", () => {
    const row = { ...CHRONO_TOPIC_MAP[0]!, canonicalSkillId: "unknown.review-needed", status: "unresolved" as const, reason: "This hypothetical skill has no reviewed worked-example binding." };
    expect(generateChronoTopicSegment(row, { segmentId: "unresolved" })).toBeNull();
  });
});
