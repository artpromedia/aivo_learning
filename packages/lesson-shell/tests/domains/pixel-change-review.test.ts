import { describe, expect, it } from "vitest";
import { runChangeReview, changeCounterfactuals, changeProgramSchema } from "../../src/teaching/domains/pixel-change-review.js";
import { CHANGE_FOCUSES, CHANGE_SCENARIOS, changeProgram, type ChangeFocus } from "../../src/teaching/domains/pixel-change-scenarios.js";
import { changeReviewModelSchema, deriveChangeState, changeAnswer, changeClaimHolds, type ChangeModel } from "../../src/teaching/domains/pixel-change-model.js";
import { generatePixelSegment, PENDING_KINDS, pixelScoredAnswers } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

const fixture = CHANGE_SCENARIOS[0]!, deferred = ["csta.1b-ap-16", "csta.1b-ic-20", "csta.3a-ic-27"];
function generate(focus: ChangeFocus = "regression-review", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "change_review", focus, scenario: fixture.id, gradeBand: "68" }, { segmentId: "change-" + focus, avoid });
  expect(isRenderableTeachingSegment(segment), focus).toBe(true); return changeReviewModelSchema.parse(segment!.model);
}
describe("typed isolated change interpreter", () => {
  it("computes real field diffs and blame without attributing a no-op to meaningful change", () => {
    const p = changeProgram(fixture, "linked-history"), r = runChangeReview(p);
    expect(r.final.result).toBe("lab: offset from lab-c1; edits 2; linked 2; empty 1");
    expect(r.final.history.map(c => c.changes)).toEqual([[{ field: "offset", before: 0, after: 2 }], [{ field: "factor", before: 1, after: 2 }], []]);
    expect(r.final.blame.find(b => b.field === "offset")!.commit).toBe("lab-c1");
    expect(r.final.facts).toContainEqual({ subject: "linked intent", outcome: "record-need: lab-need" });
    const changed = changeCounterfactuals(p).map(c => runChangeReview(c.program).final.result);
    expect(changed).toEqual(["lab: offset from lab-c3; edits 2; linked 2; empty 1", "lab: offset from lab-c1; edits 2; linked 0; empty 1"]);
  });
  it("reruns behavior through C06 against independent criteria, not commit counts or prewritten results", () => {
    const p = changeProgram(fixture, "checked-feedback"), r = runChangeReview(p);
    expect(r.final.result).toBe("lab: accept; checks 3/3; missing 0; findings 0");
    expect(r.final.checks.map(c => [c.input, c.expected, c.actual, c.matches])).toEqual([[0, 2, 2, true], [1, 4, 4, true], [2, 6, 6, true]]);
    p.commits[1]!.patches = [{ field: "factor", value: 3 }];
    expect(runChangeReview(p).final.checks.map(c => c.actual)).toEqual([2, 5, 8]);
    expect(runChangeReview(p).final.result).toBe("lab: revise; checks 1/3; missing 0; findings 2");
  });
  it("requires complete criteria-to-test links and demonstrates why superficial review is unsafe", () => {
    const p = changeProgram(fixture, "criteria-coverage");
    expect(runChangeReview(p).final.result).toBe("lab: revise; checks 2/2; missing 1; findings 1");
    const variants = changeCounterfactuals(p).map(c => runChangeReview(c.program).final.result);
    expect(variants).toEqual(["lab: unsafe accept; checks 1/1; missing 2; findings 2", "lab: unsafe revise; checks 0/0; missing 3; findings 3"]);
    p.tests = []; expect(runChangeReview(p).final.result).toContain("revise; checks 0/0");
  });
  it("checks a new feature and a previously satisfied behavior to expose a regression", () => {
    const p = changeProgram(fixture, "regression-review"), r = runChangeReview(p);
    expect(p.artifact.factor * p.requirements[0]!.criteria[0]!.input + p.artifact.offset).toBe(0);
    expect(r.final.checks.map(c => c.matches)).toEqual([false, true, true]); expect(r.final.result).toBe("lab: revise; checks 2/3; missing 0; findings 1");
  });
  it("finds a synthetic token in history even after removal and never returns its value in derived history", () => {
    const p = changeProgram(fixture, "review-evidence"), r = runChangeReview(p);
    expect(r.final.artifact!.token).toBeNull(); expect(r.final.findings).toContainEqual({ kind: "secret", subject: "lab-c3" });
    expect(r.final.result).toBe("lab: revise; checks 3/3; missing 0; findings 1"); expect(JSON.stringify(r)).not.toContain("DEMO-EXAMPLE");
    p.commits[2]!.patches = [{ field: "token", value: "real-credential" } as never]; expect(() => runChangeReview(p)).toThrow();
  });
  it("computes reproducible dependency failures independently of otherwise matching tests", () => {
    const p = changeProgram(fixture, "dependency-build");
    expect(runChangeReview(p).final.result).toBe("lab: build blocked; findings 2; checks 3/3");
    expect(changeCounterfactuals(p).map(c => runChangeReview(c.program).final.result)).toEqual(["lab: build ready; findings 0; checks 3/3", "lab: build blocked; findings 1; checks 3/3"]);
  });
  it("merges independent fields, reports actual conflicts and requires explicit valid resolutions", () => {
    const p = changeProgram(fixture, "merge-contributions"), r = runChangeReview(p);
    expect(r.final.result).toBe("lab: conflicts offset; merged 2; offset 2"); expect(r.final.artifact).toMatchObject({ factor: 3, offset: 2, label: "lab-display" });
    expect(r.final.blame.find(b => b.field === "factor")!.commit).toBe("left contribution");
    if (p.action.type !== "merge") throw new Error("merge");
    p.action.resolutions = [{ field: "offset", side: "left" }]; expect(runChangeReview(p).final.result).toBe("lab: conflicts none; merged 3; offset 3");
    p.action.resolutions = [{ field: "token", side: "left" }]; expect(() => runChangeReview(p)).toThrow(/computed conflicting/);
    p.action.resolutions = []; p.action.left.push({ field: "token", value: "DEMO-ONLY" });
    expect(runChangeReview(p).final.findings).toContainEqual({ kind: "secret", subject: "left contribution" });
  });
  it("treats identical branch edits as one nonconflicting field and empty branches as no changes", () => {
    const p = changeProgram(fixture, "merge-contributions"); if (p.action.type !== "merge") throw new Error("merge");
    p.action.left = [{ field: "offset", value: 3 }]; p.action.right = [{ field: "offset", value: 3 }];
    expect(runChangeReview(p).final.result).toBe("lab: conflicts none; merged 1; offset 3");
    p.action.left = []; p.action.right = []; expect(runChangeReview(p).final.result).toBe("lab: conflicts none; merged 0; offset 2");
  });
  it("reopens revised work, respects blocked dependencies and records the requested owner change", () => {
    const p = changeProgram(fixture, "user-plan"), r = runChangeReview(p);
    expect(r.final.result).toBe("lab: todo 1; doing 1; done 0; blocked 1; reopened 1"); expect(r.final.tasks[1]!.owner).toBe("maker-c");
    expect(r.final.checks[0]).toMatchObject({ expected: 3, actual: 2, matches: false });
    p.tasks[1]!.status = "done"; if (p.action.type !== "plan") throw new Error("plan"); p.action.changes = p.action.changes.slice(0, 1);
    expect(runChangeReview(p).final.tasks.map(t => t.status)).toEqual(["todo", "todo"]);
    p.action.changes = []; expect(runChangeReview(p).final.tasks.map(t => t.status)).toEqual(["done", "done"]);
  });
  it("releases only through the gates and restores the exact previous version and artifact", () => {
    const p = changeProgram(fixture, "release-recovery"), r = runChangeReview(p);
    expect(r.final.result).toBe("lab: at lab-base; delivered 1; restored 1"); expect(r.final.delivery!.artifact).toEqual(p.artifact);
    expect(r.final.delivery!.events).toEqual([{ operation: "release", version: "lab-c3", applied: true }, { operation: "rollback", version: "lab-base", applied: true }]);
    if (p.action.type !== "release") throw new Error("release"); p.action.operations = ["release"];
    const released = runChangeReview(p); expect(released.final.delivery!.artifact).toEqual(released.final.artifact);
    p.dependencies[0]!.installed = null; expect(runChangeReview(p).final.delivery!.events[0]!.applied).toBe(false);
    p.action.operations = ["rollback"]; expect(runChangeReview(p).final.delivery!.events[0]!.applied).toBe(false);
  });
  it("rejects invalid ancestry, unknown criteria, cyclic tasks, malformed diffs and executable strings", () => {
    const p = changeProgram(fixture, "linked-history"); p.commits[0]!.parent = "unknown"; expect(() => runChangeReview(p)).toThrow(/ancestry/);
    p.commits[0]!.parent = p.baseVersion; p.tests = ["unknown"]; expect(() => runChangeReview(p)).toThrow(/references/);
    p.tests = []; p.tasks[0]!.blockedBy = [p.tasks[1]!.id]; expect(() => runChangeReview(p)).toThrow(/acyclic/);
    expect(changeProgramSchema.safeParse({ ...changeProgram(fixture, "checked-feedback"), requirements: [] }).success).toBe(false);
    expect(changeProgramSchema.safeParse({ ...changeProgram(fixture, "checked-feedback"), synthetic: false }).success).toBe(false);
    expect(changeProgramSchema.safeParse({ ...changeProgram(fixture, "checked-feedback"), action: { type: "exec", code: "2+2" } }).success).toBe(false);
    const bad = changeProgram(fixture, "checked-feedback"); bad.commits[0]!.patches = [{ field: "factor", value: "2+2" } as never]; expect(() => runChangeReview(bad)).toThrow();
  });
  it("handles an empty history, bounds work and keeps input and snapshots independent", () => {
    const p = changeProgram(fixture, "linked-history"), before = JSON.stringify(p), r = runChangeReview(p);
    expect(runChangeReview(p)).toEqual(r); expect(JSON.stringify(p)).toBe(before);
    r.final.history[0]!.requirements = []; expect(r.trace[0]!.history[0]!.requirements).toEqual(["lab-need"]);
    expect(() => runChangeReview(p, 1)).toThrow(/budget/); expect(() => runChangeReview(p, 0)).toThrow(/budget/);
    p.commits = []; expect(runChangeReview(p).final.result).toBe("lab: offset from lab-base; edits 0; linked 0; empty 0");
  });
});
describe("change-review teaching", () => {
  it("implements fifteen rows and explicitly leaves three human collaboration rows unresolved", () => {
    expect(PENDING_KINDS).not.toContain("change_review"); const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "change_review"); expect(rows).toHaveLength(15);
    for (const row of rows) expect(isRenderableTeachingSegment(generatePixelSegment(row, { segmentId: row.skillId })), row.skillId).toBe(true);
    for (const id of deferred) { const row = PIXEL_TOPIC_MAP.find(r => r.skillId === id)!; expect(row.status).toBe("unresolved"); expect(row.reason!.length).toBeGreaterThan(60); expect(generatePixelSegment(row, { segmentId: id })).toBeNull(); }
  });
  it.each(CHANGE_FOCUSES)("%s recomputes all facts, hides future artifacts and executes distinct typed counterfactuals", focus => {
    const m = generate(focus); expect(generate(focus)).toEqual(m);
    for (const s of [...m.beats.map(b => b.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state)]) expect(s.derived).toEqual(deriveChangeState(s));
    for (const t of [m.guided, m.misconception.fresh]) {
      expect(t.state.cursor).toBe(0); expect(t.state.derived.trace).toEqual([]); expect(t.state.derived.snapshot).toEqual(runChangeReview(t.state.program).initial);
      expect(t.choices[t.correct]!.label).toBe(changeAnswer(t.state)); expect(t.choices[t.correct]!.feedback).toBeUndefined();
      expect(t.choices.filter(c => c.feedback).map(c => c.label)).toEqual(changeCounterfactuals(t.state.program).map(c => runChangeReview(c.program).final.result));
    }
    expect(m.guided.state.program.commits).not.toEqual(m.misconception.fresh.state.program.commits); expect(changeAnswer(m.guided.state)).not.toBe(changeAnswer(m.misconception.fresh.state));
    expect(m.misconception.claimHolds).toBe(false); expect(changeClaimHolds(m.misconception.state, m.misconception.claim)).toBe(false);
    const avoid = new Set([changeAnswer(m.guided.state).toUpperCase()]); expect(changeAnswer(generate(focus, avoid).guided.state)).not.toBe(changeAnswer(m.guided.state));
    expect(Object.keys(m).join(" ")).not.toMatch(/score|mastery|evidence/);
  });
  it("rejects tampered artifacts, diffs, blame, tests, findings, claims, exposed decisions and repeated fresh tasks", () => {
    const edits: ((m: ChangeModel) => void)[] = [m => { m.beats[1]!.state.derived.snapshot.artifact!.offset = 20; }, m => { m.beats[1]!.state.derived.snapshot.history[0]!.changes = []; }, m => { m.beats[1]!.state.derived.snapshot.blame[0]!.commit = "invented"; }, m => { m.beats[3]!.state.derived.snapshot.checks[0]!.matches = true; }, m => { m.beats[3]!.state.derived.snapshot.findings = []; }, m => { m.guided.state.cursor = 3; m.guided.state.derived = deriveChangeState(m.guided.state); }, m => { m.guided.correct = (m.guided.correct + 1) % 3; }, m => { m.misconception.claimHolds = true; }, m => { m.misconception.fresh = structuredClone(m.guided); }];
    for (const edit of edits) { const m = generate(); edit(m); expect(changeReviewModelSchema.safeParse(m).success).toBe(false); }
  });
  it("honours scored-answer avoidance and fails closed for unknown or exhausted projects", () => {
    const m = generate(), answer = changeAnswer(m.guided.state), lesson = { steps: [{ id: "scored", stage: "practice", kind: "choice", choices: [{ t: answer, correct: true }] }] } as unknown as Lesson;
    expect(changeAnswer(generate("regression-review", pixelScoredAnswers(lesson)).guided.state)).not.toBe(answer);
    const spec = { kind: "change_review" as const, focus: "regression-review", scenario: fixture.id, gradeBand: "68" as const };
    expect(generatePixelSegment({ ...spec, focus: "unknown" }, { segmentId: "unknown" })).toBeNull(); expect(generatePixelSegment({ ...spec, scenario: "unknown" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment(spec, { segmentId: "exhausted", avoid: new Set(CHANGE_SCENARIOS.map(s => runChangeReview(changeProgram(s, "regression-review")).final.result!)) })).toBeNull();
  });
});
