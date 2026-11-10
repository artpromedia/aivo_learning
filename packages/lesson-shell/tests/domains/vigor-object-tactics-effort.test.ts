import { describe, expect, it } from "vitest";
import { generateObjectModel, objectAnswer, objectClaim, objectModelSchema, objectScene, objectStateSchema, deriveObject, OBJECT_FOCUSES, OBJECT_SCENARIOS } from "../../src/teaching/domains/vigor-object.js";
import { generateTacticsModel, tacticsAnswer, tacticsClaim, tacticsModelSchema, tacticsScene, tacticsStateSchema, deriveTactics, TACTICS_FOCUSES, TACTICS_SCENARIOS } from "../../src/teaching/domains/vigor-tactics.js";
import { generateEffortModel, effortAnswer, effortClaim, effortModelSchema, effortScene, effortStateSchema, deriveEffort, EFFORT_FOCUSES, EFFORT_SCENARIOS } from "../../src/teaching/domains/vigor-effort.js";
import { sameVigorCell, vigorLineCells } from "../../src/teaching/domains/vigor-grid.js";
import { generateVigorSegment } from "../../src/teaching/domains/vigor.js";
import type { VigorGradeBand } from "../../src/teaching/domains/vigor-schema.js";

const engines = [
  { kind: "object_trajectory" as const, focuses: OBJECT_FOCUSES, scenarios: OBJECT_SCENARIOS, make: generateObjectModel, schema: objectModelSchema, answer: (s: any, f: string) => objectAnswer(s, f), derive: (s: any) => deriveObject(s), claim: (s: any, c: any) => objectClaim(s, c) },
  { kind: "tactics_board" as const, focuses: TACTICS_FOCUSES, scenarios: TACTICS_SCENARIOS, make: generateTacticsModel, schema: tacticsModelSchema, answer: (s: any, f: string) => tacticsAnswer(s, f), derive: (s: any) => deriveTactics(s), claim: (s: any, c: any) => tacticsClaim(s, c) },
  { kind: "effort_planner" as const, focuses: EFFORT_FOCUSES, scenarios: EFFORT_SCENARIOS, make: generateEffortModel, schema: effortModelSchema, answer: (s: any, f: string) => effortAnswer(s, f), derive: (s: any) => deriveEffort(s), claim: (s: any, c: any) => effortClaim(s, c) },
];
for (const e of engines) describe(e.kind, () => {
  for (const gradeBand of ["prek2", "35", "68", "912"] as VigorGradeBand[]) for (const scenario of e.scenarios) for (const focus of e.focuses) it(`${gradeBand} ${scenario} ${focus}: three deterministic accessible scenes`, () => {
    for (const variant of [0, 1, 2]) {
      const spec = { gradeBand, scenario, focus }, make = () => e.make(spec, "test", variant);
      let m: any;
      try { m = make(); } catch (error: any) { throw new Error(`${scenario} ${focus} ${variant}: ${JSON.stringify(error.issues?.slice(0, 2) ?? error.message)}`); }
      expect(m).toEqual(make()); expect(e.schema.safeParse(m).success).toBe(true);
      for (const item of [...m.beats, ...m.misconception.reteach, m.guided, m.misconception.fresh, ...m.apply.options]) expect(item.state.derived).toEqual(e.derive(item.state));
      for (const t of [m.guided, m.misconception.fresh]) {
        const answer = e.answer(t.state, t.ask);
        expect(t.choices[t.correct].label).toBe(answer);
        for (const copy of [t.prompt, ...t.hints]) expect(copy.toLowerCase()).not.toContain(answer.toLowerCase());
        expect(t.hints).toHaveLength(3);
        const wrong = t.choices.filter((_: unknown, i: number) => i !== t.correct);
        expect(new Set(wrong.map((c: any) => c.feedback)).size).toBe(2);
        for (const c of wrong) { expect(c.feedback).toContain(t.state.title); expect(c.misconception).toBeTruthy(); }
      }
      expect(m.guided.state).not.toEqual(m.misconception.fresh.state);
      expect(e.answer(m.guided.state, focus)).not.toBe(e.answer(m.misconception.fresh.state, focus));
      expect(e.claim(m.misconception.state, m.misconception.claim)).toBe(m.misconception.claimHolds);
      expect(m.misconception.feedbackYes).not.toBe(m.misconception.feedbackNo);
      expect(m.apply.options.map((o: any) => o.mode)).toEqual(["describe", "watch"]);
      expect(JSON.stringify(m)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(m.apply)).not.toContain('"correct"');
      const mutate = (fn: (c: any) => void) => { const c = structuredClone(m); fn(c); expect(e.schema.safeParse(c).success).toBe(false); };
      mutate(c => { c.guided.state.derived.extra = true; });
      mutate(c => { c.guided.correct = (c.guided.correct + 1) % 3; });
      mutate(c => { c.misconception.claimHolds = true; });
      mutate(c => { c.misconception.fresh = c.guided; });
      mutate(c => { c.apply.options[0].correct = true; });
      mutate(c => { const wrong = c.guided.choices.filter((_: unknown, i: number) => i !== c.guided.correct); wrong[1].feedback = wrong[0].feedback; });
      mutate(c => { c.misconception.feedbackNo = c.misconception.feedbackYes; });
    }
  });
  it("fails closed for unknown content and avoids scored answers without switching topics", () => {
    const focus = e.focuses[0]!, scenario = e.scenarios[0]!, gradeBand = "35";
    const avoid = new Set([0, 1, 2].map(v => e.answer(e.make({ focus, scenario, gradeBand }, "avoid", v).guided.state, focus)));
    expect(generateVigorSegment({ kind: e.kind, focus, scenario, gradeBand }, { segmentId: "avoid", avoid })).toBeNull();
    expect(generateVigorSegment({ kind: e.kind, focus: "absent", scenario, gradeBand }, { segmentId: "bad" })).toBeNull();
    expect(generateVigorSegment({ kind: e.kind, focus, scenario: "absent", gradeBand }, { segmentId: "bad" })).toBeNull();
  });
});
it("derives trajectory range, direction, obstacles, bounce counts, surface and height effects", () => {
  const s = objectScene("kick-zone", 0);
  expect(s.derived.outcome).toBe("short"); expect(s.derived.landing).toEqual({ x: 4, y: 2 });
  s.force = "medium"; expect(deriveObject(s).outcome).toBe("target");
  s.force = "strong"; expect(deriveObject(s).outcome).toBe("over");
  s.direction = "right"; expect(deriveObject(s).outcome).toBe("right");
  expect(objectScene("obstacle-control", 2).derived.outcome).toBe("obstacle");
  expect(objectScene("obstacle-control", 2).derived.landing).toEqual({ x: 4, y: 3 });
  expect([0, 1, 2].map(v => objectScene("bounce-control", v).derived.bounceCount)).toEqual([1, 2, 3]);
  const rough = objectScene("conditions", 0); expect(rough.derived.landing.y).toBe(1);
  const higher = objectScene("overhand-target", 0); higher.releaseHeight = "middle"; higher.target.center.y++; higher.aimPoint = { ...higher.target.center };
  expect(deriveObject(higher).landing.y).toBe(3);
});
it("rejects empty, unknown, ambiguous and tampered trajectory inputs", () => {
  const s = objectScene("beanbag-target", 0);
  for (const fn of [(c: any) => { c.changes = []; }, (c: any) => { c.object = "stone"; }, (c: any) => { c.force = "maximum"; }, (c: any) => { c.changes[1] = { ...c.changes[0], id: "tie", label: "Tie" }; }, (c: any) => { c.derived.landing.x++; }]) {
    const c = structuredClone(s); fn(c); expect(objectStateSchema.safeParse(c).success).toBe(false);
  }
  expect(() => objectAnswer(s, "absent")).toThrow();
});
it("computes passing cells, nearest open teammate, occupied spaces, defensive lanes and turns", () => {
  const s = tacticsScene("passing-lanes", 0), d = s.derived;
  expect(d.nearestOpenTeammate).toBe("mate1");
  expect(d.lanes.find(l => l.teammate === "mate0")).toMatchObject({ open: false, blockedBy: ["blocker"] });
  expect(d.lanes.find(l => l.teammate === "mate1")!.open).toBe(true);
  expect(d.supportSpot).toBe("space"); expect(d.defensiveSpot).toBe("lane"); expect(d.nextTurn).toBe("mate0");
  for (const c of d.openSpace) expect([...s.ownTeam, ...s.opponents].some(p => sameVigorCell(p.cell, c))).toBe(false);
  expect(d.openSpace).toHaveLength(s.cols * s.rows - s.ownTeam.length - s.opponents.length);
  expect([0, 1, 2].map(v => tacticsScene("possession-change", v, "role").derived.role)).toEqual(["Attack", "Support", "Defend"]);
  const goal = tacticsScene("goal-side", 2); expect(goal.defenseTarget).toBe("goal"); expect(goal.derived.defensiveSpot).toBe("lane");
  expect(goal.derived.defensiveLaneCells).toEqual([{ x: 7, y: 0 }, { x: 7, y: 1 }, { x: 7, y: 2 }, { x: 7, y: 3 }, { x: 7, y: 4 }]);
});
it("rejects duplicate/off-board players and missing roles; ambiguous or blocked questions have no answer", () => {
  const s = tacticsScene("pressure-pass", 0);
  for (const fn of [(c: any) => { c.ownTeam = []; }, (c: any) => { c.ballHolder = "absent"; }, (c: any) => { c.ownTeam[0].cell.x = 8; }, (c: any) => { c.opponents[0].cell = c.ownTeam[0].cell; }, (c: any) => { c.ownTeam[1].id = c.ownTeam[0].id; }]) {
    const c = structuredClone(s); fn(c); expect(tacticsStateSchema.safeParse(c).success).toBe(false);
  }
  s.opponents[1]!.cell = { x: 2, y: 1 }; expect(deriveTactics(s).nearestOpenTeammate).toBeNull(); expect(() => tacticsAnswer(s, "open_pass")).toThrow();
  s.ownTeam[1]!.turns = 1; expect(deriveTactics(s).nextTurn).toBeNull(); expect(() => tacticsAnswer(s, "next_turn")).toThrow();
});
it("uses bounded deterministic line cells in both directions", () => {
  const a = { x: 0, y: 0 }, b = { x: 3, y: 3 };
  expect(vigorLineCells(a, b)).toEqual([{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 3 }]);
  expect(vigorLineCells(b, a)).toEqual(vigorLineCells(a, b).reverse());
  expect(() => vigorLineCells(a, { x: 0.5, y: 1 })).toThrow();
  expect(() => vigorLineCells(a, { x: 100, y: 1 })).toThrow();
});
it("derives fictional component totals, rest days and an actually goal-meeting edited plan", () => {
  for (const scenario of ["goal-sessions", "recovery-calendar"]) for (const v of [0, 1, 2]) {
    const s = effortScene(scenario, v), d = s.derived;
    expect(d.meetsGoal).toBe(false);
    for (const component of ["cardio", "strength", "flexibility", "rest"] as const) expect(d.totals[component]).toBe(s.weeklyPlan.filter(c => c.component === component).reduce((n, c) => n + c.minutes, 0));
    expect(d.restDays).toEqual(s.weeklyPlan.filter(c => c.component === "rest").map(c => c.day));
    expect(d.changes.filter(c => c.meetsGoal).map(c => c.id)).toEqual(["balance"]);
    const plan = d.changes[0]!.plan;
    for (const component of s.goal.components) expect(plan.some(c => c.component === component)).toBe(true);
    expect(plan.filter(c => c.component === "rest").length).toBeGreaterThanOrEqual(s.goal.minRestDays);
    expect(d.referenceDifference).toBe(s.referenceMinutes - d.totalMinutes);
  }
});
it("maps fictional body, talk, FITT and warning cues without requesting personal measurements", () => {
  expect([0, 1, 2].map(v => effortScene("talk-scale", v).derived.talkLevel)).toEqual(["light", "moderate", "vigorous"]);
  expect(effortScene("talk-scale", 0).derived.talkScale).toEqual([{ level: "light", evidence: "can_sing" }, { level: "moderate", evidence: "whole_sentences" }, { level: "vigorous", evidence: "few_words" }]);
  expect([0, 1, 2].map(v => effortScene("fitt-edit", v).derived.fittHeading)).toEqual(["Frequency", "Intensity", "Time"]);
  const s = effortScene("heart-cards", 0);
  expect(s.derived.bodyEffect).toContain("16 beats per minute");
  for (const signal of ["dizzy", "chest_pain"] as const) { s.bodySignal = signal; expect(deriveEffort(s).signalAction).toBe("Stop and tell a trusted adult"); }
  s.bodySignal = "hard_to_talk"; expect(deriveEffort(s).signalAction).toBe("Slow down and choose a lighter plan");
  s.fittEdit = { field: "component", text: "Swap the fictional activity picture." }; expect(deriveEffort(s).fittHeading).toBe("Type");
  s.referenceMinutes = s.derived.totalMinutes; expect(effortAnswer(s, "reference_total")).toBe("The paper week matches its printed reference");
});
it("rejects empty, duplicate, negative, impossible and tampered planner inputs", () => {
  const s = effortScene("goal-sessions", 0);
  for (const fn of [(c: any) => { c.weeklyPlan = []; }, (c: any) => { c.weeklyPlan[1].day = c.weeklyPlan[0].day; }, (c: any) => { c.weeklyPlan[0].minutes = -1; }, (c: any) => { c.weeklyPlan[6].minutes = 10; }, (c: any) => { c.goal.minRestDays = 7; }, (c: any) => { c.fictionalPulse.after = c.fictionalPulse.before; }, (c: any) => { c.goal.components.push(c.goal.components[0]); }, (c: any) => { c.derived.totalMinutes++; }]) {
    const c = structuredClone(s); fn(c); expect(effortStateSchema.safeParse(c).success).toBe(false);
  }
  expect(() => effortAnswer(s, "absent")).toThrow();
});
