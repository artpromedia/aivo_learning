// Private design review. All identities, eligibility checks, contacts and events are fictional.
// The district grant and general co-teaching path are proposed flows, never live authorization.
(() => {
  'use strict'
  const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const ic=(k,n=20)=>window.ico(k,n)
  const b=(cmd,label,primary=false,icon='')=>'<button type="button" data-ds="'+cmd+'" class="'+(primary?'primary':'')+'">'+(icon?ic(icon):'')+label+'</button>'
  const line=(...x)=>'<div class="dsLine">'+x.join('')+'</div>'
  const sub=t=>'<p class="subtle">'+t+'</p>'
  const card=(...x)=>'<section class="sheet dsCard">'+x.join('')+'</section>'
  const notice=(x,icon='info')=>'<div class="dsNote">'+ic(icon)+'<div>'+x+'</div></div>'
  const badge=(text,ok=false)=>'<span class="dsBadge'+(ok?' good':'')+'">'+ic(ok?'circle-check':'clock',16)+text+'</span>'
  const h=(title,icon='users')=>'<div class="feature">'+ic(icon,23)+'<h2 tabindex="-1">'+title+'</h2></div>'
  const rec=(title,desc,actions,tag='')=>'<article class="dsPerson"><div class="dsHead"><h3>'+title+'</h3>'+tag+'</div>'+sub(desc)+actions+'</article>'
  const pair=(a,z)=>'<div class="dsPair">'+a+z+'</div>'
  const fact=(label,value)=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>'
  const list=items=>'<ul class="dsList">'+items.map(i=>'<li>'+i+'</li>').join('')+'</ul>'
  const states={pending:'Waiting for acceptance',verify:'Verify account',approved:'Waiting for parent approval',active:'Active',revoked:'Access ended',declined:'Declined',expired:'Expired',canceled:'Canceled'}
  const label=r=>badge(states[r.state],r.state==='active')
  const scopeNames={activity:'Today’s assigned activity',support:'Instructions for giving help',board:'Talk board for this activity'}
  const schoolTeam=[
    {key:'maya',name:'Maya Chen',role:'Parent',type:'parent',mail:'maya.chen@example.test'},
    {key:'robin',name:'Robin Chen',role:'Parent',type:'parent',mail:'robin.chen@example.test'},
    {key:'lee',name:'Erin Lee',role:'Reading intervention teacher',type:'staff',service:'Reading intervention',mail:'erin.lee@example.test'},
    {key:'diaz',name:'Noah Diaz',role:'Math co-teacher',type:'staff',service:'Shared math instruction',extension:true,mail:'noah.diaz@example.test'}
  ]
  const teacher='Sam Rivera'
  const school='Lakeview School'
  const live=r=>r&&['pending','verify','approved','active'].includes(r.state)
  const eligible=r=>r?.state==='active'
  const forRole={parent:'Parent',staff:'School colleague',care:'Caregiver'}
  window.districtMount=(root,ctx)=>{
    const who=ctx.person==='Jordan'?'Jordan':'Alex'
    const host=document.createElement('div')
    host.className='dsLab'
    root.replaceChildren(host)
    const end=new AbortController()
    const store=ctx.state.districtDemo??={}
    const d=store[who]??={links:{},grants:{},log:[],next:1,example:!ctx.familyOnly}
    let actor='teacher',page='home',choice='',flash='',draft=null,review=null,check='ok'
    const parentRows=()=>Object.values(d.links).filter(r=>r.type==='parent'&&eligible(r))
    const another=id=>parentRows().find(r=>r.key!==id)
    const activeParent=id=>eligible(d.links[id])&&d.links[id].type==='parent'
    const mayInvite=id=>activeParent(id)&&d.grants[id]==='active'
    const cardsFor=id=>Object.values(d.links).filter(r=>r.type==='care'&&r.owner===id)
    const source=id=>d.links[id]||schoolTeam.find(p=>p.key===id)
    const actorName=()=>actor==='teacher'?teacher:source(actor)?.name||'Invitation recipient'
    const log=(action,audience=[])=>d.log.unshift({action,by:actorName(),audience:[...new Set([actor,...audience])]})
    const audit=()=>{
      const shown=d.log.filter(r=>r.audience.includes(actor))
      if(!shown.length)return ''
      return '<details class="sheet dsHistory"><summary>Access history · '+shown.length+'</summary><ol>'+shown.map(r=>'<li><strong>'+e(r.by)+'</strong> · '+e(r.action)+'</li>').join('')+'</ol>'+sub('Newest event first. This history stays in the example.')+'</details>'
    }
    const switcher=()=>{
      const participants=Object.values(d.links)
      const roles=[['teacher','District teacher'],...participants.map(r=>[r.key,forRole[r.type]+' · '+(participants.filter(t=>t.type===r.type).indexOf(r)+1)])]
      return '<div class="dsTools"><span>'+ic('eye',18)+' Review as</span><div role="group" aria-label="View the same invitation from another role">'+roles.map(([id,txt])=>'<button type="button" data-ds="as:'+id+'" aria-pressed="'+(id===actor)+'">'+txt+'</button>').join('')+'</div>'+b('exit','Back to family',false,'arrow-left')+'</div>'
    }
    function go(next='home',id='',msg=''){
      page=next;choice=id;flash=msg;draw()
    }
    const as=(id,txt)=>b('as:'+id,txt||'Open recipient view',false,'eye')
    const grantSummary=id=>({active:'May invite caregivers',expired:'Permission expired',revoked:'Permission withdrawn'})[d.grants[id]]||'No caregiver invitation permission'
    const rosterCard=p=>{
      const r=d.links[p.key]
      const isParent=p.type==='parent',yes=eligible(r)
      const desc=isParent?'Guardian on the district roster':p.service+' · Assigned here'+(p.extension?' · Proposed co-teacher access':'')
      let action=[]
      if(!live(r))action.push(b('invite:'+p.key,'Invite '+p.name.split(' ')[0],p.key==='maya','user-plus'))
      if(live(r))action.push(as(p.key,'View as '+p.name.split(' ')[0]))
      if(live(r)&&!yes)action.push(b('cancel:'+p.key,'Cancel invitation'))
      if(yes&&isParent)action.push(b((mayInvite(p.key)?'withdraw:':'grant:')+p.key,mayInvite(p.key)?'Withdraw permission':'Allow caregiver invitations',!mayInvite(p.key)))
      if(yes&&!isParent)action.push(b('end:'+p.key,'End assignment'))
      const extra=yes&&isParent?'<p class="dsGrant">'+ic('shield-check',17)+grantSummary(p.key)+'</p>'+(mayInvite(p.key)?b('expire:'+p.key,'Preview permission expiry'):''):''
      return rec(e(p.name),desc+(r?.state==='approved'?' · The current parent must confirm.':''),line(...action)+extra,r?label(r):'')
    }
    function teacherHome(){
      return '<div class="dsHead"><div><p class="dsMicro">District account · '+school+'</p><h1 tabindex="-1">'+who+'’s school team</h1></div>'+badge('Assigned teacher · '+teacher,true)+'</div>'+
        pair(card(h('Connect parents','users'),'<p>Choose a parent on the verified school roster. Each parent must confirm their own invitation.</p>',
          ...schoolTeam.filter(p=>p.type==='parent').map(rosterCard),
          notice('<strong>Proposed caregiver permission</strong><p>After a parent connects, you can allow that parent to invite caregivers for '+who+' only. The parent chooses who helps.</p>','shield-check')),
        card(h('Invite a teacher','school'),'<p>Choose a colleague who works with '+who+' at this school.</p>',...schoolTeam.filter(p=>p.type==='staff').map(rosterCard),
          '<details><summary>Who cannot be invited?</summary>'+sub('A teacher at another school or without a current assignment cannot be added. A teacher invited by a family cannot manage this roster.')+
          line(b('blocked:other','Try another school'),b('blocked:unassigned','Try an unassigned teacher'),b('blocked:guardian','Try an unmatched parent'))+'</details>',
          sub('The district supports intervention staff. General co-teacher access is a proposed extension.')))+(ctx.familyOnly?'':card(h('Discovery assessment','file-text'),sub('As the assigned teacher, you can submit an existing IEP or 504 plan. A parent reviews it before Discovery.'),b('iep','Submit a plan for review',false,'upload')))+audit()
    }
    function scope(r){
      if(r.type==='parent')return ['Review your learner’s progress and shared school work.','Respond to school requests and see your own permissions.','Caregiver invitations require a separate grant for this learner.']
      if(r.type==='staff')return [r.service+' work and the supports needed for it.','Access ends when this assignment ends.','No family billing, guardian decisions or invitations.']
      return [...r.scope.map(k=>scopeNames[k]),'No billing, permission changes, private records or invitations.']
    }
    function teacherInvite(p){
      const parent=p.type==='parent'
      return card(h('Review the '+(parent?'parent':'teacher')+' invitation','mail'),
        '<dl>'+fact('Learner',who+' Chen')+fact('Recipient',p.name+' · '+e(p.mail))+fact('Connection',parent?'District roster · Guardian':p.service+' · '+school)+fact('Invited by',teacher)+'</dl>',
        '<h3>After verification and acceptance</h3>',list(scope(p)),
        parent&&another(p.key)?notice('A connected parent must confirm this additional guardian. Each parent also confirms their own invitation.'):'',
        p.extension?notice('Proposed co-teacher access. This requires a new service permission.'):'',
        sub('The invitation does not show the learner’s name. No email will be sent.'),line(b('home','Cancel'),b('send:'+p.key,'Confirm example invitation',true)))
    }
    function receive(r){
      if(!r||!live(r))return card(h('No active access','shield-check'),sub((r?states[r.state]+'. ':'')+'No learner information is available.'),line(as('teacher','Back to district teacher')))
      if(r.state==='approved')return card(h('Waiting for a parent','clock'),sub('Your response is recorded. A connected parent still needs to approve this request.'),as(another(r.key).key,'Open existing parent view'))
      if(r.state==='verify')return card(h('Verify the recipient','shield-check'),sub('This invitation is for '+e(r.name)+' · '+forRole[r.type]+'.'),notice(r.type==='parent'?'The district checks the account and the guardian record again. Your email alone cannot open a learner record.':r.type==='staff'?'The school checks the account, school and current assignment again.':'The service checks the invited account and the parent’s permission again.'),
        line(b('mismatch','Show a failed check'),b('verify','Show verified match',true)))
      if(r.state==='pending')return card(h('Review your invitation','mail'),sub('For '+e(r.name)+' · '+forRole[r.type]),list(scope(r)),sub('You can decline. No learner data is visible until all checks are complete.'),line(b('decision:decline','Decline'),b('decision:accept','Accept invitation',true)))
      if(r.type==='parent')return parentHome(r)
      const staff=r.type==='staff'
      return card(h(who+' · '+(staff?r.role:'Shared activity'),staff?'book-open':'heart-handshake'),sub(e(r.name)+' · '+(staff?school:'Caregiver')),badge('Active access',true),
        staff?notice(r.key==='lee'?(who==='Jordan'?'Read a short concert notice. Offer sound tiles when requested.':'Find the main idea in a report. Offer a visual cue if asked.'):(who==='Jordan'?'Graph a quadratic. Show one piece at a time.':'Compare prices on a number line. Make symbols available.')):
        list([...(r.scope.includes('activity')?['Read together · '+(who==='Jordan'?'Concert update':'Robot team report')]:[]),...(r.scope.includes('support')?['Give time to answer. Offer a break when asked.']:[]),...(r.scope.includes('board')?['Talk board · Help, break and yes or no.']:[])]),
        sub(staff?'Only your assigned instruction and its supports are shared.':'Only the items shared for this activity are available.'),
        line(as(staff?'teacher':r.owner,staff?'Back to district teacher':'Back to parent')))+audit()
    }
    function parentHome(p){
      const requests=Object.values(d.links).filter(r=>r.type==='parent'&&r.state==='approved'&&r.key!==p.key)
      const cards=cardsFor(p.key).map(r=>rec(e(r.name),r.scope.map(k=>scopeNames[k]).join(' · '),line(as(r.key,'View caregiver invitation'),live(r)?b((eligible(r)?'end:':'cancel:')+r.key,eligible(r)?'End access':'Cancel invitation'):'') ,label(r)))
      return card(h(who+' · School connection','school'),sub(p.name+' · Verified parent · '+school),badge('Connected',true),
        ...requests.map(r=>rec('Another parent requested access',r.name+' verified their account and accepted the school request.',line(b('decline-parent:'+r.key,'Decline'),b('approve-parent:'+r.key,'Review parent access',true)))),
        notice('<strong>'+grantSummary(p.key)+'</strong><p>'+(mayInvite(p.key)?'You may invite a caregiver for '+who+'. Aivo checks for an available place and verifies the recipient.':'A district teacher can grant this right to you for '+who+'. You can still use your existing school connection.')+'</p>','shield-check'),
        mayInvite(p.key)?line(b('new-care','Invite a caregiver',true,'user-plus'),b('no-seat','Preview no place available')):'',
        ...cards,line(as('teacher','Back to district teacher'),b('family','Family plan invitations')))+audit()
    }
    function caregiverForm(){
      const x=draft
      return card(h('Invite a caregiver','user-plus'),sub(who+' · Requested by '+actorName()+' · School permission'),
        '<form data-district-form autocomplete="off"><label>Caregiver name<input name="name" maxlength="64" required value="'+e(x.name)+'"></label><label>Example email address<input name="email" type="email" maxlength="120" required value="'+e(x.mail)+'"></label>'+
        '<fieldset><legend>Choose what to share</legend>'+Object.entries(scopeNames).map(([id,label])=>'<label class="dsCheck"><input type="checkbox" name="'+id+'" '+(x.scope.includes(id)?'checked':'')+'><span>'+label+'</span></label>').join('')+'</fieldset>'+
        sub('Use fictional details. A caregiver cannot invite other people or change school permissions.')+
        '<div class="dsLine">'+b('home','Cancel')+'<button class="primary" type="submit">Review caregiver invitation</button></div></form>')
    }
    function caregiverReview(){
      return card(h('Review caregiver access','clipboard-check'),'<dl>'+fact('Learner',who)+fact('Parent',actorName())+fact('Recipient',e(draft.name)+' · '+e(draft.mail))+'</dl>',list(scope(draft)),
        notice('A place is available in this district example. The caregiver must verify and accept before access begins.'),
        line(b('edit-care','Edit invitation'),b('send-care','Confirm caregiver invitation',true)))
    }
    function restricted(){
      const isRoster=choice==='guardian'
      return card(h('This invitation cannot continue','shield-check'),sub(({other:'The colleague works at a different school.',unassigned:'The colleague has no current assignment for this learner.',guardian:'The contact does not match a guardian on the school roster.',seat:'The district has no caregiver place available. Your permission is unchanged.',mismatch:'The account or relationship did not match. No learner information has been shared.'})[choice]||'The requested action is unavailable.'),
       choice==='seat'?sub('Ask the school about availability.'):isRoster?sub('Ask the school office to review the guardian record.'):sub('Check the account and active assignment before trying again.'),
       line(b('home',choice==='mismatch'?'Return to verification':'Go back',true)))
    }
    function confirmation(){
      const {cmd,id}=review,r=source(id),person=e(r.name)
      const data={
        grant:['Allow caregiver invitations?',person+' may invite caregivers for '+who+' only. This grants no caregiver access by itself. Other learners and parents are unchanged.','Confirm permission'],
        withdraw:['Withdraw permission?',person+' will no longer be able to send new invitations for '+who+'. Pending invitations close. Existing caregiver access is reviewed separately.','Confirm withdrawal'],
        expire:['Preview permission expiry?',person+' can no longer send invitations when the grant expires. Pending invitations close. Existing caregiver access stays separate.','Show expiry'],
        cancel:['Cancel this invitation?',person+' will no longer be able to accept this invitation.','Confirm cancellation'],
        end:['End this access?',person+' will lose this shared access. Other relationships are unchanged.','Confirm end of access'],
        accept:['Accept the invitation?','Only the reviewed access can start. Any remaining checks still apply.','Confirm acceptance'],
        decline:['Decline the invitation?','This invitation will close. No access will begin.','Confirm decline'],
        'approve-parent':['Approve a second parent?',person+' will be a verified parent for '+who+' and can review shared learning and school requests. Caregiver invitations still need a separate permission.','Confirm parent access'],
        'decline-parent':['Decline this parent request?',person+' will receive no access through this request.','Confirm decline']
      }[cmd]
      return card(h(data[0],'shield-check'),'<p>'+data[1]+'</p>', ['grant','withdraw','expire'].includes(cmd)?notice('Proposed district permission · Example only'):'',line(b('home','Go back'),b('confirm',data[2],true)))
    }
    function draw(initial=false){
      const r=d.links[actor]
      const isParent=actor==='maya'&&activeParent(actor)&&!ctx.familyOnly
      ctx.isolate(!isParent)
      const body=!d.example?card(h('No connected school','school'),sub('This learner has family access only. You can explore a separate fictional district example without changing this family.'),line(b('family','Family plan invitations'),b('example','Open separate school example',true))):
        page==='blocked'?restricted():page==='confirm'?confirmation():page==='invite'?teacherInvite(source(choice)):page==='care'?caregiverForm():page==='care-review'?caregiverReview():actor==='teacher'?teacherHome():receive(r)
      host.innerHTML=(isParent?'':'<div class="dsBrand"><img src="../aivo.png" alt="Aivo Learning"><b>'+(!d.example?'School example':actor==='teacher'?'Teacher':forRole[r?.type]||'Invitation')+'</b></div>')+
        (d.example?switcher():b('exit','Back to family'))+
        (flash?'<div role="status" class="dsFlash">'+ic('circle-check')+e(flash)+'</div>':'')+
        '<div class="dsBody">'+body+'</div>'+sub('Design preview · Fictional accounts and example permissions. Nothing is sent or changed outside this tab.')
      if(!initial){host.querySelector('.dsBody h1,.dsBody h2')?.focus({preventScroll:true});window.scrollTo(0,0)}
    }
    const endPending=owner=>cardsFor(owner).filter(r=>live(r)&&!eligible(r)).forEach(r=>{r.state='canceled'})
    const confirm=()=>{
      const {cmd,id}=review||{},r=d.links[id]
      if(!r)return go()
      let msg=''
      if(['grant','withdraw','expire'].includes(cmd)&&actor==='teacher'&&activeParent(id)){
        d.grants[id]=cmd==='grant'?'active':cmd==='expire'?'expired':'revoked'
        if(cmd!=='grant')endPending(id)
        msg=grantSummary(id)+' · '+r.name+' · '+who
        log(msg,[id])
      }else if(['accept','decline'].includes(cmd)&&actor===id&&r.state==='pending'){
        if(r.type==='care'&&!mayInvite(r.owner))return go()
        const prior=r.type==='parent'?another(id):null
        r.state=cmd==='decline'?'declined':prior?'approved':'active'
        msg=r.state==='approved'?'Your response is waiting for a connected parent.':r.state==='active'?'Access confirmed for this example.':'Invitation declined.'
        log(r.state==='approved'?'Requested guardian approval.':r.state==='active'?'Accepted the invitation.':'Declined the invitation.',[r.owner,...(prior?[prior.key]:[])])
      }else if(['approve-parent','decline-parent'].includes(cmd)&&activeParent(actor)&&actor!==id&&r.type==='parent'&&r.state==='approved'){
        r.state=cmd==='approve-parent'?'active':'declined'
        msg=r.state==='active'?'The second parent is connected.':'The request was declined.'
        log(msg,['teacher',id])
      }else if((cmd==='cancel'||cmd==='end')&&r.owner===actor&&live(r)&&(cmd==='end')===eligible(r)&&!(eligible(r)&&r.type==='parent')){
        r.state=cmd==='cancel'?'canceled':'revoked';msg=states[r.state]+' · '+r.name+'.';log(msg,[id])
      }
      review=null;return go('home','',msg)
    }
    host.addEventListener('click',ev=>{
      const el=ev.target.closest('[data-ds]');if(!el||!host.contains(el))return
      const [cmd,id]=el.dataset.ds.split(':'),r=source(id),me=d.links[actor]
      if(cmd==='exit'||cmd==='family'){ctx.isolate(false);return cmd==='family'?ctx.go('invitations'):ctx.exit?ctx.exit():ctx.go('team')}
      if(cmd==='example'){d.example=true;return go()}
      if(cmd==='iep'&&actor==='teacher'&&!ctx.familyOnly){ctx.state.openStaffRecord=true;return ctx.go('iep')}
      if(cmd==='home'){review=null;draft=null;return go()}
      if(cmd==='as'&&(id==='teacher'||d.links[id])){actor=id;draft=null;review=null;return go()}
      if(cmd==='blocked'&&actor==='teacher')return go('blocked',id)
      if(cmd==='mismatch'&&me?.state==='verify')return go('blocked','mismatch')
      if(cmd==='invite'&&actor==='teacher'&&r&&r.type!=='care'&&!live(r))return go('invite',id)
      if(cmd==='send'&&actor==='teacher'&&id===choice&&page==='invite'&&!live(r)){
        d.links[id]={...r,state:'verify',owner:'teacher'};log('Invited '+r.name+' · '+r.role+'.')
        return go('home','','Invitation recorded. Open the recipient view to verify and accept.')
      }
      if(cmd==='verify'&&me?.state==='verify'){
        if(me.type==='care'&&!mayInvite(me.owner))return go('blocked','mismatch')
        me.state='pending';return go()
      }
      if(cmd==='decision'&&me?.state==='pending'){review={cmd:id,id:actor};return go('confirm')}
      if(['grant','withdraw','expire','cancel','end','approve-parent','decline-parent'].includes(cmd)&&r){review={cmd,id};return go('confirm')}
      if(cmd==='confirm'&&review)return confirm()
      if(cmd==='no-seat'&&mayInvite(actor))return go('blocked','seat')
      if(cmd==='new-care'&&mayInvite(actor)){
        const n=d.next
        draft={type:'care',role:'Caregiver',name:n===1?'Jo Park':n===2?'Taylor Brooks':'Caregiver '+n,mail:'helper'+n+'@example.test',scope:['activity','support'],owner:actor}
        return go('care')
      }
      if(cmd==='edit-care'&&draft&&mayInvite(actor))return go('care')
      if(cmd==='send-care'&&page==='care-review'&&draft&&mayInvite(actor)){
        const key='helper'+(d.next++);d.links[key]={...draft,key,state:'verify'}
        log('Invited '+draft.name+' to help with a shared activity.');draft=null
        return go('home','','Caregiver invitation recorded. Verification is still required.')
      }
    },{signal:end.signal})
    host.addEventListener('submit',ev=>{
      ev.preventDefault();if(page!=='care'||!draft||!mayInvite(actor))return
      const f=new FormData(ev.target)
      draft={...draft,name:String(f.get('name')||'').trim(),mail:String(f.get('email')||'').trim().toLowerCase(),scope:Object.keys(scopeNames).filter(k=>f.has(k))}
      const duplicate=[...schoolTeam,...Object.values(d.links).filter(live)].some(r=>r.mail===draft.mail)
      if(!draft.name||!draft.scope.length||duplicate){
        const field=ev.target.querySelector(!draft.name?'[name=name]':duplicate?'[name=email]':'[name=activity]')
        field.setCustomValidity(!draft.name?'Enter a name.':duplicate?'Use a different example address. This one is already assigned.':'Choose at least one item to share.')
        field.reportValidity();ev.target.addEventListener('input',()=>field.setCustomValidity(''),{once:true});return
      }
      go('care-review')
    },{signal:end.signal})
    draw(true)
    return ()=>{end.abort();ctx.isolate(false)}
  }
})()
