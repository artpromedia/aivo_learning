import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { PRACTICE_FOCUSES, PRACTICE_SCENARIOS, generatePracticeModel, derivePractice, practiceAnswer, practiceStateSchema, practiceModelSchema, practiceCreateValid } from "../../src/teaching/domains/cadence-practice.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "practice_loop");
describe("practice_loop", () => {
  for (const row of rows) for (const gradeBand of ["prek2","35","68","912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = {...row.spec,gradeBand}, model = generatePracticeModel(spec,"test");
    const parsed = practiceModelSchema.safeParse(model);
    expect(parsed.success,JSON.stringify(parsed.success?{}:parsed.error.issues)).toBe(true);
    expect(generatePracticeModel(spec,"test")).toEqual(model);
    const outcomes: Record<string,number> = {"next_tempo":3,"isolate_bar":3,"percent_target":3};
    assertCadenceDemo(model,practiceAnswer,outcomes[spec.focus]!);
    for (const task of [model.guided,model.misconception.fresh]) {
      expect(task.state.derived).toEqual(derivePractice(task.state));
      expect(task.choices[task.correct]!.label).toBe(practiceAnswer(task.state,task.ask));
      for(const text of [task.prompt,...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o=>practiceCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const stale=structuredClone(model); stale.guided.state.derived.events.push({atBeat:999,beats:1,label:"Invented event"});
    expect(practiceModelSchema.safeParse(stale).success).toBe(false);
    const wrong=structuredClone(model);wrong.guided.correct=(wrong.guided.correct+1)%3;
    expect(practiceModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid inputs",()=>{
    for(const value of [null,{}, {kind:"unknown"}])expect(practiceStateSchema.safeParse(value).success).toBe(false);
    expect(()=>generatePracticeModel({...rows[0]!.spec,scenario:"unknown"},"test")).toThrow();
    expect(()=>practiceAnswer(generatePracticeModel(rows[0]!.spec,"test").guided.state,"unknown")).toThrow();
  });
});

it("requires three uninterrupted matching runs, caps tempo and breaks difficulty ties by bar number",()=>{
 const s=generatePracticeModel(rows[0]!.spec,"facts").guided.state, run={bpm:72,bars:[2],clean:true};
 expect(derivePractice({...s,runs:[run]}).nextBpm).toBe(72);
 expect(derivePractice({...s,runs:[run,run,run]}).nextBpm).toBe(80);
 expect(derivePractice({...s,runs:[run,{...run,clean:false},run]}).nextBpm).toBe(72);
 expect(derivePractice({...s,runs:[{...run,bars:[1]},run,run]}).nextBpm).toBe(72);
 expect(derivePractice({...s,targetBpm:76,runs:[run,run,run]}).nextBpm).toBe(76);
 expect(derivePractice({...s,bars:[{...s.bars[0]!,bar:3,notes:8},{...s.bars[1]!,bar:1,notes:8}]}).hardestBar).toBe(1);
 expect(()=>derivePractice({...s,runs:[]})).toThrow();
});

it("covers every declared focus and scenario with three distinct demo outcomes",()=>{
 for(const focus of PRACTICE_FOCUSES) for(const scenario of PRACTICE_SCENARIOS) for(const gradeBand of ["prek2","35","68","912"] as const) {
  const m=generatePracticeModel({kind:rows[0]!.kind,focus,scenario,gradeBand},"focus");
  expect(practiceModelSchema.safeParse(m).success,focus+"/"+scenario+"/"+gradeBand).toBe(true);
  assertCadenceDemo(m,practiceAnswer,3);
 }
});
