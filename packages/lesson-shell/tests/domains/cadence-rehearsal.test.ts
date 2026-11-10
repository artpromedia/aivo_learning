import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { REHEARSAL_FOCUSES, REHEARSAL_SCENARIOS, generateRehearsalModel, deriveRehearsal, rehearsalAnswer, rehearsalStateSchema, rehearsalModelSchema, rehearsalCreateValid } from "../../src/teaching/domains/cadence-rehearsal.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "rehearsal_log");
describe("rehearsal_log", () => {
  for (const row of rows) for (const gradeBand of ["prek2","35","68","912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = {...row.spec,gradeBand}, model = generateRehearsalModel(spec,"test");
    const parsed = rehearsalModelSchema.safeParse(model);
    expect(parsed.success,JSON.stringify(parsed.success?{}:parsed.error.issues)).toBe(true);
    expect(generateRehearsalModel(spec,"test")).toEqual(model);
    const outcomes: Record<string,number> = {"which_met":3,"trend":3,"next_step":3};
    assertCadenceDemo(model,rehearsalAnswer,outcomes[spec.focus]!);
    for (const task of [model.guided,model.misconception.fresh]) {
      expect(task.state.derived).toEqual(deriveRehearsal(task.state));
      expect(task.choices[task.correct]!.label).toBe(rehearsalAnswer(task.state,task.ask));
      for(const text of [task.prompt,...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o=>rehearsalCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const stale=structuredClone(model); stale.guided.state.derived.events.push({atBeat:999,beats:1,label:"Invented event"});
    expect(rehearsalModelSchema.safeParse(stale).success).toBe(false);
    const wrong=structuredClone(model);wrong.guided.correct=(wrong.guided.correct+1)%3;
    expect(rehearsalModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid inputs",()=>{
    for(const value of [null,{}, {kind:"unknown"}])expect(rehearsalStateSchema.safeParse(value).success).toBe(false);
    expect(()=>generateRehearsalModel({...rows[0]!.spec,scenario:"unknown"},"test")).toThrow();
    expect(()=>rehearsalAnswer(generateRehearsalModel(rows[0]!.spec,"test").guided.state,"unknown")).toThrow();
  });
});

it("uses criterion direction and located observations rather than attempt count or a grade",()=>{
 const s=generateRehearsalModel(rows[0]!.spec,"facts").guided.state;
 const fixed={...s,goal:{...s.goal,criterion:"steady_tempo" as const,target:2},attempts:s.attempts.map((a,i)=>({...a,value:[6,4,2][i]!}))};
 expect(deriveRehearsal(fixed).met).toEqual([false,false,true]);
 expect(deriveRehearsal(fixed).trend).toBe("improving");
 expect(deriveRehearsal(fixed).nextStep).toBe("slow_down");
 const contrast={...fixed,goal:{...fixed.goal,criterion:"dynamic_contrast" as const,target:6},attempts:fixed.attempts.map((a,i)=>({...a,value:[6,8,10][i]!}))};
 expect(deriveRehearsal(contrast).met).toEqual([true,true,true]);
 expect(deriveRehearsal(contrast).nextStep).toBe("keep");
 expect(s.sharing).toBe("private");expect(s.recordingRequired).toBe(false);
});

it("covers every declared focus and scenario with three distinct demo outcomes",()=>{
 for(const focus of REHEARSAL_FOCUSES) for(const scenario of REHEARSAL_SCENARIOS) for(const gradeBand of ["prek2","35","68","912"] as const) {
  const m=generateRehearsalModel({kind:rows[0]!.kind,focus,scenario,gradeBand},"focus");
  expect(rehearsalModelSchema.safeParse(m).success,focus+"/"+scenario+"/"+gradeBand).toBe(true);
  assertCadenceDemo(m,rehearsalAnswer,3);
 }
});
