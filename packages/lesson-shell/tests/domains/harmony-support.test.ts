import { describe, expect, it } from "vitest";
import { HARMONY_SUPPORT_SPECS, generateHarmonyTeachingSegment, harmonyTeachingSegmentSchema, supportStateFor, supportStateSchema, fittingStrategies, supportSatisfies, harmonyClaimHolds, harmonyChoiceSatisfies, supportMessage, type HarmonySupportSpec } from "../../src/teaching/domains/harmony.js";

const spec = HARMONY_SUPPORT_SPECS["aivo.sel.3.try-strategy-first"]!;
const generate = (s = spec) => generateHarmonyTeachingSegment("support_menu", s, { segmentId: "support" })!;

describe("Harmony support menu", () => {
  it.each(Object.entries(HARMONY_SUPPORT_SPECS))("generates deterministic unscored teaching for %s", (_, spec) => {
    const segment = generate(spec);
    expect(segment).not.toBeNull();
    expect(segment).toEqual(generate(spec));
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    const model = segment.model;
    expect(model.kind).toBe("support_menu");
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.choices.map(c => harmonyChoiceSatisfies("support_menu", task.state, c))).toEqual(task.choices.map((_, i) => i === task.correct));
      expect(task.state.optOut).toMatch(/skip/);
      expect(task.state.helpRoute).toMatch(/trusted adult/);
      expect(task.state.strategies.some(s => s.mode !== "breathing" && task.state.fittingIds.includes(s.id))).toBe(true);
    }
    expect(model.misconception.claimHolds).toBe(harmonyClaimHolds("support_menu", model.misconception.state));
    expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|rubric)[^"]*"\s*:/i);
    expect(model.practice?.skippable).toBe(true);
    expect(generateHarmonyTeachingSegment("support_menu", spec, { segmentId: "avoid", avoid: [spec.demo.tool.toUpperCase()] })).toBeNull();
    expect(generateHarmonyTeachingSegment("support_menu", spec, { segmentId: "empty", avoid: ["", "unknown answer"] })).not.toBeNull();
  });
  it("checks requirements and needs rather than forcing a breathing exercise", () => {
    const s = supportStateFor(spec.demo);
    expect(fittingStrategies(s)).toEqual(["matched"]);
    expect(supportSatisfies(s, { ...s, selectedId: "matched" })).toBe(true);
    expect(supportSatisfies(s, { ...s, selectedId: "earn" })).toBe(false);
    expect(supportSatisfies(s, { ...s, selectedId: "unavailable" })).toBe(false);
    expect(supportMessage({ ...s, selectedId: "opt-out" })).toBe(s.optOut);
    expect(supportSatisfies(s, { ...s, scene: "Another context", selectedId: "matched" })).toBe(false);
  });
  it("prioritizes protective support in immediate danger and requires the support caption", () => {
    const danger: HarmonySupportSpec = structuredClone(spec);
    danger.guided = { ...danger.guided, immediateDanger: true, need: "immediate safety", tool: "Ask a trusted adult to follow the urgent-help route" };
    const segment = generate(danger);
    expect(segment).not.toBeNull();
    expect(segment.model.support).toMatch(/trusted adult/);
    expect(segment.model.guided.state.fittingIds).toEqual(["matched"]);
    delete segment.model.support;
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
  it.each(["display", "marked", "leaked", "opt-out", "conditional opt-out", "alternative", "reference", "need", "claim"])("rejects %s inconsistencies", mutation => {
    const segment = generate(), task = segment.model.guided;
    if (mutation === "display") task.state.fittingIds = ["unavailable"];
    if (mutation === "marked") task.choices[1]!.label += " ✓";
    if (mutation === "leaked") Object.assign(task.choices[1]!.state, { correct: true });
    if (mutation === "opt-out") task.state.optOut = "Finish first to earn a break";
    if (mutation === "conditional opt-out") task.state.optOut = "You may skip only after finishing your work.";
    if (mutation === "alternative") task.state.strategies[0]!.mode = "breathing";
    if (mutation === "reference") task.state.selectedId = "missing";
    if (mutation === "need") task.choices[1]!.state.need = "another need";
    if (mutation === "claim") segment.model.misconception.claimHolds = true;
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
  it("rejects empty and malformed strategy sets", () => {
    expect(supportStateSchema.safeParse({ ...supportStateFor(spec.demo), strategies: [] }).success).toBe(false);
    expect(generateHarmonyTeachingSegment("support_menu", { ...spec, guided: null! }, { segmentId: "bad" })).toBeNull();
  });
  it("uses plausible support comparisons and names the earned-support misconception", () => {
    for (const spec of Object.values(HARMONY_SUPPORT_SPECS)) {
      const segment = generate(spec);
      expect(segment.model.guided.choices[2]!.misconception).toBe("support_must_be_earned");
      expect(JSON.stringify(segment)).not.toMatch(/Walk out of school|Run outside alone|Try slow breathing/);
      expect(segment.model.support).toBe("If there is danger, get a trusted adult now. You do not have to try a tool first.");
    }
  });
});
