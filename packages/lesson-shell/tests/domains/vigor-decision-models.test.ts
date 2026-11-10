import { describe, expect, it } from "vitest";
import { decisionAnswer, decisionClaim, decisionModelSchema, decisionStateSchema, deriveDecision, generateDecisionModel, DECISION_FOCUSES, DECISION_SCENARIOS } from "../../src/teaching/domains/vigor-decision.js";
import { decisionScene } from "../../src/teaching/domains/vigor-decision-scenes.js";
import { generateVigorSegment } from "../../src/teaching/domains/vigor.js";
import type { VigorGradeBand } from "../../src/teaching/domains/vigor-schema.js";

it("explains the crossing misconceptions separately and gives graded van-specific hints", () => {
  const m = generateDecisionModel({ scenario: "crossing", focus: "best_option", gradeBand: "prek2" }, "crossing", 0);
  const wrong = m.guided.choices.filter((_, i) => i !== m.guided.correct);
  expect(wrong.find(c => c.misconception === "follow_peers")!.feedback).toContain("Your friend can't see past the van either");
  expect(wrong.find(c => c.misconception === "quick_look_is_clear_view")!.feedback).toContain("A quick look can't see through the van");
  expect(m.guided.hints[0]).toBe("Look at what the van does to your view.");
  expect(m.guided.hints[1]).toContain("A van blocks");
  expect(m.guided.hints[2]).toContain("Compare plans");
  expect(m.misconception.feedbackYes).toMatch(/^Not quite\./);
  expect(m.misconception.feedbackNo).toMatch(/^That’s right\./);
  expect(m.misconception.feedbackNo).toContain("wait with an adult for a clear view");
  const copy = structuredClone(m);
  copy.misconception.feedbackNo = copy.misconception.feedbackYes;
  expect(decisionModelSchema.safeParse(copy).success).toBe(false);
});

for (const gradeBand of ["prek2", "35", "68", "912"] as VigorGradeBand[]) describe(gradeBand, () => {
  for (const scenario of DECISION_SCENARIOS) for (const focus of DECISION_FOCUSES) it(`${scenario} ${focus}: three deterministic, engine-checked scenes`, () => {
    for (const variant of [0, 1, 2]) {
      const spec = { scenario, focus, gradeBand }, m = generateDecisionModel(spec, "test", variant);
      expect(m).toEqual(generateDecisionModel(spec, "test", variant));
      expect(decisionModelSchema.safeParse(m).success).toBe(true);
      for (const state of [...m.beats, ...m.misconception.reteach, m.guided, m.misconception.fresh, ...m.apply.options].map(x => x.state)) expect(state.derived).toEqual(deriveDecision(state));
      for (const t of [m.guided, m.misconception.fresh]) {
        const answer = decisionAnswer(t.state, t.ask);
        expect(t.hints.length).toBeGreaterThanOrEqual(2);
        expect(t.hints.length).toBeLessThanOrEqual(3);
        const wrong = t.choices.filter((_, i) => i !== t.correct);
        expect(new Set(wrong.map(c => c.feedback)).size).toBe(wrong.length);
        expect(t.choices[t.correct]!.label).toBe(answer);
        for (const copy of [t.prompt, ...t.hints]) expect(copy.toLowerCase()).not.toContain(answer.toLowerCase());
        for (const [i,c] of t.choices.entries()) {
          if (i === t.correct) { expect(c.feedback).toBeUndefined(); expect(c.misconception).toBeUndefined(); }
          else { expect(c.feedback).toContain(t.state.title); expect(c.misconception).toBeTruthy(); }
        }
      }
      expect(m.misconception.feedbackYes).not.toBe(m.misconception.feedbackNo);
      expect(m.guided.state.setting).not.toBe(m.misconception.fresh.state.setting);
      expect(decisionAnswer(m.guided.state, focus)).not.toBe(decisionAnswer(m.misconception.fresh.state, focus));
      expect(decisionClaim(m.misconception.state, m.misconception.claim)).toBe(m.misconception.claimHolds);
      expect(JSON.stringify(m)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(m.apply)).not.toContain('"correct"');
      expect(m.apply.options.map(o => o.mode)).toEqual(["describe", "watch"]);
      const mutate = (fn: (copy: any) => void) => { const copy = structuredClone(m); fn(copy); expect(decisionModelSchema.safeParse(copy).success).toBe(false); };
      mutate(c => { c.guided.state.derived.best = "unknown"; });
      mutate(c => { c.guided.correct = (c.guided.correct + 1) % 3; });
      mutate(c => { c.misconception.claimHolds = !c.misconception.claimHolds; });
      mutate(c => { c.misconception.fresh = c.guided; });
      mutate(c => { c.apply.options[0].correct = true; });
      mutate(c => { c.guided.choices[c.guided.correct].misconception = "wrong"; });
      mutate(c => { c.beats[0].state.cues[0].text = "Changed cue"; });
      mutate(c => { c.beats.forEach((b: any) => { delete b.why; }); });
    }
  });
});
it("rejects ties, unknown references, duplicate ids, empty critical cues, and unhandled adult needs", () => {
  const s = decisionScene("crossing", "35", 0);
  const mutate = (fn: (copy: typeof s) => void) => { const copy = structuredClone(s); fn(copy); expect(decisionStateSchema.safeParse(copy).success).toBe(false); };
  mutate(c => { c.options[1] = { ...c.options[0]!, id: "tie" }; });
  mutate(c => { c.options[0]!.handles.push("absent"); });
  mutate(c => { c.cues[1]!.id = c.cues[0]!.id; });
  mutate(c => { c.cues.forEach(cue => { cue.critical = false; }); });
  mutate(c => { c.options[0]!.involvesTrustedAdult = false; });
  mutate(c => { c.options[0]!.addsRisk = true; });
  expect(() => decisionAnswer(s, "unknown")).toThrow();
  expect(() => decisionClaim(s, { type: "option_is_best", params: { option: "unknown" } })).toThrow();
  expect(decisionClaim(s, { type: "option_is_best", params: { option: s.options[0]!.id } })).toBe(true);
  expect(decisionClaim(s, { type: "no_adult_needed", params: {} })).toBe(false);
});
it("tracks unmet critical cues and risk independently, including multiple critical cues", () => {
  const s = decisionScene("hazard", "68", 0);
  s.cues[1]!.critical = true;
  s.options[2]!.handles = ["important", "support"];
  s.options[2]!.involvesTrustedAdult = true;
  s.options[2]!.addsRisk = true;
  const d = deriveDecision(s);
  expect(d.best).toBe(s.options[0]!.id);
  expect(d.criticalCount).toBe(2);
  expect(d.options[1]!.unmetCritical).toEqual(["important"]);
  expect(d.options[2]).toMatchObject({ unmetCritical: [], addsRisk: true });
  s.cues[1]!.type = "needs_adult";
  expect(() => decisionAnswer(s, "key_cue")).toThrow();
});
it("fails closed for unsupported content and avoided answers without switching constructs", () => {
  expect(generateVigorSegment({ kind: "decision_scene", scenario: "unknown", focus: "best_option", gradeBand: "35" }, { segmentId: "bad" })).toBeNull();
  const avoid = new Set([0,1,2].map(v => decisionAnswer(decisionScene("crossing", "35", v), "best_option")));
  expect(generateVigorSegment({ kind: "decision_scene", scenario: "crossing", focus: "best_option", gradeBand: "35" }, { segmentId: "avoid", avoid })).toBeNull();
});
