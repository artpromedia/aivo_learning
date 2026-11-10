import { describe, expect, it } from "vitest";
import { HARMONY_DECISION_SPECS, HARMONY_REQUEST_SPECS, HARMONY_SHARE_SPECS, HARMONY_SETTING_SPECS, generateHarmonyTeachingSegment, harmonyTeachingSegmentSchema, harmonyChoiceSatisfies, harmonyClaimHolds, harmonyMessage, harmonyCopyIssues,
  decisionStateFor, decisionFacts, decisionSatisfies, decisionStateSchema, requestStateFor, requestComplete, requestSatisfies, requestStateSchema, shareStateFor, shareFacts, shareSatisfies, shareStateSchema, settingStateFor, settingActions, settingSatisfies, settingStateSchema, type HarmonyChoiceSpec } from "../../src/teaching/domains/harmony.js";

const groups = [
  ["decision_board", HARMONY_DECISION_SPECS], ["request_composer", HARMONY_REQUEST_SPECS], ["share_check", HARMONY_SHARE_SPECS], ["setting_guide", HARMONY_SETTING_SPECS],
] as const;
for (const [kind, specs] of groups) describe(`Harmony ${kind}`, () => {
  it.each(Object.entries(specs))("generates deterministic, consistent, unscored teaching for %s", (_, spec) => {
    const segment = generateHarmonyTeachingSegment(kind, spec, { segmentId: "choice-test" })!;
    expect(segment).not.toBeNull();
    expect(generateHarmonyTeachingSegment(kind, spec, { segmentId: "choice-test" })).toEqual(segment);
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(harmonyCopyIssues(segment)).toEqual([]);
    const m = segment.model;
    for (const t of [m.guided, m.misconception.fresh]) {
      expect(t.choices.map(c => harmonyChoiceSatisfies(kind, t.state, c))).toEqual(t.choices.map((_, i) => i === t.correct));
      for (const choice of t.choices) expect(choice.label).toBe(harmonyMessage(kind, choice.state));
    }
    expect(m.misconception.claimHolds).toBe(harmonyClaimHolds(kind, m.misconception.state));
    expect(m.misconception.fresh.prompt).not.toBe(m.guided.prompt);
    expect(m.misconception.fresh.choices[m.misconception.fresh.correct]!.label).not.toBe(m.guided.choices[m.guided.correct]!.label);
    expect(m.practice?.skippable).toBe(true);
    expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|rubric)[^"]*"\s*:/i);
    for (const avoid of [[spec.demo.scene.toUpperCase()], [harmonyMessage(kind, m.beats[1]!.state).toUpperCase()]]) expect(generateHarmonyTeachingSegment(kind, spec, { segmentId: "avoid", avoid })).toBeNull();
    for (const avoid of [[], ["", "unrelated scored item token"]]) expect(generateHarmonyTeachingSegment(kind, spec, { segmentId: "avoid", avoid })).not.toBeNull();
  });
  it.each(["display", "label", "mark", "leak", "claim", "reference"])("rejects %s inconsistencies", mutation => {
    const spec = Object.values(specs)[0]!, segment = generateHarmonyTeachingSegment(kind, spec, { segmentId: "mutation" })!;
    const m = segment.model, state = m.guided.state as unknown as Record<string, unknown>;
    if (mutation === "display") {
      if (kind === "decision_board") state.preferredIds = ["invented"];
      if (kind === "request_composer") state.complete = !state.complete;
      if (kind === "share_check") state.requiredAction = "invented";
      if (kind === "setting_guide") state.fittingIds = ["invented"];
    }
    if (mutation === "label") m.guided.choices[0]!.label = "A different label.";
    if (mutation === "mark") m.guided.choices[1]!.label += " ✓";
    if (mutation === "leak") Object.assign(m.guided.choices[1]!.state, { isCorrect: true });
    if (mutation === "claim") m.misconception.claimHolds = !m.misconception.claimHolds;
    if (mutation === "reference") {
      if (kind === "decision_board" || kind === "setting_guide") state.selectedId = "invented";
      if (kind === "request_composer") state.alternativeId = "invented";
      if (kind === "share_check") state.privateIds = ["invented"];
    }
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
  it("fails closed for empty, malformed and mismatched specifications", () => {
    const spec = Object.values(specs)[0]!;
    for (const malformed of [{}, { ...spec, demo: null }, { ...spec, guided: {} }, { ...spec, fresh: null }]) expect(generateHarmonyTeachingSegment(kind, malformed as HarmonyChoiceSpec, { segmentId: "bad" })).toBeNull();
    expect(generateHarmonyTeachingSegment("feeling_explorer", spec, { segmentId: "wrong-kind" })).toBeNull();
  });
});

describe("Harmony decision criteria and evidence", () => {
  const spec = HARMONY_DECISION_SPECS["aivo.sel.3.two-solutions-first"]!;
  it("allows every tied defensible option, not one arbitrary winner", () => {
    const s = decisionStateFor(spec.fresh);
    expect(s.preferredIds).toEqual(["best", "alternative"]);
    expect(s.options.find(o => o.id === "rejected")!.meets).toEqual([]);
    expect(decisionSatisfies(s, { ...s, selectedId: "best" })).toBe(true);
    expect(decisionSatisfies(s, { ...s, selectedId: "alternative" })).toBe(true);
    expect(decisionSatisfies(s, { ...s, selectedId: "rejected" })).toBe(false);
    const untied = decisionStateFor(spec.guided);
    expect(untied.feasibleIds).toContain("alternative");
    expect(untied.preferredIds).toEqual(["best"]);
    expect(decisionSatisfies(untied, { ...untied, selectedId: "alternative" })).toBe(false);
  });
  it("revises the preferred route when evidence removes a requirement", () => {
    const before = decisionStateFor(spec.demo), after = decisionStateFor(spec.demo, "after");
    expect(before.preferredIds).toContain("best");
    expect(after.feasibleIds).not.toContain("best");
    expect(after.preferredIds).toEqual(["alternative"]);
    expect(decisionSatisfies(after, { ...before, selectedId: "best" })).toBe(false);
    expect(decisionStateSchema.safeParse({ ...after, matchedCounts: before.matchedCounts }).success).toBe(false);
    expect(decisionStateSchema.safeParse({ ...before, evidence: { ...before.evidence!, optionId: "missing" } }).success).toBe(false);
  });
  it("handles no feasible routes and rejects empty or unknown criterion references", () => {
    const s = decisionStateFor(spec.guided);
    s.options.forEach(o => o.meets = []);
    expect(decisionFacts(s).preferredIds).toEqual([]);
    expect(decisionSatisfies(s, { ...s, selectedId: "best" })).toBe(false);
    expect(decisionStateSchema.safeParse({ ...s, criteria: [] }).success).toBe(false);
    s.options[0]!.meets = ["missing"];
    expect(decisionStateSchema.safeParse({ ...s, ...decisionFacts(s) }).success).toBe(false);
  });
});

describe("Harmony request completeness and backup roles", () => {
  const spec = HARMONY_REQUEST_SPECS["aivo.sel.4.name-learning-needs"]!;
  it("requires the need, a specific ask and a role with capacity", () => {
    const s = requestStateFor(spec.guided);
    expect(requestComplete(s)).toBe(true);
    for (const parts of [{ ...s.parts, need: "" }, { ...s.parts, need: "another need" }, { ...s.parts, ask: "" }, { ...s.parts, ask: "Help me" }]) expect(requestComplete({ ...s, parts })).toBe(false);
    expect(requestSatisfies(s, { ...s, selectedHelper: "other" })).toBe(false);
    expect(requestSatisfies(s, { ...s, need: "a changed need" })).toBe(false);
    expect(requestComplete({ ...s, parts: { ...s.parts, when: "" } })).toBe(true);
  });
  it("uses the capable backup when the first helper is unavailable and keeps escalation", () => {
    const s = requestStateFor(spec.fresh);
    expect(s.helpers.find(h => h.id === s.primaryId)?.available).toBe(false);
    expect(s.selectedHelper).toBe(s.alternativeId);
    expect(s.complete).toBe(true);
    expect(s.escalation).toMatch(/trusted adult/);
    expect(requestComplete({ ...s, selectedHelper: s.primaryId })).toBe(false);
    expect(requestStateSchema.safeParse({ ...s, alternativeId: s.primaryId }).success).toBe(false);
    const unavailable = structuredClone(s);
    unavailable.helpers.find(h => h.id === s.alternativeId)!.available = false;
    expect(requestStateSchema.safeParse(unavailable).success).toBe(false);
    expect(requestStateSchema.safeParse({ ...s, helpers: [] }).success).toBe(false);
  });
  it("routes safety requests to trusted-adult support, never requiring private history", () => {
    const danger = HARMONY_REQUEST_SPECS["aivo.social.9.connect-friend-to-help"]!;
    const segment = generateHarmonyTeachingSegment(danger.kind, danger, { segmentId: "safety" })!;
    expect(segment.model.support).toMatch(/trusted adult/);
    delete segment.model.support;
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
});

describe("Harmony fictional sharing checks", () => {
  const spec = HARMONY_SHARE_SPECS["aivo.sel.6.check-before-sharing"]!;
  it("orders harm, privacy, refusal and missing consent without requiring real posting", () => {
    const s = shareStateFor(spec.fresh);
    expect(shareFacts(s).requiredAction).toBe("ready");
    expect(shareFacts({ ...s, people: [{ ...s.people[0]!, consent: "unknown" }] }).requiredAction).toBe("ask_first");
    expect(shareFacts({ ...s, people: [{ ...s.people[0]!, consent: "no" }] }).requiredAction).toBe("remove_person");
    const privacy = { ...s, items: [{ ...s.items[0]!, private: true }] };
    expect(shareFacts(privacy).requiredAction).toBe("remove_private");
    expect(shareFacts({ ...privacy, harmful: true }).requiredAction).toBe("tell_trusted_adult");
    expect(shareSatisfies(privacy, { ...privacy, selectedAction: "ready" })).toBe(false);
    expect(shareSatisfies(s, { ...s, audience: "a different audience", selectedAction: "ready" })).toBe(false);
  });
  it("rejects non-fictional, real-contact and empty card states", () => {
    const s = shareStateFor(spec.fresh);
    for (const bad of [{ ...s, fictional: false }, { ...s, items: [] }, { ...s, audience: "https://example.org/post" }, { ...s, audience: "a@example.org" }, { ...s, scene: "Call 212-555-0123" }]) expect(shareStateSchema.safeParse(bad).success).toBe(false);
  });
  it("requires protective support for harmful fictional exchanges", () => {
    const danger = HARMONY_SHARE_SPECS["aivo.sel.4.block-report-tell"]!;
    const segment = generateHarmonyTeachingSegment(danger.kind, danger, { segmentId: "harm" })!;
    expect(segment.model.support).toMatch(/trusted adult/);
    delete segment.model.support;
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
  it("does not treat a curated moment as a whole life when a fuller account is supplied", () => {
    const curated = HARMONY_SHARE_SPECS["aivo.social.9.curated-vs-real"]!, s = shareStateFor(curated.guided);
    const target = { ...s, selectedAction: s.requiredAction };
    expect(shareSatisfies(s, target)).toBe(true);
    expect(shareSatisfies(s, { ...target, selectedScope: "whole_life" })).toBe(false);
    expect(shareSatisfies(s, { ...target, context: { selected: "a changed moment", fuller: "a changed account" } })).toBe(false);
    expect(shareStateSchema.safeParse({ ...s, context: { selected: "one moment", fuller: "one moment" } }).success).toBe(false);
    const segment = generateHarmonyTeachingSegment(curated.kind, curated, { segmentId: "curated" })!;
    expect(segment.model.misconception.id).toBe("curated_is_complete");
    expect(segment.model.misconception.feedbackYes).toContain(curated.guided.context!.fuller);
  });
});

describe("Harmony verified local expectations", () => {
  const spec = HARMONY_SETTING_SPECS["aivo.sel.3.compare-setting-rules"]!;
  it("allows matching actions, observation and questions without universalizing a custom", () => {
    const s = settingStateFor(spec.demo);
    expect(settingActions(s)).toEqual(["local-action", "ask", "observe"]);
    for (const selectedId of ["local-action", "ask", "observe"]) expect(settingSatisfies(s, { ...s, selectedId })).toBe(true);
    expect(settingSatisfies(s, { ...s, selectedId: "mismatch" })).toBe(false);
    expect(settingSatisfies(s, { ...s, setting: "another setting", selectedId: "local-action" })).toBe(false);
  });
  it("keeps an unverified custom out of the required-action set", () => {
    const s = settingStateFor(spec.fresh);
    expect(settingActions(s)).toEqual(["ask", "observe"]);
    expect(settingSatisfies(s, { ...s, selectedId: "local-action" })).toBe(false);
    expect(settingStateSchema.safeParse({ ...s, fittingIds: ["local-action"] }).success).toBe(false);
    expect(settingStateSchema.safeParse({ ...s, focusExpectation: "missing" }).success).toBe(false);
    expect(settingStateSchema.safeParse({ ...s, expectations: [] }).success).toBe(false);
    expect(settingStateSchema.safeParse({ ...s, actions: s.actions.filter(a => a.method !== "ask") }).success).toBe(false);
  });
});
