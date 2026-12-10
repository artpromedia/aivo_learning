import type { Action, JourneyContext, Outcome, Route, Translate, Values } from './ui';
import type { CareRequest, GoalEntry, HomeworkEntry, SessionEntry, WorkspaceData } from './workspaces';
import type { WorkspaceRequest } from './workspace-bindings';

const requestsPath = '/api/bff/family/api/family/task-requests';
const dependency = 'caregiver-request-evidence-workflow';
type Commands = Extract<Action, {kind:'command'}>;
type Result = {route?:Route;message?:string};
type Json = Record<string, unknown>;
const unavailable = (message:string):Outcome<never> => ({ok:false,reason:'unavailable',dependency,message});
const denied = (t:Translate):Outcome<never> => ({ok:false,reason:'denied',message:t('bindings.caregiver.recordUnavailable')});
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

function handoff(t:Translate,reason:string):NonNullable<WorkspaceData['original']>{
  return {label:t('bindings.caregiver.openWorkspace'),reason,replaces:['caregiver.respond','caregiver.observe']};
}
interface RequestRead {available:CareRequest[];unscoped:boolean;replayable:Set<string>}
async function received(request:WorkspaceRequest, t:Translate, route:Route, c:JourneyContext, signal?:AbortSignal):Promise<Outcome<RequestRead>>{
  const raw=await request(requestsPath,{method:'GET',signal});
  if(!record(raw)||!Array.isArray(raw.requests))return unavailable(t('bindings.caregiver.noRequestList'));
  const available:CareRequest[]=[];let unscoped=false;
  const replayable=new Set<string>();
  for(const row of raw.requests){
    if(!record(row)||!identifier(row.learnerId)||!identifier(row.recipientUserId)||!nonempty(row.kind))return unavailable(t('bindings.caregiver.incompleteTaskRecord'));
    if(row.kind!=='observation_requested'||row.learnerId!==c.learnerId||row.recipientUserId!==c.principalId)continue;
    if(!identifier(row.id)||!['REQUESTED','EXPIRED','COMPLETED','WITHDRAWN'].includes(String(row.status)))return unavailable(t('bindings.caregiver.unrecognizedTaskRecord'));
    if(row.status==='WITHDRAWN'||(route.subview==='request'&&row.id!==route.recordId))continue;
    // The canonical table identifies tenant, learner and recipient, but carries no
    // family/district provenance. A tenant ID is not a source. A source-proven
    // service projection may supply one; legacy rows stay in the original view.
    if(row.source!=='family'&&row.source!=='district'){unscoped=true;continue;}
    if(row.source!==c.source)continue;
    const hasEvidence=identifier(row.completionEvidenceId)&&row.completionEvidenceKind==='observation';
    if(row.status==='COMPLETED'&&!hasEvidence)return unavailable(t('bindings.caregiver.noObservationReceipt'));
    if(row.completionEvidenceId!=null&&!hasEvidence)return unavailable(t('bindings.caregiver.receiptNotVerified'));
    const result:CareRequest={id:row.id,learnerId:row.learnerId,source:row.source,recipientId:row.recipientUserId,
      title:t('bindings.caregiver.observationRequest'),requestedBy:nonempty(row.requesterName)?row.requesterName:t('bindings.caregiver.nameUnavailable'),
      prompt:nonempty(row.note)?row.note:t('bindings.caregiver.describePrompt'),
      state:row.status==='COMPLETED'?'complete':hasEvidence?'evidence-saved':'pending'};
    if(nonempty(row.dueAt))result.dueLabel=row.dueAt;
    if(hasEvidence)result.evidenceId=String(row.completionEvidenceId);
    if(row.status==='COMPLETED')result.receipt=row.id;
    if(row.supportsObservationReplay===true)replayable.add(row.id);
    available.push(result);
  }
  return {ok:true,value:{available,unscoped,replayable}};
}
function errorOutcome(t:Translate,e:unknown):Outcome<never> {
  const status=record(e)?e.status:undefined;
  if(status===401)return {ok:false,reason:'signedOut',message:t('bindings.caregiver.signInAgain')};
  if(status===403||status===404)return denied(t);
  return unavailable(t('bindings.caregiver.couldNotConfirm'));
}
type ResourceKind='assignment'|'session'|'goal';
const resourceScopes:Record<ResourceKind,string[]>={
  assignment:['Shared assignments','Homework summary','caregiver.assignments.view'],
  session:['Session schedule','caregiver.schedule.view'],goal:['Shared goals','caregiver.goals.view'],
};
async function readResource(request:WorkspaceRequest,t:Translate,kind:ResourceKind,route:Route,c:JourneyContext,signal?:AbortSignal):Promise<Outcome<{data:Partial<WorkspaceData>;unknownSource:boolean}>>{
  const learnerId=c.learnerId!,source=c.source!,suffix=encodeURIComponent(learnerId);
  const path=kind==='assignment'?'/api/bff/tutor/api/tutors/homework/learner/'+suffix:
    kind==='session'?'/api/bff/family/api/family/learners/'+suffix+'/sessions':'/api/bff/family/api/family/iep/'+suffix+'/progress';
  const raw=await request(path,{method:'GET',signal});
  const rows=kind==='session'?raw:record(raw)?raw[kind==='goal'?'goals':'assignments']:undefined;
  if(!Array.isArray(rows))return unavailable(t('bindings.caregiver.incompleteResponse'));
  const assignments:HomeworkEntry[]=[],goals:GoalEntry[]=[],sessions:SessionEntry[]=[];
  let unknownSource=false;
  for(const row of rows){
    if(!record(row))return unavailable(t('bindings.caregiver.incompleteItem'));
    const id=kind==='goal'?row.goalId:row.id;
    if(!identifier(id))return unavailable(t('bindings.caregiver.identifierNotVerified'));
    if(row.learnerId!==undefined&&row.learnerId!==learnerId||route.recordId&&id!==route.recordId)continue;
    if(row.source!=='family'&&row.source!=='district'){unknownSource=true;continue}
    if(row.source!==source)continue;
    const subject={id,learnerId,source};
    if(kind==='assignment'){
      const title=[row.title,row.detectedSubject,row.subject].find(nonempty);
      if(!title)return unavailable(t('bindings.caregiver.assignmentDescriptionUnavailable'));
      assignments.push({...subject,title,summary:nonempty(row.status)?row.status.replaceAll('_',' '):t('bindings.caregiver.statusUnavailable')});
    }else if(kind==='session'){
      if(!nonempty(row.title)||!nonempty(row.startsAt))return unavailable(t('bindings.caregiver.scheduleIncomplete'));
      sessions.push({...subject,title:row.title,whenLabel:row.startsAt});
    }else{
      if(!nonempty(row.goalText))return unavailable(t('bindings.caregiver.goalNoDescription'));
      goals.push({...subject,title:row.goalText,...(typeof row.progressPercent==='number'&&Number.isFinite(row.progressPercent)&&row.progressPercent>=0&&row.progressPercent<=100?
        {progressLabel:t('bindings.caregiver.percentRecorded',{pct:row.progressPercent})}:{})});
    }
  }
  const list=kind==='assignment'?assignments:kind==='goal'?goals:sessions;
  if(route.recordId&&!list.length&&!unknownSource)return denied(t);
  const data:Partial<WorkspaceData>=!list.length&&unknownSource?{}:kind==='assignment'?{homework:assignments}:kind==='goal'?{goals}:{sessions};
  return {ok:true,value:{data,unknownSource}};
}
export async function readCaregiverRecords(request:WorkspaceRequest,t:Translate,route:Route,context:JourneyContext,signal?:AbortSignal):Promise<Outcome<Partial<WorkspaceData>>>{
  if(!current(route,context)||route.recordId&&!route.subview||route.subview&&!identifier(route.recordId))return denied(t);
  const kinds=(Object.keys(resourceScopes) as ResourceKind[]).filter(k=>can(context,...resourceScopes[k])&&(!route.subview||route.subview===k));
  const observations=can(context,'Daily observation')&&(!route.subview||route.subview==='request');
  if(route.subview&&!observations&&!kinds.length)return denied(t);
  const result:Partial<WorkspaceData>={};let unknownSource=false;let canRespond=false;
  try{
    if(observations){
      const response=await received(request,t,route,context,signal);
      if(!response.ok)return response;
      const {available,unscoped}=response.value;
      if(route.subview==='request'&&!available.length&&!unscoped)return denied(t);
      if(available.length||!unscoped)result.requests=available;
      unknownSource=unscoped;
      canRespond=route.subview==='request'&&!!route.recordId&&response.value.replayable.has(route.recordId);
    }
    const shared=await Promise.all(kinds.map(kind=>readResource(request,t,kind,route,context,signal)));
    for(const res of shared){
      if(!res.ok)return res;
      Object.assign(result,res.value.data);unknownSource=unknownSource||res.value.unknownSource;
    }
    if(unknownSource)result.notice=t('bindings.caregiver.unknownSourceNotice');
    if(!canRespond&&(observations||unknownSource)&&caregiverOriginalDestination(route,context)){
      result.original=handoff(t,t('bindings.caregiver.workspaceHandoffReason'));
    }
    return {ok:true,value:result};
  }catch(e){return errorOutcome(t,e);}
}

export async function executeCaregiverCommand(request:WorkspaceRequest,t:Translate,route:Route,context:JourneyContext,action:Commands,values:Values,signal?:AbortSignal):Promise<Outcome<Result>>{
  const p=action.params||{};
  if(!current(route,context)||!can(context,'Daily observation')||p.learnerId!==context.learnerId||p.source!==context.source)return denied(t);
  if(action.name==='caregiver.observe'&&!route.subview&&!route.recordId)return unavailable(t('bindings.caregiver.openWorkspaceToObserve'));
  if(route.subview!=='request'||!identifier(route.recordId)||p.requestId!==route.recordId)return denied(t);
  if(action.name!=='caregiver.respond'&&action.name!=='caregiver.completeRequest')return denied(t);
  try{
    const result=await received(request,t,route,context,signal);
    if(!result.ok)return result;
    let stored=result.value.available.find(r=>r.id===route.recordId);
    if(!stored)return result.value.unscoped?unavailable(t('bindings.caregiver.verifySourceInOriginal')):denied(t);
    if(action.name==='caregiver.respond'){
      // Only a source-proven projection advertising atomic reservation can
      // write here. Legacy requests still have their original responder.
      if(!result.value.replayable.has(stored.id))return unavailable(t('bindings.caregiver.useOriginalRequest'));
      if(stored.state==='pending'){
        const notes=values.observation?.trim();
        if(!notes)return {ok:false,reason:'invalid',message:t('workspace.validation.describeObservationRequest')};
        if(signal?.aborted)return unavailable(t('bindings.caregiver.confirmationInterrupted'));
        const saved=await request('/api/bff/family/api/family/observations',{
          method:'POST',signal,body:{taskRequestId:stored.id,learnerId:stored.learnerId,notes},
        });
        if(!record(saved)||!identifier(saved.id)||saved.learnerId!==stored.learnerId||saved.submittedBy!==context.principalId)
          return unavailable(t('bindings.caregiver.receiptNotVerified'));
        const check=await received(request,t,route,context,signal);
        if(!check.ok)return check;
        stored=check.value.available.find(r=>r.id===route.recordId);
        if(!stored||stored.evidenceId!==saved.id)return unavailable(t('bindings.caregiver.receiptNotVerified'));
      }
    }else if(!identifier(p.evidenceId)||p.evidenceId!==stored.evidenceId)return denied(t);
    if(stored.state==='complete')return {ok:true,value:{message:t('bindings.caregiver.alreadyHasReceipt')}};
    if(stored.state!=='evidence-saved')return unavailable(t('bindings.caregiver.savedObservationRequired'));
    if(signal?.aborted)return unavailable(t('bindings.caregiver.confirmationInterrupted'));
    const resultBody=await request(requestsPath+'/'+encodeURIComponent(route.recordId)+'/complete',{method:'POST',signal,body:{evidence:{kind:'observation',id:stored.evidenceId}}});
    const confirmed=record(resultBody)?resultBody.request:undefined;
    if(!record(confirmed)||confirmed.id!==stored.id||confirmed.learnerId!==stored.learnerId||confirmed.recipientUserId!==stored.recipientId||
      (confirmed.source!==undefined&&confirmed.source!==stored.source)||confirmed.kind!=='observation_requested'||confirmed.status!=='COMPLETED'||
      confirmed.completionEvidenceKind!=='observation'||confirmed.completionEvidenceId!==stored.evidenceId)return unavailable(t('bindings.caregiver.completionNotVerified'));
    return {ok:true,value:{route,message:t('bindings.caregiver.completionConfirmed')}};
  }catch(e){return errorOutcome(t,e);}
}
