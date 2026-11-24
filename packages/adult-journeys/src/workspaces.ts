import { command, navigate, unavailableView } from './ui';
import type { Action, AdultRole, Control, Item, JourneyContext, Panel, PresenterInput, Route, ScreenId, ScreenModel, Source, Translate, Values } from './ui';

export interface WorkspaceSubject { learnerId: string; source: Source }
export interface WorkspaceRecord extends WorkspaceSubject { id: string; title: string }
export interface RosterEntry extends WorkspaceSubject {
  learnerName: string; sourceName: string; classId?: string; className?: string;
}
export interface ProgressEntry extends WorkspaceRecord { observation: string; dateLabel?: string; nextStep?: string }
export interface WorkEntry extends WorkspaceRecord { submittedLabel?: string; response?: string; feedback?: string; recognition?: string }
export interface HomeworkEntry extends WorkspaceRecord { summary: string; updatedLabel?: string; worksheet?: string }
export interface GoalEntry extends WorkspaceRecord {
  support?: string; progressLabel?: string;
  observations?: readonly {id:string; setting:string; text:string}[];
}
export interface SessionNote {
  filed?: { version:string; body:string; audience:'care-team'|'parent-visible' };
  history?: readonly {version:string; body:string; reason?:string}[];
  draft?: { principalId:string; body:string; reason?:string; parentUpdate?:string };
  parentSharingAvailable?: boolean;
}
export interface SessionEntry extends WorkspaceRecord { whenLabel:string; goalIds?:readonly string[]; noteDue?:boolean; note?:SessionNote }
export interface CareRequest extends WorkspaceRecord {
  recipientId:string; requestedBy:string; prompt:string; dueLabel?:string; state:'pending'|'evidence-saved'|'complete';
  evidenceId?:string; receipt?:string; draft?:string; observation?:string;
}
export interface AssignmentEntry extends WorkspaceRecord {
  className?:string; maximum:number; points?:number; feedback?:string; closed?:boolean;
}
export interface ReviewEntry extends WorkspaceRecord {
  response:string; criterion:string; revision?:string; decisionLabel?:string; rationale?:string;
}
export interface ConversationEntry extends WorkspaceRecord {
  participantIds:readonly string[]; participantNames:readonly string[]; canReply:boolean;
  messages?:readonly {id:string; author:string; body:string}[]; blockedReason?:string;
}
export interface NotificationEntry extends WorkspaceSubject {
  id:string; recipientId:string; kind:'conversation'|'work'|'care'|'observation'; target:Route; read?:boolean;
}
/** The frontend renders this projection only if its actor, role, learner and source
 * match the freshly authorized context. Empty arrays mean a successful empty read.
 * Omitted arrays are unavailable; adapters must not turn failed reads into []. */
export interface WorkspaceData extends WorkspaceSubject {
  principalId:string; role:AdultRole; notice?:string;
  /** Registered, same-role platform destination. No URL is accepted from a read model. */
  original?:{label:string;reason:string;replaces?:readonly string[]};
  roster?:readonly RosterEntry[]; intakeAvailable?:boolean;
  schoolSupport?:{membershipId:string;roleLabel:string;schoolLabel:string;revision:string;instruction?:string;notes?:readonly {id:string;body:string;createdAt:string}[]};
  progress?:readonly ProgressEntry[]; artifacts?:readonly WorkEntry[]; homework?:readonly HomeworkEntry[];
  goals?:readonly GoalEntry[]; sessions?:readonly SessionEntry[];
  familyUpdates?:readonly (WorkspaceRecord & {body:string; publishedLabel?:string})[];
  requests?:readonly CareRequest[]; routinePlan?:readonly (WorkspaceRecord & {instruction:string})[];
  routineObservations?:readonly (WorkspaceRecord & {principalId:string; text:string; whenLabel?:string})[];
  assignments?:readonly AssignmentEntry[]; reviews?:readonly ReviewEntry[];
  assignmentCategories?:readonly {id:string;label:string}[];
  /** Only supply classrooms the grading backend can explicitly target. */
  assignmentClasses?:readonly {id:string;label:string}[];
  conversations?:readonly ConversationEntry[]; notifications?:readonly NotificationEntry[];
}
const titled=new Set<ScreenId>(['P1','P2','T1','T2','TH1','TH2','C1','W1','W2','M1','N1']);
const screenTitle=(t:Translate,s:ScreenId)=>titled.has(s)?t('workspace.titles.'+s):t('workspace.titles.fallback');
type BoundInput = PresenterInput & { context:JourneyContext; work:WorkspaceData };
const text=(value:string):Item=>({kind:'text',text:value});
const row=(label:string,value:string,control?:Control):Item=>({kind:'row',label,value,control});
const control=(label:string,action:Action,tone:Control['tone']='secondary',disabled=false):Control=>({label,action,tone,disabled});
const controls=(...buttons:Control[]):Item=>({kind:'controls',controls:buttons});
const panel=(title:string,...items:Item[]):Panel=>({title,items});
const has=(i:BoundInput,...permissions:string[])=>permissions.some(p=>i.context.permissions.includes(p));
const parent=(role:AdultRole)=>role==='parent'||role==='second';
function goto(i:BoundInput,screen:ScreenId,subview?:string,recordId?:string,revision?:string):Action{
  return navigate(screen,{learnerId:i.work.learnerId,source:i.work.source,subview,recordId,revision});
}
function input(values:Values,key:string,label:string,inputType:'text'|'multiline'|'number'='text',initial='',required=true):Item{
  return {kind:'input',key,label,inputType,required,value:values[key]??initial};
}
function select(t:Translate,values:Values,key:string,label:string,options:readonly {value:string;label:string}[],initial=''):Item{
  return {kind:'select',key,label,required:true,value:values[key]??initial,options:[{value:'',label:t('common.chooseAnOption')},...options]};
}
function matching<T extends WorkspaceSubject>(i:BoundInput,items:readonly T[]|undefined):readonly T[]|undefined {
  return items?.filter(item=>item.source===i.work.source&&item.learnerId===i.work.learnerId);
}
function entries<T>(t:Translate,items:readonly T[]|undefined,empty:string,render:(record:T)=>Item):Item[]{
  if(items===undefined)return [text(t('workspace.loadFailed')),controls(control(t('common.retry'),{kind:'retry'}))];
  return items.length?items.map(render):[text(empty)];
}
function model(i:BoundInput,panels:readonly Panel[],title=screenTitle(i.t,i.route.screen)):ScreenModel{
  return {id:i.route.screen,title,description:[i.context.learnerName,i.context.sourceName].filter(Boolean).join(' · '),panels,notice:i.work.notice};
}
function missing(i:BoundInput):ScreenModel {
  const t=i.t;
  return {id:i.route.screen,title:t('workspace.recordUnavailable.title'),panels:[panel(t('common.unavailable'),text(t('workspace.recordUnavailable.body')),controls(control(t('common.back'),{kind:'back'})))]};
}
function symptom(i:BoundInput):ScreenModel{return unavailableView(i.t,i.route.screen,screenTitle(i.t,i.route.screen),i.t('workspace.requestedUnavailable'));}
function scopedCommand(i:BoundInput,name:string,params:Record<string,string>={}):Action{
  return command(name,{learnerId:i.work.learnerId,source:i.work.source,...params});
}
function home(i:BoundInput):ScreenModel{
  if(!parent(i.context.role))return missing(i);
  const t=i.t;
  const panels:Panel[]=[], links:Control[]=[];
  if(has(i,'Progress','Lesson work'))links.push(control(t('workspace.home.seeProgressAndWork'),goto(i,'W1'),'primary'));
  if(has(i,'Homework summary'))links.push(control(t('workspace.home.openHomework'),goto(i,'W2')));
  if(has(i,'Messages'))links.push(control(t('workspace.home.openMessages'),goto(i,'M1')));
  const focus=matching(i,i.work.progress)?.[0];
  const facts:Item[]=[];
  if(has(i,'Progress')&&focus)facts.push(row(t('workspace.home.learningFocus'),focus.title),text(focus.observation));
  if(has(i,'Shared goals'))for(const u of matching(i,i.work.familyUpdates)||[])facts.push(row(u.title,u.body));
  if(!facts.length)facts.push(text(t('workspace.home.openActivities')));
  if(links.length)facts.push(controls(...links));
  panels.push(panel(t('workspace.home.today'),...facts));
  if(i.context.verifiedParent){
    panels.push(panel(t('workspace.home.learnerTeamPanel'),text(t('workspace.home.eitherParentManages')),controls(control(t('workspace.home.openLearnerTeam'),goto(i,'TM1'),'primary'),control(t('workspace.home.inviteSomeone'),goto(i,'INV1')))));
  }else panels.push(panel(t('workspace.home.yourAccessPanel'),text(t('workspace.home.invitationCovers')),controls(control(t('common.reviewMyAccess'),goto(i,'S1')))));
  return model(i,panels);
}
function teacher(i:BoundInput):ScreenModel{
  if(i.context.role!=='teacher')return missing(i);
  const t=i.t;
  const {route:r,work:w,values:v}=i,district=w.source==='district';
  const roster=has(i,'Roster')&&district,grading=has(i,'Manage assignments')&&district,judging=has(i,'Review learner responses')&&district;
  if(r.screen==='T2'){
    if(!roster)return missing(i);
    if(r.subview==='intake'){
      if(w.intakeAvailable===false)return model(i,[panel(t('workspace.teacher.intakeUnavailablePanel'),text(t('workspace.teacher.intakeUnavailableBody')),controls(control(t('workspace.teacher.backToRoster'),goto(i,'T2'))))]);
      return model(i,[panel(t('workspace.teacher.intakePanel'),text(t('workspace.teacher.intakeBody')),
        input(v,'learnerName',t('workspace.teacher.learnerName')),input(v,'schoolReference',t('workspace.teacher.schoolReference')),
        controls(control(t('workspace.teacher.submitIntake'),scopedCommand(i,'teacher.requestIntake'),'primary')))],t('workspace.teacher.intakeTitle'));
    }
    if(r.subview&&r.subview!=='class')return missing(i);
    const items=w.roster?.filter(x=>!r.recordId||x.classId===r.recordId);
    const groups=[...new Map((w.roster||[]).filter(x=>x.classId&&x.className).map(x=>[x.classId!,x.className!])).entries()];
    return model(i,[panel(t('workspace.teacher.classesPanel'),controls(control(t('workspace.teacher.allRelationships'),goto(i,'T2')),...groups.map(([id,label])=>control(label,goto(i,'T2','class',id))))),
      panel(t('workspace.teacher.relationshipsPanel'),...entries(t,items,t('workspace.teacher.noLearnersMatch'),x=>row(x.learnerName,[x.sourceName,x.className].filter(Boolean).join(' · '),control(t('workspace.teacher.openLearner'),navigate(has(i,'Progress','Lesson work')?'W1':'T1',{learnerId:x.learnerId,source:x.source}))))),
      panel(t('workspace.teacher.schoolRecordsPanel'),controls(control(t('workspace.teacher.setUpIntake'),goto(i,'T2','intake'))))]);
  }
  if(r.subview==='assignments'||r.subview==='create-assignment'||r.subview==='assignment'){
    if(!grading)return missing(i);
    if(r.subview==='create-assignment')return model(i,[panel(t('workspace.teacher.assignmentDetailsPanel'),input(v,'title',t('workspace.teacher.assignmentTitle')),input(v,'maxPoints',t('workspace.teacher.maximumPoints'),'number'),
      ...(w.assignmentClasses?.length?[select(t,v,'classId',t('workspace.teacher.class'),w.assignmentClasses.map(c=>({value:c.id,label:c.label})))]:[]),
      {kind:'select',key:'categoryId',label:t('workspace.teacher.gradeCategory'),value:v.categoryId??'',options:[{value:'',label:t('workspace.teacher.noCategory')},...(w.assignmentCategories||[]).map(c=>({value:c.id,label:c.label}))]},
      controls(control(t('workspace.teacher.createAssignment'),scopedCommand(i,'teacher.createAssignment'),'primary'),control(t('workspace.teacher.backToAssignments'),goto(i,'T1','assignments'))))],t('workspace.teacher.createAssignmentTitle'));
    const list=matching(i,w.assignments);
    if(r.subview==='assignment'){
      if(!list)return symptom(i);const a=list.find(x=>x.id===r.recordId);if(!a)return missing(i);
      const items:Item[]=[row(t('workspace.teacher.maximumPoints'),String(a.maximum)),row(t('workspace.teacher.recordedScore'),a.points===undefined?t('workspace.teacher.notScored'):String(a.points))];
      if(a.feedback)items.push(row(t('workspace.teacher.feedback'),a.feedback));
      if(a.closed)items.push(text(t('workspace.teacher.assignmentClosed')));
      else items.push(input(v,'points',t('workspace.teacher.pointsEarned'),'number',a.points===undefined?'':String(a.points)),input(v,'feedback',t('workspace.teacher.feedback'),'multiline',a.feedback,false),
        controls(control(t('workspace.teacher.saveScore'),scopedCommand(i,'teacher.saveScore',{assignmentId:a.id}),'primary')));
      return model(i,[panel(a.title,...items,controls(control(t('workspace.teacher.backToAssignments'),goto(i,'T1','assignments'))))],t('workspace.teacher.scoreTitle'));
    }
    return model(i,[panel(t('workspace.teacher.assignmentsPanel'),...entries(t,list,t('workspace.teacher.noAssignments'),x=>row(x.title,x.points===undefined?t('workspace.teacher.awaitingScore'):t('workspace.teacher.pointsOfMax',{points:x.points,max:x.maximum}),control(t('workspace.teacher.openAssignment'),goto(i,'T1','assignment',x.id)))),controls(control(t('workspace.teacher.createAssignment'),goto(i,'T1','create-assignment'),'primary')))],t('workspace.teacher.assignmentsTitle'));
  }
  if(r.subview==='reviews'||r.subview==='review'){
    if(!judging)return missing(i);
    const list=matching(i,w.reviews);
    if(r.subview==='review'){
      if(!list)return symptom(i);const a=list.find(x=>x.id===r.recordId);if(!a||r.revision&&a.revision!==r.revision)return missing(i);
      const items:Item[]=[row(t('workspace.teacher.learnerResponse'),a.response),row(t('workspace.teacher.criterion'),a.criterion)];
      if(a.decisionLabel)items.push(row(t('workspace.teacher.recordedDecision'),a.decisionLabel),...(a.rationale?[row(t('workspace.teacher.reason'),a.rationale)]:[]));
      else items.push(select(t,v,'decision',t('workspace.teacher.decision'),[{value:'met',label:t('workspace.teacher.criterionMet')},{value:'revise',label:t('workspace.teacher.requestRevision')}]),input(v,'rationale',t('workspace.teacher.decisionRationale'),'multiline'),controls(control(t('workspace.teacher.recordReview'),scopedCommand(i,'teacher.reviewResponse',{reviewId:a.id,...(a.revision?{revision:a.revision}:{})}),'primary')));
      return model(i,[panel(a.title,...items)],t('workspace.teacher.reviewTitle'));
    }
    return model(i,[panel(t('workspace.teacher.submittedResponses'),...entries(t,list,t('workspace.teacher.noResponses'),a=>row(a.title,a.decisionLabel||t('workspace.teacher.needsReview'),control(t('workspace.teacher.openResponse'),goto(i,'T1','review',a.id,a.revision)))))],t('workspace.teacher.responseReviewTitle'));
  }
  if(r.subview)return missing(i);
  const links:Control[]=[];
  if(has(i,'Lesson work','Progress'))links.push(control(t('workspace.teacher.reviewEvidence'),goto(i,'W1'),'primary'));
  if(roster)links.push(control(t('workspace.teacher.myRoster'),goto(i,'T2')),control(t('workspace.teacher.requestGuardianConnection'),goto(i,'INV1','guardian-request')),control(t('workspace.teacher.myConnectionRequests'),goto(i,'TM1')));
  if(grading)links.push(control(t('workspace.teacher.assignmentsTitle'),goto(i,'T1','assignments')));
  if(judging)links.push(control(t('workspace.teacher.reviewSubmitted'),goto(i,'T1','reviews')));
  return model(i,[panel(district?t('workspace.teacher.classroomWork'):t('workspace.teacher.familyGrantedAccess'),...(links.length?[controls(...links)]:[text(t('workspace.teacher.noClassroomActions'))]))]);
}
function therapist(i:BoundInput):ScreenModel{
  if(i.context.role!=='therapist')return missing(i);
  const t=i.t;
  const {work:w,route:r,values:v}=i,notes=has(i,'Session notes'),scheduleAccess=notes||has(i,'Session schedule'),goals=has(i,'Shared goals'),write=has(i,'Contribute goal evidence');
  const visits=matching(i,w.sessions),objectives=matching(i,w.goals);
  const schedule=()=>panel(t('workspace.therapist.schedulePanel'),...entries(t,visits,t('workspace.therapist.noSessions'),s=>row(s.title,s.noteDue?t('workspace.therapist.whenNoteDue',{when:s.whenLabel}):s.whenLabel,control(t('workspace.therapist.openSession'),goto(i,'TH2','session',s.id)))));
  if(r.screen==='TH1'){
    const panels:Panel[]=[];
    if(has(i,'Caseload')||scheduleAccess||goals)panels.push(panel(t('workspace.therapist.caseloadPanel'),...entries(t,w.roster,t('workspace.therapist.noCaseload'),e=>row(e.learnerName,e.sourceName,control(t('workspace.teacher.openLearner'),navigate('TH2',{learnerId:e.learnerId,source:e.source})))),controls(control(t('workspace.therapist.changeWorkspace'),goto(i,'AC1')))));
    if(scheduleAccess)panels.push(schedule());
    if(goals)panels.push(panel(t('workspace.therapist.sharedGoalsPanel'),controls(control(t('workspace.therapist.openGoalsAndNotes'),goto(i,'TH2'),'primary'))));
    if(has(i,'Messages'))panels.push(panel(t('workspace.contactPanel'),controls(control(t('workspace.home.openMessages'),goto(i,'M1')))));
    return panels.length?model(i,panels):missing(i);
  }
  if(r.subview==='session'){
    if(!scheduleAccess)return missing(i);if(!visits)return symptom(i);
    const s=visits.find(x=>x.id===r.recordId);if(!s)return missing(i);
    if(!notes)return model(i,[panel(s.title,row(t('workspace.therapist.session'),s.whenLabel),controls(control(t('workspace.therapist.backToSchedule'),goto(i,'TH2'))))]);
    const base=s.note?.filed, draft=s.note?.draft?.principalId===i.context.principalId?s.note.draft:undefined;
    if(r.revision&&r.revision!==base?.version)return missing(i);
    const items:Item[]=[row(t('workspace.therapist.session'),s.whenLabel),row(t('workspace.therapist.status'),base?t('workspace.therapist.filedVersion',{version:base.version}):draft?t('workspace.therapist.draftInProgress'):t('workspace.therapist.awaitingNote'))];
    if(base)items.push(row(base.audience==='parent-visible'?t('workspace.therapist.filedParentVisible'):t('workspace.therapist.filedCareTeam'),base.body));
    items.push(row(t('workspace.therapist.newClinicalContent'),t('workspace.therapist.authorizedCareTeam')),input(v,'body',base?t('workspace.therapist.amendedNote'):t('workspace.therapist.sessionNote'),'multiline',draft?.body??base?.body));
    if(base)items.push(input(v,'amendmentReason',t('workspace.therapist.amendmentReason'),'text',draft?.reason));
    if(s.note?.parentSharingAvailable===true){
      items.push(select(t,v,'audience',t('workspace.therapist.additionalFamilyUpdate'),[{value:'care-team',label:t('workspace.therapist.careTeamOnly')},{value:'family-update',label:t('workspace.therapist.prepareParentVisible')}],'care-team'));
      if(v.audience==='family-update')items.push(input(v,'parentUpdate',t('workspace.therapist.separateFamilyUpdate'),'multiline',draft?.parentUpdate));
    }
    const stamp={sessionId:s.id,clinicalAudience:'care-team',...(base?{baseVersion:base.version}:{})};
    items.push(controls(control(t('workspace.therapist.saveDraft'),scopedCommand(i,'therapist.saveNote',{...stamp,state:'draft'})),control(base?t('workspace.therapist.fileAmendment'):t('workspace.therapist.fileNote'),scopedCommand(i,'therapist.saveNote',{...stamp,state:'final'}),'primary')));
    const panels=[panel(s.title,...items)];
    if(s.note?.history?.length)panels.push(panel(t('workspace.therapist.versionHistory'),...s.note.history.map(h=>row(t('workspace.therapist.version',{version:h.version}),h.body+(h.reason?' · '+h.reason:'')))));
    panels.push(panel(t('workspace.therapist.sessionsPanel'),controls(control(t('workspace.therapist.backToSchedule'),goto(i,'TH2')))));return model(i,panels);
  }
  if(r.subview==='goal'){
    if(!goals)return missing(i);if(!objectives)return symptom(i);const g=objectives.find(x=>x.id===r.recordId);if(!g)return missing(i);
    const items:Item[]=[row(t('workspace.therapist.progress'),g.progressLabel||t('workspace.therapist.noMeasurement'))];
    if(g.support)items.push(row(t('workspace.therapist.support'),g.support));
    if(g.observations)items.push(...entries(t,g.observations,t('workspace.therapist.noObservations'),e=>row(e.setting,e.text)));
    if(write)items.push(input(v,'setting',t('workspace.therapist.observationSetting')),input(v,'observation',t('workspace.therapist.observationPrompt'),'multiline'),controls(control(t('workspace.therapist.addGoalObservation'),scopedCommand(i,'therapist.addEvidence',{goalId:g.id}),'primary')));
    return model(i,[panel(g.title,...items),panel(t('workspace.therapist.careRecordsPanel'),controls(control(t('workspace.therapist.backToGoalsAndNotes'),goto(i,'TH2'))))]);
  }
  if(r.subview||!scheduleAccess&&!goals)return missing(i);
  const panels:Panel[]=[];
  if(goals)panels.push(panel(t('workspace.therapist.sharedGoalsPanel'),...entries(t,objectives,t('workspace.therapist.noGoalsShared'),g=>row(g.title,g.progressLabel||t('workspace.therapist.noMeasurement'),control(t('workspace.therapist.openGoal'),goto(i,'TH2','goal',g.id))))));
  if(scheduleAccess)panels.push(schedule());
  return model(i,panels);
}
function caregiver(i:BoundInput):ScreenModel{
  if(i.context.role!=='caregiver')return missing(i);
  const t=i.t;
  const {route:r,work:w,values:v}=i;
  const observe=has(i,'Daily observation');
  const received=matching(i,w.requests)?.filter(x=>x.recipientId===i.context.principalId);
  if(r.subview==='request'){
    if(!observe)return missing(i);if(!received)return symptom(i);
    const req=received.find(x=>x.id===r.recordId);if(!req)return missing(i);
    const items:Item[]=[row(t('workspace.caregiver.requestedBy'),req.requestedBy),text(req.prompt)];
    if(req.dueLabel)items.push(row(t('workspace.caregiver.due'),req.dueLabel));
    if(req.state==='complete'){
      items.push(row(t('workspace.caregiver.requestStatus'),t('workspace.caregiver.completed')));if(req.receipt)items.push(row(t('workspace.caregiver.completionReceipt'),req.receipt));
      if(req.observation)items.push(row(t('workspace.caregiver.yourObservation'),req.observation));
    }else if(req.state==='evidence-saved'){
      if(!req.evidenceId)return symptom(i);
      items.push(row(t('workspace.caregiver.evidenceSaved'),req.evidenceId),text(t('workspace.caregiver.observationSavedNote')),controls(control(t('workspace.caregiver.retryCompletion'),scopedCommand(i,'caregiver.completeRequest',{requestId:req.id,evidenceId:req.evidenceId}),'primary')));
    }else{
      items.push(input(v,'observation',t('workspace.caregiver.whatDidYouObserve'),'multiline',req.draft),controls(control(t('workspace.caregiver.sendResponse'),scopedCommand(i,'caregiver.respond',{requestId:req.id}),'primary')));
    }
    items.push(controls(control(t('workspace.caregiver.backToTasks'),goto(i,'C1'))));return model(i,[panel(req.title,...items)]);
  }
  const homework=has(i,'Shared assignments','Homework summary','caregiver.assignments.view'),schedule=has(i,'Session schedule','caregiver.schedule.view'),goals=has(i,'Shared goals','caregiver.goals.view');
  if(r.subview){
    let entry:WorkspaceRecord|undefined,description:string|undefined;
    if(r.subview==='assignment'&&homework){const x=matching(i,w.homework)?.find(x=>x.id===r.recordId);entry=x;description=x?.summary;}
    if(r.subview==='schedule'&&schedule){const x=matching(i,w.sessions)?.find(x=>x.id===r.recordId);entry=x;description=x?.whenLabel;}
    if(r.subview==='goal'&&goals){const x=matching(i,w.goals)?.find(x=>x.id===r.recordId);entry=x;description=x?.support||x?.progressLabel;}
    return entry?model(i,[panel(entry.title,...(description?[text(description)]:[]),controls(control(t('workspace.caregiver.backToTasks'),goto(i,'C1'))))]):missing(i);
  }
  const panels:Panel[]=[];
  if(observe)panels.push(panel(t('workspace.caregiver.requestedObservations'),...entries(t,received,t('workspace.caregiver.noObservationRequests'),req=>row(req.title,req.state==='complete'?t('workspace.caregiver.completed'):req.state==='evidence-saved'?t('workspace.caregiver.savedNeedsCompletion'):req.dueLabel||t('workspace.caregiver.awaitingResponse'),control(t('workspace.caregiver.openRequest'),goto(i,'C1','request',req.id))))));
  if(has(i,'Daily plan'))panels.push(panel(t('workspace.caregiver.dailyPlanPanel'),...entries(t,matching(i,w.routinePlan),t('workspace.caregiver.noSharedPlan'),p=>row(p.title,p.instruction))));
  if(observe)panels.push(panel(t('workspace.caregiver.routineObservations'),input(v,'observation',t('workspace.caregiver.whatDidYouObserve'),'multiline'),controls(control(t('workspace.caregiver.saveObservation'),scopedCommand(i,'caregiver.observe'),'primary')),...entries(t,matching(i,w.routineObservations)?.filter(o=>o.principalId===i.context.principalId),t('workspace.caregiver.noRoutineObservations'),o=>row(o.whenLabel||o.title,o.text))));
  if(homework)panels.push(panel(t('workspace.caregiver.sharedAssignments'),...entries(t,matching(i,w.homework),t('workspace.caregiver.noAssignmentsShared'),x=>row(x.title,x.updatedLabel||'',control(t('workspace.caregiver.openAssignment'),goto(i,'C1','assignment',x.id))))));
  if(schedule)panels.push(panel(t('workspace.caregiver.sharedSchedule'),...entries(t,matching(i,w.sessions),t('workspace.caregiver.noSessionsShared'),x=>row(x.title,x.whenLabel,control(t('workspace.caregiver.openScheduledSession'),goto(i,'C1','schedule',x.id))))));
  if(goals)panels.push(panel(t('workspace.caregiver.sharedGoals'),...entries(t,matching(i,w.goals),t('workspace.caregiver.noGoalsShared'),x=>row(x.title,x.progressLabel||'',control(t('workspace.caregiver.openSharedGoal'),goto(i,'C1','goal',x.id))))));
  if(has(i,'Messages'))panels.push(panel(t('workspace.contactPanel'),controls(control(t('workspace.home.openMessages'),goto(i,'M1')))));
  return panels.length?model(i,panels):missing(i);
}
function evidence(i:BoundInput):ScreenModel{
  const t=i.t;
  const {route:r,work:w}=i;
  if(r.screen==='W2'){
    if(!has(i,'Homework summary'))return missing(i);
    const list=matching(i,w.homework);
    if(r.subview||r.recordId){
      if(!list)return symptom(i);const record=list.find(x=>x.id===r.recordId);if(!record||!['assignment','worksheet'].includes(r.subview||''))return missing(i);
      const items:Item[]=[row(t('workspace.evidence.sharedSummary'),record.summary)];
      if(r.subview==='worksheet'){
        if(!has(i,'Worksheet')||record.worksheet===undefined)return missing(i);items.push(row(t('workspace.evidence.worksheetPrompt'),record.worksheet));
      }else if(has(i,'Worksheet')&&record.worksheet!==undefined)items.push(controls(control(t('workspace.evidence.openWorksheet'),goto(i,'W2','worksheet',record.id),'primary')));
      items.push(controls(control(t('workspace.evidence.backToHomework'),goto(i,'W2'))));return model(i,[panel(record.title,...items)]);
    }
    return model(i,[panel(t('workspace.evidence.homeworkSummary'),...entries(t,list,t('workspace.evidence.noHomework'),x=>row(x.title,x.summary,control(t('workspace.evidence.viewHomework'),goto(i,'W2','assignment',x.id)))))]);
  }
  const prog=has(i,'Progress'),work=has(i,'Lesson work');
  if(!prog&&!work)return missing(i);
  const samples=matching(i,w.artifacts);
  if(r.subview||r.recordId){
    if(r.subview!=='artifact'||!work)return missing(i);if(!samples)return symptom(i);
    const a=samples.find(x=>x.id===r.recordId);if(!a)return missing(i);
    const items:Item[]=[row(t('workspace.evidence.response'),a.response??t('workspace.evidence.noResponse'))];
    if(a.feedback)items.push(row(t('workspace.teacher.feedback'),a.feedback));
    if(a.recognition)items.push(row(t('workspace.evidence.recognitionInfo'),a.recognition));
    return model(i,[panel(a.title,...items,controls(control(t('workspace.evidence.backToWork'),goto(i,'W1'))))]);
  }
  const panels:Panel[]=[];
  if(prog)panels.push(panel(t('workspace.evidence.progressEvidence'),...entries(t,matching(i,w.progress),t('workspace.evidence.noProgress'),p=>row([p.title,p.dateLabel].filter(Boolean).join(' · '),p.nextStep?t('workspace.evidence.observationNext',{observation:p.observation,next:p.nextStep}):p.observation))));
  if(work)panels.push(panel(t('workspace.evidence.submittedWork'),...entries(t,samples,t('workspace.evidence.noWorkSubmitted'),x=>row(x.title,x.submittedLabel||'',control(t('workspace.evidence.openSample'),goto(i,'W1','artifact',x.id))))));
  return model(i,panels);
}
function messages(i:BoundInput):ScreenModel{
  if(!has(i,'Messages'))return missing(i);
  const t=i.t;
  const threads=matching(i,i.work.conversations)?.filter(x=>x.participantIds.includes(i.context.principalId));
  if(i.route.subview||i.route.recordId){
    if(i.route.subview!=='thread')return missing(i);if(!threads)return symptom(i);
    const thread=threads.find(x=>x.id===i.route.recordId);if(!thread)return missing(i);
    const items:Item[]=[row(t('workspace.messages.participants'),thread.participantNames.join(', ')),...entries(t,thread.messages,t('workspace.messages.noReplies'),m=>row(m.author,m.body))];
    if(thread.canReply)items.push(input(i.values,'body',t('workspace.messages.reply'),'multiline'),controls(control(t('workspace.messages.sendReply'),scopedCommand(i,'messages.send',{threadId:thread.id}),'primary')));
    else items.push(text(thread.blockedReason||t('workspace.messages.readOnly')));
    items.push(controls(control(t('workspace.messages.backToConversations'),goto(i,'M1'))));return model(i,[panel(thread.title,...items)]);
  }
  return model(i,[panel(t('workspace.messages.yourConversations'),...entries(t,threads,t('workspace.messages.noConversations'),x=>row(x.title,x.participantNames.join(', '),control(t('workspace.messages.openConversation'),goto(i,'M1','thread',x.id)))))]);
}
function notifications(i:BoundInput):ScreenModel{
  const t=i.t;
  const targetKinds:Record<NotificationEntry['kind'],{screen:ScreenId;subview:string;label:string;enabled:boolean}>={
    conversation:{screen:'M1',subview:'thread',label:t('workspace.notifications.conversationUpdate'),enabled:has(i,'Messages')},
    work:{screen:'W1',subview:'artifact',label:t('workspace.notifications.learningRecordUpdated'),enabled:has(i,'Lesson work')},
    care:{screen:'TH2',subview:'session',label:t('workspace.notifications.careTaskAvailable'),enabled:i.context.role==='therapist'&&has(i,'Session notes')},
    observation:{screen:'C1',subview:'request',label:t('workspace.notifications.observationRequested'),enabled:i.context.role==='caregiver'&&has(i,'Daily observation')},
  };
  const list=matching(i,i.work.notifications)?.filter(n=>{
    const target=targetKinds[n.kind];
    return n.recipientId===i.context.principalId&&target?.enabled&&n.target.screen===target.screen&&n.target.subview===target.subview&&Boolean(n.target.recordId)&&n.target.learnerId===i.work.learnerId&&n.target.source===i.work.source;
  });
  return model(i,[panel(t('workspace.notifications.recentUpdates'),...entries(t,list,t('workspace.notifications.noUpdates'),n=>row(n.read?t('workspace.notifications.read'):t('workspace.notifications.new'),targetKinds[n.kind].label,control(t('workspace.notifications.openUpdate'),navigate(n.target.screen,n.target))))),panel(t('workspace.notifications.preferencesPanel'),controls(control(t('workspace.notifications.notificationPreferences'),goto(i,'S1'))))]);
}
function composeWorkspace(input:PresenterInput):ScreenModel{
  const t=input.t;
  const {context,work}=input.snapshot,r=input.route;
  if(!context||!context.principalId||!context.learnerId||!context.source)return unavailableView(t,r.screen,screenTitle(t,r.screen),t('workspace.chooseAuthorized'));
  if(!work||context.principalId!==work.principalId||context.role!==work.role||context.source!==work.source||context.learnerId!==work.learnerId||
    (r.learnerId!==undefined&&r.learnerId!==context.learnerId)||(r.source!==undefined&&r.source!==context.source))return unavailableView(t,r.screen,screenTitle(t,r.screen),t('workspace.workspaceUnavailable'));
  const i:BoundInput={...input,context,work};
  if(['T1','TH1','C1','T2'].includes(r.screen)&&work.source==='district'&&has(i,'School support team')&&!r.subview&&!r.recordId&&context.role==='teacher'){
    const normal=teacher(i);
    return {...normal,panels:[...normal.panels,panel(t('workspace.school.supportTeamPanel'),text(t('workspace.school.provisionStaff')),controls(control(t('workspace.school.manageSupportTeam'),goto(i,'TM1','school-support'),'primary')))]};
  }
  if(['T1','TH1','C1'].includes(r.screen)&&work.source==='district'&&has(i,'School support work')&&work.schoolSupport){
    const support=work.schoolSupport;
    if(r.subview==='school-support-work'){
      if(r.recordId!==support.membershipId||r.revision&&r.revision!==support.revision)return missing(i);
      const items=entries(t,support.notes,t('workspace.school.noSupportNotes'),n=>row(n.createdAt,n.body));
      if(has(i,'School support notes'))items.push({kind:'input',key:'body',label:t('workspace.school.supportNote'),inputType:'multiline',value:i.values.body??'',required:true},controls(control(t('workspace.school.saveSupportNote'),scopedCommand(i,'schoolSupport.saveNote',{membershipId:support.membershipId,revision:support.revision}),'primary',!i.values.body?.trim()||i.values.body.trim().length>2000)));
      const assignment = support.instruction ? [panel(t('workspace.school.assignmentFromTeacher'),text(support.instruction))] : [];
      return model(i,[...assignment,panel(t('workspace.school.supportNotesPanel'),...items)],t('workspace.school.supportWorkTitle'));
    }
    if(!r.subview&&!r.recordId){
      const next=control(t('workspace.school.openSupportWork'),goto(i,r.screen,'school-support-work',support.membershipId,support.revision),'primary');
      const regular=i.context.role==='teacher'?teacher(i):i.context.role==='therapist'?therapist(i):caregiver(i);
      const panels=regular.title===t('workspace.recordUnavailable.title')?[]:regular.panels;
      return model(i,[panel(support.roleLabel,text(support.schoolLabel),controls(next)),...panels]);
    }
  }
  const detailViews:Partial<Record<ScreenId,readonly string[]>>={T1:['assignment','review'],T2:['class'],TH2:['session','goal'],C1:['request','assignment','schedule','goal'],W1:['artifact'],W2:['assignment','worksheet'],M1:['thread']};
  const expectsId=Boolean(r.subview&&detailViews[r.screen]?.includes(r.subview));
  if(Boolean(r.recordId)!==expectsId||r.screen==='TH1'&&r.subview)return missing(i);
  switch(r.screen){
    case 'P1':case 'P2':return parent(i.context.role)&&!r.recordId&&!r.subview?home(i):missing(i);
    case 'T1':case 'T2':return teacher(i);
    case 'TH1':case 'TH2':return therapist(i);
    case 'C1':return caregiver(i);
    case 'W1':case 'W2':return evidence(i);
    case 'M1':return messages(i);
    case 'N1':return !r.recordId&&!r.subview?notifications(i):missing(i);
    default:return missing(i);
  }
}


/** Checks only inputs to the selected action. A different writable panel cannot
 * make another operation valid. The host must still reauthorize each command. */
export function workspaceValidation(input:PresenterInput,action:Extract<Action,{kind:'command'}>):string|undefined{
  const t=input.t;
  const v=input.values, w=input.snapshot.work;
  if(!w)return t('workspace.validation.workspaceUnavailable');
  const value=(key:string,fallback?:string)=>(v[key]??fallback??'').trim();
  const choice=(key:string,...choices:string[])=>choices.includes(value(key));
  const subject=(r:WorkspaceSubject)=>r.learnerId===w.learnerId&&r.source===w.source;
  switch(action.name){
    case 'teacher.requestIntake':
      if(!value('learnerName')||!value('schoolReference'))return t('workspace.validation.enterLearnerAndReference');break;
    case 'teacher.createAssignment':{
      const max=Number(value('maxPoints'));
      if(!value('title')||!Number.isFinite(max)||max<=0)return t('workspace.validation.enterTitleAndMax');
      if(w.assignmentClasses?.length&&!w.assignmentClasses.some(c=>c.id===value('classId')))return t('workspace.validation.chooseClass');
      if(value('categoryId')&&!w.assignmentCategories?.some(c=>c.id===value('categoryId')))return t('workspace.validation.chooseCategory');
      break;
    }
    case 'teacher.saveScore':{
      const record=w.assignments?.find(a=>subject(a)&&a.id===action.params?.assignmentId);
      const raw=value('points',record?.points?.toString()),n=Number(raw);
      if(!record||record.closed||!raw||!Number.isFinite(n)||n<0||n>record.maximum)return t('workspace.validation.scoreInRange');break;
    }
    case 'teacher.reviewResponse':
      if(!choice('decision','met','revise')||!value('rationale'))return t('workspace.validation.chooseDecision');break;
    case 'therapist.addEvidence':
      if(!value('setting')||!value('observation'))return t('workspace.validation.enterSettingAndObservation');break;
    case 'therapist.saveNote':{
      const s=w.sessions?.find(s=>subject(s)&&s.id===action.params?.sessionId), draft=s?.note?.draft?.principalId===w.principalId?s.note.draft:undefined;
      if(!s||!value('body',draft?.body??s.note?.filed?.body))return t('workspace.validation.writeNote');
      if(action.params?.state==='final'&&s.note?.filed&&!value('amendmentReason',draft?.reason))return t('workspace.validation.enterAmendmentReason');
      if(value('audience')==='family-update'&&(!s.note?.parentSharingAvailable||action.params?.state==='final'&&!value('parentUpdate',draft?.parentUpdate)))return t('workspace.validation.writeFamilyUpdate');
      if(value('audience')&&!choice('audience','care-team','family-update'))return t('workspace.validation.chooseAudience');break;
    }
    case 'caregiver.respond':{
      const r=w.requests?.find(r=>subject(r)&&r.id===action.params?.requestId&&r.recipientId===w.principalId);
      if(!r||r.state!=='pending'||!value('observation',r.draft))return t('workspace.validation.describeObservationRequest');break;
    }
    case 'caregiver.observe':
      if(!value('observation'))return t('workspace.validation.describeObservation');break;
    case 'messages.send':
      if(!value('body'))return t('workspace.validation.writeReply');break;
  }
  return undefined;
}
export function workspaceScreen(input:PresenterInput):ScreenModel{
  const view=composeWorkspace(input),c=input.snapshot.context,w=input.snapshot.work;
  const original=c&&w&&c.principalId===w.principalId&&c.role===w.role&&c.learnerId===w.learnerId&&c.source===w.source&&
    (!input.route.learnerId||input.route.learnerId===c.learnerId)&&(!input.route.source||input.route.source===c.source)?w.original:undefined;
  const check=(button:Control):Control=>button.action.kind==='command'&&workspaceValidation(input,button.action)?{...button,disabled:true}:button;
  const show=(button:Control)=>button.action.kind!=='command'||!original?.replaces?.includes(button.action.name);
  const panels:Panel[]=view.panels.map(p=>({...p,items:p.items.flatMap((item):Item[]=>{
    if(item.kind==='controls'){const list=item.controls.filter(show).map(check);return list.length?[{...item,controls:list}]:[];}
    if(item.kind==='row'&&item.control)return [{...item,control:show(item.control)?check(item.control):undefined}];
    return [item];
  })}));
  if(original)panels.push(panel(input.t('workspace.original.continuePanel'),text(original.reason),controls(control(original.label,command('workspace.openOriginal'),'primary'))));
  return {...view,panels};
}
