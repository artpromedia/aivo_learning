import { command, navigate, unavailableView } from './ui';
import type { Action, AdultRole, Control, Item, JourneyContext, Panel, PresenterInput, Route, ScreenId, ScreenModel, Source, Values } from './ui';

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
const titles:Partial<Record<ScreenId,string>>={
  P1:'Family overview',P2:'Guardian overview',T1:'Teacher home',T2:'My roster',TH1:'Therapist caseload',TH2:'Goals and session notes',
  C1:'Caregiver home',W1:'Learner progress and work',W2:'Homework',M1:'Messages',N1:'Notifications',
};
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
function select(values:Values,key:string,label:string,options:readonly {value:string;label:string}[],initial=''):Item{
  return {kind:'select',key,label,required:true,value:values[key]??initial,options:[{value:'',label:'Choose an option'},...options]};
}
function matching<T extends WorkspaceSubject>(i:BoundInput,items:readonly T[]|undefined):readonly T[]|undefined {
  return items?.filter(item=>item.source===i.work.source&&item.learnerId===i.work.learnerId);
}
function entries<T>(items:readonly T[]|undefined,empty:string,render:(record:T)=>Item):Item[]{
  if(items===undefined)return [text('This information could not be loaded.'),controls(control('Retry',{kind:'retry'}))];
  return items.length?items.map(render):[text(empty)];
}
function model(i:BoundInput,panels:readonly Panel[],title=titles[i.route.screen]||'Workspace'):ScreenModel{
  return {id:i.route.screen,title,description:[i.context.learnerName,i.context.sourceName].filter(Boolean).join(' · '),panels,notice:i.work.notice};
}
function missing(i:BoundInput):ScreenModel {
  return {id:i.route.screen,title:'Record unavailable',panels:[panel('Unavailable',text('This record is unavailable for your current relationship.'),controls(control('Back',{kind:'back'})))]};
}
function symptom(i:BoundInput):ScreenModel{return unavailableView(i.route.screen,titles[i.route.screen]||'Workspace','The requested information could not be loaded.');}
function scopedCommand(i:BoundInput,name:string,params:Record<string,string>={}):Action{
  return command(name,{learnerId:i.work.learnerId,source:i.work.source,...params});
}
function home(i:BoundInput):ScreenModel{
  if(!parent(i.context.role))return missing(i);
  const panels:Panel[]=[], links:Control[]=[];
  if(has(i,'Progress','Lesson work'))links.push(control('See progress and work',goto(i,'W1'),'primary'));
  if(has(i,'Homework summary'))links.push(control('Open homework',goto(i,'W2')));
  if(has(i,'Messages'))links.push(control('Open messages',goto(i,'M1')));
  const focus=matching(i,i.work.progress)?.[0];
  const facts:Item[]=[];
  if(has(i,'Progress')&&focus)facts.push(row('Learning focus',focus.title),text(focus.observation));
  if(has(i,'Shared goals'))for(const u of matching(i,i.work.familyUpdates)||[])facts.push(row(u.title,u.body));
  if(!facts.length)facts.push(text('Open one of the activities available for this learner.'));
  if(links.length)facts.push(controls(...links));
  panels.push(panel('Today',...facts));
  if(i.context.verifiedParent){
    panels.push(panel('Learner team',text('Either verified parent may manage this child’s team.'),controls(control('Open learner team',goto(i,'TM1'),'primary'),control('Invite someone',goto(i,'INV1')))));
  }else panels.push(panel('Your access',text('Your invitation covers the permissions shared for this learner.'),controls(control('Review my access',goto(i,'S1')))));
  return model(i,panels);
}
function teacher(i:BoundInput):ScreenModel{
  if(i.context.role!=='teacher')return missing(i);
  const {route:r,work:w,values:v}=i,district=w.source==='district';
  const roster=has(i,'Roster')&&district,grading=has(i,'Manage assignments')&&district,judging=has(i,'Review learner responses')&&district;
  if(r.screen==='T2'){
    if(!roster)return missing(i);
    if(r.subview==='intake'){
      if(w.intakeAvailable===false)return model(i,[panel('School intake unavailable',text('A non-granting school intake is unavailable. Return to your roster. A verified parent manages the child’s profile.'),controls(control('Back to roster',goto(i,'T2'))))]);
      return model(i,[panel('School intake',text('A school intake does not create a guardian relationship. A verified parent manages the learner’s profile.'),
        input(v,'learnerName','Learner name'),input(v,'schoolReference','School record reference'),
        controls(control('Submit school intake',scopedCommand(i,'teacher.requestIntake'),'primary')))],'School learner intake');
    }
    if(r.subview&&r.subview!=='class')return missing(i);
    const items=w.roster?.filter(x=>!r.recordId||x.classId===r.recordId);
    const groups=[...new Map((w.roster||[]).filter(x=>x.classId&&x.className).map(x=>[x.classId!,x.className!])).entries()];
    return model(i,[panel('Classes',controls(control('All relationships',goto(i,'T2')),...groups.map(([id,label])=>control(label,goto(i,'T2','class',id))))),
      panel('Learner relationships',...entries(items,'No learners match this class.',x=>row(x.learnerName,[x.sourceName,x.className].filter(Boolean).join(' · '),control('Open learner',navigate(has(i,'Progress','Lesson work')?'W1':'T1',{learnerId:x.learnerId,source:x.source}))))),
      panel('School records',controls(control('Set up a school intake',goto(i,'T2','intake'))))]);
  }
  if(r.subview==='assignments'||r.subview==='create-assignment'||r.subview==='assignment'){
    if(!grading)return missing(i);
    if(r.subview==='create-assignment')return model(i,[panel('Assignment details',input(v,'title','Assignment title'),input(v,'maxPoints','Maximum points','number'),
      ...(w.assignmentClasses?.length?[select(v,'classId','Class',w.assignmentClasses.map(c=>({value:c.id,label:c.label})))]:[]),
      {kind:'select',key:'categoryId',label:'Grade category',value:v.categoryId??'',options:[{value:'',label:'No category'},...(w.assignmentCategories||[]).map(c=>({value:c.id,label:c.label}))]},
      controls(control('Create assignment',scopedCommand(i,'teacher.createAssignment'),'primary'),control('Back to assignments',goto(i,'T1','assignments'))))],'Create an assignment');
    const list=matching(i,w.assignments);
    if(r.subview==='assignment'){
      if(!list)return symptom(i);const a=list.find(x=>x.id===r.recordId);if(!a)return missing(i);
      const items:Item[]=[row('Maximum points',String(a.maximum)),row('Recorded score',a.points===undefined?'Not scored':String(a.points))];
      if(a.feedback)items.push(row('Feedback',a.feedback));
      if(a.closed)items.push(text('This assignment is closed.'));
      else items.push(input(v,'points','Points earned','number',a.points===undefined?'':String(a.points)),input(v,'feedback','Feedback','multiline',a.feedback,false),
        controls(control('Save score and feedback',scopedCommand(i,'teacher.saveScore',{assignmentId:a.id}),'primary')));
      return model(i,[panel(a.title,...items,controls(control('Back to assignments',goto(i,'T1','assignments'))))],'Score a submission');
    }
    return model(i,[panel('Assignments',...entries(list,'There are no assignments for this learner.',x=>row(x.title,x.points===undefined?'Awaiting score':x.points+' / '+x.maximum,control('Open assignment',goto(i,'T1','assignment',x.id)))),controls(control('Create assignment',goto(i,'T1','create-assignment'),'primary')))],'Assignments and scores');
  }
  if(r.subview==='reviews'||r.subview==='review'){
    if(!judging)return missing(i);
    const list=matching(i,w.reviews);
    if(r.subview==='review'){
      if(!list)return symptom(i);const a=list.find(x=>x.id===r.recordId);if(!a||r.revision&&a.revision!==r.revision)return missing(i);
      const items:Item[]=[row('Learner response',a.response),row('Criterion',a.criterion)];
      if(a.decisionLabel)items.push(row('Recorded decision',a.decisionLabel),...(a.rationale?[row('Reason',a.rationale)]:[]));
      else items.push(select(v,'decision','Decision',[{value:'met',label:'Criterion met'},{value:'revise',label:'Request a revision'}]),input(v,'rationale','What supports your decision?','multiline'),controls(control('Record review',scopedCommand(i,'teacher.reviewResponse',{reviewId:a.id,...(a.revision?{revision:a.revision}:{})}),'primary')));
      return model(i,[panel(a.title,...items)],'Review a response');
    }
    return model(i,[panel('Submitted responses',...entries(list,'There are no responses to review.',a=>row(a.title,a.decisionLabel||'Needs review',control('Open response',goto(i,'T1','review',a.id,a.revision)))))],'Response review');
  }
  if(r.subview)return missing(i);
  const links:Control[]=[];
  if(has(i,'Lesson work','Progress'))links.push(control('Review learner evidence',goto(i,'W1'),'primary'));
  if(roster)links.push(control('My roster',goto(i,'T2')),control('Request a guardian connection',goto(i,'INV1','guardian-request')),control('My connection requests',goto(i,'TM1')));
  if(grading)links.push(control('Assignments and scores',goto(i,'T1','assignments')));
  if(judging)links.push(control('Review submitted responses',goto(i,'T1','reviews')));
  return model(i,[panel(district?'Classroom work':'Family-granted access',...(links.length?[controls(...links)]:[text('No classroom actions are available for this relationship.')]))]);
}
function therapist(i:BoundInput):ScreenModel{
  if(i.context.role!=='therapist')return missing(i);
  const {work:w,route:r,values:v}=i,notes=has(i,'Session notes'),scheduleAccess=notes||has(i,'Session schedule'),goals=has(i,'Shared goals'),write=has(i,'Contribute goal evidence');
  const visits=matching(i,w.sessions),objectives=matching(i,w.goals);
  const schedule=()=>panel('Session schedule',...entries(visits,'There are no sessions for this learner.',s=>row(s.title,s.whenLabel+(s.noteDue?' · Note due':''),control('Open session',goto(i,'TH2','session',s.id)))));
  if(r.screen==='TH1'){
    const panels:Panel[]=[];
    if(has(i,'Caseload')||scheduleAccess||goals)panels.push(panel('Caseload',...entries(w.roster,'No learners are on this caseload.',e=>row(e.learnerName,e.sourceName,control('Open learner',navigate('TH2',{learnerId:e.learnerId,source:e.source})))),controls(control('Change workspace',goto(i,'AC1')))));
    if(scheduleAccess)panels.push(schedule());
    if(goals)panels.push(panel('Shared goals',controls(control('Open goals and notes',goto(i,'TH2'),'primary'))));
    if(has(i,'Messages'))panels.push(panel('Contact',controls(control('Open messages',goto(i,'M1')))));
    return panels.length?model(i,panels):missing(i);
  }
  if(r.subview==='session'){
    if(!scheduleAccess)return missing(i);if(!visits)return symptom(i);
    const s=visits.find(x=>x.id===r.recordId);if(!s)return missing(i);
    if(!notes)return model(i,[panel(s.title,row('Session',s.whenLabel),controls(control('Back to schedule',goto(i,'TH2'))))]);
    const base=s.note?.filed, draft=s.note?.draft?.principalId===i.context.principalId?s.note.draft:undefined;
    if(r.revision&&r.revision!==base?.version)return missing(i);
    const items:Item[]=[row('Session',s.whenLabel),row('Status',base?'Filed · version '+base.version:draft?'Draft in progress':'Awaiting a note')];
    if(base)items.push(row(base.audience==='parent-visible'?'Filed note · parent-visible':'Filed note · care team',base.body));
    items.push(row('New clinical content','Authorized care team'),input(v,'body',base?'Amended note':'Session note','multiline',draft?.body??base?.body));
    if(base)items.push(input(v,'amendmentReason','Reason for amendment','text',draft?.reason));
    if(s.note?.parentSharingAvailable===true){
      items.push(select(v,'audience','Additional family update',[{value:'care-team',label:'Care team only'},{value:'family-update',label:'Prepare a separate parent-visible update'}],'care-team'));
      if(v.audience==='family-update')items.push(input(v,'parentUpdate','Separate update visible to the family','multiline',draft?.parentUpdate));
    }
    const stamp={sessionId:s.id,clinicalAudience:'care-team',...(base?{baseVersion:base.version}:{})};
    items.push(controls(control('Save draft',scopedCommand(i,'therapist.saveNote',{...stamp,state:'draft'})),control(base?'File amendment':'File note',scopedCommand(i,'therapist.saveNote',{...stamp,state:'final'}),'primary')));
    const panels=[panel(s.title,...items)];
    if(s.note?.history?.length)panels.push(panel('Version history',...s.note.history.map(h=>row('Version '+h.version,h.body+(h.reason?' · '+h.reason:'')))));
    panels.push(panel('Sessions',controls(control('Back to schedule',goto(i,'TH2')))));return model(i,panels);
  }
  if(r.subview==='goal'){
    if(!goals)return missing(i);if(!objectives)return symptom(i);const g=objectives.find(x=>x.id===r.recordId);if(!g)return missing(i);
    const items:Item[]=[row('Progress',g.progressLabel||'No measurement reported')];
    if(g.support)items.push(row('Support',g.support));
    if(g.observations)items.push(...entries(g.observations,'No observations recorded.',e=>row(e.setting,e.text)));
    if(write)items.push(input(v,'setting','Where did the observation take place?'),input(v,'observation','What did the learner do, and what support was provided?','multiline'),controls(control('Add goal observation',scopedCommand(i,'therapist.addEvidence',{goalId:g.id}),'primary')));
    return model(i,[panel(g.title,...items),panel('Care records',controls(control('Back to goals and notes',goto(i,'TH2'))))]);
  }
  if(r.subview||!scheduleAccess&&!goals)return missing(i);
  const panels:Panel[]=[];
  if(goals)panels.push(panel('Shared goals',...entries(objectives,'No goals are shared for this learner.',g=>row(g.title,g.progressLabel||'No measurement reported',control('Open goal',goto(i,'TH2','goal',g.id))))));
  if(scheduleAccess)panels.push(schedule());
  return model(i,panels);
}
function caregiver(i:BoundInput):ScreenModel{
  if(i.context.role!=='caregiver')return missing(i);
  const {route:r,work:w,values:v}=i;
  const observe=has(i,'Daily observation');
  const received=matching(i,w.requests)?.filter(x=>x.recipientId===i.context.principalId);
  if(r.subview==='request'){
    if(!observe)return missing(i);if(!received)return symptom(i);
    const req=received.find(x=>x.id===r.recordId);if(!req)return missing(i);
    const items:Item[]=[row('Requested by',req.requestedBy),text(req.prompt)];
    if(req.dueLabel)items.push(row('Due',req.dueLabel));
    if(req.state==='complete'){
      items.push(row('Request status','Completed'));if(req.receipt)items.push(row('Completion receipt',req.receipt));
      if(req.observation)items.push(row('Your observation',req.observation));
    }else if(req.state==='evidence-saved'){
      if(!req.evidenceId)return symptom(i);
      items.push(row('Evidence saved',req.evidenceId),text('Your observation has been saved. Confirm completion using that same observation.'),controls(control('Retry completion',scopedCommand(i,'caregiver.completeRequest',{requestId:req.id,evidenceId:req.evidenceId}),'primary')));
    }else{
      items.push(input(v,'observation','What did you observe?','multiline',req.draft),controls(control('Send response',scopedCommand(i,'caregiver.respond',{requestId:req.id}),'primary')));
    }
    items.push(controls(control('Back to caregiver tasks',goto(i,'C1'))));return model(i,[panel(req.title,...items)]);
  }
  const homework=has(i,'Shared assignments','Homework summary','caregiver.assignments.view'),schedule=has(i,'Session schedule','caregiver.schedule.view'),goals=has(i,'Shared goals','caregiver.goals.view');
  if(r.subview){
    let entry:WorkspaceRecord|undefined,description:string|undefined;
    if(r.subview==='assignment'&&homework){const x=matching(i,w.homework)?.find(x=>x.id===r.recordId);entry=x;description=x?.summary;}
    if(r.subview==='schedule'&&schedule){const x=matching(i,w.sessions)?.find(x=>x.id===r.recordId);entry=x;description=x?.whenLabel;}
    if(r.subview==='goal'&&goals){const x=matching(i,w.goals)?.find(x=>x.id===r.recordId);entry=x;description=x?.support||x?.progressLabel;}
    return entry?model(i,[panel(entry.title,...(description?[text(description)]:[]),controls(control('Back to caregiver tasks',goto(i,'C1'))))]):missing(i);
  }
  const panels:Panel[]=[];
  if(observe)panels.push(panel('Requested observations',...entries(received,'There are no observation requests.',req=>row(req.title,req.state==='complete'?'Completed':req.state==='evidence-saved'?'Observation saved · completion needed':req.dueLabel||'Awaiting a response',control('Open request',goto(i,'C1','request',req.id))))));
  if(has(i,'Daily plan'))panels.push(panel('Daily support plan',...entries(matching(i,w.routinePlan),'There is no shared plan for today.',p=>row(p.title,p.instruction))));
  if(observe)panels.push(panel('Routine observations',input(v,'observation','What did you observe?','multiline'),controls(control('Save observation',scopedCommand(i,'caregiver.observe'),'primary')),...entries(matching(i,w.routineObservations)?.filter(o=>o.principalId===i.context.principalId),'No routine observations saved.',o=>row(o.whenLabel||o.title,o.text))));
  if(homework)panels.push(panel('Shared assignments',...entries(matching(i,w.homework),'No assignments are shared.',x=>row(x.title,x.updatedLabel||'',control('Open assignment',goto(i,'C1','assignment',x.id))))));
  if(schedule)panels.push(panel('Shared schedule',...entries(matching(i,w.sessions),'No sessions are shared.',x=>row(x.title,x.whenLabel,control('Open scheduled session',goto(i,'C1','schedule',x.id))))));
  if(goals)panels.push(panel('Shared goals',...entries(matching(i,w.goals),'No goals are shared.',x=>row(x.title,x.progressLabel||'',control('Open shared goal',goto(i,'C1','goal',x.id))))));
  if(has(i,'Messages'))panels.push(panel('Contact',controls(control('Open messages',goto(i,'M1')))));
  return panels.length?model(i,panels):missing(i);
}
function evidence(i:BoundInput):ScreenModel{
  const {route:r,work:w}=i;
  if(r.screen==='W2'){
    if(!has(i,'Homework summary'))return missing(i);
    const list=matching(i,w.homework);
    if(r.subview||r.recordId){
      if(!list)return symptom(i);const record=list.find(x=>x.id===r.recordId);if(!record||!['assignment','worksheet'].includes(r.subview||''))return missing(i);
      const items:Item[]=[row('Shared summary',record.summary)];
      if(r.subview==='worksheet'){
        if(!has(i,'Worksheet')||record.worksheet===undefined)return missing(i);items.push(row('Worksheet prompt',record.worksheet));
      }else if(has(i,'Worksheet')&&record.worksheet!==undefined)items.push(controls(control('Open worksheet',goto(i,'W2','worksheet',record.id),'primary')));
      items.push(controls(control('Back to homework',goto(i,'W2'))));return model(i,[panel(record.title,...items)]);
    }
    return model(i,[panel('Homework summary',...entries(list,'No homework has been shared.',x=>row(x.title,x.summary,control('View homework',goto(i,'W2','assignment',x.id)))))]);
  }
  const prog=has(i,'Progress'),work=has(i,'Lesson work');
  if(!prog&&!work)return missing(i);
  const samples=matching(i,w.artifacts);
  if(r.subview||r.recordId){
    if(r.subview!=='artifact'||!work)return missing(i);if(!samples)return symptom(i);
    const a=samples.find(x=>x.id===r.recordId);if(!a)return missing(i);
    const items:Item[]=[row('Response',a.response??'No response available')];
    if(a.feedback)items.push(row('Feedback',a.feedback));
    if(a.recognition)items.push(row('Recognition information',a.recognition));
    return model(i,[panel(a.title,...items,controls(control('Back to work',goto(i,'W1'))))]);
  }
  const panels:Panel[]=[];
  if(prog)panels.push(panel('Progress evidence',...entries(matching(i,w.progress),'No progress evidence is available.',p=>row([p.title,p.dateLabel].filter(Boolean).join(' · '),p.observation+(p.nextStep?' · Next: '+p.nextStep:'')))));
  if(work)panels.push(panel('Submitted work',...entries(samples,'No work has been submitted.',x=>row(x.title,x.submittedLabel||'',control('Open sample',goto(i,'W1','artifact',x.id))))));
  return model(i,panels);
}
function messages(i:BoundInput):ScreenModel{
  if(!has(i,'Messages'))return missing(i);
  const threads=matching(i,i.work.conversations)?.filter(t=>t.participantIds.includes(i.context.principalId));
  if(i.route.subview||i.route.recordId){
    if(i.route.subview!=='thread')return missing(i);if(!threads)return symptom(i);
    const thread=threads.find(t=>t.id===i.route.recordId);if(!thread)return missing(i);
    const items:Item[]=[row('Participants',thread.participantNames.join(', ')),...entries(thread.messages,'No replies yet.',m=>row(m.author,m.body))];
    if(thread.canReply)items.push(input(i.values,'body','Reply','multiline'),controls(control('Send reply',scopedCommand(i,'messages.send',{threadId:thread.id}),'primary')));
    else items.push(text(thread.blockedReason||'This conversation is read-only.'));
    items.push(controls(control('Back to conversations',goto(i,'M1'))));return model(i,[panel(thread.title,...items)]);
  }
  return model(i,[panel('Your conversations',...entries(threads,'There are no conversations in this context.',t=>row(t.title,t.participantNames.join(', '),control('Open conversation',goto(i,'M1','thread',t.id)))))]);
}
function notifications(i:BoundInput):ScreenModel{
  const targetKinds:Record<NotificationEntry['kind'],{screen:ScreenId;subview:string;label:string;enabled:boolean}>={
    conversation:{screen:'M1',subview:'thread',label:'A conversation has an update.',enabled:has(i,'Messages')},
    work:{screen:'W1',subview:'artifact',label:'A learning record was updated.',enabled:has(i,'Lesson work')},
    care:{screen:'TH2',subview:'session',label:'A care task is available.',enabled:i.context.role==='therapist'&&has(i,'Session notes')},
    observation:{screen:'C1',subview:'request',label:'An observation has been requested.',enabled:i.context.role==='caregiver'&&has(i,'Daily observation')},
  };
  const list=matching(i,i.work.notifications)?.filter(n=>{
    const t=targetKinds[n.kind];
    return n.recipientId===i.context.principalId&&t?.enabled&&n.target.screen===t.screen&&n.target.subview===t.subview&&Boolean(n.target.recordId)&&n.target.learnerId===i.work.learnerId&&n.target.source===i.work.source;
  });
  return model(i,[panel('Recent updates',...entries(list,'There are no updates in this context.',n=>row(n.read?'Read':'New',targetKinds[n.kind].label,control('Open update',navigate(n.target.screen,n.target))))),panel('Preferences',controls(control('Notification preferences',goto(i,'S1'))))]);
}
function composeWorkspace(input:PresenterInput):ScreenModel{
  const {context,work}=input.snapshot,r=input.route;
  if(!context||!context.principalId||!context.learnerId||!context.source)return unavailableView(r.screen,titles[r.screen]||'Workspace','Choose an authorized learner and account.');
  if(!work||context.principalId!==work.principalId||context.role!==work.role||context.source!==work.source||context.learnerId!==work.learnerId||
    (r.learnerId!==undefined&&r.learnerId!==context.learnerId)||(r.source!==undefined&&r.source!==context.source))return unavailableView(r.screen,titles[r.screen]||'Workspace','The requested workspace is unavailable.');
  const i:BoundInput={...input,context,work};
  if(['T1','TH1','C1','T2'].includes(r.screen)&&work.source==='district'&&has(i,'School support team')&&!r.subview&&!r.recordId&&context.role==='teacher'){
    const normal=teacher(i);
    return {...normal,panels:[...normal.panels,panel('School support team',text('Provision eligible staff for this school and learner.'),controls(control('Manage the school support team',goto(i,'TM1','school-support'),'primary')))]};
  }
  if(['T1','TH1','C1'].includes(r.screen)&&work.source==='district'&&has(i,'School support work')&&work.schoolSupport){
    const support=work.schoolSupport;
    if(r.subview==='school-support-work'){
      if(r.recordId!==support.membershipId||r.revision&&r.revision!==support.revision)return missing(i);
      const items=entries(support.notes,'No school support notes have been recorded.',n=>row(n.createdAt,n.body));
      if(has(i,'School support notes'))items.push({kind:'input',key:'body',label:'School support note',inputType:'multiline',value:i.values.body??'',required:true},controls(control('Save school support note',scopedCommand(i,'schoolSupport.saveNote',{membershipId:support.membershipId,revision:support.revision}),'primary',!i.values.body?.trim()||i.values.body.trim().length>2000)));
      const assignment = support.instruction ? [panel('Assignment from the teacher',text(support.instruction))] : [];
      return model(i,[...assignment,panel('School support notes',...items)],'School support work');
    }
    if(!r.subview&&!r.recordId){
      const next=control('Open school support work',goto(i,r.screen,'school-support-work',support.membershipId,support.revision),'primary');
      const regular=i.context.role==='teacher'?teacher(i):i.context.role==='therapist'?therapist(i):caregiver(i);
      const panels=regular.title==='Record unavailable'?[]:regular.panels;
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
  const v=input.values, w=input.snapshot.work;
  if(!w)return 'The workspace is unavailable.';
  const value=(key:string,fallback?:string)=>(v[key]??fallback??'').trim();
  const choice=(key:string,...choices:string[])=>choices.includes(value(key));
  const subject=(r:WorkspaceSubject)=>r.learnerId===w.learnerId&&r.source===w.source;
  switch(action.name){
    case 'teacher.requestIntake':
      if(!value('learnerName')||!value('schoolReference'))return 'Enter the learner name and school reference.';break;
    case 'teacher.createAssignment':{
      const max=Number(value('maxPoints'));
      if(!value('title')||!Number.isFinite(max)||max<=0)return 'Enter a title and a positive maximum score.';
      if(w.assignmentClasses?.length&&!w.assignmentClasses.some(c=>c.id===value('classId')))return 'Choose an available class.';
      if(value('categoryId')&&!w.assignmentCategories?.some(c=>c.id===value('categoryId')))return 'Choose an available grade category.';
      break;
    }
    case 'teacher.saveScore':{
      const record=w.assignments?.find(a=>subject(a)&&a.id===action.params?.assignmentId);
      const raw=value('points',record?.points?.toString()),n=Number(raw);
      if(!record||record.closed||!raw||!Number.isFinite(n)||n<0||n>record.maximum)return 'Enter a score within the displayed range.';break;
    }
    case 'teacher.reviewResponse':
      if(!choice('decision','met','revise')||!value('rationale'))return 'Choose a decision and cite the learner response.';break;
    case 'therapist.addEvidence':
      if(!value('setting')||!value('observation'))return 'Enter the setting and describe what you observed.';break;
    case 'therapist.saveNote':{
      const s=w.sessions?.find(s=>subject(s)&&s.id===action.params?.sessionId), draft=s?.note?.draft?.principalId===w.principalId?s.note.draft:undefined;
      if(!s||!value('body',draft?.body??s.note?.filed?.body))return 'Write the session note before saving.';
      if(action.params?.state==='final'&&s.note?.filed&&!value('amendmentReason',draft?.reason))return 'Enter the reason for the amendment.';
      if(value('audience')==='family-update'&&(!s.note?.parentSharingAvailable||action.params?.state==='final'&&!value('parentUpdate',draft?.parentUpdate)))return 'Write a separate update for the family.';
      if(value('audience')&&!choice('audience','care-team','family-update'))return 'Choose an authorized note audience.';break;
    }
    case 'caregiver.respond':{
      const r=w.requests?.find(r=>subject(r)&&r.id===action.params?.requestId&&r.recipientId===w.principalId);
      if(!r||r.state!=='pending'||!value('observation',r.draft))return 'Describe what you observed for this request.';break;
    }
    case 'caregiver.observe':
      if(!value('observation'))return 'Describe what you observed.';break;
    case 'messages.send':
      if(!value('body'))return 'Write a reply before sending.';break;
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
  if(original)panels.push(panel('Continue in your authorized workspace',text(original.reason),controls(control(original.label,command('workspace.openOriginal'),'primary'))));
  return {...view,panels};
}
