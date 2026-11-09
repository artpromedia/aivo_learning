import { describe, expect, it } from "vitest";
import { WHOLE_LEARNER_EXEMPLARS, WHOLE_LEARNER_EXAMPLE_DEFINITIONS } from "../../content-pack/src/whole-learner-exemplars.js";
import { ALL_DOMAIN_TASK_SCHEMAS, DOMAIN_TASK_SCHEMAS, domainTaskSchema, domainTaskUnionSchema, type DomainTaskSchema } from "../src/domain-tasks.js";
import { WHOLE_LEARNER_PAYLOAD_SCHEMAS, WHOLE_LEARNER_POLICY_TOPICS, WHOLE_LEARNER_VALUE_SCHEMAS, WHOLE_LEARNER_UNSCORED, type WholeLearnerSchema } from "../src/whole-learner/schemas.js";
import { advanceWholeLearnerMovement, evaluateWholeLearnerAnswer, formatWholeLearnerMoney, isWholeLearnerLiteracyAvailable } from "../src/whole-learner/rules.js";

const definition = (schema: WholeLearnerSchema) => WHOLE_LEARNER_EXAMPLE_DEFINITIONS.find(d => d.schema === schema)!;
const evaluate = (schema: WholeLearnerSchema, value: unknown, override = {}) => evaluateWholeLearnerAnswer(schema, { ...definition(schema).payload, ...override }, value);

describe("VIG-LIT@v1 district-policy topic (whole-learner district policy)", () => {
  const sensitive = { ...WHOLE_LEARNER_EXAMPLE_DEFINITIONS.find(d => d.schema === "VIG-LIT@v1")!.payload, sensitivity: "sensitive" as const };
  it("names the six sensitive policy topics and accepts an optional policyTopic from that set only", () => {
    expect(WHOLE_LEARNER_POLICY_TOPICS).toEqual(["feelings_checkin", "mental_health_literacy", "human_growth_puberty", "relationships_sexual_health", "substance_use", "personal_safety_abuse_prevention"]);
    for (const policyTopic of WHOLE_LEARNER_POLICY_TOPICS) {
      expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["VIG-LIT@v1"].safeParse({ ...sensitive, policyTopic }).success, policyTopic).toBe(true);
    }
    expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["VIG-LIT@v1"].safeParse(sensitive).success).toBe(true);
    expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["VIG-LIT@v1"].safeParse({ ...sensitive, policyTopic: "nutrition_general" }).success).toBe(false);
    expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["VIG-LIT@v1"].safeParse({ ...sensitive, policyTopic: "Restricted health topic" }).success).toBe(false);
    expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["VIG-LIT@v1"].safeParse({ ...sensitive, policyTopic: null }).success).toBe(false);
  });
  it("does not change the client-side availability rule: a sensitive card still needs districtApproved", () => {
    expect(isWholeLearnerLiteracyAvailable({ sensitivity: "sensitive", policyTopic: "substance_use" } as never)).toBe(false);
    expect(isWholeLearnerLiteracyAvailable({ sensitivity: "sensitive", policyTopic: "substance_use", districtApproved: true } as never)).toBe(true);
    expect(evaluate("VIG-LIT@v1", { answerId: "ask" }, { sensitivity: "sensitive", policyTopic: "substance_use" })).toMatchObject({ status: "unscored", nextAction: "unavailable" });
    expect(evaluate("VIG-LIT@v1", { answerId: "ask" }, { sensitivity: "sensitive", policyTopic: "substance_use", districtApproved: true }).status).toBe("accepted");
  });
});

describe("P8 whole learner contracts and rules", () => {
  it("preserves the legacy schema list and registers P8 through the complete list", () => {
    expect(DOMAIN_TASK_SCHEMAS).toHaveLength(26);
    expect(ALL_DOMAIN_TASK_SCHEMAS).toHaveLength(49);
    expect(new Set(ALL_DOMAIN_TASK_SCHEMAS).size).toBe(49);
    expect(ALL_DOMAIN_TASK_SCHEMAS).toEqual([...DOMAIN_TASK_SCHEMAS, ...WHOLE_LEARNER_EXAMPLE_DEFINITIONS.map(d => d.schema)]);
  });
  for (const d of WHOLE_LEARNER_EXAMPLE_DEFINITIONS) {
    const schema = d.schema as WholeLearnerSchema;
    it(`${schema} validates and deterministically evaluates normal, empty and malformed work`, () => {
      expect(domainTaskSchema(schema).safeParse({ schema, construct: d.subDomains[0], scored: d.scored, payload: d.payload }).success).toBe(true);
      expect(WHOLE_LEARNER_VALUE_SCHEMAS[schema].safeParse(d.value).success).toBe(true);
      const before = JSON.stringify(d);
      const first = evaluate(schema, d.value);
      expect(first.status).toBe(d.scored ? "accepted" : "unscored");
      expect(evaluate(schema, d.value)).toEqual(first);
      expect(JSON.stringify(d)).toBe(before);
      for (const value of [null, {}, { unexpected: true }]) {
        const answer = evaluate(schema, value);
        expect(answer.status).toBe(schema.startsWith("HAR-") || schema.startsWith("MUSE-") ? "unscored" : "not_yet");
        expect(answer.detail).not.toMatch(/wrong|fail|incorrect/i);
      }
      expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS[schema].safeParse({}).success).toBe(false);
      expect(evaluateWholeLearnerAnswer(schema, null, null).detail).toMatch(/incomplete/);
    });
    it(`${schema} refuses timers and body metrics instead of silently stripping them`, () => {
      for (const key of ["timer", "countdown", "bpm", "speed", "heartRate", "calories", "weight", "leaderboard", "streak"]) {
        expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS[schema].safeParse({ ...d.payload, [key]: 10 }).success, key).toBe(false);
        expect(WHOLE_LEARNER_VALUE_SCHEMAS[schema].safeParse({ ...d.value, [key]: 10 }).success, key).toBe(false);
      }
    });
  }

  it("validates every claimed exemplar band through the public union", () => {
    for (const e of WHOLE_LEARNER_EXEMPLARS) expect(domainTaskUnionSchema.safeParse(e.domainTask).success, e.id).toBe(true);
  });
  it("refuses scored SEL and art through direct and union contracts; sharing defaults private", () => {
    for (const schema of WHOLE_LEARNER_UNSCORED) {
      const d = definition(schema);
      const task = { schema, construct: "reflection", payload: d.payload, scored: true };
      expect(domainTaskSchema(schema as DomainTaskSchema).safeParse(task).success).toBe(false);
      expect(domainTaskUnionSchema.safeParse(task).success).toBe(false);
    }
    expect(WHOLE_LEARNER_VALUE_SCHEMAS["HAR-CHECK@v1"].parse({ optionId: "calm" }).shareWithAdult).toBe(false);
    expect(WHOLE_LEARNER_VALUE_SCHEMAS["HAR-GOAL@v1"].parse(definition("HAR-GOAL@v1").value).shareWithAdult).toBe(false);
    expect(evaluate("HAR-SCEN@v1", { path: ["start", "missing"] })).toMatchObject({ status: "unscored", pathValid: false });
    expect(evaluate("HAR-SCEN@v1", { path: ["help"] }).pathValid).toBe(false);
    expect(evaluate("HAR-SCEN@v1", { path: [] }).pathValid).toBe(false);
  });
  it("accepts precedence OR any full accepted order, but not duplicates, missing or invented steps", () => {
    expect(evaluate("COMP-ROUT@v1", { order: ["b", "a"] }, { acceptedOrders: [["b", "a"]] }).status).toBe("accepted");
    expect(evaluate("COMP-ROUT@v1", { order: ["a", "b"] }).status).toBe("accepted");
    for (const order of [[], ["a"], ["a", "a"], ["b", "a"], ["a", "invented"]]) expect(evaluate("COMP-ROUT@v1", { order }).status).toBe("not_yet");
    for (const mode of ["chunk", "checklist"]) expect(evaluate("COMP-ROUT@v1", { order: [] }, { mode }).status).toBe("unscored");
  });
  it("checks learner-planned blocks, never elapsed time", () => {
    expect(evaluate("COMP-TIME@v1", { planned: {} }).status).toBe("accepted");
    for (const planned of [{ a: 5 }, { invented: 1 }, { a: -1 }]) expect(evaluate("COMP-TIME@v1", { planned }).status).toBe("not_yet");
  });
  it("allows multiple allocations and rejects missing required items, bounds, categories and duplicates", () => {
    for (const selectedIds of [["a"], ["a", "b"]]) expect(evaluate("COMP-PLAN@v1", { selectedIds }).status).toBe("accepted");
    for (const selectedIds of [[], ["b"], ["a", "a"], ["unknown"]]) expect(evaluate("COMP-PLAN@v1", { selectedIds }).status).toBe("not_yet");
    for (const override of [{ limit: 0 }, { minTotal: 200 }, { requireCategories: ["food"] }]) expect(evaluate("COMP-PLAN@v1", { selectedIds: ["a"] }, override).status).toBe("not_yet");
  });
  it("uses integer minor units and locale-aware currency decimals including zero/three decimal currencies", () => {
    const d = definition("COMP-PLAN@v1");
    expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["COMP-PLAN@v1"].safeParse({ ...d.payload, limit: 1.5 }).success).toBe(false);
    expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["COMP-CHANGE@v1"].safeParse({ ...definition("COMP-CHANGE@v1").payload, price: 0.5 }).success).toBe(false);
    expect(formatWholeLearnerMoney(125, "EUR", "de-DE")).toContain("1,25");
    expect(formatWholeLearnerMoney(125, "JPY", "ja-JP")).toContain("125");
    expect(formatWholeLearnerMoney(1250, "KWD", "en-US")).toContain("1.250");
    expect(() => formatWholeLearnerMoney(1.5, "USD", "en")).toThrow(RangeError);
    for (const selected of [[25], [10, 10, 5], [5, 5, 5, 5, 5]]) expect(evaluate("COMP-CHANGE@v1", { selected }).status).toBe("accepted");
    for (const selected of [[], [20, 5], [10]]) expect(evaluate("COMP-CHANGE@v1", { selected }).status).toBe("not_yet");
    expect(evaluate("COMP-CHANGE@v1", { selected: [] }, { price: 100 }).status).toBe("accepted");
  });
  it("accepts several safe authored endings but never skips edges", () => {
    for (const end of ["help", "plan"]) expect(evaluate("COMP-SAFE@v1", { path: ["start", end] }).status).toBe("accepted");
    for (const path of [[], ["help"], ["start"], ["start", "help", "plan"]]) expect(evaluate("COMP-SAFE@v1", { path }).status).toBe("not_yet");
  });
  it("accepts multiple complete sort maps for every sort subject", () => {
    for (const schema of ["COMP-SORT@v1", "VIG-SORT@v1", "CAD-SORT@v1"] as const) {
      for (const bin of ["ready", "later"]) expect(evaluateWholeLearnerAnswer(schema, definition("COMP-SORT@v1").payload, { assignments: { a: bin } }).status).toBe("accepted");
      for (const assignments of [{}, { a: "unknown" }, { a: "ready", b: "ready" }]) expect(evaluateWholeLearnerAnswer(schema, definition("COMP-SORT@v1").payload, { assignments }).status).toBe("not_yet");
    }
  });
  it("requires seated alternatives and pain stops immediately with no automatic resumption", () => {
    expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["VIG-MOVE@v1"].safeParse({ movements: [{ id: "a", label: "Reach" }] }).success).toBe(false);
    const start = WHOLE_LEARNER_VALUE_SCHEMAS["VIG-MOVE@v1"].parse(definition("VIG-MOVE@v1").value);
    const stopped = advanceWholeLearnerMovement(start, "pain");
    expect(evaluate("VIG-MOVE@v1", stopped)).toMatchObject({ status: "unscored", stopped: true, nextAction: "rest_and_tell_trusted_adult" });
    expect(advanceWholeLearnerMovement(stopped, "rep")).toEqual(stopped);
    expect(advanceWholeLearnerMovement(stopped, "pain")).toEqual(stopped);
    expect(advanceWholeLearnerMovement(start, "rep").reps).toBe(start.reps + 1);
  });
  it("accepts several body regions and gives non-shaming recovery", () => {
    expect(evaluate("VIG-BODY@v1", { regionId: "foot" }).status).toBe("accepted");
    expect(evaluate("VIG-BODY@v1", { regionId: "unknown" })).toEqual({ status: "not_yet", detail: "keep_work_offer_hint" });
  });
  it("checks training rest, variety, valid activities and consecutive hard days, and plate coverage", () => {
    for (const days of [[], [{ intensity: "hard", activityType: "reach" }, { intensity: "hard", activityType: "walk" }, { intensity: "rest" }], [{ intensity: "easy", activityType: "reach" }, { intensity: "rest" }, { intensity: "easy", activityType: "reach" }], [{ intensity: "easy", activityType: "unknown" }, { intensity: "rest" }, { intensity: "easy", activityType: "walk" }]]) expect(evaluate("VIG-PLAN@v1", { days }).status).toBe("not_yet");
    const plate = { mode: "plate", unit: "blocks", limit: 3, items: [{ id: "fruit", label: "Fruit", cost: 1, category: "fruit" }, { id: "grain", label: "Grain", cost: 1, category: "grain" }], requireCategories: ["fruit", "grain"] };
    expect(evaluateWholeLearnerAnswer("VIG-PLAN@v1", plate, { selectedIds: ["fruit", "grain"] }).status).toBe("accepted");
    expect(evaluateWholeLearnerAnswer("VIG-PLAN@v1", plate, { selectedIds: ["fruit"] }).status).toBe("not_yet");
  });
  it("gates sensitive literacy before grading and exemplars author only general topics", () => {
    expect(isWholeLearnerLiteracyAvailable({ sensitivity: "sensitive" })).toBe(false);
    expect(isWholeLearnerLiteracyAvailable({ sensitivity: "sensitive", districtApproved: false })).toBe(false);
    expect(isWholeLearnerLiteracyAvailable({ sensitivity: "sensitive", districtApproved: true })).toBe(true);
    expect(evaluate("VIG-LIT@v1", { answerId: "ask" }, { sensitivity: "sensitive" })).toMatchObject({ status: "unscored", nextAction: "unavailable" });
    expect(evaluate("VIG-LIT@v1", { answerId: "source" }).status).toBe("accepted");
    expect(evaluate("VIG-LIT@v1", { answerId: "unknown" }).status).toBe("not_yet");
    expect(definition("VIG-LIT@v1").payload.sensitivity).toBe("general");
  });
  it("accepts different rhythms, checks each measure, tonic/range, and leaves free composition unscored", () => {
    const measures = [{ description: "Two half notes", notes: [{ pitch: "C", duration: 2 }, { pitch: "D", duration: 2 }] }];
    expect(evaluate("CAD-STAFF@v1", { measures }).status).toBe("accepted");
    expect(evaluate("CAD-STAFF@v1", { measures: [] }).status).toBe("not_yet");
    expect(evaluate("CAD-STAFF@v1", { measures }, { meter: [3, 4] }).status).toBe("not_yet");
    expect(evaluate("CAD-STAFF@v1", { measures }, { mode: "compose" }).status).toBe("unscored");
    expect(evaluate("CAD-STAFF@v1", { measures }, { mode: "compose", constraints: { tonic: "C", endOnTonic: true } }).status).toBe("not_yet");
    expect(evaluate("CAD-STAFF@v1", { measures }, { mode: "compose", constraints: { tonic: "C", startOnTonic: true, range: [0, 1] } }).status).toBe("accepted");
    expect(evaluate("CAD-STAFF@v1", { measures }, { constraints: { range: [0, 0] } }).status).toBe("not_yet");
  });
  it("accepts multiple progressions but checks cadence, ending and authored chords", () => {
    expect(evaluate("CAD-CHORD@v1", { chords: ["I", "V", "I"] }).status).toBe("accepted");
    for (const chords of [[], ["I", "IV", "I"], ["V", "I", "IV"], ["unknown", "V", "I"]]) expect(evaluate("CAD-CHORD@v1", { chords }).status).toBe("not_yet");
  });
  it("requires nonaudio segment alternatives and accepts multiple forms", () => {
    expect(evaluate("CAD-LISTEN@v1", { form: ["B"] }).status).toBe("accepted");
    for (const form of [[], ["C"], ["A", "A"]]) expect(evaluate("CAD-LISTEN@v1", { form }).status).toBe("not_yet");
    for (const key of ["visualAlternative", "transcript", "hapticAlternative"]) {
      const payload = structuredClone(definition("CAD-LISTEN@v1").payload);
      const segments = payload.segments as Record<string, unknown>[];
      delete segments[0][key];
      expect(WHOLE_LEARNER_PAYLOAD_SCHEMAS["CAD-LISTEN@v1"].safeParse(payload).success).toBe(false);
    }
  });
  it("accepts nonvisual expression, empty art work and any personal grouping", () => {
    expect(evaluate("MUSE-STUDIO@v1", { elements: [], description: "An imagined sound" }).status).toBe("unscored");
    expect(evaluate("MUSE-STUDIO@v1", { elements: [] }).status).toBe("unscored");
    expect(evaluate("MUSE-COLOR@v1", { groups: {} }).status).toBe("unscored");
    expect(evaluate("MUSE-CRIT@v1", { describe: "", analyze: "", interpret: "", judge: "", provenance: [] }).status).toBe("unscored");
  });
});
