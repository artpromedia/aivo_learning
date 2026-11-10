import { describe, expect, it } from "vitest";
import { runDataQuery, type QueryProgram } from "../../src/teaching/domains/pixel-data-query.js";
import { QUERY_FOCUSES, QUERY_SCENARIOS, queryProgram, type QueryFocus } from "../../src/teaching/domains/pixel-query-scenarios.js";
import { dataQueryModelSchema, deriveQueryState, queryAnswer, queryClaimHolds, type QueryModel } from "../../src/teaching/domains/pixel-query-model.js";
import { generatePixelSegment, PENDING_KINDS, pixelScoredAnswers } from "../../src/teaching/domains/pixel.js";
import { PIXEL_TOPIC_MAP } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import { queryCounterfactuals } from "../../src/teaching/domains/pixel-query-generator.js";
import type { Lesson } from "../../src/types.js";

const fixture = QUERY_SCENARIOS[0]!;
function generate(focus: QueryFocus = "collection-counts", avoid?: ReadonlySet<string>) {
  const segment = generatePixelSegment({ kind: "data_query", focus, scenario: fixture.id, gradeBand: "68" }, { segmentId: "query-" + focus, avoid });
  expect(isRenderableTeachingSegment(segment), focus).toBe(true); return dataQueryModelSchema.parse(segment!.model);
}
describe("bounded table interpreter", () => {
  it("cleans, filters, sorts and projects without mutating source data", () => {
    const p = queryProgram(fixture, "sorted-table"), original = JSON.stringify(p), r = runDataQuery(p);
    expect(r.final.result).toBe("a3, a2, a1");
    expect(r.trace[0]!.rows.map(r => r.id)).toEqual(["a3", "a1", "a2"]);
    expect(runDataQuery(p)).toEqual(r); expect(JSON.stringify(p)).toBe(original);
    expect(runDataQuery(queryProgram(fixture, "filter-table")).final.result).toBe("a1, a2");
    expect(runDataQuery(queryProgram(fixture, "measurement-check")).final.issues).toEqual(["missing a4", "duplicate a3"]);
  });
  it("keeps null distinct from zero, reports duplicates and links charts to computed groups", () => {
    const p = queryProgram(fixture, "group-summary");
    expect(runDataQuery(p).final.groups).toEqual([{ group: "oak", value: 3 }, { group: "pine", value: 6 }]);
    p.ops[0] = { op: "clean", missing: "zero", duplicates: "drop" };
    expect(runDataQuery(p).final.groups[0]!.value).toBe(2);
    p.rows[3]!.value = 0; expect(runDataQuery(p).final.groups[0]!.value).toBe(2);
    const counts = runDataQuery(queryProgram(fixture, "collection-counts")).final;
    expect(counts.chart).toEqual(counts.groups); expect(counts.result).toBe("oak: 2; pine: 1");
    const total = queryProgram(fixture, "group-summary"); total.ops[2] = { op: "group", metric: "total", missing: "exclude" };
    expect(runDataQuery(total).final.groups[0]!.value).toBe(6);
  });
  it("preserves duplicate join matches, rejects missing chart inputs, and orders ties by identity", () => {
    const p = queryProgram(fixture, "group-summary");
    p.ops[1] = { op: "join", matches: [{ group: "oak", label: "tree" }, { group: "oak", label: "tree" }] };
    expect(runDataQuery(p).trace[1]!.rows).toHaveLength(4);
    p.ops[1] = { op: "join", matches: [] }; expect(runDataQuery(p).final.result).toBe("∅");
    p.ops = [{ op: "chart" }]; expect(() => runDataQuery(p)).toThrow(/computed groups/);
    const sorted = queryProgram(fixture, "sorted-table"); sorted.rows[0]!.value = 4;
    expect(runDataQuery(sorted).final.result).toBe("a2, a3, a1");
  });
  it("supports empty data and rejects invalid types, operation order, injection, mutation and exhausted budgets", () => {
    const p = queryProgram(fixture, "collection-counts"); p.rows = [];
    expect(runDataQuery(p).final).toMatchObject({ rows: [], chart: [], result: "∅" });
    p.ops = []; expect(runDataQuery(p).trace).toEqual([]); expect(runDataQuery(p).final.result).toBeNull();
    const valid = queryProgram(fixture, "collection-counts");
    expect(() => runDataQuery(valid, 1)).toThrow(/budget/); expect(() => runDataQuery(valid, 0)).toThrow(/budget/);
    valid.ops.push({ op: "filter", minimum: 2 }); expect(() => runDataQuery(valid)).toThrow(/summary/);
    expect(() => runDataQuery({ ...p, rows: [{ id: "x", group: "a", value: "2" }] } as unknown as QueryProgram)).toThrow();
    for (const op of ["eval", "sql", "delete", "fetch"]) expect(() => runDataQuery({ ...p, ops: [{ op, source: "DROP TABLE rows" }] } as unknown as QueryProgram)).toThrow();
    const text = queryProgram(fixture, "clean-table"); text.rows[0]!.group = "'; DELETE --";
    const before = JSON.stringify(text); runDataQuery(text); expect(JSON.stringify(text)).toBe(before);
  });
});
describe("data-query teaching", () => {
  it("implements all seven rows and exercises each named claim", () => {
    expect(PENDING_KINDS).not.toContain("data_query");
    const rows = PIXEL_TOPIC_MAP.filter(r => r.kind === "data_query"), claims = new Set<string>();
    expect(rows).toHaveLength(7);
    for (const row of rows) {
      const segment = generatePixelSegment(row, { segmentId: row.skillId });
      expect(isRenderableTeachingSegment(segment), row.skillId).toBe(true);
      claims.add(dataQueryModelSchema.parse(segment!.model).misconception.claim.type);
    }
    expect([...claims].sort()).toEqual(["chart-is-data", "duplicate-is-observation", "null-is-zero"]);
  });
  it.each(QUERY_FOCUSES)("%s computes every fact and changes fresh data and answer", focus => {
    const m = generate(focus); expect(generate(focus)).toEqual(m);
    for (const s of [...m.beats.map(b => b.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state)]) expect(s.derived).toEqual(deriveQueryState(s));
    for (const t of [m.guided, m.misconception.fresh]) {
      expect(t.state.cursor).toBe(0); expect(t.state.derived.trace).toEqual([]);
      expect(t.state.derived.snapshot).toMatchObject({ result: null, groups: [], chart: [], issues: [], operation: null });
      expect(t.choices[t.correct]!.label).toBe(queryAnswer(t.state));
      expect(new Set(t.choices.map(c => c.label)).size).toBe(3);
      expect(t.choices[t.correct]!.feedback).toBeUndefined();
      const wrong = queryCounterfactuals(t.state.program, focus);
      expect(wrong.every(c => c.misconception.length > 0)).toBe(true);
      expect(t.choices.filter(c => c.feedback).map(c => c.label)).toEqual(wrong.map(c => runDataQuery(c.program).final.result));
    }
    expect(m.guided.state.program.rows).not.toEqual(m.misconception.fresh.state.program.rows);
    expect(queryAnswer(m.guided.state)).not.toBe(queryAnswer(m.misconception.fresh.state));
    expect(m.misconception.claimHolds).toBe(false);
    expect(queryClaimHolds(m.misconception.state, m.misconception.claim)).toBe(false);
    expect(m.misconception.reteach[0]!.state.derived.snapshot.result).not.toBe(m.misconception.reteach[1]!.state.derived.snapshot.result);
    expect(Object.keys(m).join(" ")).not.toMatch(/score|mastery|evidence/);
    const avoided = generate(focus, new Set([queryAnswer(m.guided.state).toUpperCase()]));
    expect(queryAnswer(avoided.guided.state)).not.toBe(queryAnswer(m.guided.state));
  });
  it("rejects invented derived results, charts, traces, claims and exposed task outputs", () => {
    const edits: ((m: QueryModel) => void)[] = [
      m => { m.beats[1]!.state.derived.snapshot.result = "invented"; },
      m => { m.beats.at(-1)!.state.derived.snapshot.chart[0]!.value = 999; },
      m => { m.beats[1]!.state.derived.trace[0]!.rows = []; },
      m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveQueryState(m.guided.state); },
      m => { m.guided.correct = (m.guided.correct + 1) % 3; },
      m => { m.misconception.claimHolds = true; },
      m => { m.misconception.fresh = structuredClone(m.guided); },
      m => { m.guided.state.program.rows[0]!.value = 99; },
    ];
    for (const edit of edits) { const m = generate(); edit(m); expect(dataQueryModelSchema.safeParse(m).success).toBe(false); }
  });
  it("honours scored-answer exclusions and fails closed for unknown or exhausted fixtures", () => {
    const m = generate("sorted-table"), answer = queryAnswer(m.guided.state);
    const lesson = { steps: [{ id: "scored", stage: "practice", kind: "choice", choices: [{ t: answer, correct: true }] }] } as unknown as Lesson;
    expect(queryAnswer(generate("sorted-table", pixelScoredAnswers(lesson)).guided.state)).not.toBe(answer);
    expect(generatePixelSegment({ kind: "data_query", focus: "unknown", scenario: fixture.id, gradeBand: "68" }, { segmentId: "unknown" })).toBeNull();
    expect(generatePixelSegment({ kind: "data_query", focus: "sorted-table", scenario: "unknown", gradeBand: "68" }, { segmentId: "unknown" })).toBeNull();
    const avoid = new Set(QUERY_SCENARIOS.map(s => runDataQuery(queryProgram(s, "collection-counts")).final.result!));
    expect(generatePixelSegment({ kind: "data_query", focus: "collection-counts", scenario: fixture.id, gradeBand: "68" }, { segmentId: "exhausted", avoid })).toBeNull();
  });
});
