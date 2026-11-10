import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { VOCAL_FOCUSES, VOCAL_SCENARIOS, generateVocalModel, deriveVocal, vocalAnswer, vocalStateSchema, vocalModelSchema, vocalCreateValid } from "../../src/teaching/domains/cadence-vocal.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "vocal_phrase");
describe("vocal_phrase", () => {
  for (const row of rows) for (const gradeBand of ["prek2","35","68","912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = {...row.spec,gradeBand}, model = generateVocalModel(spec,"test");
    const parsed = vocalModelSchema.safeParse(model);
    expect(parsed.success,JSON.stringify(parsed.success?{}:parsed.error.issues)).toBe(true);
    expect(generateVocalModel(spec,"test")).toEqual(model);
    const outcomes: Record<string,number> = {"where_breathe":3,"in_range":4,"longest_note":3,"stress_on_beat":3};
    assertCadenceDemo(model,vocalAnswer,outcomes[spec.focus]!);
    for (const task of [model.guided,model.misconception.fresh]) {
      expect(task.state.derived).toEqual(deriveVocal(task.state));
      expect(task.choices[task.correct]!.label).toBe(vocalAnswer(task.state,task.ask));
      for(const text of [task.prompt,...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o=>vocalCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const stale=structuredClone(model); stale.guided.state.derived.events.push({atBeat:999,beats:1,label:"Invented event"});
    expect(vocalModelSchema.safeParse(stale).success).toBe(false);
    const wrong=structuredClone(model);wrong.guided.correct=(wrong.guided.correct+1)%3;
    expect(vocalModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid inputs",()=>{
    for(const value of [null,{}, {kind:"unknown"}])expect(vocalStateSchema.safeParse(value).success).toBe(false);
    expect(()=>generateVocalModel({...rows[0]!.spec,scenario:"unknown"},"test")).toThrow();
    expect(()=>vocalAnswer(generateVocalModel(rows[0]!.spec,"test").guided.state,"unknown")).toThrow();
  });
});

it("always offers silent alternatives and rejects a breath inside a word",()=>{
 const m=generateVocalModel(rows[0]!.spec,"facts"),s=m.guided.state;
 expect(m.construct).toContain("Stop and rest if uncomfortable");
 expect(m.create.options.map(o=>o.state.route)).toEqual(["tap","plan"]);
 const bad={...s,syllables:s.syllables.map((v,i)=>({...v,word:i<2?0:i,breathAfter:i===0})),phraseEnds:[0,4]};
 expect(vocalStateSchema.safeParse({...bad,derived:deriveVocal(bad)}).success).toBe(false);
 const outside={...s,syllables:s.syllables.map((v,i)=>({...v,midi:i===0?58:i===1?74:64}))};
 expect(vocalAnswer({...outside,derived:deriveVocal(outside)},"in_range")).toBe("Both comfort boundaries are exceeded");
});

it("covers every declared focus and scenario with three distinct demo outcomes",()=>{
 for(const focus of VOCAL_FOCUSES) for(const scenario of VOCAL_SCENARIOS) for(const gradeBand of ["prek2","35","68","912"] as const) {
  const m=generateVocalModel({kind:rows[0]!.kind,focus,scenario,gradeBand},"focus");
  expect(vocalModelSchema.safeParse(m).success,focus+"/"+scenario+"/"+gradeBand).toBe(true);
  assertCadenceDemo(m,vocalAnswer,3);
 }
});
