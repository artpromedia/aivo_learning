// Linked, fictional event projections for the adult design review. No transport or production access.
;(() => {
 'use strict'
 const pages={
  j1:['A new learner','sprout'],j2:['A proposed change','sliders-horizontal'],j3:['One education plan','file-check-2'],j4:['Asking for an adult','hand-heart'],
  j5:['A difficult week','calendar-heart'],j6:['A week of care','heart-handshake'],j7:['After a long break','calendar-days'],j8:['Consent and account access','shield-check']
 }
 const roles={parent:['Parent','user-round','Maya Chen'],teacher:['Teacher','graduation-cap','Sam Rivera'],therapist:['Therapist','message-circle','Casey Lee'],caregiver:['Caregiver','heart-handshake','Jo Park'],learner:['Learner','book-open','']}
 const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const ic=(id,size=19)=>window.ico(id,size)
 const p=t=>'<p>'+t+'</p>',sub=t=>'<p class="subtle">'+t+'</p>'
 const title=(icon,t)=>'<div class="feature">'+ic(icon,22)+'<h3>'+t+'</h3></div>'
 const fields=rows=>'<dl class="jrFact">'+rows.filter(Boolean).map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl>'
 const note=(h,t)=>'<div class="jrCallout"><strong>'+h+'</strong>'+p(t)+'</div>'
 const tag=(t,done=false,icon='')=>'<span class="jrStatus'+(done?' jrDone':'')+'">'+ic(icon||(done?'circle-check':'clock'),16)+t+'</span>'
 const join=(...h)=>h.filter(Boolean).join('')
 const actions=(...h)=>'<div class="jrButtons">'+join(...h)+'</div>'
 const task=(...h)=>'<section class="jrTask">'+join(...h)+'</section>'
 const side=(h,body,icon='list-checks')=>'<section class="sheet jrAside">'+title(icon,h)+body+'</section>'
 const path=rows=>'<ol class="jrTrail">'+rows.filter(Boolean).map(([a,b,c])=>'<li><span class="'+(c?'jrChecked':'')+'">'+ic(c?'check':'clock',17)+'</span><div><strong>'+a+'</strong><small>'+b+'</small></div></li>').join('')+'</ol>'
 const timeline=(rows,t='Where things stand')=>side(t,path(rows),'history')
 const mount=(root,ctx)=>{
  if(ctx.page==='j3')return window.CircleModules.iepcycle.mount(root,ctx)
  const j=ctx.page,actor=Object.hasOwn(roles,ctx.actor)?ctx.actor:'parent',name=ctx.person==='Jordan'?'Jordan':'Alex',teen=name==='Jordan'
  const user=roles[actor],who=user[2],parent=actor==='parent',teacher=actor==='teacher',therapy=actor==='therapist',care=actor==='caregiver',child=actor==='learner'
  const sid=j+':'+name,events=ctx.state.events??={}
  const s=events[sid]??={}
  const stop=new AbortController()
  let panel='',draft='',warn='',say=null,detached=false
  const next=(role)=>{if(role==='learner')s.back=actor;ctx.viewAs(role)}
  const b=(key,label,primary=false,icon='',args='')=>'<button type="button" data-jr="'+key+'"'+(primary?' class="primary"':'')+(args?' '+args:'')+'>'+(icon?ic(icon):'')+e(label)+'</button>'
  const as=(role,label,primary=false)=>b('role-'+role,label||'View as '+roles[role][0].toLowerCase(),primary,roles[role][1])
  const options=(opts,val)=>'<div class="jrOptions">'+opts.map(([id,label,icon])=>b(id,label,false,icon,'aria-pressed="'+(val===id)+'"')).join('')+'</div>'
  const form=(key,html,label,cancel='back')=>'<form class="jrForm" data-jrf="'+key+'" autocomplete="off">'+html+(warn?'<p role="alert" class="jrWarn">'+e(warn)+'</p>':'')+actions(b(cancel,'Go back'),'<button type="submit" class="primary">'+e(label)+'</button>')+'</form>'
  const text=(label,value)=>'<label>'+label+'<textarea name="comment" dir="auto" maxlength="360" required rows="3">'+e(value)+'</textarea></label>'
  const select=(k,label,choices,selected)=>'<label>'+label+'<select name="'+k+'">'+choices.map(([id,t])=>'<option value="'+id+'" '+(selected===id?'selected':'')+'>'+e(t)+'</option>').join('')+'</select></label>'
  function card(h,stamp,body,supplement){
   return '<div class="jrBody"><section class="sheet jrCard"><div class="jrBar"><div class="jrRoleName"><span class="avatar" aria-hidden="true">'+who.split(' ').map(n=>n[0]).join('')+'</span><div><strong>'+who+'</strong><small>'+user[0]+'</small></div></div>'+stamp+'</div><h2 tabindex="-1">'+h+'</h2>'+body+'</section><aside class="jrGroup" aria-label="Context">'+supplement+'</aside></div>'
  }
  const hidden=(h='Nothing is shared with this account',t='You have no action to take here.')=>'<section class="sheet jrEnd">'+ic('shield-check',35)+'<h2 tabindex="-1">'+h+'</h2>'+p(t)+'</section>'
  const waiting=(t='There is nothing to do right now.')=>childScreen('You can rest.',p(t))
  const childScreen=(h,body)=>'<section class="sheet jrChildCard"><h1 tabindex="-1">'+h+'</h1>'+body+'</section>'
  const saved=t=>note('Example saved',t)
  const review=(h,body,id,label,language='en')=>'<section class="sheet jrCard" lang="'+language+'"><h2 tabindex="-1">'+h+'</h2>'+body+actions(b('back',language==='es'?'Cancelar':'Cancel'),b(id,label,true))+'</section>'

  const adultReport=(source,msg,date)=>task(sub('Adult report · '+source+' · '+date),'<blockquote dir="auto" style="margin:0">'+e(msg)+'</blockquote>')
  function launch(){
   const invited=s.started,waitingOn=s.discovery,approved=s.approved
   if(child){
    if(!invited)return waiting('Your adult will tell you when you can start.')
    if(waitingOn)return childScreen('You finished Discovery.',p('You can take a break.'))
    if(!s.play)return childScreen('Try sharing with Nova',p('Would you like to share some blocks?')+actions(b('share-start','Yes',true,'play'),b('share-later','Not now')))
    if(s.play==='later')return childScreen('We can wait.',actions(b('share-start','Try now',true,'play')))
    const blocks=n=>Array.from({length:n},()=>ic('box',26)).join('')
    const n=s.picks.length
    return childScreen('Share four blocks equally.',p(n<4?'Choose a row for the next block.':'Look at both rows. You can change your work.')+
     '<div class="jrBoxes" aria-label="'+(4-n)+' blocks left">'+Array.from({length:4-n},()=>'<span class="jrBox">'+ic('box',28)+'</span>').join('')+'</div>'+
     '<div class="jrTarget">'+[1,2].map(i=>{const count=s.picks.filter(k=>k===i).length;return '<button type="button" data-jr="block-'+i+'" '+(n===4?'disabled':'')+' aria-label="Row '+i+', '+count+' blocks">Row '+i+'<span class="jrBoxes">'+blocks(count)+'</span><span>'+count+'</span></button>'}).join('')+'</div>'+
     actions(n?b('block-undo','Undo',false,'undo-2'):'',n===4?b('block-save','Finish',true,'check'):'',b('share-later','Take a break',false,'pause')))
   }
   if(care)return hidden()
   if(!parent){
    const r=s[actor]
    if(!s.sent)return hidden()
    if(r==='declined')return hidden('Invitation declined','No access was granted.')
    if(r!=='active'){
     const verified=r==='verified'
     return card(verified?'Review what is shared':'An invitation is waiting',tag(verified?'Verified account':'Verify first'),
      p(verified?'You can accept only the access described here. The learner’s details stay private until then.':'Use the matching fictional account to inspect this invitation.')+
      (verified?fields([['Scope',teacher?'Assigned reading work and classroom supports':'Shared communication goals and practice supports'],['Duration','While this assignment is active']]):'')+
      actions(b('inv-no','Decline'),b(verified?'inv-accept':'inv-verify',verified?'Accept invitation':'Use matching example account',true)),
      side('Your access',p('This is a family invitation. It does not grant school roster rights.'),'shield-check'))
    }
    return card(name+'’s shared instructions',tag('Accepted',true),p(teacher?'Let '+name+' respond by selecting a symbol or pointing. Keep instructions visible.':'Offer words and symbols during communication practice. Give time to respond.')+
     fields(teacher?[['Shared subject','Reading'],['Next activity','Find one detail that supports the main idea.']]:[['Shared goal','Ask for help during practice.'],['Response method','Talk board or spoken words.']]),
     side('Your assignment',p(teacher?'Use the assigned activity and classroom supports only.':'Use shared goals and communication supports only.'),'shield-check'))
   }
   const both=[s.teacher,s.therapist].every(v=>['active','declined'].includes(v))
   if(panel==='approve')return review('Review the learning profile',p('Maya Chen · '+name+' · Version 1')+note('Recorded action',s.result)+p('This confirms review of the current profile. The learning setup needs a separate decision. Lessons stay closed.'),'confirm-profile','Confirm profile review')
   if(panel==='setup')return review('Review the learning setup',p('Maya Chen · '+name+' · Version 1')+note('Aivo proposal',s.equal?'Use a new set to check equal groups.':'Practise making two equal groups.')+p('Keep symbols available. This example uses a practice sign-in. The full setup includes PIN creation. Aivo can make mistakes. Review the proposed activity before you approve it.'),'confirm-setup','Approve example setup')
   if(panel==='invite')return review('Review both invitations',fields([['Sam Rivera','Teacher · Reading work and classroom supports'],['Casey Lee','Therapist · Shared communication goals and supports']])+p('Each person must verify and accept separately. No messages will be sent.'),'confirm-invites','Confirm example invitations')
   const stages=timeline([['Parent assessment','Submitted · Maya Chen',true],['Contributors and records','Review complete · Permission recorded',true],['Discovery Adventure',waitingOn?'Completed':invited?'Invited':'Ready to invite',!!waitingOn],['Learning setup',approved?'Approved · Version 1':'Waiting for approval',!!approved],['Shared access',both?'Both recipients replied':s.sent?'Waiting for recipients':'No invitations yet',both]])
   if(!waitingOn)return card(invited?'Discovery is ready for '+name:'Before '+name+' starts',tag(invited?'Waiting for learner':'Ready to invite'),p('This example begins after the parent assessment, contributor review and consent. The full setup includes the IEP upload and adaptive activities.')+
    note('First math activity','Share four objects equally. Adult observations guide the first task. Only learner responses inform placement.')+
    actions(invited?as('learner','Open learner activity',true):b('invite-learner','Invite '+name+' in this preview',true,'send')),stages)
   if(!approved&&s.reviewed)return card('Decide how '+name+' will begin',tag('Profile reviewed',true),p('Maya reviewed version 1. '+name+' has not started any lessons.')+note('Proposed activity',s.equal?'Check equal groups again with new objects.':'Start with matching pairs. Recheck equal groups.')+actions(b('hold-setup','Leave on hold'),b('review-setup','Review learning setup',true))+(s.held?saved('Setup remains on hold. You can review the activity later.'):''),stages)
   if(!approved)return card(name+'’s learning profile',tag('Needs review'),p('One response came from this activity. The rest of the completed session is a fictional example.')+
    fields([['Learner action',s.result],['Earlier example activities','Three independent responses across two skills and one with a prompt.'],['Parent report','Symbols help at home.'],['Working grade','Not measured yet']])+
    note('Aivo proposal · Maya Chen decides',s.equal?'Check equal groups again with new objects.':'Start with matching pairs. Recheck equal groups.')+
    actions(b('review-profile','Review profile',true,'file-check-2')),stages)
   return card(s.sent?'Shared access for '+name:'Choose who helps '+name,tag(both?'Replies recorded':s.sent?'Invitations sent':'Setup approved',!!both),
    p('Aivo Premium · Maya approved this example setup. Each invitation has a separate scope.')+
    (s.sent?['teacher','therapist'].map(k=>task(title(roles[k][1],roles[k][2]),sub(roles[k][0]+' · '+(({active:'Accepted',verified:'Account verified',declined:'Declined'})[s[k]]||'Invitation pending')),actions(as(k)))).join(''):actions(b('invite-team','Review invitations',true,'user-plus'))),stages)
  }
  function proposal(){
   const live=s.outcome==='live',finished=s.outcome==='ended',pending=!s.outcome,approved=s.outcome==='approved'
   const value=s.value||(teen?'2':'0.8'),setting=teen?(value==='1'?'One piece at a time':value==='2'?'Two pieces at a time':'Three pieces at a time'):value+'× reading speed'
   const status=({approved:'Approved for one lesson',declined:'No change',live:'In use',ended:'Trial complete'})[s.outcome]||'Awaiting a decision'
   if(child){
    if(!live&&!approved)return childScreen(finished?'Your work is saved.':'Your lesson is ready.',p(finished?'Your usual settings are back.':'You can use your usual settings.'))
    if(approved)return childScreen(teen?'Try a math activity.':'Read with Sage.',p(teen?'You can see fewer pieces at once.':'You can hear the words more slowly.')+actions(b('j2-start','Begin',true,'play')))
    const pieces=['4 + 2','3 + 3','5 + 1','2 + 4']
    const count=Number(value),first=s.offset||0
    return childScreen(teen?'Choose a sum to see how it works.':'Read with Sage.',
     (teen?'<div class="jrButtons">'+pieces.slice(first,first+count).map((k,i)=>b('piece-'+(first+i),k)).join('')+'</div>'+actions(b('pieces','More pieces'))+(s.piece?p(s.piece+' = 6'):''):'<p class="jrWord">The robot can follow a line. Its wheels turn when the line bends.</p>'+actions(b('listen','Read aloud',false,'volume-2'))+'<p class="subtle" role="status" data-jr-speech></p>')+
     actions(b('j2-end','Finish',true,'check')))
   }
   if(!parent){
    if(pending)return hidden('No change to your instructions','Continue with the current supports.')
    return card(name+'’s lesson settings',tag(live?'In use':approved?'Next lesson':'Usual settings',true),
     p(live||approved?setting+' for one '+(teen?'math':'reading')+' lesson. The learning goal stays the same.':'Use the usual settings. No further action is needed.'),
     side('How to help',p(teen?'Let the learner choose how many pieces to view.':'Give the learner time to hear each direction.'),'hand-heart'))
   }
   if(panel==='edit')return card('Edit the proposal',tag('Draft'),form('edit',select('value',teen?'Pieces visible at once':'Reading speed',teen?[['1','One'],['2','Two'],['3','Three']]:[['0.75','0.75×'],['0.8','0.8×'],['0.9','0.9×']],value),'Save proposal'),side('Review required',p('Saving an edit creates a new draft. Maya still decides.'),'pen-line'))
   if(panel==='yes'||panel==='no')return review(panel==='yes'?'Review one lesson':'Keep the current settings?',p('Maya Chen · Version '+(s.version||1))+note(setting,panel==='yes'?'Your approval allows this change for one lesson. Usual settings then return.':'Declining leaves the current lesson unchanged.'),'j2-confirm',panel==='yes'?'Approve one lesson':'Confirm decline')
   const reason=teen?'Jordan used help to sort a large set. Smaller sets may make it easier to find each piece.':'Alex replayed instructions and asked for more time. A slower voice may help.'
   return card(teen?'Fewer pieces at once':'Slower spoken directions',tag(status,finished||!pending&&!approved),sub('Aivo proposal · Version '+(s.version||1)+' · Maya Chen decides')+
    fields([['Usual display',teen?'All pieces together':'1× reading speed'],['Proposed trial',setting],['Duration','One lesson']])+p(reason)+
    (pending?actions(b('j2-no','Decline'),b('j2-edit','Edit'),b('j2-yes','Review approval',true)):approved||live?actions(as('learner',live?'Return to lesson':'Start the lesson',true)):saved(finished?'Usual settings restored. The trial does not establish whether the change helped.':'Maya kept the current settings.')),
    side('Evidence for this suggestion',fields([['Studio · Dec 7',teen?'One step alone, two prompted, one modelled.':'Two steps alone, one prompted, one modelled.'],['Parent report · Dec 8',teen?'Fewer choices helped at home.':'Alex asked to hear directions more slowly.']]),'notebook-text')+side('What stays the same',p('The activity, skill and difficulty stay the same. This trial cannot change a formal plan.'),'shield-check'))
  }
  function help(){
   const school=s.where==='school',routed=parent||teacher&&school
   const phase=s.phase||'ready',delivered=['sent','responded','closed'].includes(phase),closed=phase==='closed',checking=phase==='responded'
   const what=school?'School':'Home'
   const time=n=>(school?'10:':'4:')+(12+n)+(school?' AM':' PM')
   const adult=roles[s.by]?.[2]||''
   if(child){
    if(!delivered&&phase!=='queued')return childScreen('You can ask for help.',p('Your work will stay here.')+actions(b('ask','Get my adult',true,'hand-heart'),b('rest','Take a break',false,'pause'))+(s.rest?p('You can rest here.'):''))
    return childScreen(({queued:'Your message is waiting.',sent:'Your message was sent.',responded:'An adult will check in.',closed:'An adult checked in.'})[phase],
     p(({queued:'It has not reached anyone. You can show this screen to an adult near you.',sent:'No one has replied yet. You can ask someone near you.',responded:'You can wait here.',closed:'Your work is saved.'})[phase])+(phase==='queued'?actions(b('deliver','Try again',true,'refresh-cw')):''))
   }
   if(!routed)return hidden('No requests here','There is nothing to respond to in this account.')
   if(!delivered&&phase==='queued')return card('No new notifications',tag('No open requests',true),p('There is nothing in this inbox.'),side('Design review',p('The example can continue from the learner’s screen.')+actions(as('learner','Open learner screen')),'eye'))
   if(!delivered)return card('Try a help request',tag('Design preview',false,'eye'),p('Choose where this fictional lesson takes place. Then ask for help from the learner screen.')+
    options([['home','At home','house'],['school','At school','school']],s.where||'home')+
    options([['connected','Connected','wifi'],['offline','Offline example','wifi-off']],s.offline?'offline':'connected')+
    actions(as('learner','Open learner screen',true)),side('No new notifications',p('Only a delivered request appears here. An offline message remains on the learner’s device.'),'inbox'))
   if(panel==='close')return review('Confirm the check-in',p('Only close this request if you reached '+name+' and checked in. The learner will see that an adult responded.'),'confirmed-close','I checked in with '+name)
   return card(closed?'Check-in complete':name+' asked for an adult',tag(closed?'Closed':checking?'Checking in':'Delivered',closed),sub(what+' · Dec 9 · '+time(0))+
    p(closed?adult+' confirmed the check-in at '+time(6)+'.':checking?adult+' is checking in. This request is still open.':'No one has replied. Check that you can reach '+name+' before accepting.')+
    (!checking&&!closed?actions(b('respond','I’ll check in',true,'hand-heart')):checking&&s.by===actor?actions(b('close','Review closure',true,'circle-check')):'')+
    actions(as('learner','See the learner’s update')),
    timeline([['Asked for an adult',time(0),true],school&&['Sam Rivera · Teacher','Delivered · '+time(1),true],['Maya Chen · Parent','Delivered · '+time(1),true],s.by&&[adult+' replied',time(3),true],closed&&['Check-in complete',time(6),true]],'Who was told'))
  }
  function week(){
   if(child)return childScreen(s.pause?'Your work is saved.':'What would help?',s.pause?p('You can rest. You can come back later.'):actions(b('pause-week','I need a break',true,'pause'),b('quiet-week','I want quiet',false,'volume-x')))
   if(therapy||care){
    const done=s[actor]
    return card(therapy?'Prepare a short practice':'Today’s shared task',tag(done?'Ready':'Optional',!!done),
      p(therapy?'Use the shared communication goal. Let '+name+' ask for a pause with a symbol or words.':'Read one familiar page together if '+name+' wants to. Stop when they choose.')+
      note(therapy?'Shared practice support':'How to help','Wait for a response. Keep the talk board available. You can end the activity at any time.')+
      (done?saved(therapy?'An optional practice with a pause is ready.':'You left the activity available for later.'):actions(b('adapt-week',therapy?'Prepare optional practice':'Leave for later',true))),
      side('Your next visit',p(therapy?'Ask which way of communicating works best today.':'Let the learner choose whether to start.'),'calendar-days'))
   }
   const state=s[actor]||0,home=parent,day=home?'Tuesday · Dec 8':'Wednesday · Dec 9',time=home?'4:30 PM':'10:20 AM'
   const sent=home?'Maya Chen · Parent':'Sam Rivera · Supervising teacher'
   const alert=home?name+' said they felt sick at home.':'The activity stopped receiving responses. The reason is unknown.'
   if(panel==='complete')return review('Did you reach '+name+'?',p('Confirm only after checking in. This records the follow-up without adding a medical explanation.'),'confirm-week','Confirm check-in')
   const support=s[actor+'Support']
   return card(name+'’s week',tag(state===2?'Checked in':state?'Following up':'Check in',state===2),
    task(title('hand-heart',day),p(alert),sub('Delivered to '+sent+' · '+time+(home?'':'. Maya Chen received the same school update at 10:21 AM.')),
     state===2?saved(who+' checked in at '+(home?'4:36 PM':'10:26 AM')+'.'):actions(b(state?'week-close':'week-accept',state?'Review check-in':'I’ll check in',true,'hand-heart')))+
    (home?task(title('school','School update · Wednesday, Dec 9'),p('The activity stopped receiving responses. The reason is unknown.'),sub('Delivered to Sam Rivera at 10:20 AM and Maya Chen at 10:21 AM.'),tag(s.teacher===2?'Sam checked in at 10:26 AM':s.teacher?'Sam is checking in':'Waiting for the supervising teacher',s.teacher===2)):'')+
    task(title('book-open','Reading · Monday, Dec 7'),p('One step alone, two with a prompt and one after an example. '+name+' used more help than on the previous visit.'),sub('A single activity cannot tell us why.')),
    timeline([[sent,time+' · Delivered',true],state>0&&['Follow-up started',home?'4:32 PM':'10:22 AM',true],state===2&&['Checked in',home?'4:36 PM':'10:26 AM',true]],'This check-in')+
    side('Make room for a pause',p(home?'Offer a quiet break. A missed activity can wait.':'Offer one familiar step or a pause. Keep the original goal.')+(support?tag('Plan saved for today',true):actions(b('set-rest',home?'Plan a quiet break':'Offer a shorter practice'))),'coffee'))
  }
  function coverage(){
   const active=s.access==='active',ended=s.access==='ended',rejected=s.access==='declined'
   const observations=s.notes||[]
   const scope=fields([['Dates','Dec 7–13, 2026'],['Shared activity','Read a short passage together.'],['Permission','Use the activity instructions and record two observations.']])
   if(child)return !active||!s.helping?waiting():childScreen(s.read?'You can stop here.':'Let’s read together.',s.read?p('Your choice is saved.'):p('A bird picked up a twig. It carried the twig to a nest.')+actions(b('read-together','I read it',true,'book-open'),b('read-skip','I want to stop',false,'pause')))
   if(teacher||therapy)return hidden()
   if(care&&!active){
    if(ended||rejected)return hidden(ended?'Your access has ended':'Invitation declined','There is nothing to open in this account.')
    if(!s.access)return hidden()
    if(panel==='care-accept'||panel==='care-refuse')return review(panel==='care-accept'?'Accept this week of care?':'Decline this invitation?',scope,panel==='care-accept'?'care-yes':'care-no',panel==='care-accept'?'Confirm acceptance':'Confirm decline')
    const verified=s.access==='verified'
    return card(verified?'Review your access':'An invitation is waiting',tag(verified?'Account matched':'Verify first'),verified?scope+actions(b('care-refuse','Decline'),b('care-accept','Accept invitation',true)):p('Use the matching example account before opening this invitation.')+actions(b('verify-care','Verify example account',true)),
     side('This week only',p('Access starts after you accept and ends on Sunday. You cannot invite anyone else.'),'calendar-days'))
   }
   if(panel==='send-care')return review('Review the invitation for Jo Park',scope+p('Only Jo can accept using the invited account. Nothing will be sent outside this example.'),'send-care-ok','Confirm example invitation')
   if(panel==='end-care')return review('End this access early?',p('Jo will lose access immediately. Submitted reports will stay with the parent. Unsaved work will close.'),'end-now','End access')
   if(parent&&!s.access)return card('Arrange a week of care',tag('Ready to review',false,'calendar-days'),p('Jo Park can help '+name+' for one week. Allow the minimum access needed for this task.')+scope+actions(b('send-care','Review invitation',true,'user-plus')),
    side('One caregiver seat',p('Aivo Pro · The example has one available caregiver seat. A pending invitation holds this seat.'),'users'))
   if(parent&&rejected)return card('Jo declined the invitation',tag('No access',true),p('The caregiver seat is available again.'),side('What happens next',p('You can arrange another visit at any time.'),'calendar-days'))
   if(parent&&!active&&!ended)return card('Jo’s invitation',tag('Waiting for Jo'),p('There is no learner access until Jo verifies the account and accepts.')+scope+actions(as('caregiver','Open caregiver invitation',true),b('end-care','Cancel invitation')),side('Pending',p('This invitation holds the caregiver seat. It does not grant access.'),'mail'))
   const log=observations.map((r,i)=>adultReport('Jo Park',r.text,i?'Dec 11':'Dec 8')+sub('Goal · Ask for a pause · '+r.method)).join('')
   if(care&&panel==='observe'){
    const first=!observations.length
    return card(first?'Answer Maya’s request':'Add your observation',tag('Adult report',false,'notebook-pen'),form('observation',p('Goal · Ask for a pause')+
     select('method','How much help was used?',[['Alone','Did it alone'],['With a prompt','With a prompt'],['Shown how','Shown how'],['Not observed','Not observed']],first?'With a prompt':'Alone')+
     text('What did you see? Use a fictional example.',draft||(first?name+' pointed to the break card after I pointed to the board.':name+' chose the break card without help.')),'Review observation'),side('Who will see this?',p('Maya Chen and you. Your account will lose access when this week ends.'),'users'))
   }
   if(care&&panel==='observe-review')return review('Review the observation',p('Share with Maya Chen · Adult report')+note(e(draft.method),e(draft.text)),'save-observation','Share example observation')
   const trail=timeline([['Jo accepted','Monday · Dec 7',true],[s.read==='skip'?'Paused at the learner’s request':'Read together','Tuesday · Dec 8',!!s.read],['Answer Maya’s request','Tuesday · Dec 8',!!observations[0]],['Record one more observation','Friday · Dec 11',!!observations[1]],[ended?'Access ended':'Access ends',s.early?'Ended early':'Sunday · Dec 13',ended]],'Week of Dec 7')
   return card(care?'Your time with '+name:ended?'The week has ended':'Jo’s week with '+name,tag(ended?'Access ended':'Active this week',ended),
    (ended?p('Jo can no longer open the learner’s activity or observations. You keep the reports shared with you.'):care?
      task(title('book-open','Sit beside '+name),p('Let '+name+' choose a break. Wait before offering a cue.'),s.read?tag(s.read==='skip'?'Learner chose to stop':'Reading complete',true):actions(b('read','Read together',true,'book-open'))):
      actions(as('caregiver','Go to Jo’s view',true),b('end-care','End access early'))) +
    (care&&s.read&&observations.length<2?task(title('notebook-pen',observations.length?'What else did you notice?':'Maya’s request'),p('How did '+name+' ask for a pause?'),actions(b('observe',observations.length?'Add observation':'Answer request',true))):'')+
    (log||sub('No shared observations yet.'))+
    (!ended&&observations.length===2?actions(b('expire-care','Preview the end of Sunday',true,'calendar-check')):'')+
    (parent&&ended?actions(as('caregiver','Check the expired view')):''),trail)
  }
  function after(){
   const skill=teen?'Plot a point':'Find the main idea',other=teen?'Read words with ai and ay':'Compare decimals'
   const data=teen?[[2,0,0],[1,0,1]]:[[2,1,0],[1,1,1]]
   if(child){
    if(!s.assigned)return waiting('You can come back when you are ready.')
    if(s.attempt)return childScreen('Your work is saved.',p('You can rest now.'))
    if(teen)return childScreen('Mark the point at 2.',p('Select a point on the line.')+
     '<div class="jrButtons" dir="ltr" role="group" aria-label="Number line">'+[0,1,2,3].map(i=>b('mark-'+i,String(i),false,s.selected===i?'map-pin':'circle','aria-pressed="'+(s.selected===i)+'"')).join('')+'</div>'+
     actions(s.selected!=null?b('save-mark','Save point',true):'',b('later','Leave for later')))
    const lines=['Bees help plants grow.','They move pollen between flowers.','Pollen helps new seeds form.']
    return childScreen('Mark the main idea.',p('Tap a sentence in the passage.')+
     '<div class="jrGroup" role="group" aria-label="Passage about bees">'+lines.map((r,i)=>b('mark-'+i,r,s.selected===i,s.selected===i?'highlighter':'','aria-pressed="'+(s.selected===i)+'"')).join('')+'</div>'+
     actions(s.selected!=null?b('save-mark','Save my mark',true):'',b('later','Leave for later')))
   }
   if(therapy||care)return hidden()
   const summary=teen?name+' placed one point alone on both visits. An example helped with the second point on Dec 2.':name+' found the main idea once without help on Dec 2. A prompt and a model helped on two other attempts.'
   const facts=task(title('book-open-check','What stayed familiar'),p(summary),'<div class="jrBreakdown" role="region" tabindex="0" aria-label="Recorded support on two visits"><table class="dataTable"><caption>'+skill+' · Studio actions</caption><thead><tr><th scope="col">Visit</th><th scope="col">Alone</th><th scope="col">Prompted</th><th scope="col">Shown how</th></tr></thead><tbody>'+data.map((row,i)=>'<tr><th scope="row">'+(i?'Dec 2':'Nov 20')+'</th>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>',sub(other+' · Not measured yet.'))
   const response=s.attempt?note('New attempt · Dec 9',s.met?'The learner marked the target without a prompt. Check again later before making a lasting change.':'The learner marked a different place. Offer an example and try another day.'):''
   const next=s.reviewed?saved('Sam saved the follow-up. '+(s.met?'Repeat this skill later.':'Offer a worked example.')):s.attempt?(teacher?actions(b('review-return','Record follow-up',true)):actions(as('teacher','Review as teacher'))):s.assigned?actions(as('learner','Open return activity',true)):teacher?actions(b('assign','Offer one more example',true)):actions(as('teacher','Open teacher review',true))
   const plan=s.reviewed?'Follow-up recorded':s.attempt?'New work to review':s.assigned?'Available in Studio':'Ready to review'
   return card(name+'’s return to learning',tag(plan,!!s.reviewed),facts+response+next,
    side('Where more help was useful',p('One step needed an example after the break. Two visits cannot establish a lasting change. The learning goal stays the same.'),'heart-handshake')+
    side(parent?'At home':'In class',p(parent?'Let '+name+' choose an optional reading or math activity.':'Offer one familiar example. Check again on a different day.')+(s[actor+'Plan']?tag('Saved for this week',true):actions(b('home-plan',parent?'Save a practice idea':'Save a teaching note'))),'calendar-days'))
  }
  function privacy(){
   const gone=s.deleted,withdrawn=s.off,request=s.request
   if(child){
    if(gone)return childScreen('This sign-in has ended.',p('Ask your adult for help.'))
    return childScreen('Your work is here.',p('You can open your saved work or take a break.'))
   }
   if(!parent){
    if(gone&&(!teacher||s.family))return hidden('Access has ended','This account has no shared work to open.')
    if(gone)return card('Your school assignment',tag('School access only',true),p('Only the school’s own class records remain available under this active assignment. Family-shared work is unavailable.'),side('Next step',p('Use the assigned class activity. Ask your school about its own record policy.'),'school'))
    return card('Your shared task',tag('Current access',true),p(care?'Help with the assigned reading task.':therapy?'Use the approved communication supports.':'Keep the existing classroom activity and supports.')+
     (withdrawn&& !care?note('Current settings','New automated suggestions are unavailable. Existing work remains available.'):''),side('How to continue',p('Use only the information shared for your task.'),'shield-check'))
   }
   const es=s.es,t=(en,spanish)=>es?spanish:en
   if(gone)return '<section class="sheet jrEnd">'+ic('shield-check',34)+'<h2 tabindex="-1">'+t('Family account closed','Cuenta familiar cerrada')+'</h2>'+p(t('Example complete. Family access has ended. Separately held records follow their own retention rules.','Ejemplo terminado. El acceso familiar terminó. Los registros separados tienen sus propios plazos de conservación.'))+sub(t('No real account or data was changed.','No se modificaron cuentas ni datos reales.'))+'</section>'
   if(panel==='withdraw'||panel==='delete'||panel==='final'){
    const info={
     withdraw:[t('Review consent withdrawal','Revisar la retirada de permiso'),t('Maya Chen would stop Aivo from using responses and preferences to make new AI suggestions. Existing work and approved supports remain available.','Maya Chen dejaría de permitir que Aivo use respuestas y preferencias para hacer nuevas sugerencias de IA. Los trabajos y apoyos aprobados seguirían disponibles.'),t('Withdraw example consent','Retirar el permiso de ejemplo')],
     delete:[t('Review account closure request','Revisar la solicitud de cierre'),t('This example has one learner and one verified parent. You can request an export first. A reviewer checks which family records may be deleted. Sending a request does not erase them.','Este ejemplo tiene un estudiante y una madre verificada. Puede solicitar una copia primero. Una persona revisará qué registros pueden borrarse. Enviar la solicitud no borra los datos.'),t('Confirm example request','Confirmar la solicitud de ejemplo')],
     final:[t('Review the example decision','Revisar la decisión de ejemplo'),t('Family access, shared work and private settings would be removed. Separate school records and records that must be retained stay with their respective holders. A deleted family account cannot be recovered.','Se eliminarían el acceso familiar, los trabajos compartidos y los ajustes privados. La escuela y otros responsables conservarían los registros que deban guardar. No se podrá recuperar la cuenta eliminada.'),t('Confirm example closure','Confirmar el cierre de ejemplo')]
    }[panel]
    return review(info[0],p(info[1])+sub(t('Design example only. No data or permissions will change.','Es una simulación. No se modificarán datos ni permisos.')),'privacy-confirm',info[2],es?'es':'en')
   }
   const lang=options([['en','English'],['es','Español']],es?'es':'en')
   return card(t('Family privacy','Privacidad familiar'),tag(t('Example only','Solo ejemplo'),false,'shield-check'),lang+
    '<div class="jrGroup" lang="'+(es?'es':'en')+'">'+
    task(title('sliders-horizontal',t('AI suggestions','Sugerencias de IA')),p(withdrawn?t('Permission withdrawn. Earlier work stays available.','Permiso retirado. Los trabajos anteriores siguen disponibles.'):t('Maya lets Aivo propose changes using learner responses and preferences.','Maya permite que Aivo sugiera cambios según las respuestas y preferencias.')),withdrawn?tag(t('Suggestions off','Sugerencias desactivadas'),true):actions(b('withdraw',t('Review withdrawal','Revisar la retirada'))))+
    task(title('folder-closed',t('Close this family account','Cerrar esta cuenta familiar')),p(request?t('Waiting for review. The account stays open.','Revisión pendiente. La cuenta sigue abierta.'):t('One learner. One verified parent. Review the effect on everyone first.','Un estudiante. Una madre verificada. Revise las consecuencias para todos.')),
      !request?options([['linked',t('School linked','Con escuela')],['family',t('Family only','Solo familia')]],s.family?'family':'linked'):'',
      request?actions(b('cancel-request',t('Cancel request','Cancelar solicitud')),b('final',t('Show reviewed outcome','Ver decisión revisada'),true)):actions(b('delete',t('Review closure request','Revisar el cierre'))))+'</div>',
    side(t('What others can see','Lo que ven los demás'),p(t('Switch roles to inspect the effect. The private reason and signature stay with the decision maker.','Cambie de rol para ver el resultado. El motivo y la firma son privados.'))+actions(b('privacy',t('Privacy and export example','Privacidad y copia de ejemplo'))),'users'))
  }
  const views={j1:launch,j2:proposal,j4:help,j5:week,j6:coverage,j7:after,j8:privacy}
  function draw(focus=true){
   if(detached)return
   ctx.isolate(child)
   let content=views[j]()
   if(panel==='reset')content=review('Restart this example?',p('This clears the actions for this journey in this tab. Other examples stay as they are.'),'reset-go','Restart example')
   if(child){
    root.innerHTML='<div class="jr jrChild"><div class="jrChildTop"><img alt="Aivo Learning" src="../aivo.png">'+b('leave','Back to review',false,'arrow-left')+'</div>'+content+'</div>'
   }else{
    const heading='<div class="row jrHeading"><div><div class="jrKicker">Journey '+j.slice(1)+' of 8</div><h1>'+pages[j][0]+'</h1></div>'+actions(b('reset','Restart example',false,'rotate-ccw'),b('exit','All journeys',false,'layout-grid'))+'</div>'
    const tabs='<nav class="jrRoles" aria-label="Review as"><span>Review as</span>'+Object.entries(roles).map(([r,[t,icon]])=>b('role-'+r,t,false,icon,'aria-pressed="'+(actor===r)+'"')).join('')+'</nav>'
    const extra=parent&&['j1','j2','j4'].includes(j)?b('full',({j1:'Full setup and Discovery',j2:'Full proposal and lesson',j4:'Full request and delivery options'})[j],false,'arrow-up-right'):''
    root.innerHTML='<div class="jr">'+heading+tabs+content+'<div class="row jrAfter"><span>Design review · Fictional actions stay in this tab.</span>'+extra+'</div></div>'
   }
   if(focus)root.querySelector('[tabindex="-1"]')?.focus({preventScroll:true})
  }
  function read(){
   const live=root.querySelector('[data-jr-speech]'),speech=window.speechSynthesis
   const fallback=()=>{if(live)live.textContent='You can read the words here. Sound is unavailable.'}
   if(!speech||!window.SpeechSynthesisUtterance)return fallback()
   speech.cancel();say=new window.SpeechSynthesisUtterance(root.querySelector('.jrWord').textContent)
   say.rate=Number(s.value||'0.8');say.lang='en-US';say.onerror=fallback;speech.speak(say)
  }
  function onAction(k){
   if(k.startsWith('role-'))return next(k.slice(5))
   if(k==='leave'||k==='later')return next(s.back||'parent')
   if(k==='exit')return ctx.exit()
   if(k==='full')return ctx.family(j)
   if(k==='privacy')return ctx.family('privacy')
   if(k==='reset-go'&&panel==='reset'){delete events[sid];return ctx.viewAs('parent')}
   if(k==='reset')panel='reset'
   else if(k==='back'){panel='';draft='';warn=''}
   else if(j==='j1'){
    if(k==='invite-learner')s.started=true
    if(k==='share-start'){s.play='on';s.picks??=[]}
    if(k==='share-later')s.play='later'
    if(k.startsWith('block-')&&s.play==='on'){
     if(k==='block-undo')s.picks.pop()
     if(['block-1','block-2'].includes(k)&&s.picks.length<4)s.picks.push(Number(k.slice(-1)))
     if(k==='block-save'&&s.picks.length===4){
      const a=s.picks.filter(v=>v===1).length
      s.equal=a===2;s.result='Row 1 held '+a+' blocks. Row 2 held '+(4-a)+'.';s.discovery=true
     }
    }
    if(k==='review-profile')panel='approve'
    if(k==='confirm-profile'&&panel==='approve'&&parent&&s.discovery){s.reviewed=true;panel=''}
    if(k==='hold-setup'&&s.reviewed)s.held=true
    if(k==='review-setup'&&s.reviewed)panel='setup'
    if(k==='confirm-setup'&&panel==='setup'&&parent&&s.reviewed){s.approved=true;panel=''}
    if(k==='invite-team')panel='invite'
    if(k==='confirm-invites'&&panel==='invite'&&parent&&s.approved){s.sent=true;s.teacher=s.therapist='pending';panel=''}
    if(s.sent&&(teacher||therapy)){
     if(k==='inv-no')s[actor]='declined'
     if(k==='inv-verify')s[actor]='verified'
     if(k==='inv-accept'&&s[actor]==='verified')s[actor]='active'
    }
   }else if(j==='j2'){
    if(k==='j2-edit')panel='edit'
    if(k==='j2-yes'||k==='j2-no')panel=k.slice(3)
    if(k==='j2-confirm'&&parent&&['yes','no'].includes(panel)){s.outcome=panel==='yes'?'approved':'declined';panel=''}
    if(k==='listen')return read()
    if(k==='pieces'){const v=Number(s.value||2);s.offset=(s.offset||0)+v;if(s.offset>=4)s.offset=0;s.piece=''}
    if(k.startsWith('piece-'))s.piece=['4 + 2','3 + 3','5 + 1','2 + 4'][Number(k.slice(-1))]
    if(k==='j2-start'&&s.outcome==='approved')s.outcome='live'
    if(k==='j2-end'){window.speechSynthesis?.cancel();s.outcome='ended'}
   }else if(j==='j4'){
    if((k==='home'||k==='school')&&!s.phase)s.where=k
    if(k==='connected'||k==='offline')s.offline=k==='offline'
    if(k==='rest')s.rest=true
    if(k==='ask')s.phase=s.offline?'queued':'sent'
    if(k==='deliver'&&s.phase==='queued')s.phase='sent'
    if(k==='respond'&&s.phase==='sent'){s.by=actor;s.phase='responded'}
    if(k==='close'&&s.by===actor)panel='close'
    if(k==='confirmed-close'&&panel==='close'&&actor===s.by){s.phase='closed';panel=''}
   }else if(j==='j5'){
    if(k==='week-accept')s[actor]=1
    if(k==='week-close')panel='complete'
    if(k==='confirm-week'&&panel==='complete'){s[actor]=2;panel=''}
    if(k==='adapt-week')s[actor]=true
    if(k==='set-rest')s[actor+'Support']=true
    if(k==='pause-week'||k==='quiet-week')s.pause=k
   }else if(j==='j6'){
    if(['send-care','care-accept','care-refuse','observe','end-care'].includes(k))panel=k
    if(k==='send-care-ok'&&parent&&panel==='send-care'){s.access='invited';panel=''}
    if(k==='verify-care'&&care)s.access='verified'
    if(k==='care-yes'&&panel==='care-accept'){s.access='active';panel=''}
    if(k==='care-no'&&panel==='care-refuse'){s.access='declined';panel=''}
    if(k==='read'&&s.access==='active'){s.helping=true;return next('learner')}
    if(k==='read-together'||k==='read-skip')s.read=k==='read-skip'?'skip':'done'
    if(k==='save-observation'&&panel==='observe-review'&&s.access==='active'){(s.notes??=[]).push(draft);panel='';draft=''}
    if(k==='expire-care'||k==='end-now'&&panel==='end-care'&&parent){s.early=k==='end-now';s.access='ended';panel='';s.helping=false}
   }else if(j==='j7'){
    if(k==='home-plan')s[actor+'Plan']=true
    if(k==='assign'&&teacher)s.assigned=true
    if(k.startsWith('mark-'))s.selected=Number(k.slice(-1))
    if(k==='save-mark'){s.met=s.selected===(teen?2:0);s.attempt=true}
    if(k==='review-return'&&teacher)s.reviewed=true
   }else if(j==='j8'&&parent){
    if(k==='es'||k==='en')s.es=k==='es'
    if(k==='family'||k==='linked')s.family=k==='family'
    if(['delete','withdraw','final'].includes(k))panel=k
    if(k==='cancel-request')s.request=false
    if(k==='privacy-confirm'){
     if(panel==='withdraw')s.off=true
     if(panel==='delete')s.request=true
     if(panel==='final'&&s.request)s.deleted=true
     panel=''
    }
   }
   draw()
  }
  root.addEventListener('click',evt=>{
   const button=evt.target.closest('button[data-jr]')
   if(button&&!button.disabled&&root.contains(button))onAction(button.dataset.jr)
  },{signal:stop.signal})
  root.addEventListener('submit',evt=>{
   const f=evt.target.dataset.jrf
   if(!f)return
   evt.preventDefault()
   const vals=Object.fromEntries(new FormData(evt.target).entries())
   if(f==='observation'&&care&&s.access==='active'){
    if(!vals.comment.trim()){warn='Please enter an observation.';draft='';return draw()}
    warn='';draft={text:vals.comment.trim().slice(0,360),method:vals.method};panel='observe-review'
   }
   if(f==='edit'&&parent&&!s.outcome){s.value=vals.value;s.version=(s.version||1)+1;panel=''}
   draw()
  },{signal:stop.signal})
  draw(false)
  return ()=>{detached=true;stop.abort();if(say)window.speechSynthesis?.cancel();if(child)ctx.isolate(false)}
 }
 window.CircleModules.journeys={pages,nav:[],mount}
})()
