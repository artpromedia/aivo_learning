import assert from "node:assert/strict";
import test from "node:test";
import { parseDiscoveryActivity } from "@aivo/aivo-intelligence-contracts";
import { scoreDiscoveryResponse, validateProbe, studioTopic, type DiscoveryIssue } from "../src/services/discovery-studio-scoring.js";

const context = {id:"session-1-item-1",domain:"English language arts",strand:"Reading",skillId:"work-a",supports:[]};
const options = [{id:"o1",label:"The dog left."},{id:"o2",label:"The gate is open."}];
const activity = parseDiscoveryActivity({schemaVersion:"aivo.discovery.activity/1",...context,
  prompt:"Which sentence describes the gate?",interaction:{kind:"choice",options,minSelections:1,maxSelections:1}});
const issue: DiscoveryIssue = {
  activity,section:"ela.reading",bankItemId:"bank-1",bankSkillId:"ri.2",gradeBand:"3",bankVersion:"frozen-1",
  bankHash:"pool-1",bankContentHash:"content-1",graphSkillId:"ri.2",contentLanguage:"en",placementLanguage:{requestedLocale:"en",source:null,subjects:{}},
  difficulty:0.5,guessing:0.2,discrimination:1.1,calibrationVersion:"authored",choiceIds:["hidden-1","hidden-2"],
  evidenceScope:"reviewed",supportedRetest:false,privateRubric:{expected:{kind:"choice",selected:["o2"]}},
  cursor:{bankRef:{bankId:"baseline-core",bankVersion:"frozen-1",itemPoolSnapshotHash:"pool-1"},itemsAnswered:0,
    discovery:{coverageBlueprint:{version:"v1",hash:"bp"},sectionOrder:["ela.reading"],current:"ela.reading",sections:{},pauses:[],breaksTaken:0,paused:false,runSeed:{}}},
  provenance:{source:"reviewed_bank",model:null,modelVersion:null,receiptId:null,deploymentId:null,promptVersion:null,fallbackReason:null},
};
const answer = {kind:"choice",selected:["o2"]};
test("reviewed choice maps to a private bank option and scores against the stored key",() => {
  assert.deepEqual(scoreDiscoveryResponse(issue,answer),{status:"scored",credit:1,independent:true,eligibleForPlacement:true,anchorChoiceId:"hidden-2",barrier:false});
  assert.equal(scoreDiscoveryResponse(issue,{kind:"choice",selected:["o1"]}).credit,0);
  assert.throws(() => scoreDiscoveryResponse(issue,{...answer,correct:true}));
  assert.throws(() => scoreDiscoveryResponse(issue,{kind:"choice",selected:["hidden-2"]}));
  assert.doesNotMatch(JSON.stringify(issue.activity),/hidden-2|privateRubric|bankItemId/);
});
test("access barrier and skip are neutral; reading a passage aloud and supported retest do not establish independent reading",() => {
  for (const reason of ["skip","access_barrier"]) {
    const grade = scoreDiscoveryResponse(issue,{kind:"unavailable",reason});
    assert.equal(grade.credit,null); assert.equal(grade.eligibleForPlacement,false); assert.equal(grade.barrier,reason === "access_barrier");
  }
  const readAloud = {...issue,activity:{...issue.activity,supports:["readPassage" as const]}};
  assert.equal(scoreDiscoveryResponse(readAloud,answer).independent,false);
  assert.equal(scoreDiscoveryResponse({...issue,supportedRetest:true},answer).eligibleForPlacement,false);
  assert.equal(scoreDiscoveryResponse({...issue,calibrationVersion:null},answer).eligibleForPlacement,false);
});
test("generated number, group, order and highlight probes have deterministic supplemental scores",() => {
  const order=[{id:"a",label:"First box"},{id:"b",label:"Second box"}];
  const cases=[
    {section:"math",interaction:{kind:"numberLine",min:0,max:10,step:1},expected:{kind:"numberLine",value:4}},
    {section:"math",interaction:{kind:"number",min:0,max:10},expected:{kind:"number",value:3}},
    {section:"math",interaction:{kind:"group",items:order,groups:options},expected:{kind:"group",assignments:[{itemId:"a",groupId:"o2"},{itemId:"b",groupId:"o1"}]}},
    {section:"math",interaction:{kind:"order",items:order},expected:{kind:"order",ordered:["b","a"]}},
    {section:"ela.reading",interaction:{kind:"highlight",segments:order,minSelections:1,maxSelections:1},expected:{kind:"highlight",selected:["b"]}},
  ] as const;
  for (const row of cases) {
    const generated = validateProbe({prompt:"Show your work.",passage:"Mia opened the box.",interaction:row.interaction,expected:row.expected},context,row.section);
    const testIssue = {...issue,...generated,evidenceScope:"supplemental" as const,choiceIds:[]};
    const score = scoreDiscoveryResponse(testIssue,row.expected);
    assert.equal(score.credit,1); assert.equal(score.eligibleForPlacement,false);
    assert.deepEqual(score,scoreDiscoveryResponse(testIssue,row.expected));
  }
});
test("work samples preserve typed, ink and AAC work for review; SEL has no academic score",() => {
  for(const [interaction,submission] of [
    [{kind:"text",maxLength:400},{kind:"text",text:"I used two groups."}],
    [{kind:"draw",alternativePrompt:"Describe your groups."},{kind:"draw",strokes:[],description:"Three rows."}],
    [{kind:"speech",alternativePrompt:"Type or use AAC."},{kind:"speech",transcript:"First, the box opened.",inputMode:"aac"}],
  ]){
    const probe = validateProbe({prompt:"Explain your thinking.",interaction,expected:null},context,"ela.writing");
    const score = scoreDiscoveryResponse({...issue,...probe,section:"ela.writing"},submission);
    assert.equal(score.status,"review_required"); assert.equal(score.credit,null);
  }
  assert.equal(scoreDiscoveryResponse({...issue,section:"sel",privateRubric:null},answer).status,"observed");
});
test("mismatching, already-solved, keyed free response and unknown data never render",() => {
  const ids=[{id:"a",label:"Leave"},{id:"b",label:"Arrive"}];
  for (const data of [
    {interaction:{kind:"order",items:ids},expected:{kind:"order",ordered:["a","b"]}},
    {interaction:{kind:"order",items:ids},expected:{kind:"order",ordered:["a","z"]}},
    {interaction:{kind:"choice",options:ids,minSelections:1,maxSelections:1},expected:{kind:"number",value:1}},
    {interaction:{kind:"text",maxLength:50},expected:"answer"},
    {interaction:{kind:"text",maxLength:50},expected:null,answerKey:"b"},
  ]) assert.throws(() => validateProbe({...data,prompt:"Put these in order."},context,"math"));
  assert.throws(() => validateProbe({interaction:{kind:"number",min:0,max:5},expected:{kind:"number",value:4},prompt:"Select"},context,"ela.reading"));
});

test("same-grade reviewed preference choices produce distinct, nonidentifying model topics",() => {
  assert.equal(studioTopic("Trains"),"trains");
  assert.equal(studioTopic("train"),"trains");
  assert.equal(studioTopic("Building blocks"),"blocks");
  assert.equal(studioTopic("LEGO blocks"),"lego");
  assert.equal(studioTopic("Everyday stories"),null);
  assert.equal(studioTopic("My private school address"),null);
});
