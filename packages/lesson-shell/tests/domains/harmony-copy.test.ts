import { describe, expect, it } from "vitest";
import { HARMONY_TOPIC_MAP, generateHarmonyTeachingSegment } from "../../src/teaching/domains/harmony.js";
import { harmonyCopyIssues } from "../../src/teaching/domains/harmony-copy.js";

const rows = HARMONY_TOPIC_MAP.filter(r => r.binding === "mapped");
describe("Harmony learner-copy lint", () => {
  it.each(rows)("lints every visible line for $skillId", row => {
    const segment = generateHarmonyTeachingSegment(row.kind, row.spec!, { segmentId: "copy-lint" });
    expect(segment).not.toBeNull();
    expect(harmonyCopyIssues(segment!)).toEqual([]);
  });
  it.each(["nested", "lowercase", "lowercase start", "repeated", "repeated reteach", "id", "enum", "mark", "machine", "subject", "long feedback"])("catches %s regressions", mutation => {
    const row = rows[0]!, segment = generateHarmonyTeachingSegment(row.kind, row.spec!, { segmentId: "bad-copy" })!;
    if (mutation === "nested") segment.model.guided.prompt = "Does “Sam says “go”” fit?";
    if (mutation === "lowercase") segment.model.guided.prompt = "Read the clue. the peer left.";
    if (mutation === "lowercase start") segment.model.guided.right = "“the peer left” is only a report.";
    if (mutation === "repeated") segment.model.misconception.feedbackYes = `Notice this: ${segment.model.guided.right}`;
    if (mutation === "repeated reteach") segment.model.misconception.reteach[0]!.why = segment.model.guided.right;
    if (mutation === "id") segment.model.guided.prompt = "Check aivo.sel.3.example.";
    if (mutation === "enum") segment.model.guided.prompt = "Choose accept_no.";
    if (mutation === "mark") segment.model.guided.choices[0]!.label += " ✓";
    if (mutation === "machine") segment.model.guided.prompt = "Sam knows: the route.";
    if (mutation === "subject") segment.model.guided.choices[0]!.label = "Say it will not happen again.";
    if (mutation === "long feedback") segment.model.misconception.feedbackYes = "Jo waits. Silence is not a yes. Jo asks once.";
    expect(harmonyCopyIssues(segment).length).toBeGreaterThan(0);
  });
});
