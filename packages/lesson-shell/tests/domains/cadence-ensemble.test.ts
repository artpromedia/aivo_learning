import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { ENSEMBLE_FOCUSES, ENSEMBLE_SCENARIOS, generateEnsembleModel, deriveEnsemble, ensembleAnswer, ensembleStateSchema, ensembleModelSchema, ensembleCreateValid } from "../../src/teaching/domains/cadence-ensemble.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "ensemble_parts");
describe("ensemble_parts", () => {
  for (const row of rows) for (const gradeBand of ["prek2","35","68","912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = {...row.spec,gradeBand}, model = generateEnsembleModel(spec,"test");
    const parsed = ensembleModelSchema.safeParse(model);
    expect(parsed.success,JSON.stringify(parsed.success?{}:parsed.error.issues)).toBe(true);
    expect(generateEnsembleModel(spec,"test")).toEqual(model);
    const outcomes: Record<string,number> = {"enters_first":3,"rests_before":3,"playing_at_beat":3,"role":3};
    assertCadenceDemo(model,ensembleAnswer,outcomes[spec.focus]!);
    for (const task of [model.guided,model.misconception.fresh]) {
      expect(task.state.derived).toEqual(deriveEnsemble(task.state));
      expect(task.choices[task.correct]!.label).toBe(ensembleAnswer(task.state,task.ask));
      for(const text of [task.prompt,...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o=>ensembleCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const stale=structuredClone(model); stale.guided.state.derived.events.push({atBeat:999,beats:1,label:"Invented event"});
    expect(ensembleModelSchema.safeParse(stale).success).toBe(false);
    const wrong=structuredClone(model);wrong.guided.correct=(wrong.guided.correct+1)%3;
    expect(ensembleModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid inputs",()=>{
    for(const value of [null,{}, {kind:"unknown"}])expect(ensembleStateSchema.safeParse(value).success).toBe(false);
    expect(()=>generateEnsembleModel({...rows[0]!.spec,scenario:"unknown"},"test")).toThrow();
    expect(()=>ensembleAnswer(generateEnsembleModel(rows[0]!.spec,"test").guided.state,"unknown")).toThrow();
  });
});

it("counts silence and simultaneous strikes without treating all parts as active",()=>{
 const s=generateEnsembleModel(rows[0]!.spec,"facts").guided.state;
 expect(s.derived.restsBefore).toEqual([0,4,8]);
 expect(s.derived.playingAt[4]).toEqual(["Flute","Cello"]);
 expect(s.derived.playingAt[5]).toEqual(["Flute"]);
 const tied={...s,parts:s.parts.map(p=>({...p,entranceBeat:0}))};
 expect(ensembleAnswer({...tied,derived:deriveEnsemble(tied)},"enters_first")).toBe("Flute, Cello, Drum");
 const bad={...s,parts:s.parts.map(p=>({...p,name:"Same"}))};
 expect(ensembleStateSchema.safeParse({...bad,derived:deriveEnsemble(bad)}).success).toBe(false);
});

it("covers every declared focus and scenario with three distinct demo outcomes",()=>{
 for(const focus of ENSEMBLE_FOCUSES) for(const scenario of ENSEMBLE_SCENARIOS) for(const gradeBand of ["prek2","35","68","912"] as const) {
  const m=generateEnsembleModel({kind:rows[0]!.kind,focus,scenario,gradeBand},"focus");
  expect(ensembleModelSchema.safeParse(m).success,focus+"/"+scenario+"/"+gradeBand).toBe(true);
  assertCadenceDemo(m,ensembleAnswer,3);
 }
});

it("gives rounds the same tune at delayed entrances",()=>{
 const m=generateEnsembleModel({kind:"ensemble_parts",focus:"rests_before",scenario:"sing-round-parts",gradeBand:"35"},"round");
 expect(new Set(m.guided.state.parts.map(p=>JSON.stringify(p.pitches))).size).toBe(1);
 expect(m.guided.state.parts.every(p=>p.role==="melody")).toBe(true);
 expect(m.guided.state.queryPart).toBe(1);
 expect(m.guided.choices[m.guided.correct]!.label).toBe("4 beats of waiting");
});
