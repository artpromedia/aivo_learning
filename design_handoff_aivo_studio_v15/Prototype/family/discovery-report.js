/* A read-only snapshot of one completed Discovery run. Only the design preview uses these illustrative service responses. */
window.discoveryReport=({s,name,key,ctx,j1,direct,teen,nav,render,button,main,form,text,pick,actions,stage,box,facts,icon,esc,manual})=>{
 const model=window.DiscoveryPreview
 const help={Independent:'Did it alone',Prompted:'With a prompt',Modelled:'Shown how',Passed:'Skipped'}
 const mode={tap:'Tap or click',keyboard:'Keyboard',scan:'Switch scanning',gaze:'Eye gaze',partner:'With a helper',aac:'AAC device',voice:'Voice'}
 const fmt=x=>x?esc(x):'Not reported'
 function generate(log,example=false){
  if(s.result)return false
  const opening=s.opening||model.seed(s,direct)
  const rows=example?model.sample(opening.start):log
  if(!Array.isArray(rows)||rows.length<4||rows.length>6||rows.some((x,i)=>!x?.obs||x.id!==model.task(i,opening.start).id))return false
  if(rows.some(x=>!x||!Object.hasOwn(help,x.support)||typeof x.what!=='string'))return false
  const a=s.intake?.a||{}
  const answer=(key,fallback='')=>Array.isArray(a[key])?a[key].join(', '):window.AIVO_PARENT.knowledge.find(x=>x.id===a[key])?.label||a[key]||fallback
  const activity=rows.map(({id,what,support,obs})=>Object.freeze({id,what,support,obs:Object.freeze({...obs})}))
  const placement=model.decision(activity)
  const requested=({typing:'keyboard',switch_scan:'scan',eye_gaze:'gaze',voice:'voice',touch_select:'tap',partner_response:'partner'})[a.responseMethod]
  const response=s.response||s.method
  const primary=activity.find(x=>x.support==='Modelled')||activity.find(x=>x.support==='Prompted')||activity.find(x=>x.support==='Independent')
  s.result=Object.freeze({rows:activity,example,opening,placement,session:[name,key,s.attempt||1].join('-'),
   date:example?'December 9, 2026':new Date().toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}),
   strengths:answer('STR-01',direct?'Noticing patterns':''),interests:answer('INT-01',teen?'Music':'Building'),
   focus:answer('REG-01',direct?'Quiet space':''),priorities:answer('PRI-01',direct?'Reading confidence':''),
   preferred:mode[requested]||answer('responseMethod'),method:mode[response]||'Not selected',
   read:s.readAloud==='off'?'Off':'On',world:s.interest,primary:primary?.id,
   supports:s.recordChoices?'Offer two choices at a time. '+s.support.replace('Show all choices.','').replace('Show two choices at once.',''):s.support, symbols:s.symbols==='on',records:s.preparation?.documents||[],record:s.preparation?.record||'skipped'})
  s.activity=activity;s.activityState=example?'sample':'complete';s.playing=false;s.approved=false;s.activated=false;s.pinSet=false
  s.outcome=s.profileOutcome||'review';s.version=1;s.versions=[];s.correction='';s.revision='';s.approvalHeld=false;s.support=s.result.supports
  if(!direct)ctx.state.latestDiscovery=key
  return true
 }
 function toReport(){
  s.review=''
  if(!s.result?.placement.enough||!s.result?.primary||s.outcome==='insufficient')return nav('insufficient')
  if(s.outcome==='failed')return nav('finalizeFailed')
  if(s.outcome==='preparing')return nav('processing')
  nav('profile')
 }
 function finish(log,sample=false){
  if(!generate(log,sample))return false
  toReport();return true
 }
 if(direct&&!s.result)generate([],true)
 const next=()=>s.result.placement.next
 const status=()=>s.pinSet?'Setup complete':s.approved?'Approved by Maya Chen':s.approvalHeld?'On hold':'Needs parent review'
 const revision=()=>({number:s.version,interest:s.correction||s.result.interests,support:s.support,note:s.revision})
 const revise=()=>{s.versions.push(revision());s.version++;s.approvalHeld=false;s.review='';s.checkedVersion=null}
 const approvalAllowed=()=>!!(s.result?.placement.enough&&s.result?.primary&&s.outcome==='review'&&!s.approved&&!s.approvalHeld&&((direct||s.permission&&s.assessed)&&(j1||ctx.state.aiConsent!==false)))
 const summary=()=>facts([['First activity',esc(next())],['Proposed supports',esc(s.support)],['Reported interest',fmt(s.correction||s.result.interests)]])
 function dataCards(r){
   return '<div class="dpScenes">'+r.rows.map((x,i)=>{
    const split=['s4','s6','s8'].includes(x.id),e=x.obs
    const why=i===0?'First activity · '+r.opening.explanation:!r.rows[i-1].obs.eligible?'A supported or skipped action leaves the challenge unchanged.':r.rows[i-1].obs.next===r.rows[i-1].obs.n?'Another example at the same difficulty.':r.rows[i-1].obs.met?'The previous response showed equal amounts. Try a larger set.':'The previous amounts differed. Try a smaller set.'
    return '<article><div class="dpIcon">'+icon(split?'panels-top-left':'layout-grid',22)+'</div><h3>'+esc(e.name)+'</h3><span class="dpTag">'+help[x.support]+'</span><p>'+esc(x.what.replaceAll('You ',name+' ').replaceAll('your ',name+'’s '))+'</p><p class="subtle">'+(!e.eligible?'Recorded for support only.':e.met?'Equal amounts.':'The amounts differed.')+'</p><details><summary>Why this activity?</summary><p>'+why+'</p></details></article>'
   }).join('')+'</div>'
 }
 function report(){
  const r=s.result,rev=revision()
  const mismatch=r.preferred&&r.preferred!==r.method
  const past=s.versions.length?'<details class="dpOther"><summary>Earlier versions · Read only</summary>'+s.versions.map(v=>'<h3>Version '+v.number+'</h3>'+facts([['Interest',fmt(v.interest)],['Supports',fmt(v.support)],['Review note',fmt(v.note)]])).join('')+'</details>':''
  const top='<div class="dpStamp"><span>'+icon('clipboard-check',18)+status()+'</span><span>Version '+s.version+'</span></div>'
  const origin='<details class="dpOther"><summary>What informed the first activity?</summary><p>Math · Share '+r.opening.start+' objects between two rows.</p>'+facts(r.opening.reports)+'<p>'+r.opening.explanation+' Adult observations guided the first activity only.</p></details>'
  const placement='<section class="dpDraft"><h3>Math · Suggested starting point</h3><p><strong>'+esc(r.placement.summary)+'</strong></p><p>'+esc(r.placement.evidence)+'</p><p class="subtle">Provisional skill placement. Check it during the first lessons. This preview cannot establish a working grade.</p></section>'
  const draft='<section class="dpDraft"><div class="feature">'+icon('sparkles',20)+'<h3>'+(s.approved?'Approved starting plan':'Aivo proposal · Maya Chen decides')+'</h3></div><p>'+esc(next())+'</p><p class="subtle">'+(r.rows.find(x=>x.id===r.primary)?.support==='Independent'?'A second example can check whether the skill carries over.':'Start with a task where '+name+' used support. Keep the same help available.')+'</p><p><strong>Supports</strong> · '+fmt(s.support)+'</p>'+(s.approved?'':button('editDraft','Edit supports','','sliders-horizontal'))+'</section>'
  const source='<div class="onEvidence"><section><h3>'+icon('user-round')+' Maya’s assessment</h3>'+facts([['Strengths',fmt(r.strengths)],['Interests',fmt(rev.interest)],['What helps',fmt(r.focus)],['Family priorities',fmt(r.priorities)],['Response preference',fmt(r.preferred)]])+(s.approved?'':button('correct','Correct my report','','pen-line'))+'</section><section><h3>'+icon('hand-heart')+' Learner access</h3>'+facts([['Response method',fmt(r.method)],['Read aloud',fmt(r.read)],['World',fmt(r.world)],['Symbol support',r.symbols?'On':'Off']])+ '<p class="subtle">'+(r.example?'These are sample settings.':'These choices describe access. They do not set a skill level.')+'</p></section></div>'
  const provenance=box(mismatch?'Different response methods':'What the evidence tells us',mismatch?'Maya reported “'+fmt(r.preferred)+'”. The session used “'+fmt(r.method)+'”. Keep both available and ask '+name+' which works best.':'Family observations and activity records describe different settings. Only the recorded actions are direct evidence.','columns-2')
  const scope='<details class="dpOther"><summary>Subject coverage and sources</summary>'+facts([['Math','Adaptive activities. A working grade was not established.'],['Reading and writing','Not measured yet'],['Science','Not measured yet'],['Speech and feelings','Not measured yet'],['Recall after a break','Not measured yet'],['Official record',r.record==='included'?r.records.map(d=>esc(d.kind+' · '+d.source+' · Reviewed by Maya Chen')+'<br>'+d.rows.map(x=>esc(x.title+' · '+x.value+' · '+x.source)).join('<br>')).join('<br>'):'No statement included.'],['Source',r.example?'Fictional completed session':'Current Discovery session · '+esc(r.session)]])+'</details>'
  return stage(name+'’s learning profile','Discovery completed '+r.date+' · Enrolled in Grade '+(teen?'10':'5'),
    top+(r.example?'<p class="dpNote">Fictional completed example. These actions are provided for review.</p>':'<p class="dpNote">Generated from this Discovery session and the submitted parent assessment.</p>')+
    placement+origin+'<div><h3>What '+name+' did with Nova</h3><p class="subtle">Each response guided the next activity. Prompted and modelled work stays separate.</p></div>'+dataCards(r)+scope+draft+
    (rev.note?box('Review note for this version',fmt(rev.note),'history'):'')+source+provenance+past+
    actions(button('dp-print','Print profile','','printer'),...(s.approved?[main('dp-return','Back to setup')]:[button('decline','Decline profile'),button('request','Ask for changes'),approvalAllowed()?main('approve','Review approval'):button('home','Return home')]))+
    (!s.approved&&!approvalAllowed()?box('Approval is unavailable','Check the current consent and review status before continuing.','shield-check'):''),'clipboard-check')
 }
 function view(){
  const r=s.result
  if(!r)return ''
  switch(s.page){
   case 'profile':return report()
   case 'processing':return stage('Preparing the learning profile','The activity record is saved. This example is waiting for the report for this session.',actions(button('home','Leave setup'),main('dp-check','Check again')),'clock')
   case 'finalizeFailed':return stage('The profile could not be prepared','The answers are saved. Retry this session without repeating Discovery.',actions(button('home','Leave setup'),main('dp-check','Retry this session')),'cloud-off')
   case 'insufficient':return stage('More evidence is needed','These actions are saved. No profile is available for approval. '+name+' can try Discovery again when ready.',dataCards(r)+actions(button('home','Leave setup'),main('dp-again','Prepare another visit')),'notebook-pen')
   case 'correct':return stage('Correct a reported interest','Only the parent report changes. Discovery actions stay as recorded.',form('correctReport',text('editReport','Reported interest or story setting',s.correction||r.interests).replace('maxlength="360"','maxlength="96"'),'Save a revised profile','profile','Cancel'),'pen-line')
   case 'editDraft':return stage('Review support choices','Maya’s choices create a new version. The measured results stay as recorded.',form('changeDraft',text('editSupport','Supports for learning',s.support),'Save revised supports','profile','Cancel'),'sliders-horizontal')
   case 'request':return stage('Ask for changes','Tell the reviewer what to check. The draft stays on hold.',form('reviewRequest',text('revision','What should the reviewer check?',s.requestText||''),'Review request',s.approvalHeld?'declined':'profile','Cancel'),'message-square')
   case 'reviewDecision':{
    const yes=s.review==='approve',ask=s.review==='request'
    return stage(yes?'Review your approval':ask?'Review the change request':'Review your decision to decline','Maya Chen · '+name+' · Version '+s.version,
     (ask?box('Request for the reviewer',fmt(s.requestText)):summary())+box('What happens next',yes?'You will review the learning setup separately. Lessons stay closed until you approve it and set a PIN.':ask?'A revised profile must come back for review.':'Lessons stay on hold. You can request a revision.','info')+
      (yes?form('approveReport','<label class="onCheck"><input required type="checkbox" name="attest"><span>I reviewed version '+s.version+' and approve this example profile for '+name+'.</span></label>','Confirm approval','profile','Go back'):actions(button(ask?'request':'profile','Go back'),main('confirmDecision',ask?'Confirm request':'Confirm decline'))),'clipboard-check')
   }
   case 'declined':return stage('Profile declined','This version cannot start lessons.',actions(button('home','Leave review'),main('request','Ask for changes')),'file-check-2')
   case 'requested':return stage('Waiting for a revision','The reviewer has not returned a new version yet.',box('Requested by Maya Chen',fmt(s.requestText))+actions(button('home','Leave review'))+manual('revision','Show returned revision'),'clock')
   case 'approved':return stage('Maya approved the profile',name+' · Version '+s.version+' · Learning setup',box('How Aivo prepared the first activity','The example build used the reviewed Discovery actions and the approved supports. It did not assign a grade.','circle-check')+summary()+actions(button('profile','View approved profile'),main('dp-activate','Review learning setup')),'layers-3')
   case 'activation':return stage('Review the learning setup',name+' · Profile version '+s.version,summary()+box('Your decision','The tutor will use this starting activity and these supports. Aivo can suggest changes later. You can review them before they take effect.')+form('activatePlan','<label class="onCheck"><input name="accept" type="checkbox" required><span>I understand that Aivo can make mistakes. I approve this example learning setup.</span></label>','Approve learning setup','approved','Go back'),'layers-3')
   case 'activated':return stage('Learning setup approved','Create a PIN to finish setting up Studio.',actions(main('dp-pin','Set a learner PIN')),'key-round')
   case 'pin':return stage('Set a learner PIN','Use only the example PIN 2468. Nothing here signs in to a real account.',
    form('demoPin',(s.pinError?'<p role="alert" class="paError">The two entries must both match the example. Try again.</p>':'')+'<div class="onFields">'+['Example PIN','Repeat example PIN'].map((label,i)=>'<label class="onField">'+label+'<input name="pin'+i+'" autocomplete="off" inputmode="numeric" type="password" maxlength="4" pattern="[0-9]{4}" required></label>').join('')+'</div>','Confirm example PIN','approved'),'key-round')
   case 'done':{
    const access=window.invitationSummary?.({state:s,plan:s.plan||'Aivo Premium',person:name})
    return stage('Setup complete',name+' can now open Studio in this example.',facts([['Profile','Version '+s.version+' · Approved by Maya Chen'],['Learning setup','Prepared'],['Learner PIN','Practice complete'],['Plan',s.plan||'Aivo Premium'],['Family invitations',access?.pending?access.pending+' pending':'None pending']])+
      box('Choose who helps','Requests for assessment input did not grant team access. You can invite adults now or come back later.','users')+actions(button('profile','View approved profile'),button('home','Go home'),main('dp-invite','Invite my team','user-plus')),'circle-check')
   }
  }
  return ''
 }
 function click(cmd){
  if(cmd==='dp-print'){window.print();return true}
  if(cmd==='dp-check'&&['processing','finalizeFailed'].includes(s.page)){s.outcome='review';toReport();return true}
  if(cmd==='dp-again'&&s.page==='insufficient'){
   s.attempt=(s.attempt||1)+1;s.result=null;s.activity=[];s.activityState='invited';s.assent='ask';s.profileOutcome='review';nav('waiting');return true
  }
  if(cmd==='dp-return'&&s.approved){nav(s.pinSet?'done':s.activated?'activated':'approved');return true}
  if(cmd==='dp-activate'&&s.approved){nav('activation');return true}
  if(cmd==='dp-pin'&&s.approved&&s.activated){nav('pin');return true}
  if(cmd==='dp-invite'&&s.pinSet){nav('manageInvites');return true}
  if(cmd==='approve'||cmd==='decline'){
    if(s.page!=='profile'||(cmd==='approve'&&!approvalAllowed()))return true
    s.review=cmd;s.checkedVersion=s.version;nav('reviewDecision');return true
  }
  if(cmd==='confirmDecision'&&s.page==='reviewDecision'&&s.review!=='approve'){
    s.approvalHeld=true;nav(s.review==='request'?'requested':'declined');return true
  }
  if(cmd==='revision'&&s.page==='requested'){revise();s.revision=s.requestText;nav('profile');return true}
  return false
 }
 function submit(id,data){
  if(id==='correctReport'&&s.page==='correct'&&!s.approved){revise();s.correction=data.editReport.trim().slice(0,96);nav('profile');return true}
  if(id==='changeDraft'&&s.page==='editDraft'&&!s.approved){revise();s.support=data.editSupport.trim();nav('profile');return true}
  if(id==='reviewRequest'&&s.page==='request'&&!s.approved){s.review='request';s.requestText=data.revision.trim();nav('reviewDecision');return true}
  if(id==='approveReport'){
    if(data.attest&&s.review==='approve'&&s.page==='reviewDecision'&&s.checkedVersion===s.version&&approvalAllowed()){
      s.approved=true;s.review='';nav('approved')
    }else if(!approvalAllowed()||s.checkedVersion!==s.version)nav('profile')
    return true
  }
  if(id==='activatePlan'&&s.page==='activation'&&s.approved&&data.accept){s.activated=true;nav('activated');return true}
  if(id==='demoPin'&&s.page==='pin'&&s.approved&&s.activated){
    s.pinError=data.pin0!=='2468'||data.pin1!=='2468'
    if(!s.pinError){s.pinSet=true;if(direct&&!ctx.state.latestDiscovery)ctx.state.latestDiscovery='example'}
    nav(s.pinError?'pin':'done');return true
  }
  return false
 }
 return {view,finish,click,submit}
}
