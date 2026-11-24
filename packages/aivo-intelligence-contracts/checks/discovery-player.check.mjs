import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parseDiscoveryActivity, parseDiscoveryAnswer, parseDiscoveryDraft, parseDiscoveryPlayerState,
  parseDiscoveryReviewState, parseDiscoveryApproval, parseDiscoveryStartOptions,
  createDiscoveryClient, DiscoveryContractError
} from '../dist/discovery-player.js';

const options = [{id:'a',label:'First'},{id:'b',label:'Second'}];
function card(interaction, overrides = {}) {
  return {schemaVersion:'aivo.discovery.activity/1',id:'issued-1',domain:'ELA',strand:'Reading comprehension',
    skillId:'ela.3.point-of-view',prompt:'Show your evidence.',supports:['quietLayout'],interaction,...overrides};
}
const valid = [
  [{kind:'choice',options,minSelections:1,maxSelections:2},{kind:'choice',selected:['a','b']}],
  [{kind:'highlight',segments:options,minSelections:1,maxSelections:1},{kind:'highlight',selected:['b']}],
  [{kind:'number',min:-100,max:100,unit:'cm'},{kind:'number',value:0}],
  [{kind:'numberLine',min:-1,max:1,step:0.2},{kind:'numberLine',value:-0.4}],
  [{kind:'order',items:options},{kind:'order',ordered:['b','a']}],
  [{kind:'group',items:options,groups:[{id:'i',label:'Land'},{id:'j',label:'Sea'}]},
    {kind:'group',assignments:[{itemId:'a',groupId:'j'},{itemId:'b',groupId:'j'}]}],
  [{kind:'text',maxLength:120},{kind:'text',text:'I chose the last sentence.'}],
  [{kind:'draw',alternativePrompt:'Describe the diagram.'},{kind:'draw',strokes:[[{x:0.5,y:0},{x:0.3,y:1}]]}],
  [{kind:'draw',alternativePrompt:'Describe the diagram.'},{kind:'draw',strokes:[],description:'One small circle.'}],
  [{kind:'speech',alternativePrompt:'You may type or use AAC.'},{kind:'speech',transcript:'It rolled.',inputMode:'aac'}],
];
for (const [interaction,answer] of valid) {
  test('accepts '+interaction.kind+' response '+JSON.stringify(answer),()=>{
    const activity=parseDiscoveryActivity(card(interaction));
    assert.deepEqual(parseDiscoveryAnswer(answer,activity),answer);
    assert.deepEqual(activity, card(interaction));
    assert.deepEqual(parseDiscoveryAnswer({kind:'unavailable',reason:'access_barrier'},activity),{kind:'unavailable',reason:'access_barrier'});
  });
}
const [choice] = valid[0];
const rejects = fn => assert.throws(fn,DiscoveryContractError);
test('rejects model-provided secrets, scripts, unknown fields, fake options and unsupported versions',()=>{
  for(const patch of [{rubric:{}},{answerKey:'a'},{prompt:'<img src=x>'},{schemaVersion:'2'},{supports:['infer_diagnosis']},{interaction:{...choice,answer:'b'}},
    {interaction:{...choice,options:[options[0],options[0]]}},{interaction:{kind:'webView',url:'https://example.org'}}]){
    rejects(()=>parseDiscoveryActivity(card(choice,patch)));
  }
  assert.equal(parseDiscoveryActivity(card(choice,{prompt:'Is 3 < 4?'})).prompt,'Is 3 < 4?');
});
test('checked answers must match the specific issued interaction and bounded stimulus',()=>{
  for(const [idx,answer] of [[0,{kind:'choice',selected:['other']}],[1,{kind:'highlight',selected:['a','b']}],
    [2,{kind:'number',value:Infinity}],[3,{kind:'numberLine',value:-0.1}],[4,{kind:'order',ordered:['a','a']}],
    [5,{kind:'group',assignments:[{itemId:'a',groupId:'q'},{itemId:'b',groupId:'i'}]}],
    [6,{kind:'text',text:' '.repeat(90)}],[7,{kind:'draw',strokes:[[{x:1.2,y:0}]]}],
    [8,{kind:'draw',strokes:[]}],[9,{kind:'speech',transcript:'Ok',inputMode:'unconfirmed'}]]){
    rejects(()=>parseDiscoveryAnswer(answer,card(valid[idx][0])));
  }
  rejects(()=>parseDiscoveryAnswer({kind:'choice',selected:['a'],points:1},card(choice)));
  rejects(()=>parseDiscoveryAnswer({kind:'number',value:1},card(choice)));
});
const report={schemaVersion:'aivo.discovery.results/1',id:'receipt-1',sessionId:'session-1',learnerId:'child-1',profileVersion:2,
  learnerName:'Fictional A',enrolledGrade:'Grade 4',completedAt:'2026-11-24T12:00:00.000Z',supports:['Untimed response'],
  rows:[{key:'ela-reading',domain:'ELA',strand:'Reading comprehension',status:'measured_point',measurement:{subjectKey:'reading',unit:'grade_equivalent',gradeLow:3,gradeHigh:3,intervalLow:2,intervalHigh:4,scaleKey:'reading',scaleVersion:'1',scaleDigest:'sha256:'+'a'.repeat(64),releaseId:'fictional-study'},result:'Grade 3',evidence:'Separate, calibrated fictional assessment.',confidence:'Supported on the test scale',nextStep:'Read another passage.',sourceRefs:['form-v1/item-2']},
    {key:'writing',domain:'ELA',strand:'Writing',status:'insufficient',result:'Insufficient evidence',evidence:'Two independent responses',confidence:'Insufficient',nextStep:'Collect more writing.',sourceRefs:[]}]};
test('only an adult review carries measured placement; insufficient results survive parsing',()=>{
  const view={status:'awaiting_review',report};
  assert.deepEqual(parseDiscoveryReviewState(view),view);
  rejects(()=>parseDiscoveryPlayerState(view));
  rejects(()=>parseDiscoveryPlayerState({status:'awaiting_review',sessionId:'session-1',report}));
  rejects(()=>parseDiscoveryReviewState({...view,report:{...report,rows:[{...report.rows[0],sourceRefs:[]}]}}));
  const evidence={status:'needs_evidence',sessionId:'session-1',report:{...report,profileVersion:null,rows:[report.rows[1]]}};
  assert.deepEqual(parseDiscoveryReviewState(evidence),evidence);
  rejects(()=>parseDiscoveryReviewState({...view,report:evidence.report}));
  rejects(()=>parseDiscoveryReviewState({...evidence,sessionId:'other-session'}));
});
test('server received scope references but no client-supplied approval role, policy or authority',()=>{
  rejects(()=>parseDiscoveryApproval({sessionId:'s',reportId:'r',profileVersion:0}));
  rejects(()=>parseDiscoveryApproval({sessionId:'s',reportId:'r',profileVersion:1,role:'teacher'}));
  rejects(()=>parseDiscoveryStartOptions({supports:['untimed','untimed']}));
  rejects(()=>parseDiscoveryStartOptions({scorePolicy:'give_full_credit'}));
});
test('one transport for both clients; report and approval bind to the requested receipt',async()=>{
  const calls=[];
  const client=createDiscoveryClient(async (...args)=>{calls.push(args);return args[0].includes('/report')||args[0].includes('/approve')?{status:'ready',report}:{status:'not_started'};},'child-1');
  await client.state();await client.start();await client.report('session-1');await client.approve({reportId:'receipt-1',sessionId:'session-1',profileVersion:2});
  assert.deepEqual(calls.map(c=>[c[0],c[1].method]),[['/api/discovery/child-1/state','GET'],['/api/discovery/child-1/start','POST'],
    ['/api/discovery/child-1/report?sessionId=session-1','GET'],['/api/discovery/child-1/approve','POST']]);
  const another=createDiscoveryClient(async()=>({status:'ready',report}),'child-2');
  assert.equal((await another.report()).reason,'invalid');
  assert.equal((await client.report('different-session')).reason,'invalid');
  assert.equal((await client.approve({reportId:'wrong',sessionId:'session-1',profileVersion:2})).reason,'invalid');
});
test('the UI receives typed failures for malformed server payload, known permission refusal or a lost connection',async()=>{
  assert.equal((await createDiscoveryClient(async()=>({status:'ready',grade:'3'}),'c').state()).reason,'invalid');
  assert.equal((await createDiscoveryClient(async()=>({status:'unavailable',reason:'permission',message:'Access denied.',retryable:false}),'c').state()).retryable,false);
  assert.equal((await createDiscoveryClient(async()=>{throw new Error('private service details');},'c').state()).reason,'offline');
});

test('alternate pre-start pathways and explicit reassessment stay typed',()=>{
  for (const pathway of ['observational','adult','team_observations']) assert.deepEqual(parseDiscoveryPlayerState({status:'alternate',pathway}),{status:'alternate',pathway});
  rejects(()=>parseDiscoveryPlayerState({status:'alternate',pathway:'regular'}));
  assert.deepEqual(parseDiscoveryStartOptions({repeatSessionId:'previous'}),{repeatSessionId:'previous'});
});
test('a measured claim needs coherent bounds and a reviewed scale reference',()=>{
  for (const measurement of [undefined,{...report.rows[0].measurement,gradeLow:4},{...report.rows[0].measurement,scaleDigest:'invented'}]) {
    rejects(()=>parseDiscoveryReviewState({status:'ready',report:{...report,rows:[{...report.rows[0],measurement}]}}));
  }
});

test('intro and activity loading are distinct from preparing the report',()=>{
  const intro={status:'not_started',introduction:{band:'middle',theme:'trains'}};
  assert.deepEqual(parseDiscoveryPlayerState(intro),intro);
  const next={status:'loading_activity',sessionId:'s1'};
  assert.deepEqual(parseDiscoveryPlayerState(next),next);
  rejects(()=>parseDiscoveryPlayerState({...intro,introduction:{band:'middle',learnerDiagnosis:'private'}}));
});

test('historic review binds to an exact read-only receipt, including evidence-only results',async()=>{
  let path;
  const client=createDiscoveryClient(async route=>{path=route;return {status:'archived',report};},'child-1');
  assert.equal((await client.report('session-1','receipt-1')).status,'archived');
  assert.equal(path,'/api/discovery/child-1/report?sessionId=session-1&reportId=receipt-1');
  assert.equal((await client.report('session-1','old-or-foreign')).reason,'invalid');
  assert.equal(parseDiscoveryReviewState({status:'archived',report:{...report,profileVersion:null}}).status,'archived');
  rejects(()=>parseDiscoveryReviewState({status:'archived',report,context:{fields:[],conflicts:[],canCorrect:true,editable:{supports:[]}}}));
});

test('a bounded partial draft resumes only on the matching interaction and remains ineligible for submission',async()=>{
  const partial=[
    [card({kind:'choice',options,minSelections:2,maxSelections:2}),{kind:'choice',selected:['a']}],
    [card({kind:'highlight',segments:options,minSelections:2,maxSelections:2}),{kind:'highlight',selected:['a']}],
    [card({kind:'order',items:options}),{kind:'order',ordered:['b']}],
    [card({kind:'group',items:options,groups:[{id:'g',label:'Living'},{id:'h',label:'Nonliving'}]}),{kind:'group',assignments:[{itemId:'a',groupId:'g'}]}]
  ];
  for(const [activity,draft] of partial) {
    assert.deepEqual(parseDiscoveryDraft(draft,activity),draft);
    rejects(()=>parseDiscoveryAnswer(draft,activity));
    const state={status:'activity',sessionId:'s',completed:0,activity,draft};
    assert.deepEqual(parseDiscoveryPlayerState(state),state);
  }
  for(const [i,draft] of [[0,{kind:'choice',selected:['foreign']}],[1,{kind:'highlight',selected:['a','a']}],
    [2,{kind:'order',ordered:[]}],[3,{kind:'group',assignments:[{itemId:'a',groupId:'unknown'}]}]]) {
    rejects(()=>parseDiscoveryDraft(draft,partial[i][0]));
  }
  const [activity,answer]=partial[0];
  rejects(()=>parseDiscoveryDraft({kind:'unavailable',reason:'skip'},activity));
  let body;
  const client=createDiscoveryClient(async(path,options)=>{body=options.body;return {status:'paused',sessionId:'s'};},'child-1');
  assert.deepEqual(await client.pause('s',{activityId:activity.id,answer}),{status:'paused',sessionId:'s'});
  assert.deepEqual(body,{sessionId:'s',draft:{activityId:activity.id,answer}});
  rejects(()=>parseDiscoveryPlayerState({status:'paused',sessionId:'s',draft:answer}));
});
