import { describe, expect, it } from "vitest";
import { ECHO_SOUND_SPECS, ECHO_CONTOUR_SPECS, ECHO_COMPOSER_SPECS, ECHO_REVIEWED_WORDS, echoTeachingSegmentSchema, soundStateSchema, contourStateSchema, composerStateSchema, generateEchoTeachingSegment, echoMessage, echoChoiceSatisfies, echoClaimHolds, soundPositions, soundDifference, soundFits, contourGroups, contourFits, composerPreview, composerMissing, composerPrivate, composerFits } from "../../src/teaching/domains/echo.js";

describe.each(["sound_contrast","phrase_contour","message_composer"] as const)("%s",kind=>{
  const specs=kind==="sound_contrast"?ECHO_SOUND_SPECS:kind==="phrase_contour"?ECHO_CONTOUR_SPECS:ECHO_COMPOSER_SPECS;
  const first=Object.values(specs)[0]!;
  const generate=()=>generateEchoTeachingSegment(kind,first,{segmentId:"awareness"})!;
  it("has strict deterministic unscored concrete scripts for every row",()=>{
    expect(Object.keys(specs)).toHaveLength(kind==="sound_contrast"?34:kind==="phrase_contour"?52:8);
    for(const [id,spec] of Object.entries(specs)){
      const segment=generateEchoTeachingSegment(kind,spec,{segmentId:id});expect(segment,id).not.toBeNull();
      expect(segment).toEqual(generateEchoTeachingSegment(kind,spec,{segmentId:id}));
      expect(echoTeachingSegmentSchema.safeParse(segment).success).toBe(true);
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|accuracy|speed|fluencyCount|voiceQuality|diagnosis)"/);
      const m=segment!.model;
      for(const task of [m.guided,m.misconception.fresh])task.choices.forEach((c,i)=>{
        expect(c.label).toBe(echoMessage(kind,c.state));expect(echoChoiceSatisfies(kind,task.state,c)).toBe(i===task.correct);
        expect(!!c.misconception).toBe(i!==task.correct);expect(JSON.stringify(c)).not.toMatch(/✓|right answer|correct/i);
      });
      expect(echoClaimHolds(kind,m.misconception.state)).toBe(false);
      const answers=[m.guided.choices[m.guided.correct]!.label,m.misconception.fresh.choices[m.misconception.fresh.correct]!.label];
      expect(answers[0]).not.toBe(answers[1]);for(const beat of m.beats)expect(answers).not.toContain(echoMessage(kind,beat.state));
      expect(m.practice!.modes).toContain("typed");
    }
  });
  it("fails closed for avoided demonstrations and mismatched specs",()=>{
    expect(generateEchoTeachingSegment(kind,first,{segmentId:"avoid",avoid:[echoMessage(kind,first.demo.target)]})).toBeNull();
    expect(generateEchoTeachingSegment(kind,first,{segmentId:"empty",avoid:[""," "]})).not.toBeNull();
    expect(generateEchoTeachingSegment("aac_board",first,{segmentId:"mismatch"})).toBeNull();
  });
  it.each(["index","claim","name","marker","unknown","speech","fresh","why","context","reference"])("rejects %s tampering without throwing",mutation=>{
    const segment=structuredClone(generate()),m=segment.model;
    if(mutation==="index")m.guided.correct=0;
    if(mutation==="claim")m.misconception.claimHolds=true;
    if(mutation==="name")delete m.guided.choices[0]!.misconception;
    if(mutation==="marker")m.guided.choices[1]!.label+=" ✓";
    if(mutation==="unknown")Object.assign(m.guided.state,{score:100});
    if(mutation==="speech")m.practice!.modes=["spoken"];
    if(mutation==="fresh")m.misconception.fresh=m.guided;
    if(mutation==="why")m.beats.forEach(b=>delete b.why);
    if(mutation==="context")m.guided.choices[1]!.state.situation="A different context";
    if(mutation==="reference"){
      const s=m.guided.choices[1]!.state;
      if("wordIds" in s)s.selectedWord="unreviewed";
      if("phraseWords" in s)s.plans[0]!.pauses=[999];
      if("requiredSlots" in s)s.selectedParts=["missing"];
    }
    expect(()=>echoTeachingSegmentSchema.safeParse(segment)).not.toThrow();expect(echoTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
});
it("rejects empty states and forbidden scoring or delivery fields",()=>{
  for(const schema of [soundStateSchema,contourStateSchema,composerStateSchema]){expect(schema.safeParse({}).success).toBe(false);expect(schema.safeParse(null).success).toBe(false);}
  const contour=ECHO_CONTOUR_SPECS["aivo.speech.9.voluntary-stuttering"]!.guided.state;
  for(const key of ["speed","stutteringScore","voiceIdentity","accentScore"])expect(contourStateSchema.safeParse({...contour,[key]:0}).success).toBe(false);
  const draft=ECHO_COMPOSER_SPECS["aivo.speech.12.maintenance-plan"]!.guided.state;
  expect(composerStateSchema.safeParse({...draft,delivery:"sent"}).success).toBe(false);
  expect(composerStateSchema.safeParse({...draft,simulation:false}).success).toBe(false);
  expect(composerStateSchema.safeParse({...draft,recipient:"name@example.com"}).success).toBe(false);
  expect(composerStateSchema.safeParse({...draft,recipient:"555-123-4567"}).success).toBe(false);
});
it("derives reviewed sound positions, minimal differences and model syllables without hearing",()=>{
  expect(soundPositions("cat","k")).toEqual([0]);expect(soundPositions("bath","θ")).toEqual([2]);
  expect(soundDifference("ship","chip")).toEqual([0]);expect(soundDifference("ship","ship")).toEqual([]);
  expect(ECHO_REVIEWED_WORDS.banana!.syllables).toHaveLength(3);
  const s=structuredClone(ECHO_SOUND_SPECS["aivo.speech.k.produce-k-g-f"]!.guided.target);
  if(!("wordIds" in s))throw new Error("Expected sound model");
  expect(soundFits(s,s)).toBe(true);s.selectedWord=null;expect(soundFits(s,s)).toBe(false);
  expect(soundStateSchema.safeParse({...s,wordIds:["invented","cat"]}).success).toBe(false);
});
it("derives pause groups, stress meanings and optional supports rather than speed or identity",()=>{
  const s=structuredClone(ECHO_CONTOUR_SPECS["aivo.speech.3.phrase-pausing"]!.guided.target);
  if(!("phraseWords" in s))throw new Error("Expected phrase model");
  expect(contourGroups(s)).toEqual(["After lunch","we will draw"]);expect(contourFits(s,s)).toBe(true);
  s.selectedPlan="other";expect(contourFits(s,s)).toBe(false);s.selectedPlan=null;expect(contourGroups(s)).toEqual([]);
  const choice=ECHO_CONTOUR_SPECS["aivo.speech.9.voluntary-stuttering"]!.guided.target;
  if(!("phraseWords" in choice))throw new Error("Expected support model");
  expect(contourFits(choice,choice)).toBe(true);expect(echoMessage("phrase_contour",choice)).toContain("decline");
});
it("previews missing/private information and cannot turn a teaching choice into delivery",()=>{
  const s=structuredClone(ECHO_COMPOSER_SPECS["aivo.speech.12.maintenance-plan"]!.guided.target);
  if(!("requiredSlots" in s))throw new Error("Expected composer");
  expect(composerFits(s,s)).toBe(true);expect(composerMissing(s)).toEqual([]);expect(composerPrivate(s)).toEqual([]);
  s.selectedParts=[];expect(composerPreview(s)).toBe("Empty practice draft");expect(composerMissing(s)).toEqual(["request"]);
  s.selectedParts=["request","private"];expect(composerPrivate(s)).toEqual(["private"]);expect(composerFits(s,s)).toBe(false);
  s.parts.find(p=>p.id==="private")!.private=false;expect(composerPrivate(s)).toEqual(["private"]);
});
