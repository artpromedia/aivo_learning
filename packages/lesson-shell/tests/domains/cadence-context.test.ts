import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { CONTEXT_FOCUSES, CONTEXT_SCENARIOS, generateContextModel, deriveContext, contextAnswer, contextStateSchema, contextModelSchema, contextCreateValid } from "../../src/teaching/domains/cadence-context.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "context_listening");
describe("context_listening", () => {
  for (const row of rows) for (const gradeBand of ["prek2","35","68","912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = {...row.spec,gradeBand}, model = generateContextModel(spec,"test");
    const parsed = contextModelSchema.safeParse(model);
    expect(parsed.success,JSON.stringify(parsed.success?{}:parsed.error.issues)).toBe(true);
    expect(generateContextModel(spec,"test")).toEqual(model);
    const outcomes: Record<string,number> = {"supporting_feature":3,"best_claim":4,"resemblance_or_influence":3};
    assertCadenceDemo(model,contextAnswer,outcomes[spec.focus]!);
    for (const task of [model.guided,model.misconception.fresh]) {
      expect(task.state.derived).toEqual(deriveContext(task.state));
      expect(task.choices[task.correct]!.label).toBe(contextAnswer(task.state,task.ask));
      for(const text of [task.prompt,...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o=>contextCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const stale=structuredClone(model); stale.guided.state.derived.events.push({atBeat:999,beats:1,label:"Invented event"});
    expect(contextModelSchema.safeParse(stale).success).toBe(false);
    const wrong=structuredClone(model);wrong.guided.correct=(wrong.guided.correct+1)%3;
    expect(contextModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid inputs",()=>{
    for(const value of [null,{}, {kind:"unknown"}])expect(contextStateSchema.safeParse(value).success).toBe(false);
    expect(()=>generateContextModel({...rows[0]!.spec,scenario:"unknown"},"test")).toThrow();
    expect(()=>contextAnswer(generateContextModel(rows[0]!.spec,"test").guided.state,"unknown")).toThrow();
  });
});

it("requires multiple comparison clues and does not infer influence from resemblance",()=>{
 const row=rows.find(r=>r.spec.focus==="resemblance_or_influence")!, m=generateContextModel(row.spec,"facts"), s=m.guided.state;
 expect(contextAnswer(s,"resemblance_or_influence")).toBe("Resemblance without proven influence");
 expect(contextAnswer(m.misconception.fresh.state,"resemblance_or_influence")).toBe("A documented connection is reported");
 expect(deriveContext({...s,heardFeatures:[s.heardFeatures[0]!]}).bestClaim).toBe("Insufficient specific evidence");
 expect(s.evidenceOrigin).toBe("teaching_example");
 expect(deriveContext(s).events).toEqual([]);
});

it("covers every declared focus and scenario with three distinct demo outcomes",()=>{
 for(const focus of CONTEXT_FOCUSES) for(const scenario of CONTEXT_SCENARIOS) for(const gradeBand of ["prek2","35","68","912"] as const) {
  const m=generateContextModel({kind:rows[0]!.kind,focus,scenario,gradeBand},"focus");
  expect(contextModelSchema.safeParse(m).success,focus+"/"+scenario+"/"+gradeBand).toBe(true);
  assertCadenceDemo(m,contextAnswer,3);
 }
});
