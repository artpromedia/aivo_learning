/**
 * Offline fixture: real Fastify route + PostgreSQL, controlled identity/consent,
 * one reviewed exercise and optional upstream sources. Never uses a live account.
 * Resolve isolated test dependencies through DISCOVERY_QA_MODULES or this package.
 */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {createRequire}=require('node:module'),{randomUUID}=require('node:crypto');
const fixtureRequire=createRequire(process.env.DISCOVERY_QA_MODULES ? path.resolve(process.env.DISCOVERY_QA_MODULES,'../package.json') : __filename);
const esbuild=fixtureRequire('esbuild'),{PGlite}=fixtureRequire('@electric-sql/pglite');
const {drizzle}=fixtureRequire('drizzle-orm/pglite'),Fastify=fixtureRequire('fastify');
const root=path.resolve(__dirname,'../../..'),source=root+'/services/assessment-svc/src/',contracts=root+'/packages/aivo-intelligence-contracts/src/discovery-player.ts';
const actual=file=>source+file, sqlDir=root+'/packages/db/drizzle/';
const out=fs.mkdtempSync(path.join(os.tmpdir(),'aivo-discovery-journey-'));
let registerDiscoveryPlayerRoutes;
const common={platform:'node',bundle:true,format:'cjs',logLevel:'silent',plugins:[{
 name:'pin-fixture',setup(b){
  b.onResolve({filter:/^drizzle-orm$/},()=>({path:fixtureRequire.resolve('drizzle-orm')}));
  b.onResolve({filter:/^@aivo\/aivo-intelligence-contracts$/},()=>({path:contracts}));
  const controlled={
   "discovery-reporting-scales":"export const applyReviewedReportingScales=async(t,x)=>x.rows;export const buildDiscoveryAcademicPlacements=()=>({});",
   '@aivo/security':'export const verifyJWT=t=>globalThis.fx.actor(t);',
   '@aivo/feature-flags':'export const resolveEnterpriseFlags=()=>({adaptiveBaselineV2:true});',
   '@aivo/prelearner/domain':'export class PrelearnerError extends Error{}',
   '@aivo/db':'export const resolveGuardianSeat=(...a)=>globalThis.fx.parent(...a);export const resolveTeacherLink=(...a)=>globalThis.fx.teacher(...a);',
   'baseline-run-authority':'export const resolveBaselineRunAuthority=(...a)=>globalThis.fx.authority(...a);',
   'prelearner-authority':'export const childFor=(...a)=>globalThis.fx.child(...a);export const accountActive=()=>true;export const isLearner=(a,c)=>a.sub===c.userId;export const object=x=>x&&typeof x==="object"&&!Array.isArray(x);export const uuid=x=>typeof x==="string"&&/^[a-f0-9-]{36}$/i.test(x);',
   'prelearner-store':'export const rows=async(db,q)=>(await db.execute(q)).rows; export const preparationStart=()=>({receipts:[],scope:{source:"family",cycleId:"none"}});export const mayUseScopedRun=()=>false;',
   'baseline-readiness':'export const loadBaselineReadiness=()=>({set:{startGate:"strict",finalizeGate:"strict"},readiness:{canStart:true,canFinalize:true}});',
   'prelearner-policy':'export const scopePreparationPolicy=x=>x;',
   'baseline-access-context':'export const resolveStartAccessContext=()=>({ok:true,context:{sources:{canonicalAssessmentIds:[],officialEvidenceIds:[],iepProfileIds:[]},fieldSources:{},interests:[],sensory:{},requiresAAC:true}});export const scopedStartAccess=resolveStartAccessContext;',
   'learner-instruction-language':'export const resolveLearnerInstructionLanguage=()=>({locale:"en"});',
   'adult-capability':'export const isAdultGradeBand=x=>x==="adult";',
   'baseline-bank-readiness':'export const PREK_GRADE=-1;export const parseGrade=n=>n==="pre_k"?-1:Number(n);',
   'baseline-run-state':'export class GuardianConsentNotEffectiveError extends Error{};export const assertConsentForCollection=async()=>{if(!globalThis.fx.consent)throw new GuardianConsentNotEffectiveError()};export const findUnfinishedSession=()=>null;export const normalizeLegacyUnfinalized=()=>0;',
   'discovery-studio-engine':'export {scoreDiscoveryResponse,DiscoveryEngineUnavailable} from "score-real";export const issueNextDiscoveryActivity=(...a)=>globalThis.fx.generate(...a);',
   'speech-sel-producer':'export const buildCommunicationProfile=()=>null;',
  };
  b.onResolve({filter:/^score-real$/},()=>({path:actual('services/discovery-studio-scoring.ts')}));
  b.onResolve({filter:/.*/},(a)=>{
   const key=a.path.startsWith('@') ? a.path : path.basename(a.path,'.js');
   if(controlled[key])return{path:key,namespace:'controlled'};
   if(a.path.endsWith('.js')&&a.importer){const f=path.resolve(path.dirname(a.importer),a.path.replace(/\.js$/,'.ts'));if(fs.existsSync(f))return {path:f}}
  });
  b.onLoad({filter:/.*/,namespace:'controlled'},a=>({contents:controlled[a.path],loader:'js'}));
 }}]};
const ids=Object.fromEntries(['tenant','child','self','dad','mum','instructor','stranger','other','foreign'].map(k=>[k,randomUUID()]));
const roles={self:'LEARNER',dad:'PARENT',mum:'PARENT',instructor:'TEACHER',stranger:'TEACHER',foreign:'TEACHER'};
let failOnce=true,assigned=true,terminalLatch=null;
const child={id:ids.child,tenantId:ids.tenant,userId:ids.self,parentId:ids.dad,name:'Rowan Example',gradeLevel:'4'};
globalThis.fx={consent:true,
  actor:token=>({sub:ids[token],tenantId:token==='foreign'?ids.other:ids.tenant,role:roles[token]}),
  child:(_tx,id)=>id===ids.child||id===ids.self?child:{...child,id:ids.foreign,tenantId:ids.other},
  parent:(_tx,a)=>({allow:a.sub===ids.mum||a.sub===ids.dad}),
  teacher:(_tx,a)=>({allow:assigned&&a.sub===ids.instructor}),
  authority:(_tx,a)=>({allow:[ids.self,ids.dad,ids.mum].includes(a.sub)||assigned&&a.sub===ids.instructor,
    capability:a.sub===ids.self?'learner_self':'guardian_facilitator',performance:a.sub===ids.self?'learner_session':'adult_mediated'}),
  generate:async(_db,input)=>{
    if (failOnce) { failOnce=false; throw new Error("Transient model fixture failure"); }
    if(input.history.length) { if(terminalLatch) await terminalLatch; return null; }
    const activity={schemaVersion:'aivo.discovery.activity/1',id:input.activityId,domain:'English language arts',strand:'Reading',
      skillId:'work-reading',prompt:'Which word names a color?',supports:['aac'],interaction:{kind:'choice',options:[{id:'o1',label:'Blue'},{id:'o2',label:'Run'}],minSelections:1,maxSelections:1}};
    return{activity,gradeBand:'3',section:'ela.reading',supportedRetest:false,choiceIds:['blue','run'],bankItemId:'r3',
      bankVersion:'v1',bankHash:'abc',bankContentHash:'def',calibrationVersion:'authored',evidenceScope:'reviewed',privateRubric:{expected:{kind:'choice',selected:['o1']}}};
  }
};
const run=async()=>{
 const pg=new PGlite();const db=drizzle(pg);const app=Fastify();app.decorate('db',db);registerDiscoveryPlayerRoutes(app);
 try{
  const fixture=`
CREATE TABLE tenants (id uuid primary key);
CREATE TABLE learners (id uuid primary key,tenant_id uuid not null,user_id uuid,functioning_level text);
CREATE TABLE consents (id uuid primary key default gen_random_uuid(),subject_id uuid,consent_type text,actor_id uuid,
  granted boolean,effective_from timestamptz,effective_until timestamptz,created_at timestamptz default now(),revoked_at timestamptz);
CREATE TABLE learner_adaptive_profiles(id uuid primary key,tenant_id uuid,learner_id uuid,profile_version int,enrolled_grade text,
  target_curriculum_grade text,academic_placements jsonb,access_profile jsonb,accommodations jsonb,field_provenance jsonb,synthesis_profile jsonb,
  revision_reason text,review_status text,guardian_review_status text default 'pending',reviewed_by uuid,reviewed_at timestamptz,
  effective_at timestamptz,assessed_at timestamptz,synthesis_version text,assessment_method text,unique(learner_id,profile_version));
CREATE TABLE brain_seed_templates(id uuid primary key default gen_random_uuid(),functioning_level text,version int,template jsonb,kt_priors jsonb);
CREATE TABLE brain_states(id uuid primary key,tenant_id uuid,learner_id uuid,learning_profile_revision_id uuid,learning_profile_version int,
    approval_status text,mastery_levels jsonb,active_accommodations jsonb,active_tutors jsonb,functional_curriculum jsonb,
    functioning_level_profile jsonb,episodic_memory jsonb default '[]',version int default 1,state_seq integer default 0,updated_at timestamptz);
CREATE TABLE brain_state_snapshots(brain_state_id uuid references brain_states(id),learner_id uuid);
CREATE TABLE lesson_sessions(id uuid primary key default gen_random_uuid(), tenant_id uuid,learner_id uuid,brain_state_id text,profile_revision_id uuid,
  status text,content_type text,session_data jsonb);
CREATE TABLE adaptive_baseline_sessions(id uuid,learner_id uuid,status text);
`;
  await pg.exec(fixture);
  await pg.exec("ALTER TABLE adaptive_baseline_sessions ADD COLUMN tenant_id uuid, ADD COLUMN finalized_at timestamptz, ADD COLUMN state jsonb, ADD COLUMN updated_at timestamptz;");
  for(const file of ['0432_discovery_player.sql','0433_discovery_brain_release.sql']) await pg.exec(fs.readFileSync(sqlDir+file,'utf8'));
  await pg.query('INSERT INTO tenants VALUES ($1),($2)',[ids.tenant,ids.other]);
  await pg.query("INSERT INTO learners VALUES ($1,$2,$3,'STANDARD')",[ids.child,ids.tenant,ids.self]);
  await pg.query("INSERT INTO consents(subject_id,consent_type,actor_id,granted) VALUES($1,'child_data_collection',$2,true)",[ids.child,ids.dad]);
  await pg.query("INSERT INTO brain_seed_templates(functioning_level,version,template,kt_priors) VALUES('STANDARD',1,$1,'{}')",
    [JSON.stringify({mastery_levels:{},active_accommodations:[],active_tutors:['reading'],functional_curriculum:{}})]);
  await app.ready();
  const http=async(op,actor='self',body)=>{
    const res=await app.inject({method:body===undefined?'GET':'POST',url:'/api/discovery/'+ids.child+'/'+op,
      headers:{authorization:'Bearer '+actor},...(body===undefined?{}:{payload:body})});
    return res.json();
  };
  const wait=async(op,actor,desired)=>{
    let result;for(let i=0;i<150;i++){
      result=await http(op,actor);
      if(desired.includes(result.status))return result;
      if(result.status==='unavailable' && !result.retryable) throw Error(JSON.stringify(result));
      await new Promise(r=>setTimeout(r,25));
    }throw Error(JSON.stringify(result));
  };
  child.functioningLevel='PRE_SYMBOLIC';
  assert.deepEqual(await http('state'),{status:'alternate',pathway:'team_observations'});
  assert.deepEqual(await http('start','self',{}),{status:'alternate',pathway:'team_observations'});
  assert.equal((await pg.query('SELECT count(*)::int AS n FROM discovery_player_runs')).rows[0].n,0);
  child.functioningLevel='STANDARD';
  assert.equal((await http('state')).status,'not_started');
  assert.equal((await http('report','stranger')).reason,'permission');
  assert.equal((await http('report','foreign')).reason,'permission');
  const started=await http('start','self',{theme:'trains'});
  assert.equal(started.status,'loading_activity',JSON.stringify(started));
  const held=await wait('state','self',['unavailable']);
  assert.equal(held.retryable,true);
  await pg.exec("UPDATE discovery_player_runs SET retry_at=now() WHERE phase='advance'"); // advance the test clock only
  const served=await wait('state','self',['activity']);
  assert.equal(served.activity.interaction.kind,'choice');
  assert.ok(!JSON.stringify(served).includes('privateRubric'));
  const draft={activityId:served.activity.id,answer:{kind:'choice',selected:['o1']}};
  assert.equal((await http('pause','self',{sessionId:served.sessionId,draft})).status,'paused');
  assert.equal((await http('pause','self',{sessionId:served.sessionId,draft})).status,'paused');
  assert.equal((await pg.query('SELECT count(*)::int AS n FROM discovery_player_servings WHERE submitted_at IS NOT NULL')).rows[0].n,0);
  assert.equal((await http('start','dad',{})).draft,undefined);
  const resumed=await http('state','self');
  assert.equal(resumed.activity.id,served.activity.id);
  assert.deepEqual(resumed.draft,draft.answer);
  const answer={sessionId:served.sessionId,activityId:served.activity.id,attemptId:'attempt-one',answer:{kind:'choice',selected:['o1']}};
  assert.equal((await http('answer','self',{...answer,correct:true})).reason,'invalid');
  let release;
  terminalLatch=new Promise(resolve=>{release=resolve;});
  assert.equal((await http('answer','self',answer)).status,'loading_activity');
  const latePause=await http('pause','self',{sessionId:served.sessionId});
  assert.equal(latePause.status,'paused');
  release();terminalLatch=null;
  assert.equal((await http('answer','self',{...answer,answer:{kind:'choice',selected:['o2']}})).reason,'conflict');
  const seen=await wait('report','dad',['awaiting_review']);
  assert.equal((await http('answer','self',answer)).status,'awaiting_review');
  assert.equal((await pg.query('SELECT count(*)::int AS n FROM discovery_player_drafts')).rows[0].n,0);
  assert.ok(seen.report.rows.find(r=>r.strand==='Communication'&&r.status==='not_assessed'));
  assert.ok(seen.report.rows.find(r=>r.strand==='Reading'&&r.status==='provisional'));
  assert.equal((await http('report','self')).reason,'permission');
  assert.equal((await http('report','instructor')).report.id,seen.report.id);
  const pin={reportId:seen.report.id,sessionId:seen.report.sessionId,profileVersion:seen.report.profileVersion};
  const stale=await http('approve','mum',{...pin,profileVersion:pin.profileVersion+1});assert.equal(stale.reason,'conflict');
  assigned=false;
  assert.equal((await http('approve','instructor',pin)).reason,'permission');assigned=true;
  assert.equal((await http('approve','instructor',pin)).status,'ready');
  assert.equal((await http('approve','mum',pin)).status,'ready');
  const changed=await http('revision','dad',{...pin,operation:'correction',changes:{supports:['breaks'],theme:'blocks'}});
  assert.equal(changed.status,'awaiting_review',JSON.stringify(changed));
  assert.deepEqual(changed.report.rows,seen.report.rows);
  assert.notEqual(changed.report.id,pin.reportId);
  assert.equal((await http('approve','instructor',pin)).reason,'conflict');
  const original=await http('report?sessionId='+pin.sessionId+'&reportId='+pin.reportId,'dad');
  assert.equal(original.status,'archived');
  assert.equal(original.report.profileVersion,1);
  assert.equal(original.context.canCorrect,false);
  const newPin={sessionId:pin.sessionId,reportId:changed.report.id,profileVersion:changed.report.profileVersion};
  assert.equal((await http('approve','mum',newPin)).status,'ready');
  assert.equal((await pg.query('SELECT count(*)::int n FROM discovery_player_report_history')).rows[0].n,2);
  assert.equal((await pg.query('SELECT count(*)::int n FROM brain_states')).rows[0].n,1);
  assert.equal((await http('start','self',{repeatSessionId:pin.sessionId})).reason,'permission');
  const repeat=await http('start','dad',{repeatSessionId:pin.sessionId});assert.equal(repeat.status,'loading_activity',JSON.stringify(repeat));
  const next=await wait('state','dad',['activity']); assert.notEqual(next.sessionId,pin.sessionId);
  assert.equal((await http('answer','dad',{...answer,activityId:next.activity.id,sessionId:next.sessionId})).status,'loading_activity');
  const noEvidence=await wait('report','mum',['needs_evidence']);
  assert.equal(noEvidence.report.profileVersion,null);
  assert.equal((await http('report?sessionId='+pin.sessionId,'mum')).report.id,newPin.reportId);
  globalThis.fx.consent=false;
  assert.equal((await http('report','mum')).reason,'consent');
  console.log('PASS live Fastify + PGlite: generated run/start, validated submission, private key isolation, unchanged exact resume, dual-parent + assigned teacher, revocation and consent, no-client autonomous finalize, replay/changed answer conflict, stale approval, single brain, scoped correction, frozen report history, repeat, all-mediated evidence-only print. Controlled test identity/readiness/model, one-item bank and no calibrated scale; real service handlers, projection/scoring, worker and migrations 0432 + 0433.');
 }finally{await app.close();await pg.close();}
};

(async()=>{
 await esbuild.build({...common,entryPoints:[actual('routes/discovery-player.ts')],outfile:out+'/route.cjs'});
 ({registerDiscoveryPlayerRoutes}=require(out+'/route.cjs'));
 await run();
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>fs.rmSync(out,{recursive:true,force:true}));
