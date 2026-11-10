import { describe, expect, it } from "vitest";
import { generateRhythmModel, rhythmAnswer, rhythmClaim, rhythmModelSchema, rhythmScene, rhythmStateSchema, deriveRhythm, RHYTHM_FOCUSES, RHYTHM_SCENARIOS } from "../../src/teaching/domains/vigor-rhythm.js";
import { generateBalanceModel, balanceAnswer, balanceClaim, balanceModelSchema, balanceScene, balanceStateSchema, balanceSupportIndex, deriveBalance, BALANCE_FOCUSES, BALANCE_SCENARIOS } from "../../src/teaching/domains/vigor-balance.js";
import { generateVigorSegment } from "../../src/teaching/domains/vigor.js";
import type { VigorGradeBand } from "../../src/teaching/domains/vigor-schema.js";

for (const kind of ["rhythm_sequence", "balance_base"] as const) describe(kind, () => {
  const rhythm = kind === "rhythm_sequence", focuses = rhythm ? RHYTHM_FOCUSES : BALANCE_FOCUSES, scenarios = rhythm ? RHYTHM_SCENARIOS : BALANCE_SCENARIOS;
  for (const gradeBand of ["prek2", "35", "68", "912"] as VigorGradeBand[]) for (const focus of focuses) for (const scenario of scenarios) it(`${gradeBand} ${focus} ${scenario}: engine-checked accessible storyboards`, () => {
    for (const variant of [0, 1, 2]) {
      const spec = { gradeBand, focus, scenario }, make = () => rhythm ? generateRhythmModel(spec, "test", variant) : generateBalanceModel(spec, "test", variant);
      const m: any = make(), schema = rhythm ? rhythmModelSchema : balanceModelSchema;
      const answer = (s: any, ask: string) => rhythm ? rhythmAnswer(s, ask) : balanceAnswer(s, ask);
      expect(m).toEqual(make()); expect(schema.safeParse(m).success).toBe(true);
      for (const item of [...m.beats, ...m.misconception.reteach, m.guided, m.misconception.fresh, ...m.apply.options]) expect(item.state.derived).toEqual(rhythm ? deriveRhythm(item.state) : deriveBalance(item.state));
      for (const t of [m.guided, m.misconception.fresh]) {
        expect(t.choices[t.correct].label).toBe(answer(t.state, t.ask));
        for (const copy of [t.prompt, ...t.hints]) expect(copy.toLowerCase()).not.toContain(answer(t.state, t.ask).toLowerCase());
        expect(t.hints).toHaveLength(3);
        const wrong = t.choices.filter((_: unknown, i: number) => i !== t.correct);
        expect(new Set(wrong.map((c: any) => c.feedback)).size).toBe(2);
        for (const c of wrong) { expect(c.feedback).toContain(t.state.title); expect(c.misconception).toBeTruthy(); }
      }
      expect(m.guided.state).not.toEqual(m.misconception.fresh.state);
      expect(answer(m.guided.state, focus)).not.toBe(answer(m.misconception.fresh.state, focus));
      expect(m.misconception.feedbackYes).not.toBe(m.misconception.feedbackNo);
      expect(rhythm ? rhythmClaim(m.misconception.state, m.misconception.claim) : balanceClaim(m.misconception.state, m.misconception.claim)).toBe(m.misconception.claimHolds);
      expect(m.apply.options.map((o: any) => o.mode)).toEqual(["describe", "watch"]);
      expect(JSON.stringify(m)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(m.apply)).not.toContain('"correct"');
      const mutate = (fn: (c: any) => void) => { const c = structuredClone(m); fn(c); expect(schema.safeParse(c).success).toBe(false); };
      mutate(c => { c.guided.state.derived.extra = true; });
      mutate(c => { c.guided.correct = (c.guided.correct + 1) % 3; });
      mutate(c => { c.guided.choices[c.guided.correct].feedback = "Not allowed"; });
      mutate(c => { const wrong = c.guided.choices.filter((_: unknown, i: number) => i !== c.guided.correct); wrong[1].feedback = wrong[0].feedback; });
      mutate(c => { c.misconception.claimHolds = true; });
      mutate(c => { c.misconception.feedbackNo = c.misconception.feedbackYes; });
      mutate(c => { c.misconception.fresh = c.guided; });
      mutate(c => { c.apply.options[0].correct = true; });
      mutate(c => { c.beats.forEach((b: any) => { delete b.why; }); });
      mutate(c => { if (rhythm) c.guided.state.steps[0].move = "run fast"; else c.guided.state.positions[0].basePoints = []; });
    }
  });
  it("fails closed for unsupported specs and avoided answers without changing topics", () => {
    const scenario = scenarios[0]!, focus = focuses[0]!, gradeBand = "35";
    const avoid = new Set([0, 1, 2].map(v => rhythm ? rhythmAnswer(rhythmScene(scenario, v), focus) : balanceAnswer(balanceScene(scenario, v), focus)));
    expect(generateVigorSegment({ kind, scenario, focus, gradeBand }, { segmentId: "avoid", avoid })).toBeNull();
    expect(generateVigorSegment({ kind, scenario: "absent", focus, gradeBand }, { segmentId: "absent" })).toBeNull();
  });
});
it("derives rhythm landings, empty count boxes, counts per move, and all repeated forms", () => {
  for (const [v, form] of ["AB", "ABA", "AABB"].entries()) {
    const s = rhythmScene("song-cards", v), d = deriveRhythm(s);
    expect(d.patternForm).toBe(form); expect(d.repeats).toBe(true);
    expect(d.totalCounts).toBe(s.beatsPerBar * s.bars);
    expect(d.countsPerMove.reduce((n, m) => n + m.total, 0)).toBe(s.steps.length);
    for (const step of s.steps) expect(d.landings).toContainEqual({ count: step.beat, move: step.move });
  }
  const s = rhythmScene("song-cards", 2); s.askCount = 2;
  expect(rhythmAnswer(s, "count_move")).toBe("No new move");
  expect(s.steps.length).toBeLessThan(s.derived.totalCounts);
  s.steps = [{ beat: 1, move: "nod", level: "middle" }]; s.derived = deriveRhythm(s);
  expect(s.derived.patternForm).toBe("none"); expect(s.derived.repeats).toBe(false);
});
it("rejects empty, duplicate, false-pattern and out-of-range rhythm inputs; flags unaligned moves", () => {
  const s = rhythmScene("mirror-cards", 0);
  for (const mutate of [(c: any) => { c.steps = []; }, (c: any) => { c.steps[1].beat = c.steps[0].beat; }, (c: any) => { c.bars = 5; }, (c: any) => { c.beatsPerBar = 1; }, (c: any) => { c.repeatPattern = "ABA"; }, (c: any) => { c.askCount = 17; }]) {
    const c = structuredClone(s); mutate(c); expect(rhythmStateSchema.safeParse(c).success).toBe(false);
  }
  s.steps[0]!.beat = 1.5; s.steps[1]!.beat = 17; s.derived = deriveRhythm(s);
  expect(s.derived.unalignedMoves).toEqual([0, 1]);
  expect(() => rhythmAnswer(s, "count_move")).toThrow();
  expect(() => rhythmAnswer(rhythmScene("song-cards", 0), "unknown")).toThrow();
});
it("orders balance by center, width, height and contacts, including seated and wheelchair supports", () => {
  const s = balanceScene("steady-stop", 0), d = deriveBalance(s), p = s.positions[0]!;
  expect(d.mostStable).toBe("supported"); expect(d.leastStable).toBe("target");
  expect(d.positions.map(p => p.contactCount)).toEqual([1, 2, 3]);
  expect(balanceSupportIndex({ ...p, centerOverBase: true })).toBeGreaterThan(balanceSupportIndex(p));
  expect(balanceSupportIndex({ ...p, baseWidth: "wide" })).toBeGreaterThan(balanceSupportIndex(p));
  expect(balanceSupportIndex({ ...p, centerHeight: "low" })).toBeGreaterThan(balanceSupportIndex(p));
  expect(balanceSupportIndex({ ...p, basePoints: ["left foot", "right foot"] })).toBeGreaterThan(balanceSupportIndex(p));
  expect(balanceScene("base-diagram", 1).positions.some(p => p.basePoints.includes("wheelchair-seat"))).toBe(true);
  expect(s.positions.some(p => p.basePoints.includes("seat"))).toBe(true);
});
it("rejects empty contacts, duplicate supports, tied positions/changes, and missing balance targets", () => {
  const s = balanceScene("weight-shift", 0);
  for (const mutate of [(c: any) => { c.positions[0].basePoints = []; }, (c: any) => { c.positions[0].basePoints.push(c.positions[0].basePoints[0]); }, (c: any) => { c.target = "absent"; }, (c: any) => { c.positions[1] = { ...c.positions[0], id: "tie", shape: "Tie" }; }, (c: any) => { c.changes[1].position = c.changes[0].position; }]) {
    const c = structuredClone(s); mutate(c); expect(balanceStateSchema.safeParse(c).success).toBe(false);
  }
  expect(() => balanceAnswer(s, "unknown")).toThrow();
});
