import { describe, expect, it } from "vitest";
import { HARMONY_STRENGTH_SPECS, generateHarmonyTeachingSegment, harmonyTeachingSegmentSchema, strengthStateFor, strengthStateSchema, supportedStatements, strengthSatisfies, harmonyClaimHolds, harmonyChoiceSatisfies } from "../../src/teaching/domains/harmony.js";

const spec = HARMONY_STRENGTH_SPECS["aivo.sel.5.sort-self-talk"]!;
const generate = (s = spec) => generateHarmonyTeachingSegment("strength_evidence", s, { segmentId: "strength" })!;
describe("Harmony strength evidence", () => {
  it.each(Object.entries(HARMONY_STRENGTH_SPECS))("generates deterministic unscored teaching for %s", (_, spec) => {
    const segment = generate(spec);
    expect(segment).not.toBeNull();
    expect(segment).toEqual(generate(spec));
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    for (const task of [segment.model.guided, segment.model.misconception.fresh]) {
      expect(task.choices.map(c => harmonyChoiceSatisfies("strength_evidence", task.state, c))).toEqual(task.choices.map((_, i) => i === task.correct));
    }
    expect(segment.model.misconception.claimHolds).toBe(harmonyClaimHolds("strength_evidence", segment.model.misconception.state));
    expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|rubric)[^"]*"\s*:/i);
    expect(segment.model.practice?.skippable).toBe(true);
    expect(generateHarmonyTeachingSegment("strength_evidence", spec, { segmentId: "avoid", avoid: [spec.demo.claim.toUpperCase()] })).toBeNull();
    expect(generateHarmonyTeachingSegment("strength_evidence", spec, { segmentId: "empty", avoid: [] })).not.toBeNull();
  });
  it("rejects fixed labels and citations that do not show the claimed action", () => {
    const s = strengthStateFor(spec.demo);
    expect(supportedStatements(s)).toEqual(["bounded"]);
    expect(strengthSatisfies(s, { ...s, selectedId: "bounded" })).toBe(true);
    expect(strengthSatisfies(s, { ...s, selectedId: "global" })).toBe(false);
    expect(strengthSatisfies(s, { ...s, selectedId: "mismatch" })).toBe(false);
    expect(strengthSatisfies(s, { ...s, scene: "A different event", selectedId: "bounded" })).toBe(false);
    s.statements[0]!.evidenceIds = [];
    expect(supportedStatements(s)).toEqual([]);
  });
  it.each(["display", "marked", "leaked", "citation", "empty", "claim", "label", "unsupported text"])("rejects %s inconsistencies", mutation => {
    const segment = generate(), task = segment.model.guided;
    if (mutation === "display") task.state.supportedIds = ["global"];
    if (mutation === "marked") task.choices[1]!.label += " correct";
    if (mutation === "leaked") Object.assign(task.choices[1]!, { score: 1 });
    if (mutation === "citation") task.state.statements[0]!.evidenceIds = ["missing"];
    if (mutation === "empty") task.state.evidence = [];
    if (mutation === "claim") segment.model.misconception.claimHolds = true;
    if (mutation === "label") task.choices[1]!.label = "Another statement";
    if (mutation === "unsupported text") {
      task.choices[1]!.state.statements[0]!.text = "I can fly without wings";
      task.choices[1]!.state.supportedIds = [];
      task.choices[1]!.label = "I can fly without wings";
    }
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
  it("rejects missing evidence and malformed specifications", () => {
    expect(strengthStateSchema.safeParse({ ...strengthStateFor(spec.demo), statements: [] }).success).toBe(false);
    expect(generateHarmonyTeachingSegment("strength_evidence", { ...spec, demo: null! }, { segmentId: "bad" })).toBeNull();
  });
});
