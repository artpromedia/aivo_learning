/* Private design preview. All examples are fictional. Module state is scoped to one review tab. */
(() => {
'use strict'
const pages={
 home:['My caseload','calendar-days'],access:['Assignment access','badge-check'],client:['Client overview','user-round'],
 goals:['Therapy goals','target'],session:['Session','list-checks'],tools:['Discipline tools','sliders-horizontal'],
 notes:['Session notes','notebook-pen'],reports:['Progress report','chart-column'],input:['Plan input','clipboard-list'],proposals:['Propose a change','git-pull-request']
}
const nav=[['home','Caseload','calendar-days'],['client','Client','user-round'],['session','Session','list-checks'],['tools','Tools','sliders-horizontal'],['notes','Records','notebook-pen']]
const disciplines={
 speech:['Speech and language','message-square','Speech target','Request a turn using a word, symbol or gesture.','Communication · Request a turn','Offer the board','Choose a message','Share the message'],
 occupational:['Occupational therapy','hand','Access task','Choose a tool for a making activity.','Participation · Choose a tool','Explore tools','Choose a tool','Use the tool'],
 physical:['Physical therapy','move','Access task','Use an agreed movement to select an activity.','Participation · Select an activity','Choose a position','Reach the control','Confirm the choice'],
 behavior:['Behavior support','route','Current support plan','Offer a break card before the activity changes.','Self-advocacy · Ask for a break','Notice the change','Request a break','Choose when to return'],
 counselling:['Counselling','heart-handshake','Check-in options','Choose a way to share how the activity feels.','Self-advocacy · Share a preference','Choose a method','Share a preference','Choose what comes next'],
 vision:['Vision','eye','Visual access goal','Find and choose a symbol on a high-contrast board.','Access · Locate a symbol','Find the board','Locate a symbol','Make a selection'],
 hearing:['Hearing','captions','Listening and visual access','Use a caption or a signed cue to follow a direction.','Access · Follow a direction','Find the cue','Check the direction','Choose a response']
}
const levels=['Independent','Gesture','Verbal','Model','Partial physical','Full physical']
const outcomes=['Completed','Tried','No response']
const symbols=['Help','More','Break','Finished']
const ico=(k,n=20)=>window.ico(k,n)
const e=x=>String(x??'').replace(/[<>&"']/g,v=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[v]))
const btn=(cmd,label,cls='',icon='',opts='')=>'<button type="button" data-th="'+e(cmd)+'" class="'+cls+'" '+opts+'>'+(icon?ico(icon):'')+e(label)+'</button>'
const primary=(cmd,label,icon)=>btn(cmd,label,'primary',icon)
const go=(k,label=pages[k]?.[0],cls='',icon=pages[k]?.[1])=>btn('go:'+k,label,cls,icon)
const actions=(...a)=>'<div class="thActions">'+a.join('')+'</div>'
const row=(...a)=>'<div class="row">'+a.join('')+'</div>'
const stack=(...a)=>'<div class="thStack">'+a.join('')+'</div>'
const grid=(...a)=>'<div class="thGrid">'+a.join('')+'</div>'
const h=(t,i)=>'<h2 tabindex="-1" class="feature">'+ico(i,22)+e(t)+'</h2>'
const h3=t=>'<h3>'+e(t)+'</h3>'
const card=(title,icon,...a)=>'<section class="sheet thCard">'+h(title,icon)+a.join('')+'</section>'
const quiet=t=>'<p class="subtle">'+e(t)+'</p>'
const note=(title,copy)=>'<div class="noteBox"><strong>'+e(title)+'</strong><p>'+e(copy)+'</p></div>'
const badge=(t,ok=false)=>'<span class="pale'+(ok?' thGood':'')+'">'+e(t)+'</span>'
const entry=(title,copy,action='')=>'<div class="thEntry"><div><strong>'+e(title)+'</strong>'+quiet(copy)+'</div>'+action+'</div>'
const form=(id,body,cta,back='')=>'<form class="thForm" data-th-form="'+id+'" autocomplete="off">'+body+actions(back,'<button class="primary" type="submit">'+e(cta)+'</button>')+'</form>'
const field=(key,label,value='',multi=false,req=true)=>'<label class="thField">'+e(label)+(multi?'<textarea rows="3" maxlength="550" name="'+key+'" dir="auto" '+(req?'required':'')+'>'+e(value)+'</textarea>':'<input name="'+key+'" maxlength="140" dir="auto" value="'+e(value)+'" '+(req?'required':'')+'>')+'</label>'
const select=(key,label,vals,current)=>'<label class="thField">'+e(label)+'<select name="'+key+'">'+Object.entries(vals).map(([k,t])=>'<option value="'+k+'" '+(String(k)===String(current)?'selected':'')+'>'+e(t)+'</option>').join('')+'</select></label>'
const list=(items)=>'<ul class="thList">'+items.map(t=>'<li>'+e(t)+'</li>').join('')+'</ul>'
const prompts=(log)=>levels.map((_,i)=>log.filter(t=>t.level===i).length)
const summary=log=>{
 if(!log.length)return 'Not measured yet.'
 const n=prompts(log)
 return n[0]+' independent, '+(n[1]+n[2]+n[4]+n[5])+' with a prompt and '+n[3]+' shown how. '+log.filter(t=>t.outcome===0).length+' of '+log.length+' completed.'
}
const rows=(caption,cols,items)=>'<div class="thTable"><table class="dataTable"><caption>'+e(caption)+'</caption><thead><tr>'+cols.map(t=>'<th scope="col">'+e(t)+'</th>').join('')+'</tr></thead><tbody>'+items.map(r=>'<tr><th scope="row">'+e(r[0])+'</th>'+r.slice(1).map(c=>'<td>'+e(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const dated='Dec 9, 2026'
function mount(root,ctx){
 const preferred=ctx.person==='Jordan'?'Jordan':'Alex',store=ctx.state
 const scope=(store.people??={})[preferred]??={discipline:'speech',disc:{},accepted:false}
 const team=ctx.shared||{}
 const flags=(store.accessDemo??={})[preferred]??={}
 const client=preferred,other=client==='Alex'?'Jordan':'Alex'
 const host=document.createElement('div');host.className='thLab';root.replaceChildren(host)
 const ctrl=new AbortController(),signal=ctrl.signal
 let sub='',notice='',data,disc,d,buffer=null
 function current(){
  disc=scope.discipline;d=disciplines[disc]
  data=scope.disc[disc]??={goals:[{name:d[3],link:d[4],metric:'Independent opportunities',criteria:'Complete the step independently in four of five opportunities.'}],chosen:0,records:[],notes:[],incidents:[],board:[...symbols],language:'English',proposals:[],tools:{},support:'',session:null}
 }
 current()
 const goal=()=>data.goals[data.chosen],recent=()=>data.records[0]
 const recordLabel=()=>recent()?recent().name:'No saved session yet'
 const trialFacts=(log)=>!log.length?quiet('Not measured yet.'):'<p>'+e(summary(log))+'</p>'+rows('Recorded opportunities by support type',['Support','Total','Completed'],levels.map((l,i)=>[l,log.filter(t=>t.level===i).length,log.filter(t=>t.level===i&&t.outcome===0).length]).filter(r=>r[1]>0))
 const trialDetail=r=>'<details><summary>Review each opportunity</summary>'+rows(r.name+' · recorded by Casey Lee',['Step','Support','Outcome'],r.log.map((t,i)=>[(i+1)+'. '+r.steps[t.step],levels[t.level],outcomes[t.outcome]]))+'</details>'
 const history=()=>data.records.length?stack(...data.records.map((r,i)=>'<article class="thHistory">'+row(h3(r.name),badge('Session '+(data.records.length-i)))+quiet(dated+' · '+r.goal.name)+trialFacts(r.log)+trialDetail(r)+'</article>')):note('Not measured yet','New session records for this assignment will appear here.')
 const identity=()=>row('<div class="thIdentity"><span class="avatar">'+client[0]+'C</span><div><strong>'+client+' Chen</strong>'+quiet(d[0]+' · Assigned to Casey Lee')+'</div></div>',btn('change','Change example discipline','linklike','sliders-horizontal'))
 function tabs(){
  const keys=['client','goals','proposals'].includes(ctx.page)?['client','goals','proposals']:['notes','reports','input'].includes(ctx.page)?['notes','reports','input']:[]
  return keys.length?'<nav class="switches" aria-label="Related views">'+keys.map(k=>btn('go:'+k,pages[k][0],'','',k===ctx.page?'aria-pressed="true"':'aria-pressed="false"')).join('')+'</nav>':''
 }
 function chooser(){return card('Example assignments','sliders-horizontal',quiet('Choose a different example to inspect its tools. Each discipline has a separate record. A real assignment sets your access.'),'<div class="thOptions">'+Object.entries(disciplines).map(([key,a])=>btn('disc:'+key,a[0],'',a[1],'aria-pressed="'+(disc===key)+'"')).join('')+'</div>',btn('back','Return without changes'))}
 function access(){
  if(sub==='end')return card('Review the end of access','calendar-check',quiet('This example ends the current assignment. Saved records stay with the responsible organization. Private views and open drafts close.'),actions(btn('back','Keep assignment'),primary('expire','End example assignment')))
  if(sub==='decline'||sub==='accept')return card(sub==='accept'?'Confirm this assignment':'Decline this assignment?', 'badge-check',quiet(sub==='accept'?'Casey Lee will have access to the assigned goals and session records through December 16.':'No learner details will be shared. The coordinator will see the decision.'),actions(btn('back','Go back'),primary(sub==='accept'?'accepted':'declined',sub==='accept'?'Confirm acceptance':'Confirm decline')))
  if(flags.state==='declined')return card('Assignment declined','mail-check',quiet('No learner access was granted.'),actions(btn('reset-access','Try the invitation again'),btn('exit','Return to review')))
  if(flags.state==='accepted')return card('Assignment active','badge-check',note(client+' Chen · '+d[0],'Casey Lee · December 9 to 16, 2026. Access ends with the assignment.'),list(['Assigned goals, current supports and permitted work','Session records for this discipline','Shared education plan goal and input request']),actions(primary('go:client','Open client'),btn('end','Preview assignment ending'),btn('exit','Return to review')))
  return card('Therapy assignment','mail',badge('Invitation preview'),quiet('Casey Lee · '+d[0]+' · December 9 to 16, 2026'),h3('What this assignment includes'),list(['The assigned goal and communication supports','Relevant work and session records','A request for input on a shared education goal']),note('Before you accept','Learner details remain hidden. An invitation applies only to this assignment.'),actions(btn('accept','Accept assignment'),btn('decline','Decline assignment')),btn('exit','Return to review','linklike'))
 }
 function work(){
  const isTeen=client==='Jordan',clinical=disc!=='speech'
  return card('What '+client+' did','folder-open',clinical?quiet('Work for this assignment will appear after a session.'):stack(
   row(badge('Echo · Communication'),quiet('Dec 8 · Studio activity')),
   h3(isTeen?'Request a change of pace':'Ask for another turn'),
   '<div class="thBoard" aria-label="Completed work">'+(isTeen?['Please','slow down']:['My','turn','please']).map((t,i)=>'<span>'+ico(['message-circle','hand','heart'][i],24)+e(t)+'</span>').join('')+'</div>',
   quiet('The learner arranged the message with symbols. Speaking was optional.'),
   '<details><summary>Review the steps and help used</summary>'+rows('Dec 8 · Studio actions',['Action','Help used'],[['Chose a message','Did it alone'],['Ordered the symbols','With a visual cue'],['Shared the message','Did it alone']])+'</details>',
   btn('preview','Open learner view','','eye')),
   clinical&&recent()?trialDetail(recent()):'')
 }
 function evidence(){
  const r=recent()
  if(r)return card('Response to supports','chart-no-axes-combined',badge(client+' · Therapist recorded · '+dated),h3(r.name),trialFacts(r.log),quiet('A later check for this activity has not been recorded.'),go('reports','Review progress'))
  if(disc!=='speech')return card('Response to supports','chart-column',quiet(client+' · Not measured yet.'),go('session','Plan a session'))
  const teen=client==='Jordan'
  return card('Response to supports','chart-column',badge('Measured in Studio'),'<p>'+client+' used a symbol board. '+(teen?'Three of four messages were independent on Dec 8.':'Two of four messages were independent on Dec 8.')+'</p>',
  rows('Making a request · Same board and task',['Date','Alone','Prompt','Model'],[['Dec 5',teen?2:1,2,teen?0:1],['Dec 8',teen?3:2,1,teen?0:1]]),
  quiet('A later check without practice has not been measured yet.'),
  ctx.professional?quiet('Four opportunities per observation. Prompt counts exclude modelled responses.'):'')
 }
 function home(){
  const pending=!!data.session
  const schedule=(p)=>{const sel=p===client,scopeHere=store.people[p],type=scopeHere?.discipline||'speech',item=scopeHere?.disc[type]
   return '<div class="thVisit"><div class="thTime">'+(p==='Alex'?'9:30 am':'1:15 pm')+'</div><div><strong>'+p+' Chen</strong>'+quiet(disciplines[type][0]+' · '+(item?.session?'In progress':item?.records.length?'Recorded':'Planned'))+'</div>'+btn('pick:'+p,sel?'View '+p:'Open '+p,'','chevron-right')+'</div>'}
  return '<section class="snapshot"><span class="snapicon">'+ico('message-circle',24)+'</span><div><h2>Today’s check-in</h2><p>'+client+' has '+(pending?'a session in progress.':recent()?'a saved session.':'a planned session.')+' '+other+' has a separate appointment. Check in with each learner when you meet.</p></div>'+go('calendar','Calendar','','calendar-days')+'</section>'+
   grid(stack(card('Today’s appointments','calendar-days',quiet('Your active assignments · Select a client for details.'),schedule('Alex'),schedule('Jordan')),evidence()),
   stack(card('What needs me','clipboard-list',badge(client+' Chen'),h3(pending?'Complete the session record':data.input?'Input recorded':'Share an observation'),quiet(pending?'Your current trials are saved in this tab.':data.input?'The team has your example contribution.':'The school team requested input about a shared goal.'),pending?go('session','Resume session','primary'):data.input?go('reports','View session reports','primary'):go('input','Review request','primary'),entry('Session notes',data.notes.length?data.notes.length+' saved in this discipline.':'No notes recorded for this assignment.',go('notes','Notes','linklike'))),
   card('Assignments','badge-check',quiet('Open an invitation or check how access ends.'),go('access','Review an invitation'),btn('change','Explore disciplines','','sliders-horizontal'))))
 }
 function profile(){
  return grid(stack(card('How to work together','user-round',quiet('Released profile summary · Current assignment'),
   h3(client==='Alex'?'Offer two choices at once.':'Offer a written response first.'),
   quiet(client==='Alex'?'Use words and symbols. Wait for a selection before offering a cue.':'Keep the keyboard available. Allow time to review before sharing.'),
   row(h3('Talk board'),badge('English')), '<div class="thBoard">'+symbols.map((t,i)=>'<span>'+ico(['hand-helping','plus','pause','check'][i],24)+e(t)+'</span>').join('')+'</div>',
   quiet('A gesture, a selection or speech can express the same request.'),actions(btn('preview','See learner view','','eye'),go('tools','Open tools'))),work()),
   stack(card('Current goal','target',h3(goal().name),quiet(goal().criteria),actions(go('session',data.session?'Resume session':'Plan session','primary'),go('goals','Goals'))),evidence(),card('What is shared','shield-check',quiet('Only the goal, work and supports shared for this assignment appear here.'),go('proposals','Recommend a change'),go('access','Review access'))))
 }
 function goals(){
  if(sub==='editGoal')return card('Write a therapy goal','target',quiet('Link only to a shared Individualized Education Program (IEP) goal. This does not change the plan.'),form('goal',field('name','What will the learner do?',buffer?.name||'',true)+select('link','Shared IEP goal',{none:'No link',shared:d[4]},buffer?.link||'shared')+select('metric','Measurement method',{opps:'Independent opportunities',steps:'Completed task steps',support:'Support used per opportunity'},buffer?.metric)+field('criteria','How will you know the goal was met?',buffer?.criteria||'',true),'Review goal',btn('back','Cancel')))
  if(sub==='confirmGoal')return card('Review the new goal','clipboard-check',h3(buffer.name),note('Measure',metric(buffer.metric)+' · '+buffer.criteria),quiet(buffer.link==='shared'?'Related goal · '+d[4]:'No linked plan goal.'),actions(btn('editGoal','Edit'),primary('saveGoal','Save therapy goal')))
  return grid(card('Goals for '+client,'target',...data.goals.map((g,i)=>'<article class="thHistory">'+row(h3(g.name),i===data.chosen?badge('Selected',true):btn('choose:'+i,'Use this goal'))+quiet(g.link?'Shared plan goal · '+g.link:'No linked plan goal.')+note(g.metric,g.criteria)+quiet(data.records.some(r=>r.goal===g)?data.records.filter(r=>r.goal===g).length+' linked session records.':'Not measured yet.')+'</article>'),actions(primary('editGoal','Write a goal','plus'),go('session',data.session?'Resume session':'Plan session'))),stack(card('Goal progress','chart-column',quiet(goal().name),...(data.records.some(r=>r.goal===goal())?data.records.filter(r=>r.goal===goal()).map(r=>stack(h3(r.name),trialFacts(r.log),trialDetail(r))):[quiet('Not measured yet.')]),go('input','Give plan input')),card('Scope of this goal','shield-check',quiet('A therapy goal can inform the team. A change to a school plan needs a separate review.'))))
 }
 const metric=k=>({opps:'Independent opportunities',steps:'Completed task steps',support:'Support used per opportunity'})[k]
 function session(){
  const r=data.session
  if(!r&&sub==='saved')return card('Session recorded','circle-check',badge('Casey Lee · '+dated,true),h3(recent().name),trialFacts(recent().log),trialDetail(recent()),actions(go('notes','Add a note','primary'),go('reports','View report'),btn('back','Plan another session')))
  if(!r)return grid(card('Plan a session','list-checks',note('Current goal',goal().name),data.useDraft&&data.tools.description?note('Draft tool choices',data.tools.description):'',go('goals','Choose another goal','linklike'),form('plan',field('name','Activity',data.useDraft&&data.tools.target?data.tools.target:d[3])+field('steps','Task steps, one per line',d.slice(5).join('\n'),true)+quiet('Up to eight steps. The record will use this goal and these steps.'),'Start session')),
   stack(card('Before you begin','hand-heart',h3('Check in with '+client),quiet('Ask whether they are ready. Keep their way to say “stop” available. Allow time to respond.'),actions(go('tools','Discipline tools'),btn('preview','Open learner view','','eye'))),card('How to record','notebook-pen',quiet('Choose the outcome and task step. Each tap on a support level adds one opportunity. You can undo a draft entry before saving.'))))
  if(sub==='reviewSession')return card('Review the session','clipboard-check',quiet(client+' · '+d[0]+' · '+dated),h3(r.name),note('Goal',r.goal.name),trialFacts(r.log),trialDetail(r),r.abc?note('Restricted observation','The before, during and after account stays in this assignment. It is excluded from the family summary.'):'',actions(btn('back','Keep recording'),primary('finish','Confirm session record')))
  if(sub==='abc')return incidentForm(buffer||r.abc)
  if(sub==='undo')return card('Remove the last draft entry?','undo-2',quiet(describe(r,r.log.at(-1))),actions(btn('back','Keep entry'),primary('remove','Remove draft entry')))
  if(r.paused)return card('Session paused','pause',quiet('Your draft is available in this tab. You can return without starting over.'),actions(primary('resume','Resume session'),go('home','Caseload')))
  return '<div class="thLive">'+grid(stack(
    card('Record a trial','list-checks',row(badge(client+' · '+d[0]),quiet('Draft in this tab')),h3(r.name),
    select('step','Task step',r.steps,r.step),'<fieldset class="thFieldset"><legend>Outcome for the next entry</legend>'+actions(...outcomes.map((o,i)=>btn('outcome:'+i,o,'','','aria-pressed="'+(r.outcome===i)+'"')))+'</fieldset>',
    '<fieldset class="thFieldset"><legend>Tap a support level to record</legend><div class="thPrompts">'+levels.map((l,i)=>btn('trial:'+i,l,'',i===0?'circle-check':i===1?'hand':i===2?'message-circle':i===3?'eye':i===4?'hand-helping':'hand-coins')).join('')+'</div></fieldset>',
    quiet('Record what happened. No physical assistance is suggested here.'),
    disc==='behavior'?actions(btn('abc',r.abc?'Review observation':'Record before, during and after','','notebook-pen')):'',
    actions(btn('pause','Pause','','pause'),r.log.length?primary('reviewSession','Review and finish','check'):'')
    )),stack(card('This session','clipboard-list',h3(r.log.length===1?'1 recorded opportunity':r.log.length+' recorded opportunities'),
    r.log.length?stack(note('Latest entry',describe(r,r.log.at(-1))),btn('undo','Undo last entry','','undo-2'),trialFacts(r.log),trialDetail(r)):quiet('No entries yet. Choose a support level to add the first one.')),
    card('Task steps','list-ordered',...r.steps.map((s,i)=>entry((i+1)+'. '+s,r.log.some(x=>x.step===i)?r.log.filter(x=>x.step===i).length+' recorded':'Not measured yet',r.step===i?badge('Current'):btn('step:'+i,'Select step '+(i+1)))))))+'</div>'
 }
 const describe=(r,t)=>[r.steps[t.step],outcomes[t.outcome],levels[t.level]].join(' · ')
 const prevention='Aivo never recommends restraint or seclusion.'
 const incidentForm=a=>card('Restricted observation','notebook-pen',quiet('Describe only what you saw or heard. Use the designated protected route for safety concerns.'),note('Behavior support',prevention),form('incident',field('before','Before · What was happening?',a?.before||'',true)+field('during','During · What did you observe?',a?.during||'',true)+field('after','After · What happened next?',a?.after||'',true),'Review observation',btn('back','Cancel')))
 function boardPreview(){
  const messages=data.language==='Español'?{Help:'Ayuda',More:'Más',Break:'Descanso',Finished:'Terminé'}:Object.fromEntries(symbols.map(t=>[t,t]))
  return card('Talk board draft','layout-grid',quiet('Choose the language. Move a message earlier to change the order.'),select('language','Communication language',['English','Español'],data.language==='Español'?1:0),
    '<div class="thOrdering" lang="'+(data.language==='Español'?'es':'en')+'">'+data.board.map((t,i)=>row('<span>'+ico(['hand-helping','plus','pause','check'][symbols.indexOf(t)])+' '+e(messages[t])+'</span>',i?btn('up:'+i,'Move '+messages[t]+' up','','arrow-up'):badge('First'))).join('')+'</div>',
    quiet('This draft leaves the learner’s active board unchanged.'),primary('proposeBoard','Propose this order'))
 }
 function tools(){
  if(sub==='abc')return incidentForm(buffer)
  const settings={
   speech:[['method','Practice method',['Symbol selection','Gesture','Typed message','Speech if chosen']],['response','Communication partner',['Familiar adult','Peer','Staff member']]],
   occupational:[['method','Access method',['Touch','One switch','Eye gaze','Keyboard']],['sensory','Sensory preference',['Fewer items at once','Quiet space','Reduced motion','Larger spacing']]],
   physical:[['method','Access method',['One switch','Touch','Eye gaze','Partner-assisted selection']],['sensory','Sensory preference',['Quiet space','Reduced visual movement','Less background sound']]],
   counselling:[['method','Check-in format',['Written response','Symbol selection','Spoken response','Pass for now']],['response','Choice offered',['Ask for a break','Ask for help','Continue later']]],
   vision:[['method','Presentation',['High contrast','Larger text','Spoken description']],['response','Response option',['Keyboard','Voice','One switch']]],
   hearing:[['method','Communication mode',['Captions','Signed cue','Written prompt']],['response','Presentation',['Quiet setting','Visual instructions','Written summary']]]
  }
  const proposal=card('Support changes','git-pull-request',quiet('Only approved supports are active. Draft a recommendation for the person responsible.'),go('proposals','Recommend a change'))
  if(disc==='behavior')return grid(stack(card('Approved behavior supports','hand-heart',badge('Current plan · Read only'),h3('Before a transition'),quiet('Offer the break card. Wait for a response. Keep a way to pause available.'),note('Plan authority','Only the case manager can change this plan. '+prevention),go('proposals','Propose a support change')),card('Session record','list-checks',quiet('Link an observation to a planned session or record a separate incident.'),go('session',data.session?'Resume session':'Plan a session'))),card('Incident record','notebook-pen',quiet('Restricted to the assigned professional. Record what happened before, during and after an event. This is separate from the protected safety process.'),primary('abc','Record an incident','plus'),...data.incidents.map((a,i)=>'<details><summary>Observation '+(i+1)+' · '+dated+'</summary>'+abcText(a)+'</details>')))
  const opt=settings[disc]
  return grid(stack(card(d[0],'sliders-horizontal',badge('Private session draft'),form('tools',field('target',d[2],data.tools.target||d[3],true)+opt.map(([k,t,a])=>select(k,t,a,data.tools[k])).join('')+quiet('Saving a draft does not change the learner’s active settings.'),'Save tool choices'),data.tools.target?stack(note('For the next session',toolText()),actions(btn('planTools',data.session?'Open current session':'Use in a session','','list-checks'),btn('proposeTools','Recommend these choices'))):''),disc==='speech'?proposal:''),stack(disc==='speech'?boardPreview():proposal,card('Current assignment','badge-check',quiet(d[0]+' for '+client+'. Your examples for other disciplines stay separate.'),btn('change','Change example discipline','','sliders-horizontal'))))
  function toolText(){return [data.tools.target,...opt.map(([k,,a])=>a[data.tools[k]])].join(' · ')}
 }
 const abcText=a=>stack(note('Before',a.before),note('During',a.during),note('After',a.after))
 function notes(){
  const options=data.records.length?Object.fromEntries(data.records.map((r,i)=>[i,'Session '+(data.records.length-i)+' · '+r.name])):{none:'General note for this goal'}
  return grid(card('New session note','notebook-pen',badge('Casey Lee · Restricted'),quiet('Only the assigned professional can open this note. A shared summary is prepared separately.'),
   form('note',select('record','Link to',options,data.records.length?0:'none')+field('note','What did you observe?',data.draftNote||'',true)+field('next','What will you check next?',data.draftNext||'',true),'Save private note')),
   stack(card('Saved notes','notebook-text',data.notes.length?'':quiet('No notes yet for this assignment.'),
   ...data.notes.map((n,i)=>'<details><summary>Note '+(data.notes.length-i)+' · '+dated+'</summary>'+quiet(n.record)+note('Observed',n.note)+note('Next check',n.next)+'</details>')),
   card('Share only what is needed','share-2',go('reports','Prepare a summary'),go('input','Respond to a request'),go('messages','Team messages','','mail'),go('settings','Settings','','settings'))))
 }
 function reports(){
  if(sub==='shareReport')return card('Review the family summary','file-text',quiet(client+' Chen · '+dated+' · Casey Lee'),note('Recipient','Maya Chen · Verified parent'),h3(recent().goal.name),quiet(summary(recent().log)),quiet('The summary excludes trial details, private notes and incident records. Nothing leaves this example.'),actions(btn('back','Cancel'),primary('share','Confirm example sharing')))
  return grid(card('Session reports','chart-column',quiet(client+' · '+d[0]+' · '+dated),history()),stack(card('Family summary','file-text',recent()?stack(h3(recent().goal.name),quiet(summary(recent().log)),data.shared===recent()?badge('Example shared with Maya Chen',true):primary('shareReport','Review sharing')):quiet('Record a session to prepare a family summary.'),go('session','Open session')),card('Related actions','clipboard-list',go('input','Education plan input'),go('proposals','Propose a change'))))
 }
 function input(){
  if(sub==='reviewInput')return card('Review your response','clipboard-check',quiet('Casey Lee · Assigned therapist · '+dated),note('School plan team · Shared goal only',d[4]),note('Adult observation',buffer.observation),note('Suggested next step',buffer.next),quiet('No private session notes are attached. This example will not send a message.'),actions(btn('editInput','Edit response'),primary('sendInput','Confirm example response')))
  return grid(card(data.input?'Plan input recorded':'Input requested','mail',quiet('Individualized Education Program (IEP) · School plan team'),h3(d[4]),quiet('Which supports did you offer? What did you observe?'),data.input?stack(badge('Example response recorded',true),note('Your observation',data.input.observation),note('Next step',data.input.next)):form('input',field('observation','What you observed',buffer?.observation||'',true)+field('next','Suggested next step',buffer?.next||'',true),'Review response')),
   stack(card('Available evidence','folder-open',recent()?stack(h3(recent().name),quiet(summary(recent().log))):quiet('This goal has no saved session record in this example. You may report a separate observation.'),go('reports','Open records')),card('School plan review','users',quiet('Follow the separate example from the input request to implementation.'),btn('j3','Explore the plan cycle','','arrow-right'))))
 }
 function proposals(){
  if(sub==='reviewProposal')return card('Review the proposal','clipboard-check',badge('Casey Lee · Therapist proposal'),note('Change requested',buffer.change),note('Evidence · Adult report',buffer.evidence),note('Reviewer',buffer.to==='family'?'Maya Chen · Parent':'Sam Rivera · School team coordinator'),quiet('The reviewer can approve, edit or decline. An approved change still needs the required authorization before it takes effect.'),actions(btn('editProposal','Edit proposal'),primary('sendProposal','Confirm example proposal')))
  return grid(card('Recommend a change','git-pull-request',quiet('This is a proposal. Learner settings stay as they are.'),form('proposal',
   select('to','Who needs to decide?',{family:'Maya Chen · Family supports',team:'Sam Rivera · School team review'},buffer?.to||'family')+
   field('change','What should change for the learner?',buffer?.change||data.support||'',true)+field('evidence','What did you observe?',buffer?.evidence||(recent()?summary(recent().log):''),true),'Review proposal')),
   stack(card('Decision history','history',data.proposals.length?'':quiet('Nothing proposed yet. A named reviewer must decide.'),...data.proposals.map(p=>stack(badge('Awaiting '+(p.to==='team'?'school team review':'Maya Chen')),h3(p.change),quiet('Therapist observation · '+p.evidence)))),card('How review works','users',quiet('Follow a separate example through the family decision and learner view.'),btn('j2','Explore a proposed change','','arrow-right'))))
 }
 function draw(focus='',initial=false){
  current()
  const accessPage=ctx.page==='access'
  if(accessPage)ctx.isolate(true)
  const section={home,access,client:profile,goals,session,tools,notes,reports,input,proposals}[ctx.page]||home
  const activePlan=team.iepActive?.[client]
  const content=sub==='change'?chooser():sub==='checkIncident'?card('Review the restricted record','clipboard-check',abcText(buffer),quiet(prevention),actions(btn('editIncident','Edit observation'),primary('saveIncident','Confirm restricted record'))):section()
  host.className='thLab'+(accessPage?' thIsolated':'')+(ctx.professional?' thPro':'')
  host.innerHTML=(accessPage?'<h1 class="sr">Therapy assignment</h1>':ctx.page==='home'?'':identity()+tabs())+
   (activePlan&&['client','input'].includes(ctx.page)?note('Shared support · Version '+activePlan.version,activePlan.help):'')+
   '<div role="status" class="thStatus" aria-live="polite">'+(notice?ico('circle-check',20)+e(notice):'')+'</div>'+content+
   (accessPage?quiet('Fictional invitation · No live access changes'):'')
  if(!initial){
   const target=(focus&&host.querySelector('[data-th="'+focus+'"]'))||host.querySelector('h2')
   if(target?.focus)target.focus({preventScroll:!!focus})
  }
 }
 function show(next='',msg='',focus=''){sub=next;notice=msg;draw(focus)}
 function act(cmd){
  const [k,v]=cmd.split(':'),i=Number(v),r=data.session
  if(k==='go'){if(ctx.page==='access')ctx.isolate(false);return ctx.go(v)}
  if(k==='pick')return ctx.pick(v,'client')
  if(k==='exit'){ctx.isolate(false);return ctx.exit()}
  if(k==='preview')return ctx.preview('echo')
  if(k==='j2'||k==='j3')return ctx.journey(k,'therapist')
  if(k==='back'){buffer=null;return show()}
  if(k==='change'){buffer=null;return show('change')}
  if(k==='disc'&&Object.hasOwn(disciplines,v)){scope.discipline=v;buffer=null;return show('','Showing a separate '+disciplines[v][0].toLowerCase()+' assignment.')}
  if(ctx.page==='access'){
   if(['decline','accept','end'].includes(k))return show(k)
   if(k==='reset-access'){flags.state='';return show()}
   if(k==='accepted'&&sub==='accept'){flags.state='accepted';return show()}
   if(k==='declined'&&sub==='decline'){flags.state='declined';return show()}
   if(k==='expire'&&sub==='end'){
    delete store.people[client];delete store.accessDemo[client]
    ctx.isolate(false);return ctx.endAccess()
   }
   return
  }
  if(k==='editGoal')return show('editGoal')
  if(k==='saveGoal'&&sub==='confirmGoal'){
   data.goals.push({name:buffer.name,criteria:buffer.criteria,link:buffer.link==='shared'?d[4]:'',metric:metric(buffer.metric)})
   data.chosen=data.goals.length-1;buffer=null
   return show('','Therapy goal saved. '+(r?'The current session keeps its original goal.':'It is selected for the next session.'))
  }
  if(k==='choose'&&data.goals[i]){data.chosen=i;return show('',r?'The next session will use this goal.':'Goal selected.')}
  if(k==='abc'){buffer=null;return show('abc')}
  if(k==='editIncident'&&buffer)return show('abc')
  if(k==='saveIncident'&&sub==='checkIncident'&&buffer){
   if(ctx.page==='session'&&r)r.abc=buffer
   else data.incidents.unshift(buffer)
   buffer=null;return show('','Restricted observation recorded in this tab.')
  }
  if(k==='shareReport'&&recent())return show('shareReport')
  if(k==='share'&&sub==='shareReport'&&recent()){data.shared=recent();return show('','Family summary recorded in this preview. No message was sent.')}
  if(k==='editInput'||k==='editProposal')return show()
  if(k==='sendInput'&&sub==='reviewInput'&&buffer){
   data.input={...buffer,by:'Casey Lee',discipline:d[0]}
   ;(team.therapyInput??={})[client]={...data.input};buffer=null
   return show('','Response recorded for school team review.')
  }
  if(k==='sendProposal'&&sub==='reviewProposal'&&buffer){
   data.proposals.unshift({...buffer,by:'Casey Lee',decision:'pending'})
   ;(team.therapyProposal??={})[client]={...data.proposals[0]};data.support='';buffer=null
   return show('','Proposal recorded. No learner setting changed.')
  }
  if(k==='up'&&i>0&&i<data.board.length){
   const a=data.board.splice(i,1)[0];data.board.splice(i-1,0,a);return show('',a+' moved earlier.','up:'+Math.max(1,i-1))
  }
  if(k==='proposeBoard'||k==='proposeTools'){
   data.support=k==='proposeBoard'?'Try this talk board order in '+data.language+' · '+data.board.map(x=>data.language==='Español'?['Ayuda','Más','Descanso','Terminé'][symbols.indexOf(x)]:x).join(', '):data.tools.description
   return ctx.go('proposals')
  }
  if(k==='planTools'){data.useDraft=!data.session;return ctx.go('session')}
  if(ctx.page==='session'&&r){
   if(k==='pause'||k==='resume'){r.paused=k==='pause';return show()}
   if(k==='step'&&r.steps[i]){r.step=i;show('','Selected '+r.steps[i]+'.');host.querySelector('select[name="step"]')?.focus();return}
   if(k==='outcome'&&outcomes[i]){r.outcome=i;return show('','Next outcome · '+outcomes[i],cmd)}
   if(k==='trial'&&levels[i]&&!r.paused){
    if(r.steps[r.step]&&outcomes[r.outcome])r.log.push({step:r.step,level:i,outcome:r.outcome})
    return show('','Trial '+r.log.length+' saved in this draft. '+describe(r,r.log.at(-1))+'.',cmd)
   }
   if(k==='undo'&&r.log.length)return show('undo')
   if(k==='remove'&&sub==='undo'){r.log.pop();return show('','Last draft entry removed.')}
   if(k==='reviewSession'&&r.log.length)return show('reviewSession')
   if(k==='finish'&&sub==='reviewSession'&&r.log.length){
    if(r.abc)data.incidents.unshift(r.abc)
    data.records.unshift(r);data.session=null;data.useDraft=false
    return show('saved')
   }
  }
 }
 function save(id,f,el){
  if(id==='goal'){buffer=f;return show('confirmGoal')}
  if(id==='plan'&&!data.session){
   const steps=f.steps.split(/\n/).map(t=>t.trim()).filter(Boolean)
   if(steps.length>8||!steps.length){const t=el.querySelector('[name="steps"]');t.setCustomValidity('Enter one to eight steps.');t.reportValidity();return}
   data.session={name:f.name,goal:goal(),steps,step:0,outcome:0,log:[],paused:false}
   return show()
  }
  if(id==='incident'){buffer=f;return show('checkIncident')}
  if(id==='note'){
   data.notes.unshift({...f,record:data.records[Number(f.record)]?.name||goal().name})
   data.draftNote='';data.draftNext=''
   return show('','Private note saved for this assignment.')
  }
  if(id==='tools'){
   f.description=[f.target,...Array.from(el.querySelectorAll('select')).map(n=>n.selectedOptions[0].textContent)].join(' · ')
   data.tools=f;return show('','Tool choices saved in this tab.')
  }
  if(id==='input'){buffer=f;return show('reviewInput')}
  if(id==='proposal'){buffer=f;return show('reviewProposal')}
 }
 host.addEventListener('click',ev=>{
  const b=ev.target.closest('button[data-th]');if(!b||!host.contains(b))return
  ev.preventDefault();act(b.dataset.th)
 },{signal})
 host.addEventListener('change',ev=>{
  const n=ev.target,i=Number(n.value)
  if(n.name==='step'&&data.session?.steps[i]){data.session.step=i;show('','Selected '+data.session.steps[i]+'.');host.querySelector('select[name="step"]')?.focus()}
  if(n.name==='language'){data.language=i?'Español':'English';show('','Draft language updated.');host.querySelector('select[name="language"]')?.focus()}
 },{signal})
 host.addEventListener('input',ev=>{
  const el=ev.target;el.setCustomValidity?.('')
  if(el.name==='note')data.draftNote=el.value
  if(el.name==='next'&&ctx.page==='notes')data.draftNext=el.value
 },{signal})
 host.addEventListener('submit',ev=>{
  ev.preventDefault();const el=ev.target
  for(const n of el.querySelectorAll('[required]'))if(!n.value.trim()){n.setCustomValidity('Enter a short description.');n.reportValidity();return}
  const fields=Object.fromEntries([...new FormData(el).entries()].map(([k,v])=>[k,String(v).trim()]))
  save(el.dataset.thForm,fields,el)
 },{signal})
 draw('',true)
 return ()=>{ctrl.abort();if(ctx.page==='access')ctx.isolate(false)}
}
window.CircleModules.therapist={pages,nav,mount}
})()
