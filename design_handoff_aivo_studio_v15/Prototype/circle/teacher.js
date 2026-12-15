/* Classroom register. All records and transitions are fictional review data. */
(()=>{
'use strict'
const pages={
 home:['My class','school'],setup:['Class setup','link-2'],student:['Student overview','user-round'],plan:['Weekly plan','calendar-days'],teach:['Teach a lesson','presentation'],assign:['Assignments and review','clipboard-check'],supports:['Classroom supports','hand-heart'],input:['Teacher input','notebook-pen'],reports:['Learning reports','file-chart-column']
}
const nav=[['home','Class','school'],['student','Student','user-round'],['plan','Plan','calendar-days'],['teach','Teach','presentation'],['assign','Check','clipboard-check']]
const e=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const ic=(k,n=20)=>k?window.ico(k,n):''
const b=(cmd,t,k='',cl='')=>'<button type="button" data-tc="'+e(cmd)+'" class="'+cl+'">'+ic(k,18)+e(t)+'</button>'
const primary=(c,t,k)=>b(c,t,k,'primary')
const navBtn=(id,label,icon)=>b('go:'+id,label,icon)
const cap=(t,k)=>'<div class="feature">'+ic(k,22)+'<h2 tabindex="-1">'+e(t)+'</h2></div>'
const sub=t=>'<p class="subtle">'+e(t)+'</p>'
const txt=t=>'<p>'+e(t)+'</p>'
const h=t=>'<h3>'+e(t)+'</h3>'
const wrap=(cl,...s)=>'<div class="'+cl+'">'+s.join('')+'</div>'
const card=(t,k,...s)=>'<section class="sheet">'+cap(t,k)+s.join('')+'</section>'
const actions=(...s)=>wrap('tc-actions',...s)
const spread=(...s)=>wrap('tc-spread',...s)
const flow=(...s)=>wrap('tc-flow',...s)
const aside=(...s)=>wrap('tc-flow tc-aside',...s)
const cols=(...s)=>wrap('tc-cols',...s)
const pair=(...s)=>wrap('tc-pair',...s)
const entry=(...s)=>wrap('tc-entry',...s)
const slot=(...s)=>wrap('tc-slot',...s)
const sample=(...s)=>wrap('tc-example',...s)
const chip=(text,k='dot',cl='')=>'<span class="tc-chip '+cl+'">'+ic(k,17)+e(text)+'</span>'
const good=t=>chip(t,'circle-check','good')
const muted=t=>chip(t,'minus','neutral')
const wait=t=>chip(t,'clock','amber')
const cue=(title,copy,k='info',cl='')=>wrap('tc-cue '+cl,ic(k),'<div><p><strong>'+e(title)+'</strong></p>'+txt(copy)+'</div>')
const data=rows=>'<dl class="tc-facts">'+rows.map(([a,v])=>'<div><dt>'+e(a)+'</dt><dd>'+e(v)+'</dd></div>').join('')+'</dl>'
const field=(key,label,values,selected)=>'<label class="tc-field">'+e(label)+'<select name="'+key+'">'+values.map(value=>{let [k,t]=Array.isArray(value)?value:[value,value];return '<option value="'+e(k)+'"'+(selected===k?' selected':'')+'>'+e(t)+'</option>'}).join('')+'</select></label>'
const note=(key,label,val='',required=true)=>'<label class="tc-field">'+e(label)+'<textarea name="'+key+'" rows="3" dir="auto" maxlength="640"'+(required?' required':'')+'>'+e(val)+'</textarea></label>'
const input=(key,label,val)=>'<label class="tc-field">'+e(label)+'<input type="text" maxlength="110" dir="auto" required name="'+key+'" value="'+e(val)+'"></label>'
const check=(key,label,required=false,checked=false)=>'<label class="tc-check"><input type="checkbox" name="'+key+'"'+(required?' required':'')+(checked?' checked':'')+'>'+e(label)+'</label>'
const submit=(key,body,label,back='back',btn='Cancel')=>'<form data-tcf="'+key+'">'+body+actions(back?b(back,btn):'','<button type="submit" class="primary">'+e(label)+'</button>')+'</form>'
const tabs=(id,list,at)=>'<div class="tc-switch" role="group" aria-label="'+e(id==='view'?'Section':'Filter')+'">'+list.map(([k,t])=>'<button type="button" data-tc="'+id+':'+k+'" aria-pressed="'+(k===at)+'">'+e(t)+'</button>').join('')+'</div>'
const table=(title,heads,rows)=>'<table class="tc-table" role="table"><caption>'+e(title)+'</caption><thead role="rowgroup"><tr role="row">'+heads.map(v=>'<th role="columnheader" scope="col">'+e(v)+'</th>').join('')+'</tr></thead><tbody role="rowgroup">'+rows.map(row=>'<tr role="row">'+row.map((cell,i)=>i?'<td role="cell"><span class="tc-label" aria-hidden="true">'+e(heads[i])+'</span><div class="tc-value">'+cell+'</div></td>':'<th scope="row" role="rowheader">'+cell+'</th>').join('')+'</tr>').join('')+'</tbody></table>'
const item=(title,body,k='book-open',tone='')=>wrap('tc-art',wrap('tc-glyph '+tone,ic(k,30)),'<div>'+h(title)+txt(body)+'</div>')
const banner=(title,body,button='',pending=false)=>'<section class="snapshot'+(pending?' tc-open':'')+'"><div class="snapicon">'+ic(pending?'hand-heart':'circle-check',26)+'</div><div><h2 tabindex="-1">'+e(title)+'</h2>'+txt(body)+'</div>'+button+'</section>'
const pupils={
 Alex:{letter:'AC',skill:'Find the main idea',math:'Compare decimals',read:3,mathLevel:5,level:5,target:'Compare two viewpoints on one event.',mathGoal:'Compare tenths and hundredths.',next:'Read two short reports about the same event. Compare their main ideas.',mathNext:'Use a number line to compare two prices.',work:'Our robot at the school fair',example:'The robot drove in a straight line.',evidence:'Alex marked the result of a repair and grouped details under the main idea.',progress:'Alex found the main idea independently in 3 of 6 tries.',readData:[3,2,1],mathData:[4,1,1],later:'Alex compared decimals independently twice and once with a prompt three days later.',returned:'After a break, Alex found the main idea once independently, once with a prompt and once after a model.',supports:['Show one short section at a time.','Read the directions aloud.','Let Alex point to the key sentence.'],method:'Tap, then place. Keep words and symbols together.',goal:'Find the main idea independently in five of six tries.',fix:'Sharing a whole',old:'One third of the whole',correct:'One fourth of the whole'},
 Jordan:{letter:'JC',skill:'Read words with ai and ay',math:'Graph a quadratic',read:2,mathLevel:10,level:10,target:'Analyze how a flashback changes a story.',mathGoal:'Factor a quadratic and plot both zeros.',next:'Use concert notes for word practice. Offer an age-appropriate story to listen to.',mathNext:'Connect the factors to points on a graph.',work:'On the way to a show',example:'train · rain · wait    /    play · day · stay',evidence:'Jordan grouped words from a concert notice and read a travel update.',progress:'Jordan read vowel patterns independently in 4 of 6 tries.',readData:[4,1,1],mathData:[3,2,1],later:'Jordan read the same vowel patterns independently twice and once after a model four days later.',returned:'Jordan returned to graphing independently once and after a model once.',supports:['Use concert notes and sound tiles.','Keep keyboard entry available.'],method:'Choose a tile or use the keyboard. Allow time to review.',goal:'Read words with ai and ay independently in five of six tries.',fix:'The concert set list',old:'One half of the set',correct:'One quarter of the set'}
}
const lessons={
 report:['Our robot at the school fair','Find the main idea','sage','Mark the sentence that explains the repair.'],
 share:['Share a whole','Divide a whole into equal parts','nova','Divide a strip into equal parts.'],
 compare:['Compare two reports','Compare two viewpoints','sage','Collect one piece of evidence from each report.']
}
const groupNames={all:'Whole class',reading:'Reading group',math:'Math group'}
const options=obj=>Object.entries(obj).map(([k,v])=>[k,Array.isArray(v)?v[0]:v])
const links=rows=>wrap('tc-cardlinks',...rows.map(([k,t,ico])=>navBtn(k,t,ico)))
const safeName=name=>Object.hasOwn(pupils,name)?name:'Alex'
function mount(root,ctx){
 const n=safeName(ctx.person),p=pupils[n],d=ctx.state
 const person=(d.people??={})[n]??={records:[],notes:[],readCorrection:false}
 const assignedPlan=()=>ctx.shared?.iepActive?.[n]
 const group=()=>d.course||'Learning studio · A'
 const reviewCount=()=>d.marks.filter(x=>x.status==='Needs review').length
 const t=list=>list.map(x=>String(x)).join(' · ')
 d.added??=[]
 d.plans??=[{day:'Mon',key:'report',text:'Find evidence in a short report.',status:'Taught'},{day:'Wed',key:'share',text:'Divide one strip into equal parts.',status:'Planned'}]
 d.marks??=[{name:'Alex',key:'report',type:'Assignment',title:'Robot team report',artifact:pupils.Alex.example,detail:'The response includes a detail. Check whether it explains the main idea.',support:'With a prompt',status:'Needs review'},{name:'Jordan',key:'share',type:'Quiz',title:'Equivalent parts',artifact:'Two halves cover one whole.',detail:'The halves are the same size.',support:'Did it alone',status:'Returned',mark:'Meets the goal',feedback:'Your two pieces are equal. Try showing fourths.'}]
 d.jobs??=[]
 const roster=()=>['Alex','Jordan','Mina','Theo',...d.added]
 const groupFor=key=>key==='reading'?['Alex','Mina']:key==='math'?['Jordan','Theo']:roster()
 const scope=(who)=>'<span class="avatar" aria-hidden="true">'+(pupils[who]?.letter||who[0])+'</span><strong>'+e(who)+'</strong>'
 const heading=(who)=>wrap('tc-name',scope(who))
 const abort=new AbortController(),signal=abort.signal
 let mode='',draft={},flash='',problem='',isolated=false
 const showPage=(id)=>ctx.go(id)
 const setIsolated=x=>{if(isolated!==x){isolated=x;ctx.isolate(x)}}
 function set(step='',notice=''){mode=step;flash=notice;problem='';render()}
 function warn(copy){problem=copy;render()}
 function receipt(title,body,go,label){return wrap('tc-centered',card(title,'circle-check',body,actions(primary(go,label))))}
 function actionReview(title,info,summary,cmd,label,back='back',backLabel='Go back'){
  return wrap('tc-centered',card(title,'clipboard-check',summary,sub(info),actions(b(back,backLabel),primary(cmd,label,'check'))))
 }
 const common=()=>actions(navBtn('setup','Class setup','settings-2'),navBtn('reports','Reports','file-chart-column'),navBtn('calendar','Calendar','calendar-days'),navBtn('messages','Messages','mail'))
 const rowNames=()=>roster().map((name,i)=>{
  const status=i===0?d.helpClosed?'Checked in':d.helpSeen?'With teacher':'Asked for an adult':i===1?d.guided?'Cue offered':'Needs help':i===3?'Finished':'Not measured yet'
  const learned=i===0?'Found the main idea':i===1?'Grouped vowel patterns':i===3?'Shared a whole equally':'Not measured yet'
  const detail=i===0?'3 alone · 2 prompted · 1 shown':i===1?'4 alone · 1 prompted · 1 shown':i===3?'2 alone · 1 prompted':'Waiting for a first activity'
  const order=i===0&&!d.helpClosed?0:i===1&&!d.guided?1:i===2||i>=4?2:3
  return {name,status,learned,detail,order}
 })
 function home(){
  if(mode==='contact')return card('School request · Alex','hand-heart',chip(d.helpClosed?'Closed':d.helpSeen?'Acknowledged':'Delivered','bell'),data([['When','Dec 9 · 10:12 AM'],['Delivered to','Sam Rivera · Supervising teacher']]),txt('Alex asked for an adult during a lesson. Check in with Alex in person.'),d.helpSeen?txt('10:13 AM · Sam acknowledged the request.'):sub('Acknowledging tells Alex you received the request.'),d.helpClosed?txt('10:17 AM · Sam closed the request after checking in.'):d.helpSeen?submit('closeHelp',check('met','I checked in with Alex in this example.',true),'Close request'):actions(b('back','Back to class'),primary('claim','Acknowledge request')),d.helpClosed?b('back','Back to class'):'',b('journey:j4','Review the shared help journey','users'))
  if(mode==='guide')return card('Help Jordan get started','hand-helping',item('Reading · Vowel patterns','Jordan asked for help sorting the sound tiles.','book-open','green'),txt('Give Jordan time to move a tile. Offer one cue if needed.'),submit('guide',field('cue','Choose a classroom cue',['Look for the two letters together.','Listen to the word again.','Compare two tiles.']),'Offer cue in preview'))
  if(mode==='basic'&&draft.name==='Mina')return cols(card('Mina · Class summary','user-round',muted('Not measured yet'),txt('There is no direct sample yet. Keep classroom supports available during the first activity.'),h('504 plan · Classroom instructions'),txt('A 504 plan describes support for access at school. Only assigned instructions are shown.'),sample(h('During independent reading'),txt('Offer the passage in large print. Allow a pause between sections.')),actions(b('back','Back to class'),primary('go:teach','Plan a class activity'))),
   card('Record classroom support','clipboard-check',d.minaSupport?good('Provided · Dec 9')+txt('Sam Rivera · '+d.minaSupport)+sub('Adult report · Progress has not been measured yet.'):submit('minaSupport',field('provided','What did you offer?',['Large print','Pause between sections','Large print and a pause'])+check('confirmed','I offered this support in the example.',true),'Record support','back','Cancel')))
  if(mode==='basic')return card(draft.name+' · Class summary','user-round',draft.name==='Theo'?good('Completed a first activity'):muted('Not measured yet'),txt(draft.name==='Theo'?'Theo shared a whole equally twice alone and once with a prompt.':'There is no direct sample yet. Offer a first activity before choosing a starting point.'),actions(b('back','Back to class'),primary('go:teach','Plan a class activity')))
  const all=rowNames(),order=d.order||'need',filter=d.filter||'all'
  const visible=all.filter(x=>filter==='all'||(filter==='needs'?x.order<2:x.order===2))
  visible.sort((x,y)=>order==='name'?x.name.localeCompare(y.name):order==='activity'?x.learned.localeCompare(y.learned):x.order-y.order)
  const rows=visible.map(x=>[Object.hasOwn(pupils,x.name)?b('pick:'+x.name,x.name,'user-round','tc-textbtn'):heading(x.name),
    x.order===0?chip(x.status,'hand','amber'):x.order===1?chip(x.status,'message-circle','amber'):x.order===2?muted(x.status):good(x.status),
    '<strong>'+e(x.learned)+'</strong><span class="tc-note">'+e(x.detail)+'</span>',
    x.name==='Alex'?b('contact',d.helpClosed?'See response':'Check in','hand-heart'):x.name==='Jordan'?b(d.guided?'pick:Jordan':'guide',d.guided?'See work':'Offer a cue','lightbulb'):b('basic:'+x.name,'View summary','eye')])
  return banner(d.helpClosed?'No open requests for an adult':d.helpSeen?'Alex is waiting for your check-in':'Alex asked for an adult',d.helpClosed?'Sam checked in with Alex at 10:17 AM.':'School · Delivered to Sam Rivera at 10:12 AM.',b('contact',d.helpClosed?'See response':'Respond','hand-heart'),!d.helpClosed)+
   card(group(),'school',spread(txt('Three learners showed a skill this week. '+(all.length===4?'One still needs a first check.':(all.length-3)+' still need a first check.')),b('go:setup','Manage class','users-round')),
    spread(tabs('filter',[['all','All · '+all.length],['needs','Needs me · '+all.filter(x=>x.order<2).length],['first','First check · '+(all.length-3)]],filter),
    field('order','Sort by',[['need','Who needs me'],['name','Learner name'],['activity','Skill']],order)),
    rows.length?table('Today · Dec 9, 2026 · School activity only',['Learner','Check-in','What they learned','Next step'],rows):cue('No one is waiting','Open All to see the rest of the class.','circle-check','ok'))+
   pair(card('Teach next','presentation',item(lessons[d.live?.key||d.plans.find(x=>x.status==='Planned')?.key||'report'][0],d.live?'A lesson is open for '+groupNames[d.live.group].toLowerCase()+'.':'Start a lesson with the class or a smaller group.','panels-top-left'),actions(primary('go:teach',d.live?'See live lesson':'Open lesson','play'),navBtn('plan','Weekly plan','calendar-days'))),
   card('What needs review','clipboard-check',txt(reviewCount()===1?'One submission needs a teacher decision.':reviewCount()?reviewCount()+' submissions need a teacher decision.':'All submitted work has been reviewed.'),actions(navBtn('assign','Open review queue','clipboard-check'),navBtn('input','Teacher input','notebook-pen'))))+common()
 }
 function setup(){
  if(mode==='invite')return actionReview('Review the assignment','This is a separate example assignment. No student records are shown before acceptance.',data([['School','Lakeview School'],['Role','Assigned teacher'],['Scope','Class instruction and assigned work'],['End','At the end of the school assignment']]),'accept','Accept assignment','decline','Decline')
  if(mode==='declined')return receipt('Assignment declined',txt('No access was added. Your existing class is unchanged.'),'back','Return to class setup')
  if(mode==='link'||mode==='fix')return card(mode==='fix'?'Report a wrong class link':'Link a class from your school','link-2',
   sub('Lakeview School · School roster preview. Only classes assigned to Sam Rivera are available.'),
   submit('link',field('course','School class',['Learning studio · A','Reading workshop · B'].filter(k=>mode!=='fix'||k!==group()),draft.course)+(mode==='fix'?field('reason','Reason',['The section is incorrect','The term changed','The roster does not match']):'')+check('checked','I checked the class and term for Fall 2026.',true),'Review link'))
  if(mode==='linkReview')return actionReview(draft.fix?'Review the correction request':'Review the class link',draft.fix?'A school reviewer must verify this correction. A request grants no new access.':'Use the school’s assigned class. This example links the same four students in another section.',data([['School','Lakeview School'],['Class',draft.course],['Term','Fall 2026'],['Teacher','Sam Rivera'],...(draft.fix?[['Reason',draft.reason]]:[])]),'linkConfirm',draft.fix?'Request correction':'Confirm class link',draft.fix?'fix':'link','Edit')
  if(mode==='add')return card('Add a learner from the roster','user-round-plus',sub('Only verified assignments in this example appear here.'),submit('add',field('learner','Assigned learner',['Lina','Ira'].filter(x=>!d.added.includes(x)))+check('match','I verified the learner and section.',true),'Review learner'))
  if(mode==='addReview')return actionReview('Review learner link','The learner will appear in the class when the link is confirmed.',data([['Learner',draft.learner],['Class',group()],['School','Lakeview School'],['Assignment','Current']]),'confirmAdd','Add to class','add','Edit')
  return cols(flow(card('Lakeview School','school',spread(h(group()),good('Linked')),data([['Teacher','Sam Rivera'],['Term','Fall 2026'],['Students',roster().length],['Source','School roster']]),d.pending?cue('Waiting for school review','Requested section · '+d.pending.course+'. The new roster stays closed until the school confirms.','clock')+actions(b('verified','Preview school verification','shield-check'),b('cancelFix','Withdraw request')):actions(primary('link','Link a class','link-2'),b('fix','Report a wrong link','link-2-off'))),
  card('Assigned learners','users',txt(roster().join(' · ')),d.added.length<2&&!d.pending?actions(b('add','Add a learner','user-round-plus')):sub(d.pending?'Wait for the school to check the link.':'All students on this example roster are linked.'),actions(navBtn('home','View class','school')))),
  aside(card('School team','user-round-plus',txt('Connect a parent from the school roster or invite a colleague who serves this learner.'),actions(primary('district','School invitations','mail'))),
  card('Teacher assignment','badge-check',d.accepted?good('Example accepted'):wait('Invitation example'),txt('You can review what a new assignment allows before accepting.'),d.accepted?b('link','Choose a section','link-2'):b('invite','Review teacher invitation','mail-open'))))
 }
 const evidence=()=>table('Measured practice · Dec 3–9, 2026',['Skill','Alone','With a prompt','Shown how'],[[p.skill,...p.readData],[p.math,...p.mathData]].map(row=>row.map(e)))
 const showSupports=()=>[...p.supports,...(assignedPlan()?.help?[assignedPlan().help]:[])]
 const goals=()=>pair(...[['Reading',p.read,p.skill,p.target,p.next],['Math',p.mathLevel,p.math,p.mathGoal,p.mathNext]].map(([k,w,skill,target,next])=>slot(h(k),chip('Working at Grade '+w,'target'),txt(skill),h('Grade '+p.level+' goal'),txt(target),wrap('tc-divide',sub('Next step'),txt(next)))))
 const supportLinks=()=>links([['supports','Classroom requirements','hand-heart'],['input','Record an observation','notebook-pen'],['reports','Progress report','file-chart-column']])
 function student(){
  if(mode==='replay')return actions(b('back','Back to student','arrow-left'))+'<div data-tc-replay></div>'
  if(mode==='fixWork')return card('Lesson correction · Nova','file-check-2',item(p.fix,'Lesson on Dec 7 · Corrected Dec 8.','book-open'),data([['Earlier caption',p.old],['Corrected caption',p.correct]]),txt('One of four equal parts is one fourth. The original response stays on file. Review of any effect on progress is pending.'),actions(b('back','Back to student'),person.readCorrection?good('Reviewed'):primary('ackFix','Mark reviewed')))
  return banner(n+' · '+(n==='Alex'&&!d.helpClosed?'Check-in requested':'No open request for an adult'),p.progress,n==='Alex'&&!d.helpClosed?b('go:home','Review request','hand-heart'):b('go:reports','Progress report','file-chart-column'),n==='Alex'&&!d.helpClosed)+
   cols(flow(card('What '+n+' learned','book-open',evidence(),txt(p.later),txt(p.returned),actions(b('journey:j7','Review the return after a break','history'))),
   card('Working level and goal','target',goals(),sub('Science · Not measured yet. Check the skill before choosing a starting level.'))),
   aside(card('Recent work','folder-open',item(p.work,p.evidence,'book-open','green'),sample(sub('Learner work · Dec 9'),h(p.example)),actions(n==='Alex'?primary('replay','Replay saved work','history'):b('go:assign','Review submissions','clipboard-check'),b('preview:sage','Preview Sage','eye'))),
   card('In class','hand-heart',txt(p.method),txt(showSupports()[0]),supportLinks()),
   card('Lesson correction','file-check-2',person.readCorrection?good('Reviewed'):wait('Ready for review'),h(p.fix),actions(b('fixWork','View correction')))))
 }
 function plan(){
  const status=k=>d.plans.some(x=>x.key===k&&x.status==='Taught')?'Taught':d.plans.some(x=>x.key===k)?'Planned':'Not covered'
  const days=['Mon','Tue','Wed','Thu','Fri']
  if(mode==='edit')return card(draft.suggest?'Edit the proposed activity':'Plan an activity','calendar-plus',
    submit('plan',field('day','Teaching day',days,draft.day)+field('key','Syllabus objective',Object.entries(lessons).map(([k,l])=>[k,l[1]]),draft.key)+note('text','What I will teach',draft.text||''),'Review activity'))
  if(mode==='planReview')return actionReview('Review the teaching plan','Sam Rivera decides. Adding the activity to this plan does not change learner supports.',data([['Day',draft.day],['Objective',lessons[draft.key][1]],['Teacher activity',draft.text],['Source',draft.suggest?'AI proposal · Reviewed by Sam Rivera':'Sam Rivera']]),'confirmPlan','Add to weekly plan','edit','Edit')
  if(mode==='removePlan')return actionReview('Remove this planned activity?','The syllabus and all work already collected stay in place.',txt(d.plans[draft.index].text),'removeConfirm','Remove activity')
  const planned=d.plans.slice().sort((a,b)=>days.indexOf(a.day)-days.indexOf(b.day))
  const suggestion='Compare the project goals in two short reports. Mark one detail in each.'
  return cols(flow(card('This week · Dec 7–11','calendar-days',spread(txt(group()),primary('newPlan','Add activity','plus')),
    '<div>'+planned.map(x=>entry(wrap('tc-day',wrap('tc-date','<small>'+x.day+'</small><b>'+(7+days.indexOf(x.day))+'</b>'),'<div>'+h(lessons[x.key][1])+txt(x.text)+'</div>',x.status==='Taught'?good('Taught'):b('teachPlan:'+d.plans.indexOf(x),'Teach','play')),x.status==='Taught'?'':actions(b('removePlan:'+d.plans.indexOf(x),'Remove from plan','','tc-textbtn')))).join('')+'</div>',actions(navBtn('calendar','Calendar','calendar-days'))),
   card('Syllabus coverage','list-checks',txt(Object.keys(lessons).filter(k=>status(k)==='Taught').length+' of 3 objectives taught. Planning an activity does not mark it taught.'),table('Current unit · Evidence and equal parts',['Objective','Coverage'],Object.entries(lessons).map(([k,l])=>[l[1],status(k)==='Taught'?good('Taught'):status(k)==='Planned'?chip('Planned','calendar-days'):muted('Not covered')])))),
   card('Next objective','lightbulb',d.proposal?good(d.proposal):chip('AI proposal','sparkles'),h('Compare two viewpoints'),txt(suggestion),sample(h('Evidence'),txt('The class practised finding a main idea on Monday. Comparing two reports is the next reading objective.')),sub('Sam Rivera decides. No lesson is assigned automatically.'),d.proposal?txt(d.proposal==='Declined'?'Your weekly plan is unchanged.':'Review the weekly plan before teaching.'):actions(primary('suggest','Review proposal'),b('editSuggest','Edit'),b('declineSuggest','Decline'))))
 }
 function teach(){
  const live=d.live,last=d.last
  if(mode==='launchReview')return actionReview('Review lesson launch','A group sees only its own activity. Students cannot see the class roster.',data([['Lesson',lessons[draft.key][0]],['Objective',lessons[draft.key][1]],['Audience',groupNames[draft.group]],['Students',groupFor(draft.group).join(', ')]]),'launch','Start example lesson','editLaunch','Edit')
  if(mode==='stepIn'&&live)return card('Step in for '+draft.who,'hand-heart',txt(lessons[live.key][3]),cue('Check what would help','Ask before showing a cue. The learner keeps control of their work.'),submit('intervene',field('help','Support offered',['Give time to think','Offer a visual cue','Show part of a different example','Show a complete example'])+note('message','Optional teacher note','',false),'Record support'))
  if(mode==='end'&&live)return actionReview('Finish this lesson?','Each student keeps their saved work. A cue you offered is not proof the learner used it.',data([['Activity',lessons[live.key][0]],['Audience',groupNames[live.group]],['Supports offered',live.notes.length]]),'endConfirm','Finish and review')
  if(live){
   const rows=live.names.map((who,i)=>{
    const help=live.notes.filter(a=>a.who===who).at(-1)
    return [heading(who),live.done?good('Response saved'):i===0?help?chip('Cue offered','lightbulb'):wait('Asked for help'):chip('Working','pencil'),e(help?.help||'None recorded'),b('help:'+who,'Step in','hand-heart')]
   })
   return banner('Lesson in progress',lessons[live.key][0]+' · '+groupNames[live.group],b('end','Finish lesson','flag'))+
    card('Live classroom','presentation',sub('Simulated activity · Students never see each other’s status.'),txt(lessons[live.key][3]),table('Classroom actions · This lesson',['Student','Status','Help offered','Action'],rows),actions(b('preview:'+lessons[live.key][2],'Preview tutor','eye'),live.done?good('Example responses saved'):b('progress','Show example responses','list-checks'),primary('end','Finish and review')))
  }
  if((mode==='reviewLesson'||mode==='')&&last&&!d.newLaunch){
   return banner('Lesson finished',lessons[last.key][0]+' · '+groupNames[last.group],b('newLaunch','Teach another lesson','play'))+
    cols(card('What students did','clipboard-check',txt(last.done?'Each student saved a response. Check the work before recording a result.':'No student responses were confirmed. A first check is still needed.'),table('Lesson review · Dec 9',['Learner','Saved work','Support offered'],last.names.map(who=>[heading(who),last.done?'Ready for review':'Not measured yet',e(last.notes.filter(v=>v.who===who).map(v=>v.help).join(', ')||'None recorded')])),actions(navBtn('assign','Review submissions','clipboard-check'),navBtn('plan','See coverage','list-checks'))),card('Teacher notes','notebook-pen',last.notes.length?'<div>'+last.notes.map(v=>entry(h(v.who),txt(v.help),v.text?txt(v.text):'')).join('')+'</div>':sub('No intervention was recorded.'),sub('Staff notes stay out of the learner view.')))
  }
  const key=draft.key||d.selected||d.plans.find(v=>v.status==='Planned')?.key||'report'
  return cols(card('Choose a lesson','presentation',submit('launch',field('key','Lesson',options(lessons),key)+field('group','Teach to',options(groupNames),draft.group||'all')+cue('Learner supports stay in place','Each student uses their own access settings and age-appropriate presentation.'),'Review launch','go:plan','See weekly plan')),card('Students in each group','users',data(Object.keys(groupNames).map(k=>[groupNames[k],groupFor(k).join(', ')])),actions(b('preview:sage','Preview Sage','eye'),b('preview:nova','Preview Nova','eye'))))
 }
 function assign(){
  const view=d.checkTab||'review',review=d.marks.filter(v=>v.status==='Needs review')
  if(mode==='newJob')return card('Create classwork','clipboard-plus',submit('newJob',field('type','Type',['Assignment','Quiz'],draft.type)+input('title','Title',draft.title||'Show what you noticed')+field('key','Studio activity',options(lessons),draft.key)+field('group','Assign to',options(groupNames),draft.group)+field('due','Due',['Dec 11','Dec 14','No due date'],draft.due)+sub('Students complete an activity in Studio. There is no countdown.'),'Review assignment'))
  if(mode==='publish')return actionReview('Review before assigning','This preview will list the work in your classroom. It sends no messages.',data([['Type',draft.type],['Title',draft.title],['Activity',lessons[draft.key][3]],['Audience',groupNames[draft.group]],['Due',draft.due]]),'post','Assign in preview','newJob','Edit')
  if(mode==='mark'||mode==='markReview'){
   const v=d.marks[draft.index]
   if(!v)return cue('Submission unavailable','Return to classwork and choose a current submission.')
   const saved=v.status==='Returned'
   const work=card(v.title,'folder-open',spread(heading(v.name),saved?good(v.status):wait(v.status)),txt(lessons[v.key][3]),sample(sub('Saved response'),h(v.artifact)),sub(v.detail),chip(v.support,'hand-heart'),actions(b('back','Back to work'),b('preview:'+lessons[v.key][2],'Preview tutor','eye')))
   return cols(work,saved?card('Returned to '+v.name,'circle-check',h(v.mark),txt(v.feedback),sub('Sam Rivera · Teacher feedback')):mode==='markReview'?card('Review feedback','clipboard-check',h(draft.mark),txt(draft.feedback),sub('Only '+v.name+' and permitted adults can see returned feedback. The gradebook updates after confirmation.'),actions(b('editMark','Edit'),primary('returnMark','Return work'))):
   card('Your decision','pen-line',submit('mark',field('mark','Result',['Meets the goal','Try another example','Collect more evidence'],draft.mark||'Collect more evidence')+note('feedback','Feedback for '+v.name,draft.feedback||''),'Review feedback')))
  }
  const tab=tabs('checkTab',[['review','Review · '+review.length],['posted','Assigned'],['submissions','Submissions'],['grades','Gradebook']],view)
  let body=''
  if(view==='posted')body=d.jobs.length?'<div>'+d.jobs.map((v,i)=>entry(spread(h(v.title),chip(v.type,'book-open')),txt(t([groupNames[v.group],v.due,lessons[v.key][0]])),v.received?good('An example submission arrived'):actions(b('receive:'+i,'Preview one submission','mail')))).join('')+'</div>':cue('No new assignments','Create an assignment or a quiz to see it here.')
  else if(view==='grades')body=table('Teacher decisions · Only returned work has a result',['Student','Work','Result','Details'],d.marks.map((v,i)=>[heading(v.name),e(v.title),v.status==='Returned'?e(v.mark):muted('Not graded yet'),b('mark:'+i,'View work')]))
  else{
   const list=view==='review'?review:d.marks
   body=list.length?table(view==='review'?'Responses awaiting a person’s decision':'All saved classroom responses',['Student','Submission','Review','Action'],list.map(v=>[heading(v.name),'<strong>'+e(v.title)+'</strong><span class="tc-note">'+e(v.type)+'</span>',v.status==='Returned'?good('Returned'):wait('Needs review'),b('mark:'+d.marks.indexOf(v),v.status==='Returned'?'View feedback':'Check work','eye')])):cue('All caught up','Every submitted activity has a teacher decision.','check','ok')
  }
  return card('Classwork','clipboard-check',spread(txt(group()),primary('createJob','Create assignment or quiz','plus')),tab,body,sub('Only assigned teachers can see unreleased work. A missing response is never graded as zero.'))
 }
 function supports(){
  const v=assignedPlan(),list=showSupports()
  if(mode==='record')return card('Record classroom support','clipboard-check',txt(n+' · '+(v?'Dec 16':'Dec 9')+' · Reading'),submit('support','<fieldset class="tc-checkset"><legend>What did you provide?</legend>'+list.map((x,i)=>check('item'+i,x)).join('')+'</fieldset>'+note('note','Optional observation','',false),'Save support record'))
  return cols(flow(card('What to provide for '+n,'hand-heart',chip('In use · Version '+(v?.version||2),'badge-check'),sub('Individualized Education Program (IEP) · Assigned classroom instructions only.'),...list.map(x=>wrap('tc-datum',ic('circle-check'),txt(x))),v?cue('Updated by the school team',v.help,'file-check-2','ok'):'',actions(primary('record','Record what I provided','check'),b('preview:sage','Preview Sage','eye'))),
   card('Provision history','history',person.records.length?'<div>'+person.records.map(x=>entry(h('Sam Rivera · '+x.date+' · Reading'),txt(x.list.join(' ')),x.note?sub('Teacher report · '+x.note):'')).join('')+'</div>':sub('No classroom supports recorded yet today.'),sub('A support record documents what you offered. It does not change the measured result.'))),
   aside(card('Reading goal','target',txt(p.goal),txt(p.progress),table('Dec 3–9 · Reading only',['Help used','Tries'],[['Alone',p.readData[0]],['With a prompt',p.readData[1]],['Shown how',p.readData[2]]]),actions(navBtn('input','Record an observation','notebook-pen'),navBtn('reports','Progress report','file-chart-column'))),
   card('Plan input','files',txt('Only current classroom instructions and shared goals are shown.'),actions(b('journey:j3','Follow the IEP cycle','users'),b('teacher-iep','Submit an existing plan','upload')))))
 }
 function teacherInput(){
  if(mode==='observation')return card('Record an adult observation','notebook-pen',h(p.goal),submit('observation',field('where','Setting',['Reading group','Independent work','Whole class'])+field('level','Help observed',['Did it alone','With a prompt','Was shown how','Not observed'])+note('note','What did you observe?')+sub('This goes in the class record as Sam Rivera’s observation. It does not change the measured goal.'),'Save observation'))
  if(mode==='iepInput')return card('Respond to a request for input','message-square-text',txt(n+' · Reading · Requested by the school plan team'),sample(h('What helps in class?'),txt(p.goal),txt(p.progress)),submit('iepInput',note('text','Classroom evidence and recommendation',draft.text||'')+sub('The plan team can review your response. You cannot activate a plan here.'),'Review input'))
  if(mode==='assessment')return card('Discovery · Teacher assessment','clipboard-list',txt(n+' · Sam Rivera · Classroom observations'),submit('assessment',
    field('math','What have you seen '+n+' share equally without help?',[['unknown','I have not seen this'],['pair','Two objects'],['four','Four objects'],['six','Six or more objects']],draft.math)+
    note('text','Strengths, current skills and what helps',draft.text||'')+
    sub('Proposed math observation. Adult reports may guide the first activity. Only learner responses count toward placement.'),'Review assessment'))
  if(mode==='reportReview')return actionReview(draft.kind==='assessment'?'Review the teacher assessment':'Review your IEP input','The named school team will receive this example contribution. Nothing is sent to the learner.',data([['Learner',n],['Author','Sam Rivera'],['Purpose',draft.kind==='assessment'?'Discovery preparation':'IEP team review'],...(draft.math?[['Independent sharing',({unknown:'Not observed',pair:'Two objects',four:'Four objects',six:'Six or more objects'})[draft.math]]]:[])])+sample(txt(draft.text)),'confirmInput','Confirm contribution',draft.kind,'Edit')
  return cols(flow(card('Input requested for '+n,'notebook-pen',item('Individualized Education Program (IEP)','What is working during reading?','book-open','green'),sample(h('Current goal'),txt(p.goal)),person.iepInput?good('Input submitted in preview')+txt(person.iepInput.text):actions(primary('iepInput','Answer request','pen-line')),actions(b('journey:j3','Open shared IEP cycle','users'),navBtn('supports','Classroom plan','hand-heart'))),
   card('Adult observations','messages-square',sub('Only the assigned school team can read these entries. They stay separate from measured results.'),person.notes.length?'<div>'+person.notes.map(x=>entry(h('Sam Rivera · '+x.where),chip(x.level,'notebook-pen'),txt(x.note))).join('')+'</div>':sub('No new teacher observations in this preview.'),actions(b('observation','Record an observation','plus')))),
   aside(card('Discovery assessment','compass',sub('Example request · Math'),txt('Share a classroom observation before the learner starts Discovery.'),person.assessment?good('Teacher response recorded')+txt(person.assessment.text):actions(primary('assessment','Add teacher assessment','pen-line'))),
   card('Existing IEP or 504','files',txt('An assigned teacher can provide a school plan for guardian review before Discovery.'),actions(b('teacher-iep','Submit a plan for review','upload')))))
 }
 function reports(){
  const report=()=>card(n+' · Reading and math','file-chart-column',sub('Dec 3–9, 2026 · Sam Rivera · Lakeview School'),h('Measured learning'),txt(p.progress),txt(n+' completed '+p.mathData[0]+' of 6 math activities independently.'),evidence(),h('Later checks'),txt(p.later),txt(p.returned),sub('Science · Not measured yet.'),h('Reading goal'),txt(p.goal),txt(p.next))
  if(mode==='print')return flow(wrap('tc-print-ready',report()),card('Confirm print preview','printer',sub('Only this learner’s measured learning, goal and next step will print. Check the printer destination.'),actions(b('back','Cancel'),primary('printNow','Open print dialog','printer'))))
  return cols(report(),aside(card('Report details','file-check-2',txt('One student · Instructional summary only. Private notes and unreleased work stay out.'),actions(primary('print','Review print copy','printer'),navBtn('student','See student','user-round'))),card('Class tools','school',links([['messages','Messages','mail'],['calendar','Calendar','calendar-days'],['settings','Settings','settings-2'],['resources','Resources','library-big']]))))
 }
 const screens={home,setup,student,plan,teach,assign,supports,input:teacherInput,reports}
 function render(first=false){
  const hide=ctx.page==='setup'&&['invite','declined'].includes(mode)
  setIsolated(hide)
  const body=screens[ctx.page]()
  root.innerHTML='<div class="tc'+(ctx.professional?' tc-prof':'')+'">'+(flash?'<div role="status">'+cue('Saved in preview',flash,'check','ok')+'</div>':'')+(problem?'<div role="alert">'+cue('Check your selection',problem,'info','problem')+'</div>':'')+body+'</div>'
  if(mode==='replay'&&ctx.page==='student')window.workMount(root.querySelector('[data-tc-replay]'),'teacher')
  if(!first){
    const focus=root.querySelector('[role="alert"], [role="status"],h2,button')
    if(focus){if(!focus.matches('button'))focus.tabIndex=-1;focus.focus({preventScroll:true});focus.scrollIntoView?.({block:'nearest'})}
  }
 }
 function saveDraftFromStatus(who,key,title,type,artifact){
    d.marks.unshift({name:who,key,title,type,artifact,detail:'Fictional classroom response. Check the activity before returning feedback.',support:'Help use not recorded',status:'Needs review'})
 }
 const artifact=(key,name)=>key==='share'?'The two pieces have the same length.':key==='report'?name==='Alex'?pupils.Alex.example:'The team changed the wheels.':'Both teams tested a new design. One group changed the wheels.'
 function click(ev){
  const el=ev.target.closest('button[data-tc]')
  if(!el||!root.contains(el))return
  const [cmd,id]=el.dataset.tc.split(':')
  switch(cmd){
   case 'go':return showPage(id)
   case 'pick':return ctx.pick(id,'student')
   case 'preview':return ctx.preview(id)
   case 'journey':return ctx.journey(id,'teacher')
   case 'district':case 'teacher-iep':return ctx.family(cmd)
   case 'back':draft={};return set()
   case 'filter':d.filter=id;return set()
   case 'checkTab':d.checkTab=id;return set()
   case 'basic':draft={name:id};return set('basic')
   case 'contact':case 'guide':case 'replay':case 'fixWork':case 'invite':case 'record':case 'observation':case 'print':return set(cmd)
   case 'claim':d.helpSeen=true;return set('contact','Sam acknowledged the request. Check in with Alex before closing it.')
   case 'accept':d.accepted=true;return set('','Teacher assignment accepted for Lakeview School.')
   case 'decline':return set('declined')
   case 'ackFix':person.readCorrection=true;return set('','Lesson correction reviewed.')
   case 'link':case 'fix':draft={course:draft.course||''};return set(cmd)
   case 'linkConfirm':if(mode!=='linkReview')return
    if(draft.fix){d.pending={...draft};return set('','Correction requested. Wait for school verification.')}
    d.course=draft.course;return set('','Class linked to the example school roster.')
   case 'verified':if(d.pending){d.course=d.pending.course;d.pending=null;return set('','School verification received. The corrected class is linked.')}return
   case 'cancelFix':d.pending=null;return set('','Request withdrawn. Your current class remains linked.')
   case 'add':return set('add')
   case 'confirmAdd':if(mode==='addReview'&&!d.added.includes(draft.learner)){d.added.push(draft.learner);return set('',draft.learner+' appears in the class. No result has been recorded.')}return
   case 'newPlan':draft={day:'Thu',key:'compare'};return set('edit')
   case 'suggest':case 'editSuggest':draft={day:'Fri',key:'compare',text:'Compare the project goals in two short reports. Mark one detail in each.',suggest:true};return set(cmd==='suggest'?'planReview':'edit')
   case 'edit':return set('edit')
   case 'declineSuggest':d.proposal='Declined';return set('','Sam declined this proposal. The plan is unchanged.')
   case 'confirmPlan':if(mode==='planReview'){d.plans.push({...draft,status:'Planned'});if(draft.suggest)d.proposal='Reviewed and added';return set('','Sam added the activity to the weekly plan.')}return
   case 'removePlan':draft={index:+id};return set('removePlan')
   case 'removeConfirm':if(mode==='removePlan'&&d.plans[draft.index]?.status==='Planned'){const [old]=d.plans.splice(draft.index,1);if(old.suggest)d.proposal='Removed from plan';return set('','Activity removed. The syllabus is unchanged.')}return
   case 'teachPlan':d.selected=d.plans[id].key;d.planRef=d.plans[id];d.newLaunch=true;return showPage('teach')
   case 'editLaunch':return set('launchForm')
   case 'newLaunch':d.newLaunch=true;draft={};return set('launchForm')
   case 'launch':if(mode==='launchReview'&&!d.live){d.live={key:draft.key,group:draft.group,names:[...groupFor(draft.group)],notes:[],done:false};d.newLaunch=false;return set('','Lesson opened for '+groupNames[d.live.group].toLowerCase()+'.')}return
   case 'progress':if(d.live)d.live.done=true;return set()
   case 'help':if(!d.live?.names.includes(id))return;draft={who:id};return set('stepIn')
   case 'end':if(d.live)return set('end');return
   case 'endConfirm':{
    const live=d.live
    if(!live||mode!=='end')return
    if(live.done)for(const who of live.names)saveDraftFromStatus(who,live.key,lessons[live.key][0],'Lesson',artifact(live.key,who))
    const obj=d.planRef?.key===live.key?d.planRef:d.plans.find(v=>v.key===live.key&&v.status==='Planned')
    if(obj)obj.status='Taught'
    else if(!d.plans.some(v=>v.key===live.key&&v.status==='Taught'))d.plans.push({day:'Wed',key:live.key,text:lessons[live.key][3],status:'Taught'})
    d.last=live;d.live=null;d.selected='';d.planRef=null;d.checkTab='review';d.newLaunch=false;return set('reviewLesson')
   }
   case 'createJob':draft={};return set('newJob')
   case 'newJob':return set('newJob')
   case 'post':if(mode==='publish'){d.jobs.unshift({...draft});d.checkTab='posted';return set('',draft.type+' assigned to '+groupNames[draft.group].toLowerCase()+'.')}return
   case 'receive':{
    const job=d.jobs[id];if(!job||job.received)return
    const name=groupFor(job.group)[0];job.received=true;saveDraftFromStatus(name,job.key,job.title,job.type,artifact(job.key,name));d.checkTab='review';return set('',name+' submitted an example response. It needs review.')
   }
   case 'mark':draft={index:+id};return set('mark')
   case 'editMark':return set('mark')
   case 'returnMark':if(mode==='markReview'&&d.marks[draft.index]?.status==='Needs review'){
     Object.assign(d.marks[draft.index],{mark:draft.mark,feedback:draft.feedback,status:'Returned'});d.checkTab='grades';return set('','Teacher feedback returned. The gradebook now shows your decision.')
    }return
   case 'iepInput':case 'assessment':if(mode!=='reportReview')draft={};return set(cmd)
   case 'confirmInput':if(mode==='reportReview'){
     person[draft.kind]={...draft}
     if(draft.kind==='assessment')(ctx.shared.teacherAssessment??={})[n]={math:draft.math,teacher:'Sam Rivera'}
     return set('','Sam recorded this contribution in the example. It does not activate a plan or place the learner.')
    }return
   case 'printNow':if(mode==='print')window.print();return
  }
 }
 function submitForm(ev){
  const form=ev.target,id=form.dataset.tcf
  if(!id)return
  ev.preventDefault()
  const f=Object.fromEntries(new FormData(form).entries())
  for(const field of form.querySelectorAll('input[type="text"][required],textarea[required]')){
   field.setCustomValidity(field.value.trim()?'':'Enter a short response.')
   if(!field.checkValidity()){field.reportValidity();field.addEventListener('input',()=>field.setCustomValidity(''),{once:true});return}
  }
  switch(id){
   case 'minaSupport':if(mode==='basic'&&draft.name==='Mina'&&f.confirmed){d.minaSupport=f.provided;return set('basic','Classroom support recorded for Mina.')}return
   case 'closeHelp':if(d.helpSeen&&f.met){d.helpClosed=true;return set('','Alex’s classroom request is closed.')}return
   case 'guide':d.guided=f.cue;return set('','Cue offered to Jordan. Wait for Jordan’s own response.')
   case 'link':if(f.checked){draft={...f,fix:mode==='fix'};return set('linkReview')}return
   case 'add':if(f.match){draft={...f};return set('addReview')}return
   case 'plan':draft={...draft,...f};return set('planReview')
   case 'launch':draft=f;return set('launchReview')
   case 'intervene':if(d.live&&d.live.names.includes(draft.who)){d.live.notes.push({who:draft.who,help:f.help,text:f.message});return set('','Support recorded for '+draft.who+'. The learner can keep working.')}return
   case 'newJob':draft=f;return set('publish')
   case 'mark':draft={...draft,...f};return set('markReview')
   case 'support':{
    const list=showSupports().filter((x,i)=>f['item'+i])
    if(!list.length){const box=form.querySelector('input[type="checkbox"]');box.setCustomValidity('Choose a support you provided.');box.reportValidity();form.addEventListener('change',()=>box.setCustomValidity(''),{once:true});return}
    person.records.unshift({list,note:f.note,date:assignedPlan()?'Dec 16':'Dec 9'})
    const active=assignedPlan()
    if(active?.help&&list.includes(active.help))active.provided=true
    return set('','Classroom support recorded for '+n+'.')
   }
   case 'observation':person.notes.unshift(f);return set('','Observation linked to the reading goal for '+n+'.')
   case 'assessment':case 'iepInput':draft={...f,kind:id};return set('reportReview')
  }
 }
 root.addEventListener('click',click,{signal})
 root.addEventListener('submit',submitForm,{signal})
 root.addEventListener('change',ev=>{if(ev.target.name==='order'){d.order=ev.target.value;render();root.querySelector('[name=order]')?.focus()}},{signal})
 render(true)
 return ()=>{abort.abort();if(isolated)ctx.isolate(false)}
}
window.CircleModules.teacher={pages,nav,mount}
})()
