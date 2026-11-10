import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { TRACK_FOCUSES, TRACK_SCENARIOS, generateTrackModel, deriveTrack, trackAnswer, trackStateSchema, trackModelSchema, trackCreateValid } from "../../src/teaching/domains/cadence-track.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "track_mixer");
describe("track_mixer", () => {
  for (const row of rows) for (const gradeBand of ["prek2","35","68","912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = {...row.spec,gradeBand}, model = generateTrackModel(spec,"test");
    const parsed = trackModelSchema.safeParse(model);
    expect(parsed.success,JSON.stringify(parsed.success?{}:parsed.error.issues)).toBe(true);
    expect(generateTrackModel(spec,"test")).toEqual(model);
    const outcomes: Record<string,number> = {"loudest":3,"clipping":4,"signal_order":3,"midi_or_audio":3,"muted_effect":3};
    assertCadenceDemo(model,trackAnswer,outcomes[spec.focus]!);
    for (const task of [model.guided,model.misconception.fresh]) {
      expect(task.state.derived).toEqual(deriveTrack(task.state));
      expect(task.choices[task.correct]!.label).toBe(trackAnswer(task.state,task.ask));
      for(const text of [task.prompt,...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o=>trackCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const stale=structuredClone(model); stale.guided.state.derived.events.push({atBeat:999,beats:1,label:"Invented event"});
    expect(trackModelSchema.safeParse(stale).success).toBe(false);
    const wrong=structuredClone(model);wrong.guided.correct=(wrong.guided.correct+1)%3;
    expect(trackModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid inputs",()=>{
    for(const value of [null,{}, {kind:"unknown"}])expect(trackStateSchema.safeParse(value).success).toBe(false);
    expect(()=>generateTrackModel({...rows[0]!.spec,scenario:"unknown"},"test")).toThrow();
    expect(()=>trackAnswer(generateTrackModel(rows[0]!.spec,"test").guided.state,"unknown")).toThrow();
  });
});

it("distinguishes silence, boundary, combined clipping and MIDI instructions without exporting",()=>{
 const s=generateTrackModel(rows[0]!.spec,"facts").guided.state;
 const single={...s,masterDb:0,tracks:s.tracks.map((t,i)=>({...t,gainDb:0,muted:i>0}))};
 expect(deriveTrack(single).peakDb).toBe(0);expect(deriveTrack(single).clipping).toBe(false);
 const pair={...single,tracks:single.tracks.slice(0,2).map(t=>({...t,muted:false,gainDb:-6}))};
 expect(deriveTrack(pair).peakDb).toBeCloseTo(0.0206,3);expect(deriveTrack(pair).clipping).toBe(true);
 const silent={...single,tracks:single.tracks.map(t=>({...t,muted:true}))};
 expect(deriveTrack(silent).peakDb).toBeNull();expect(deriveTrack(silent).audible).toEqual([]);
 expect(s.status).toBe("plan_only");expect(trackStateSchema.safeParse({...s,status:"exported"}).success).toBe(false);
 expect(deriveTrack(s).sourceDescriptions[0]).toContain("note instructions");
});

it("covers every declared focus and scenario with three distinct demo outcomes",()=>{
 for(const focus of TRACK_FOCUSES) for(const scenario of TRACK_SCENARIOS) for(const gradeBand of ["prek2","35","68","912"] as const) {
  const m=generateTrackModel({kind:rows[0]!.kind,focus,scenario,gradeBand},"focus");
  expect(trackModelSchema.safeParse(m).success,focus+"/"+scenario+"/"+gradeBand).toBe(true);
  assertCadenceDemo(m,trackAnswer,3);
 }
});
