import { describe, expect, it } from "vitest";
import { HARMONY_CONSENT_SPECS, HARMONY_CONVERSATION_SPECS, HARMONY_PERSPECTIVE_SPECS, HARMONY_NEGOTIATION_SPECS, generateHarmonyTeachingSegment, harmonyTeachingSegmentSchema, harmonyChoiceSatisfies, harmonyClaimHolds, harmonyMessage, consentStateFor, consentStateSchema, consentActions, consentSatisfies, conversationStateFor, conversationStateSchema, clarifyingRepairs, perspectiveStateFor, perspectiveStateSchema, perspectiveFacts, perspectiveStatus, negotiationStateFor, negotiationStateSchema, negotiationOptions, type HarmonyInteractionSpec } from "../../src/teaching/domains/harmony.js";

for (const [kind, specs] of [
  ["consent_check", HARMONY_CONSENT_SPECS], ["conversation_repair", HARMONY_CONVERSATION_SPECS],
  ["perspective_board", HARMONY_PERSPECTIVE_SPECS], ["negotiation_table", HARMONY_NEGOTIATION_SPECS],
] as const) {
  describe(`Harmony ${kind}`, () => {
    const spec = Object.values(specs)[0]!;
    const generate = () => generateHarmonyTeachingSegment(kind, spec, { segmentId: "test" })!;
    it.each(Object.entries(specs))("deterministic, engine-consistent, unscored %s", (_, spec) => {
      const segment = generateHarmonyTeachingSegment(kind, spec, { segmentId: "authored" });
      expect(segment).not.toBeNull();
      expect(segment).toEqual(generateHarmonyTeachingSegment(kind, spec, { segmentId: "authored", avoid: [] }));
      expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(true);
      const model = segment!.model;
      for (const task of [model.guided, model.misconception.fresh]) {
        expect(task.choices.map(c => harmonyChoiceSatisfies(kind, task.state, c))).toEqual(task.choices.map((_, i) => i === task.correct));
        task.choices.forEach(c => expect(c.label).toBe(harmonyMessage(kind, c.state)));
      }
      expect(model.misconception.claimHolds).toBe(harmonyClaimHolds(kind, model.misconception.state));
      expect(model.guided.prompt).not.toBe(model.misconception.fresh.prompt);
      expect(model.practice?.skippable).toBe(true);
      expect(model.practice?.modes).toContain("typed");
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|rubric)[^"]*"\s*:/i);
      expect(generateHarmonyTeachingSegment(kind, spec, { segmentId: "avoid", avoid: [spec.demo.scene.toUpperCase()] })).toBeNull();
      expect(generateHarmonyTeachingSegment(kind, spec, { segmentId: "answer-avoid", avoid: [harmonyMessage(kind, model.beats[1]!.state).toUpperCase()] })).toBeNull();
      expect(generateHarmonyTeachingSegment(kind, spec, { segmentId: "empty", avoid: ["", "unrelated scored answer"] })).not.toBeNull();
    });
    it.each(["label", "mark", "leak", "display", "claim", "fresh", "context"])("rejects %s inconsistencies", mutation => {
      const segment = generate(), model = segment.model, task = model.guided;
      if (mutation === "label") task.choices[1]!.label = "Invented message";
      if (mutation === "mark") task.choices[1]!.label += " correct";
      if (mutation === "leak") Object.assign(task.choices[1]!.state, { isCorrect: true });
      if (mutation === "display") {
        const state = task.state as unknown as Record<string, unknown>;
        for (const key of ["validActions", "clarifyingIds", "knownIds", "fittingIds"]) if (key in state) state[key] = ["invented"];
      }
      if (mutation === "claim") model.misconception.claimHolds = !model.misconception.claimHolds;
      if (mutation === "fresh") model.misconception.fresh = structuredClone(task);
      if (mutation === "context") task.choices[1]!.state.scene = "Another fictional scene";
      expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
    });
    it("fails closed for empty, malformed and mismatched specifications", () => {
      expect(generateHarmonyTeachingSegment(kind, { ...spec, demo: null! }, { segmentId: "bad" })).toBeNull();
      expect(generateHarmonyTeachingSegment(kind, {} as HarmonyInteractionSpec, { segmentId: "bad" })).toBeNull();
      expect(generateHarmonyTeachingSegment("feeling_explorer", spec, { segmentId: "mismatch" })).toBeNull();
    });
  });
}

describe("Consent conditions", () => {
  const example = HARMONY_CONSENT_SPECS["aivo.sel.k.ask-to-join-play"]!.demo;
  it.each([
    ["yes", false, false, ["proceed"]], ["no", false, false, ["accept_no", "choose_other"]],
    ["none", false, false, ["ask_once"]], ["unsure", false, false, ["ask_once"]],
    ["yes", true, false, ["get_trusted_adult"]], ["yes", false, true, ["get_trusted_adult"]],
  ] as const)("routes %s, pressure %s, harm %s", (answer, pressure, harm, actions) => {
    const s = consentStateFor({ ...example, answer, pressure, harm });
    expect(consentActions(s)).toEqual(actions);
    expect(consentStateSchema.safeParse(s).success).toBe(true);
    if (pressure || harm) expect(consentSatisfies(s, { ...s, selectedAction: "proceed" })).toBe(false);
  });
  it("rejects invented permission and missing safety support", () => {
    const spec = HARMONY_CONSENT_SPECS["aivo.sel.6.name-pressure-moves"]!;
    const segment = generateHarmonyTeachingSegment(spec.kind, spec, { segmentId: "safety" })!;
    delete segment.model.support;
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
    expect(consentStateSchema.safeParse({ ...consentStateFor(example), answer: "maybe" }).success).toBe(false);
  });
});
describe("Conversation meaning and equal modalities", () => {
  const example = HARMONY_CONVERSATION_SPECS["aivo.sel.3.agreed-listening-signal"]!.demo;
  it.each(["text", "AAC", "gesture"] as const)("accepts a meaning repair using %s", modality => {
    const s = conversationStateFor({ ...example, modality });
    expect(clarifyingRepairs(s)).toEqual(["clarify"]);
    expect(conversationStateSchema.safeParse(s).success).toBe(true);
    s.repairs[0]!.addresses = [];
    expect(clarifyingRepairs(s)).toEqual([]);
  });
  it("rejects empty transcripts, invented references and invented repair facts", () => {
    const s = conversationStateFor(example);
    expect(conversationStateSchema.safeParse({ ...s, turns: [] }).success).toBe(false);
    s.repairs[0]!.addresses = ["another word"];
    expect(conversationStateSchema.safeParse(s).success).toBe(false);
  });
});
describe("Perspective sources, uncertainty and assumptions", () => {
  const spec = HARMONY_PERSPECTIVE_SPECS["aivo.sel.1.predict-character-feeling"]!;
  it("keeps known, unknown and assumed separate", () => {
    expect(perspectiveStatus(perspectiveStateFor(spec.demo))).toBe("known");
    expect(perspectiveStatus(perspectiveStateFor(spec.guided))).toBe("unknown");
    expect(perspectiveStatus(perspectiveStateFor(spec.fresh))).toBe("assumed");
    const s = perspectiveStateFor(spec.guided);
    expect(perspectiveFacts(s)).toEqual({ knownIds: [], unknownIds: ["record"], assumedIds: ["guess"] });
  });
  it("can teach a clarifying question instead of assigning a thought", () => {
    const q = { ...spec, demo: { ...spec.demo, goal: "question" as const }, guided: { ...spec.guided, goal: "question" as const }, fresh: { ...spec.fresh, goal: "question" as const } };
    const segment = generateHarmonyTeachingSegment(q.kind, q, { segmentId: "question" });
    expect(segment).not.toBeNull();
    expect(segment!.model.guided.choices[1]!.label).toContain(spec.guided.person);
  });
  it("rejects invalid sources, empty people and missing disclosure support", () => {
    const s = perspectiveStateFor(spec.demo);
    s.facts[0]!.knownBy = ["absent"];
    expect(perspectiveStateSchema.safeParse(s).success).toBe(false);
    expect(perspectiveStateSchema.safeParse({ ...s, people: [] }).success).toBe(false);
    const safety = HARMONY_PERSPECTIVE_SPECS["aivo.social.9.respond-to-disclosure"]!;
    const segment = generateHarmonyTeachingSegment(safety.kind, safety, { segmentId: "safety" })!;
    delete segment.model.support;
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
});
describe("Negotiation needs, repair and protective support", () => {
  const spec = HARMONY_NEGOTIATION_SPECS["aivo.sel.3.apologize-and-repair"]!;
  it("requires every need and a concrete repair, not forgiveness", () => {
    const s = negotiationStateFor(spec.demo);
    expect(negotiationOptions(s)).toEqual(["agreement"]);
    s.options[0]!.repairAction = null;
    expect(negotiationOptions(s)).toEqual([]);
    expect(negotiationStateSchema.safeParse({ ...s, fittingIds: [], options: s.options.map(o => ({ ...o, requiresForgiveness: true })) }).success).toBe(false);
  });
  it("rejects engine-matching marked labels, but accepts the verb correct in a repair", () => {
    const segment = generateHarmonyTeachingSegment(spec.kind, spec, { segmentId: "marked" })!;
    const s = negotiationStateFor(spec.guided);
    s.options[0]!.label += " ✓";
    segment.model.guided.state = s;
    segment.model.guided.choices = ["partial", "agreement", "promise"].map((selectedId, i) => {
      const state = { ...s, selectedId };
      return { state, label: harmonyMessage(spec.kind, state), ...(i === 1 ? {} : { misconception: "one_need_only" }) };
    });
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
    const repair = HARMONY_NEGOTIATION_SPECS["aivo.social.11.repair-after-error"]!;
    expect(generateHarmonyTeachingSegment(repair.kind, repair, { segmentId: "repair" })).not.toBeNull();
  });
  it.each(["unsafe", "powerImbalance"] as const)("prioritizes protection for %s", flag => {
    const s = negotiationStateFor(spec.demo);
    s[flag] = true;
    expect(negotiationOptions(s)).toEqual(["help"]);
  });
  it("rejects unknown needs, empty parties and omitted safety support", () => {
    const s = negotiationStateFor(spec.demo);
    s.options[0]!.meets = ["absent"];
    expect(negotiationStateSchema.safeParse(s).success).toBe(false);
    expect(negotiationStateSchema.safeParse({ ...s, parties: [] }).success).toBe(false);
    const safety = HARMONY_NEGOTIATION_SPECS["aivo.sel.6.cool-down-group-chat"]!;
    const segment = generateHarmonyTeachingSegment(safety.kind, safety, { segmentId: "safety" })!;
    delete segment.model.support;
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
});
