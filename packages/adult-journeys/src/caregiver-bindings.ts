import type { Action, JourneyContext, Outcome, Route, Values } from './ui';
import type { CareRequest, GoalEntry, HomeworkEntry, SessionEntry, WorkspaceData } from './workspaces';
import type { WorkspaceRequest } from './workspace-bindings';

const requestsPath = '/api/bff/family/api/family/task-requests';
const dependency = 'caregiver-request-evidence-workflow';
type Commands = Extract<Action, {kind:'command'}>;
type Result = {route?:Route;message?:string};
type Json = Record<string, unknown>;
const unavailable = (message:string):Outcome<never> => ({ok:false,reason:'unavailable',dependency,message});
const denied = ():Outcome<never> => ({ok:false,reason:'denied',message:'This record is unavailable in the current relationship.'});
const record = (value:unknown):value is Json => typeof value==='object' && value!==null && !Array.isArray(value);
const nonempty = (value:unknown):value is string => typeof value==='string' && value.trim().length>0;
const identifier = (value:unknown):value is string => typeof value==='string' && /^[A-Za-z0-9_-]{1,190}$/.test(value);
const can = (context:JourneyContext, ...permissions:string[]) => permissions.some(p=>context.permissions.includes(p));
function current(route:Route, context:JourneyContext):boolean {
  if(route.screen!=='C1'||context.role!=='caregiver'||!identifier(context.principalId)||!identifier(context.learnerId)||
    (context.source!=='family'&&context.source!=='district'))return false;
  if(!route.subview&&!route.recordId&&route.learnerId===undefined&&route.source===undefined)return true;
  return route.learnerId===context.learnerId && route.source===context.source;
}

/** Destination data for the registered platform navigator. The existing route rechecks access. */
export function caregiverOriginalDestination(route:Route, context:JourneyContext) {
  if(!current(route,context))return undefined;
  const learnerId=context.learnerId!;
  if(!route.subview && !route.recordId)return {webPath:'/caregiver',nativeScreen:'home',params:{learnerId}};
  if(!identifier(route.recordId))return undefined;
  const id=route.recordId, query=new URLSearchParams({learner:learnerId});
  if(route.subview==='request'&&can(context,'Daily observation')){
    return {webPath:'/caregiver/observations/respond/'+encodeURIComponent(id)+'?'+query,nativeScreen:'tasks',params:{learnerId,requestId:id}};
  }
  if(route.subview==='assignment'&&can(context,'Shared assignments','Homework summary','caregiver.assignments.view')){
    query.set('assignment',id);return {webPath:'/caregiver/assignments?'+query,nativeScreen:'assignments',params:{learnerId,assignmentId:id}};
  }
  if(route.subview==='session'&&can(context,'Session schedule','caregiver.schedule.view')){
    query.set('session',id);return {webPath:'/caregiver/sessions?'+query,nativeScreen:'sessions',params:{learnerId,sessionId:id}};
  }
  // The canonical Goals screen has no guaranteed individual-goal deep link.
  return undefined;
}

function handoff(reason:string):NonNullable<WorkspaceData['original']>{
  return {label:'Open caregiver workspace',reason,replaces:['caregiver.respond','caregiver.observe']};
}
interface RequestRead {available:CareRequest[];unscoped:boolean}
async function received(request:WorkspaceRequest, route:Route, c:JourneyContext, signal?:AbortSignal):Promise<Outcome<RequestRead>>{
  const raw=await request(requestsPath,{method:'GET',signal});
  if(!record(raw)||!Array.isArray(raw.requests))return unavailable('The service did not return its verified request list.');
  const available:CareRequest[]=[];let unscoped=false;
  for(const row of raw.requests){
    if(!record(row)||!identifier(row.learnerId)||!identifier(row.recipientUserId)||!nonempty(row.kind))return unavailable('The service returned an incomplete task record.');
    if(row.kind!=='observation_requested'||row.learnerId!==c.learnerId||row.recipientUserId!==c.principalId)continue;
    if(!identifier(row.id)||!['REQUESTED','EXPIRED','COMPLETED','WITHDRAWN'].includes(String(row.status)))return unavailable('The service returned an unrecognized task record.');
    if(row.status==='WITHDRAWN'||(route.subview==='request'&&row.id!==route.recordId))continue;
    // The canonical table identifies tenant, learner and recipient, but carries no
    // family/district provenance. A tenant ID is not a source. A source-proven
    // service projection may supply one; legacy rows stay in the original view.
    if(row.source!=='family'&&row.source!=='district'){unscoped=true;continue;}
    if(row.source!==c.source)continue;
    const hasEvidence=identifier(row.completionEvidenceId)&&row.completionEvidenceKind==='observation';
    if(row.status==='COMPLETED'&&!hasEvidence)return unavailable('The completed request has no confirmed observation receipt.');
    if(row.completionEvidenceId!=null&&!hasEvidence)return unavailable('The observation receipt could not be verified.');
    const result:CareRequest={id:row.id,learnerId:row.learnerId,source:row.source,recipientId:row.recipientUserId,
      title:'Observation request',requestedBy:nonempty(row.requesterName)?row.requesterName:'Name unavailable',
      prompt:nonempty(row.note)?row.note:'Describe what you observed for this learner.',
      state:row.status==='COMPLETED'?'complete':hasEvidence?'evidence-saved':'pending'};
    if(nonempty(row.dueAt))result.dueLabel=row.dueAt;
    if(hasEvidence)result.evidenceId=String(row.completionEvidenceId);
    if(row.status==='COMPLETED')result.receipt=row.id;
    available.push(result);
  }
  return {ok:true,value:{available,unscoped}};
}
function errorOutcome(e:unknown):Outcome<never> {
  const status=record(e)?e.status:undefined;
  if(status===401)return {ok:false,reason:'signedOut',message:'Sign in again to open your requests.'};
  if(status===403||status===404)return denied();
  return unavailable('The request service could not confirm the current record. Try again.');
}
type ResourceKind='assignment'|'session'|'goal';
const resourceScopes:Record<ResourceKind,string[]>={
  assignment:['Shared assignments','Homework summary','caregiver.assignments.view'],
  session:['Session schedule','caregiver.schedule.view'],goal:['Shared goals','caregiver.goals.view'],
};
async function readResource(request:WorkspaceRequest,kind:ResourceKind,route:Route,c:JourneyContext,signal?:AbortSignal):Promise<Outcome<{data:Partial<WorkspaceData>;unknownSource:boolean}>>{
  const learnerId=c.learnerId!,source=c.source!,suffix=encodeURIComponent(learnerId);
  const path=kind==='assignment'?'/api/bff/tutor/api/tutors/homework/learner/'+suffix:
    kind==='session'?'/api/bff/family/api/family/learners/'+suffix+'/sessions':'/api/bff/family/api/family/iep/'+suffix+'/progress';
  const raw=await request(path,{method:'GET',signal});
  const rows=kind==='session'?raw:record(raw)?raw[kind==='goal'?'goals':'assignments']:undefined;
  if(!Array.isArray(rows))return unavailable('The shared record service returned an incomplete response.');
  const assignments:HomeworkEntry[]=[],goals:GoalEntry[]=[],sessions:SessionEntry[]=[];
  let unknownSource=false;
  for(const row of rows){
    if(!record(row))return unavailable('The shared record service returned an incomplete item.');
    const id=kind==='goal'?row.goalId:row.id;
    if(!identifier(id))return unavailable('The record identifier could not be verified.');
    if(row.learnerId!==undefined&&row.learnerId!==learnerId||route.recordId&&id!==route.recordId)continue;
    if(row.source!=='family'&&row.source!=='district'){unknownSource=true;continue}
    if(row.source!==source)continue;
    const subject={id,learnerId,source};
    if(kind==='assignment'){
      const title=[row.title,row.detectedSubject,row.subject].find(nonempty);
      if(!title)return unavailable('The assignment description was unavailable.');
      assignments.push({...subject,title,summary:nonempty(row.status)?row.status.replaceAll('_',' '):'Status unavailable'});
    }else if(kind==='session'){
      if(!nonempty(row.title)||!nonempty(row.startsAt))return unavailable('The schedule entry was incomplete.');
      sessions.push({...subject,title:row.title,whenLabel:row.startsAt});
    }else{
      if(!nonempty(row.goalText))return unavailable('The shared goal had no description.');
      goals.push({...subject,title:row.goalText,...(typeof row.progressPercent==='number'&&Number.isFinite(row.progressPercent)&&row.progressPercent>=0&&row.progressPercent<=100?
        {progressLabel:row.progressPercent+'% recorded'}:{})});
    }
  }
  const list=kind==='assignment'?assignments:kind==='goal'?goals:sessions;
  if(route.recordId&&!list.length&&!unknownSource)return denied();
  const data:Partial<WorkspaceData>=!list.length&&unknownSource?{}:kind==='assignment'?{homework:assignments}:kind==='goal'?{goals}:{sessions};
  return {ok:true,value:{data,unknownSource}};
}
export async function readCaregiverRecords(request:WorkspaceRequest,route:Route,context:JourneyContext,signal?:AbortSignal):Promise<Outcome<Partial<WorkspaceData>>>{
  if(!current(route,context)||route.recordId&&!route.subview||route.subview&&!identifier(route.recordId))return denied();
  const kinds=(Object.keys(resourceScopes) as ResourceKind[]).filter(k=>can(context,...resourceScopes[k])&&(!route.subview||route.subview===k));
  const observations=can(context,'Daily observation')&&(!route.subview||route.subview==='request');
  if(route.subview&&!observations&&!kinds.length)return denied();
  const result:Partial<WorkspaceData>={};let unknownSource=false;
  try{
    if(observations){
      const response=await received(request,route,context,signal);
      if(!response.ok)return response;
      const {available,unscoped}=response.value;
      if(route.subview==='request'&&!available.length&&!unscoped)return denied();
      if(available.length||!unscoped)result.requests=available;
      unknownSource=unscoped;
    }
    const shared=await Promise.all(kinds.map(kind=>readResource(request,kind,route,context,signal)));
    for(const res of shared){
      if(!res.ok)return res;
      Object.assign(result,res.value.data);unknownSource=unknownSource||res.value.unknownSource;
    }
    if(unknownSource)result.notice='Some original records do not report a family or school source. Their private contents are unavailable here.';
    if((observations||unknownSource)&&caregiverOriginalDestination(route,context)){
      result.original=handoff('The existing caregiver workspace checks access to the original record and handles observation submissions.');
    }
    return {ok:true,value:result};
  }catch(e){return errorOutcome(e);}
}

export async function executeCaregiverCommand(request:WorkspaceRequest,route:Route,context:JourneyContext,action:Commands,_values:Values,signal?:AbortSignal):Promise<Outcome<Result>>{
  const p=action.params||{};
  if(!current(route,context)||!can(context,'Daily observation')||p.learnerId!==context.learnerId||p.source!==context.source)return denied();
  if(action.name==='caregiver.observe'&&!route.subview&&!route.recordId)return unavailable('Open the existing caregiver workspace to record a routine observation.');
  if(route.subview!=='request'||!identifier(route.recordId)||p.requestId!==route.recordId)return denied();
  if(action.name!=='caregiver.respond'&&action.name!=='caregiver.completeRequest')return denied();
  try{
    const result=await received(request,route,context,signal);
    if(!result.ok)return result;
    const stored=result.value.available.find(r=>r.id===route.recordId);
    if(!stored)return result.value.unscoped?unavailable('Open the original request to verify its source.'):denied();
    // POST /observations has no client idempotency key and no transactional
    // association to the request. A lost first-write response cannot establish
    // which observation belongs to the retry. Defer this first leg to the
    // existing responder instead of issuing a potentially duplicate write.
    if(action.name==='caregiver.respond')return unavailable('Use the original observation request to record and submit your response.');
    if(!identifier(p.evidenceId)||p.evidenceId!==stored.evidenceId)return denied();
    if(stored.state==='complete')return {ok:true,value:{message:'The request already has a completion receipt.'}};
    if(stored.state!=='evidence-saved')return unavailable('A saved observation linked to this request is required before confirming completion.');
    if(signal?.aborted)return unavailable('The confirmation was interrupted before it was sent.');
    const resultBody=await request(requestsPath+'/'+encodeURIComponent(route.recordId)+'/complete',{method:'POST',signal,body:{evidence:{kind:'observation',id:stored.evidenceId}}});
    const confirmed=record(resultBody)?resultBody.request:undefined;
    if(!record(confirmed)||confirmed.id!==stored.id||confirmed.learnerId!==stored.learnerId||confirmed.recipientUserId!==stored.recipientId||
      (confirmed.source!==undefined&&confirmed.source!==stored.source)||confirmed.kind!=='observation_requested'||confirmed.status!=='COMPLETED'||
      confirmed.completionEvidenceKind!=='observation'||confirmed.completionEvidenceId!==stored.evidenceId)return unavailable('The completion receipt could not be verified. Reopen this request to check its status.');
    return {ok:true,value:{route,message:'Completion confirmed for the saved observation.'}};
  }catch(e){return errorOutcome(e);}
}
