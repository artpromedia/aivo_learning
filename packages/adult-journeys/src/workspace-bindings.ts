import type { Action, JourneyContext, Outcome, Route, Translate, Values } from './ui';
import { workspaceScreen,workspaceValidation } from './workspaces';
import type { AssignmentEntry, ConversationEntry, GoalEntry, SessionEntry, SessionNote, WorkspaceData } from './workspaces';
import { readCaregiverRecords,executeCaregiverCommand } from './caregiver-bindings';

export type WorkspaceRequest=(path:string,init:{method:'GET'|'POST'|'PATCH'|'PUT'|'DELETE';body?:unknown;signal?:AbortSignal})=>Promise<unknown>;
type Write = Extract<Action,{kind:'command'}>;
type Receipt = {route?:Route;message?:string};
type Scope = JourneyContext & {learnerId:string;source:'family'|'district'};
type Json = Record<string,unknown>;
const family='/api/bff/family/api/family',learning='/api/bff/learning/api/learning',tutor='/api/bff/tutor/api/tutors',comms='/api/bff/comms/api/comms';
const ok=<T>(value:T):Outcome<T>=>({ok:true,value});
const no=(reason:'denied'|'conflict'|'unavailable'|'invalid',message:string,dependency?:string):Outcome<never>=>({ok:false,reason,message,dependency});
const original=(label:string,reason:string,...replaces:string[]):Partial<WorkspaceData>=>({original:{label,reason,replaces}});
function object(v:unknown):Json {if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('Invalid object');return v as Json;}
function records(v:unknown):Json[]{if(!Array.isArray(v))throw new Error('Invalid list');return v.map(object);}
function str(v:unknown):string {if(typeof v!=='string'||!v.trim())throw new Error('Invalid string');return v;}
function opt(v:unknown):string|undefined{return typeof v==='string'&&v.trim()?v:undefined;}
function num(v:unknown):number{if(typeof v!=='number'||!Number.isFinite(v))throw new Error('Invalid number');return v;}
function exactContext(r:Route,c:JourneyContext):c is Scope {
  return !!c.principalId&&!!c.learnerId&&!!c.source&&(!r.learnerId||r.learnerId===c.learnerId)&&(!r.source||r.source===c.source);
}
const has=(c:JourneyContext,...keys:string[])=>keys.some(k=>c.permissions.includes(k));
const subject=(c:Scope)=>({learnerId:c.learnerId,source:c.source});
const id=(v:string)=>encodeURIComponent(v);
const get=(req:WorkspaceRequest,path:string,signal?:AbortSignal)=>req(path,{method:'GET',signal});
function failure(t:Translate,e:unknown):Outcome<never>{
  const cause=e as {status?:number;statusCode?:number;code?:string};const code=cause?.status??cause?.statusCode;
  if(code===401)return {ok:false,reason:'signedOut',message:t('bindings.signInAgain')};
  if(code===403||code===404)return no('denied',t('bindings.recordUnavailable'));
  if(code===409||code===412)return no('conflict',t('bindings.recordChanged'));
  return no('unavailable',t('bindings.notConfirmed'),'authorized-workspace-records');
}
const familyRecord=(c:Scope,r:Json)=>r.learnerId===c.learnerId&&(!r.source||r.source===c.source);
async function clinical(req:WorkspaceRequest,t:Translate,r:Route,c:Scope,signal?:AbortSignal):Promise<Partial<WorkspaceData>>{
  const out:Partial<WorkspaceData>={};
  if(has(c,'Shared goals')&&(r.screen==='TH1'||!r.subview||r.subview==='goal')){
    const rows=records(await get(req,family+'/therapist/goals/'+id(c.learnerId),signal));
    out.goals=rows.filter(x=>familyRecord(c,x)).map((x):GoalEntry=>({...subject(c),id:str(x.id),title:str(x.title),support:opt(x.targetCriteria),progressLabel:x.progressPct==null?t('bindings.noPercentage'):num(x.progressPct)+'%'}));
    if(r.subview==='goal'&&has(c,'Contribute goal evidence'))Object.assign(out,original(t('bindings.openCareEvidenceForm'),t('bindings.careEvidenceReason'),'therapist.addEvidence'));
  }
  if(!has(c,'Session notes','Session schedule')||r.screen==='TH2'&&r.subview==='goal')return out;
  const rows=records(await get(req,family+'/therapist/sessions',signal));
  const candidates=rows.filter(s=>familyRecord(c,s));
  const relevant=r.recordId?candidates.filter(s=>s.id===r.recordId):candidates;
  if(relevant.some(s=>s.source!==c.source)){
    Object.assign(out,original(t('bindings.openClinicalSchedule'),t('bindings.clinicalScheduleReason'),'therapist.saveNote'));
    return out;
  }
  out.sessions=candidates.filter(s=>s.source===c.source).map((s):SessionEntry=>({...subject(c),id:str(s.id),title:str(s.title),whenLabel:str(s.startsAt),noteDue:s.hasNote===false}));
  if(r.subview!=='session'||!r.recordId||!has(c,'Session notes'))return out;
  const selected=out.sessions.find(s=>s.id===r.recordId);
  if(!selected)return out;
  const query=new URLSearchParams({learnerId:c.learnerId,sessionId:selected.id});
  const notes=records(await get(req,family+'/therapist/session-notes?'+query.toString(),signal));
  const list=notes.filter(n=>familyRecord(c,n)&&n.sessionId===selected.id&&n.authorUserId===c.principalId);
  const note:SessionNote={parentSharingAvailable:false};
  const draft=list.find(n=>n.state==='draft'),filed=list.filter(n=>n.state==='final'||n.state==='amended').sort((a,b)=>num(b.version)-num(a.version))[0];
  if(draft)note.draft={principalId:c.principalId,body:str(draft.body)};
  if(filed?.visibility==='parent_visible')Object.assign(out,original(t('bindings.reviewFiledNote'),t('bindings.filedNoteReason'),'therapist.saveNote'));
  if(filed)note.filed={version:String(num(filed.version)),body:str(filed.body),audience:filed.visibility==='parent_visible'?'parent-visible':'care-team'};
  // A canonical clinical document may belong to another authorized clinician. A private
  // draft is never copied and the current actor cannot amend somebody else's document here.
  if(notes.some(n=>n.sessionId===selected.id&&n.learnerId===c.learnerId&&n.authorUserId!==c.principalId&&n.state!=='draft')){
    Object.assign(out,original(t('bindings.reviewClinicalRecord'),t('bindings.clinicalRecordReason'),'therapist.saveNote'));
  }
  selected.note=note;
  return out;
}
async function grade(req:WorkspaceRequest,t:Translate,r:Route,c:Scope,signal?:AbortSignal):Promise<Partial<WorkspaceData>>{
  if(c.source!=='district')return {};
  if(r.screen==='T1'&&!r.subview&&has(c,'Roster')&&!has(c,'Manage assignments'))return original(t('bindings.openSchoolAssignmentWorkspace'),t('bindings.gradebookReason'));
  if(r.screen==='T2'&&r.subview==='intake')return {intakeAvailable:false,notice:t('bindings.intakeNotice')};
  if(r.subview==='reviews'||r.subview==='review')return original(t('bindings.openReviewQueue'),t('bindings.reviewQueueReason'),'teacher.reviewResponse');
  if(!has(c,'Manage assignments')||r.screen!=='T1'||!r.subview)return {};
  const wire=object(await get(req,family+'/teacher/grade-assignments',signal)),all=records(wire.assignments).filter(a=>a.teacherUserId===c.principalId);
  const entries:AssignmentEntry[]=all.map(a=>({...subject(c),id:str(a.id),title:str(a.title),maximum:num(a.maxPoints),closed:a.status==='closed'}));
  if(r.subview==='create-assignment'){
    const categories=object(await get(req,family+'/teacher/grade-categories',signal));
    return {assignments:entries,assignmentCategories:records(categories.categories).map(x=>({id:str(x.id),label:str(x.name)})),...original(t('bindings.createGradeAssignment'),t('bindings.createAssignmentReason'),'teacher.createAssignment')};
  }
  if(r.subview==='assignment'&&r.recordId){
    const item=entries.find(x=>x.id===r.recordId);if(!item)return {assignments:[]};
    const scores=object(await get(req,family+'/teacher/grade-assignments/'+id(item.id)+'/scores',signal)),assignment=object(scores.assignment);
    if(assignment.id!==item.id||num(assignment.maxPoints)!==item.maximum)return {assignments:[]};
    const row=records(scores.scores).find(x=>x.learnerId===c.learnerId);
    if(!row)return {assignments:[]};
    if(row.pointsEarned!==null&&row.pointsEarned!==undefined)item.points=num(row.pointsEarned);
    item.feedback=opt(row.notes);
    return {assignments:[item]};
  }
  return {assignments:entries};
}
async function evidenceRead(req:WorkspaceRequest,t:Translate,r:Route,c:Scope,signal?:AbortSignal):Promise<Partial<WorkspaceData>>{
  const result:Partial<WorkspaceData>={};
  if((r.screen==='W1'||r.screen==='P1'||r.screen==='P2')&&!r.subview&&has(c,'Progress')){
    const p=object(await get(req,learning+'/progress/'+id(c.learnerId),signal));
    if(p.learnerId!==c.learnerId)throw new Error('Different learner');
    result.progress=records(p.standards).map(s=>({...subject(c),id:str(s.id),title:opt(s.desc)||str(s.code),observation:t('bindings.progressObservation',{code:str(s.code),pct:num(s.pct),lessons:num(s.lessons)})}));
  }
  if(r.screen==='W1'&&has(c,'Lesson work')){
    const response=object(await get(req,learning+'/scratch-pad/learners/'+id(c.learnerId)+'/history?limit=20',signal));
    if(response.learnerId!==c.learnerId)throw new Error('Wrong learner history');
    result.artifacts=records(response.history).flatMap(e=>{
      const s=object(e.session);if(!familyRecord(c,s)||!['submitted','reviewed'].includes(String(s.status)))return [];
      return [{...subject(c),id:str(s.id),title:opt(s.prompt)||str(s.subjectId),submittedLabel:opt(s.submittedAt),feedback:e.latestFeedback?opt(object(e.latestFeedback).feedbackText):undefined,recognition:e.recognitionSummary?opt(object(e.recognitionSummary).confidenceBand):undefined}];
    });
    if(r.subview==='artifact'&&r.recordId&&result.artifacts.some(x=>x.id===r.recordId))Object.assign(result,original(t('bindings.openSubmittedWork'),t('bindings.submittedWorkReason')));
  }
  if(r.screen==='W2'&&has(c,'Homework summary')){
    const wire=object(await get(req,tutor+'/homework/learner/'+id(c.learnerId),signal));
    result.homework=records(wire.assignments).filter(x=>x.learnerId===undefined||x.learnerId===c.learnerId).map(a=>({...subject(c),id:str(a.id),title:opt(a.detectedSubject)||str(a.subject),summary:t('bindings.homeworkSummary',{status:str(a.status),count:num(a.problemCount)}),updatedLabel:opt(a.createdAt)}));
    if(has(c,'Worksheet')&&r.recordId&&result.homework.some(x=>x.id===r.recordId))Object.assign(result,original(t('bindings.openHomeworkRecord'),t('bindings.homeworkRecordReason')));
  }
  return result;
}
async function conversations(req:WorkspaceRequest,t:Translate,r:Route,c:Scope,signal?:AbortSignal):Promise<Partial<WorkspaceData>>{
  if(!has(c,'Messages'))return {};
  const response=object(await get(req,comms+'/threads?learnerId='+id(c.learnerId),signal));
  const threads:ConversationEntry[]=records(response.threads).flatMap(entry=>{
    if(!familyRecord(c,entry)||!Array.isArray(entry.participants))return [];
    const people=records(entry.participants),self=people.find(p=>p.self===true&&p.id===c.principalId);
    if(!self)return [];
    return [{...subject(c),id:str(entry.id),title:str(entry.subject),participantIds:people.map(p=>str(p.id)),participantNames:people.map(p=>opt(p.displayName)||t('bindings.unnamedParticipant')),canReply:false}];
  });
  if(r.subview==='thread'&&r.recordId){
    const thread=threads.find(t=>t.id===r.recordId);if(!thread)return {conversations:[]};
    const data=object(await get(req,comms+'/threads/'+id(thread.id)+'/messages',signal));
    if(data.threadId!==thread.id)return {conversations:[]};
    const access=data.access?object(data.access):null;
    if(!access||access.historyWithheld===true)return {conversations:[]};
    thread.canReply=access.state==='current';
    if(!thread.canReply)thread.blockedReason=t('workspace.messages.readOnly');
    thread.messages=records(data.messages).map(m=>({...subject(c),id:str(m.id),body:str(m.body),author:thread.participantNames[thread.participantIds.indexOf(str(m.senderUserId))]||t('bindings.participant')}));
    return {conversations:[thread]};
  }
  return {conversations:threads};
}
async function notify(req:WorkspaceRequest,c:Scope,signal?:AbortSignal):Promise<Partial<WorkspaceData>>{
  const raw=object(await get(req,comms+'/in-app-notifications',signal));
  return {notifications:records(raw.items).flatMap(n=>{
    if(n.learnerId!==c.learnerId||!n.destination)return [];
    const d=object(n.destination);
    if(d.learnerId!==c.learnerId||!opt(d.resourceId)||d.reason||d.kind!=='thread'||!has(c,'Messages'))return [];
    return [{...subject(c),id:str(n.id),recipientId:c.principalId,kind:'conversation',read:!!n.readAt,target:{screen:'M1',subview:'thread',recordId:str(d.resourceId),...subject(c)}}];
  })};
}
export async function readWorkspaceRecords(request:WorkspaceRequest,t:Translate,route:Route,context:JourneyContext,signal?:AbortSignal):Promise<Outcome<Partial<WorkspaceData>>>{
  if(!exactContext(route,context))return no('denied',t('bindings.chooseAuthorized'));
  try{
    if(route.screen==='C1'&&context.role==='caregiver')return await readCaregiverRecords(request,t,route,context,signal);
    if((route.screen==='TH1'||route.screen==='TH2')&&context.role==='therapist')return ok(await clinical(request,t,route,context,signal));
    if((route.screen==='T1'||route.screen==='T2')&&context.role==='teacher')return ok(await grade(request,t,route,context,signal));
    if(route.screen==='M1')return ok(await conversations(request,t,route,context,signal));
    if(route.screen==='N1')return ok(await notify(request,context,signal));
    if(['W1','W2','P1','P2'].includes(route.screen))return ok(await evidenceRead(request,t,route,context,signal));
    return ok({});
  }catch(e){return failure(t,e);}
}
/** Deterministic request identity for idempotent clinical writes. The service also
 * compares the request payload and rejects a key collision rather than applying it. */
function noteOperation(parts:readonly string[]):string {
  let left=2166136261,right=5381;const data=JSON.stringify(parts);
  for(let i=0;i<data.length;i++){left=Math.imul(left^data.charCodeAt(i),16777619);right=Math.imul(right,33)^data.charCodeAt(i);}
  return 'adult-note-'+(left>>>0).toString(16)+'-'+(right>>>0).toString(16)+'-'+data.length;
}
function sameCommand(a:Write,b:Write):boolean{
  const x=a.params||{},y=b.params||{};
  return a.name===b.name&&Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(k=>x[k]===y[k]);
}
async function clinicalWrite(req:WorkspaceRequest,t:Translate,r:Route,c:Scope,a:Write,v:Values,w:WorkspaceData,signal?:AbortSignal):Promise<Outcome<Receipt>>{
  const session=w.sessions?.find(x=>x.learnerId===c.learnerId&&x.source===c.source&&x.id===r.recordId);
  if(!session||!has(c,'Session notes')||c.role!=='therapist')return no('denied',t('bindings.sessionUnavailable'));
  const draft=session.note?.draft,base=session.note?.filed;
  if(base?.audience==='parent-visible'||v.audience==='family-update'||(v.parentUpdate??'').trim())return no('unavailable',t('bindings.audienceWorkflowNeeded'),'clinical-note-audience');
  const state=a.params?.state,body=(v.body??(draft?.principalId===c.principalId?draft.body:undefined)??base?.body??'').trim();
  if(!body||(state!=='draft'&&state!=='final'))return no('invalid',t('bindings.writeNoteChooseState'));
  const reason=(v.amendmentReason??'').trim(),version=base?.version;
  const clientRequestId=noteOperation([c.principalId,c.learnerId,c.source,session.id,state,version??'',body,reason]);
  const wire=object(await req(family+'/therapist/session-notes',{method:'POST',signal,body:{sessionId:session.id,learnerId:c.learnerId,state,body,visibility:'care_team',clientRequestId,
    ...(state==='final'&&version?{baseVersion:Number(version),structured:{amendmentReason:reason}}:{})}}));
  const note=object(wire.note);
  if(!opt(note.id)||note.learnerId!==c.learnerId||note.sessionId!==session.id||note.authorUserId!==c.principalId||note.visibility!=='care_team'||
    (state==='draft'?note.state!=='draft':note.state!=='final'&&note.state!=='amended'))return no('unavailable',t('bindings.noteNotConfirmed'));
  return ok({route:{...r,revision:undefined},message:state==='draft'?t('bindings.draftSaved'):t('bindings.noteFiled')});
}
export async function executeWorkspaceCommand(request:WorkspaceRequest,t:Translate,route:Route,context:JourneyContext,action:Write,values:Values,signal?:AbortSignal):Promise<Outcome<Receipt>>{
  if(!exactContext(route,context)||action.params?.source!==context.source||action.params?.learnerId!==context.learnerId)return no('denied',t('bindings.contextChanged'));
  if(action.name.startsWith('caregiver.')&&context.role==='caregiver'&&route.screen==='C1')return executeCaregiverCommand(request,t,route,context,action,values,signal);
  const loaded=await readWorkspaceRecords(request,t,route,context,signal);if(!loaded.ok)return loaded;
  const data:WorkspaceData={...loaded.value,...subject(context),principalId:context.principalId,role:context.role};
  const input={route,values,snapshot:{context,work:data},t},presented=workspaceScreen(input);
  const legal=presented.panels.flatMap(p=>p.items.flatMap(i=>i.kind==='controls'?i.controls:i.kind==='row'&&i.control?[i.control]:[])).find(c=>c.action.kind==='command'&&sameCommand(c.action,action));
  if(!legal)return no('denied',t('bindings.actionNoLongerAvailable'));
  const invalid=workspaceValidation(input,action);if(legal.disabled||invalid)return no('invalid',invalid||t('bindings.reviewRequiredInfo'));
  try{
    if(action.name==='therapist.saveNote')return await clinicalWrite(request,t,route,context,action,values,data,signal);
    if(action.name==='teacher.saveScore'){
      const task=data.assignments?.find(a=>a.id===action.params?.assignmentId);
      if(!task||task.closed||context.role!=='teacher'||context.source!=='district')return no('denied',t('bindings.assignmentUnavailable'));
      const points=Number(values.points??task.points);const notes=(values.feedback??task.feedback??'').trim();
      const res=object(await request(family+'/teacher/grade-assignments/'+id(task.id)+'/scores',{method:'PUT',signal,body:{scores:[{learnerId:context.learnerId,pointsEarned:points,notes}]}}));
      return res.saved===1?ok({route,message:t('bindings.scoreSaved')}):no('unavailable',t('bindings.scoreNotConfirmed'));
    }
    if(action.name==='messages.send'){
      const thread=data.conversations?.find(t=>t.id===action.params?.threadId&&t.participantIds.includes(context.principalId)&&t.canReply);
      if(!thread)return no('denied',t('bindings.conversationNotAccepting'));
      const res=object(await request(comms+'/threads/'+id(thread.id)+'/messages',{method:'POST',signal,body:{body:values.body.trim(),forLearnerId:context.learnerId}})),message=object(res.message);
      if(!opt(message.id)||message.senderUserId!==context.principalId||message.body!==values.body.trim())return no('unavailable',t('bindings.replyNotConfirmed'));
      return ok({route,message:t('bindings.replySent')});
    }
    return no('unavailable',t('bindings.openAuthorizedWorkflow'),'original-workspace-operation');
  }catch(e){return failure(t,e);}
}
