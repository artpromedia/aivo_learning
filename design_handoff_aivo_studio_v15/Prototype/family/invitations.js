/* Family workspace design. The role choices mirror the adult-journeys family catalog.
   No form submits externally. Every example is isolated by learner, source and tier. */
(() => {
  'use strict'
  const tiers={'Aivo Free':[2,0,0,0],'Aivo Pro':[2,1,0,0],'Aivo Premium':[2,3,1,1]}
  const roles={
    second:{label:'Co-parent',icon:'users',example:'Robin Chen',scope:['progress','work','homework','messages']},
    caregiver:{label:'Caregiver',icon:'heart-handshake',example:'Jo Park',scope:['progress','assignments','schedule','goals','observations'],optional:'goals'},
    teacher:{label:'Teacher',icon:'graduation-cap',example:'Sam Rivera',scope:['progress','work','homework','messages'],optional:'homework'},
    therapist:{label:'Therapist',icon:'message-circle',example:'Casey Lee',scope:['progress','goals','schedule','notes','messages'],optional:'messages'}
  }
  const labels={progress:'Progress',work:'Lesson work',homework:'Homework summary',messages:'Messages',assignments:'Shared assignments',schedule:'Session schedule',goals:'Shared goals',observations:'Observations',notes:'Session notes'}
  const rolesList=Object.keys(roles), lengths=['Ongoing','School year','90 days','30 days']
  const badges={pending:'Invitation pending',active:'Active',paused:'Access paused',declined:'Declined',expired:'Invitation expired',removed:'Access ended',canceled:'Invitation canceled'}
  const takesSeat=r=>['pending','active','paused'].includes(r.status)
  const defaultPlan='Aivo Premium'
  const dbFor=ctx=>{
    const db=ctx.state.familyInvitations??={plan:ctx.state.selectedPlan||defaultPlan,examples:{}}
    const tier=ctx.plan||db.plan
    const plan=Object.hasOwn(tiers,tier)?tier:defaultPlan
    const household=db.examples[plan]??={people:[],history:[],serial:0}
    return {db,plan,household}
  }
  window.invitationSummary=ctx=>{
    const {plan,household}=dbFor(ctx)
    const people=household.people.map(({name,role,status,verified})=>({name,role,status,verified}))
    const count=key=>people.filter(p=>p.status===key).length
    return {plan,people,pending:count('pending'),active:count('active'),paused:count('paused'),total:people.filter(takesSeat).length}
  }
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const ico=(k,n=19)=>window.ico(k,n)
  const b=(action,text,primary=false,icon='')=>'<button type="button" data-iv="'+action+'" '+(primary?'class="primary"':'')+'>'+(icon?ico(icon):'')+esc(text)+'</button>'
  const line=(...xs)=>'<div class="ivLine">'+xs.join('')+'</div>'
  const buttons=(...xs)=>'<div class="onActions">'+xs.join('')+'</div>'
  const info=(title,text,icon='shield-check')=>'<div class="onInfo">'+ico(icon,21)+'<div><strong>'+esc(title)+'</strong><p>'+esc(text)+'</p></div></div>'
  const card=(title,copy,content,icon='users')=>'<section class="sheet onStage"><div class="onTitle"><span class="onBadge">'+ico(icon,24)+'</span><div><h2 tabindex="-1">'+esc(title)+'</h2><p>'+esc(copy)+'</p></div></div>'+content+'</section>'
  const facts=rows=>'<dl class="onFacts">'+rows.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd dir="auto">'+esc(v)+'</dd></div>').join('')+'</dl>'
  const sample=(id,title)=>'<div class="onDemo"><span>'+ico('eye',17)+' Preview only</span>'+b(id,title)+'</div>'
  const pick=(name,label,value,rows)=>'<label class="onField">'+esc(label)+'<select name="'+name+'">'+rows.map(k=>'<option '+(value===k?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select></label>'
  const visible=(rec)=>rec.scope.map(k=>labels[k]).join(' · ')
  const badge=rec=>'<span class="pale '+(rec.status==='active'?'ivActive':'')+'">'+ico(rec.status==='active'?'circle-check':'info',17)+esc(rec.verified&&rec.status==='active'?'Verified parent':badges[rec.status])+'</span>'
  const mask=email=>email.slice(0,Math.min(2,email.indexOf('@')))+'•••@'+email.split('@')[1]
  const owner={name:'Maya Chen',email:'maya.chen@example.test'}
  const returned=()=>b('return','Back to parent preview')
  window.invitationMount=(root,ctx)=>{
    const node=document.createElement('div'), controller=new AbortController(), opts={signal:controller.signal}
    node.className='onLab ivLab'
    root.replaceChildren(node)
    const p=ctx.person
    if(!['Alex','Jordan'].includes(p)){node.textContent='No active family relationship. Return to your account.';return}
    let {db,plan,household:h}=dbFor(ctx)
    let page='home',rec=null,draft=null,action='',actor=owner,recipient=false,notice='',auth=false
    const account=()=>actor===owner||actor.verified&&actor.status==='active'
    const cap=k=>tiers[plan][rolesList.indexOf(k)]
    const used=k=>(k==='second'?1:0)+h.people.filter(r=>r.role===k&&takesSeat(r)).length
    const space=k=>cap(k)>used(k)
    const busy=(email,id)=>email===owner.email||h.people.some(r=>r.id!==id&&r.email===email&&takesSeat(r))
    const log=(who,what)=>{h.history.unshift({actor:who,what})}
    const done=()=>b('exit',ctx.exitLabel||'Back to team')
    const returnHome=()=>b('home','All invitations')
    const cancel=()=>b('cancel','Cancel')
    const tell=(text)=>'<div class="ivStatus" role="status">'+ico('circle-check',20)+'<span>'+esc(text)+'</span></div>'
    const extra=r=>r.role==='second'?info('Co-parent access','Accepting gives the selected permissions only. A verified parent must separately confirm equal authority after verification.'):
      r.role==='teacher'?info('Family invitation','This shares only the selected learning information. It does not add a school account or grant class access.','book-open'):''
    const history=()=>h.history.length?'<details class="ivHistory"><summary>Access history ('+h.history.length+')</summary><ol>'+h.history.map(e=>'<li><bdi>'+esc(e.actor)+'</bdi> · '+esc(e.what)+'</li>').join('')+'</ol></details>':''
    function home(){
      const chooser=ctx.plan?'<span class="pale">'+esc(plan)+'</span>':pick('ivTier','Preview a family plan',plan,Object.keys(tiers))
      const choices=rolesList.filter(k=>cap(k)).map(k=>{
        const r=roles[k]
        return '<div class="ivRow"><div class="ivWho">'+ico(r.icon,22)+'<div><h3>'+r.label+'</h3><p class="subtle">'+used(k)+' of '+cap(k)+' places used</p></div></div>'+
          (space(k)?b('new-'+k,'Invite '+r.label.toLowerCase(),false,'plus'):'<span class="pale">All places used</span>')+'</div>'
      }).join('')
      const ownerRow='<div class="ivRow"><div class="ivWho"><span class="avatar">MC</span><div><b>Maya Chen</b><p class="subtle">Verified parent'+(actor===owner?' · You':'')+'</p></div></div>'+(actor!==owner?b('owner','Return to Maya'):'')+'</div>'
      const rows=h.people.slice().sort((a,b)=>b.id-a.id).map(r=>'<button type="button" class="ivMember" data-iv="person-'+r.id+'"><span><bdi>'+esc(r.name)+'</bdi><small>'+roles[r.role].label+(r===actor?' · You':'')+'</small></span>'+badge(r)+ico('chevron-right',18)+'</button>').join('')
      return (notice?tell(notice):'')+'<div class="ivColumns">'+card('Invite someone to help '+p,'Choose a role. You review permissions before you invite anyone.',
        chooser+'<div class="ivRows">'+choices+'</div><p class="subtle">Maya uses one parent place. Active members, paused access and open invitations each hold a place.</p>'+
        (ctx.plan?'':'<p class="subtle">Each plan has its own example family. Changing the preview does not change billing.</p>')+
        buttons(done(),!ctx.familyOnly&&actor===owner?b('district','School invitations',false,'school'):''),
        'user-round-plus')+
        card('Family team',actor.name+' is managing this family example. School assignments and assessment requests stay separate.',
          '<div class="ivRows">'+ownerRow+rows+'</div>'+(!rows?'<p class="subtle">Nobody else has been invited in this example.</p>':'')+history(),'users')+'</div>'
    }
    function fresh(role){
      const candidates=role==='caregiver'?['Jo Park','Ari Wong','Dee West']: [roles[role].example]
      const email=n=>n.toLowerCase().replaceAll(' ','.')+'@example.test'
      const name=candidates.find(n=>!busy(email(n)))||candidates[0]
      return {role,name,email:email(name),scope:roles[role].scope.filter(x=>x!==roles[role].optional),duration:role==='caregiver'?'30 days':role==='teacher'?'School year':'Ongoing'}
    }
    function editor(){
      const r=draft,spec=roles[r.role],editing=!!r.id
      const contact=editing?facts([['Recipient',r.name],['Email',r.email]]):'<div class="onFields"><label class="onField">Name<input name="ivName" autocomplete="off" maxlength="72" required value="'+esc(r.name)+'" dir="auto"></label><label class="onField">Email address<input name="ivEmail" type="email" maxlength="180" autocomplete="off" required value="'+esc(r.email)+'" dir="ltr"></label></div>'
      return card((editing?'Change access for ':'Invite a ')+ (editing?r.name:spec.label.toLowerCase()),'For '+p+' · '+plan+' · Use fictional contact details.',
        '<form data-ivform autocomplete="off">'+contact+'<fieldset class="ivChoices"><legend>What may this person see?</legend><div class="onFields">'+
        spec.scope.map(k=>'<label class="onCheck"><input name="ivScope" type="checkbox" value="'+k+'" '+(r.scope.includes(k)?'checked':'')+'><span>'+labels[k]+'</span></label>').join('')+'</div></fieldset>'+
        pick('ivLength','How long access lasts',r.duration,lengths)+extra(r)+'<p data-iverr role="alert" hidden></p>'+
        buttons(cancel(),'<button type="submit" class="primary">'+(editing?'Review changes':'Review invitation')+'</button>')+'</form>',spec.icon)
    }
    const permissions=r=>facts([['Role',roles[r.role].label],['Permissions',visible(r)],['Access duration',r.duration]])
    function review(){
      const editing=!!draft.id
      return card(editing?'Review access changes':'Review invitation',actor.name+' · For '+p,
        facts([['Recipient',draft.name],['Email address',draft.email]])+permissions(draft)+extra(draft)+
        (editing?info('After confirmation','Only these permissions will remain. Previously shared information cannot be recalled.'):
         info('Invitation only','This preview sends no email. The recipient must use a matching verified account and accept. The invitation does not show the learner’s name.','mail'))+
        buttons(cancel(),b('edit','Edit'),b('confirm',editing?'Confirm changes':'Confirm example invitation',true)),'clipboard-check')
    }
    const statuses={
      pending:'No learner access yet. The invitation expires separately from the access period.',
      active:'The verified recipient can use the permissions below.',
      paused:'Access is paused. This place remains in use.',
      expired:'The link no longer works. This place is available again.',
      canceled:'The invitation was withdrawn. This person cannot use its link.',
      declined:'The person declined. No access was granted.',
      removed:'No learner information is available through this relationship.'
    }
    function detail(){
      const r=rec,pending=r.status==='pending',active=r.status==='active',paused=r.status==='paused',co=r.role==='second',self=r===actor
      let controls=[]
      if(pending)controls.push(b('resend','Resend invitation'),b('revoke','Cancel invitation'))
      if(active&&!r.verified)controls.push(b('adjust','Edit permissions'),b('pause','Pause access'))
      if(paused)controls.push(b('restore','Resume access'))
      if((active||paused)&&!self)controls.push(b('remove','End access'))
      if(!takesSeat(r)&&space(r.role))controls.push(b('again','Invite again'))
      return card(r.name,roles[r.role].label+' · '+r.email,
        (notice?tell(notice):'')+line(badge(r),'<p class="subtle">'+esc(statuses[r.status])+'</p>')+
        (r.verified&&active?info('Equal parent authority','Both verified parents can manage this learner’s family team. This does not transfer billing.'):permissions(r))+
        (co&&active&&!r.verified?info('Limited co-parent access','Only a verified parent can start a separate review for equal parent authority.')+line(b('proof','Review parent verification')):'')+
        (self?line(b('owner','Return to Maya')):'')+
        line(...controls)+buttons(returnHome(),b('preview',pending?'Preview recipient invitation':'Preview recipient view',true,'eye'))+
        (pending?sample('expired','Show an expired link'):'')+history(),roles[r.role].icon)
    }
    const changes={
      resend:['Resend invitation','The previous link will stop working. A replacement holds the same place. No email leaves this preview.','pending','replaced the invitation for'],
      revoke:['Cancel invitation','The link will stop working. The place will be available again.','canceled','canceled the invitation for'],
      pause:['Pause access','The person loses access until a verified parent restores it. Their place remains in use.','paused','paused access for'],
      restore:['Resume access','The permissions shown below will be restored for this learner.','active','restored access for'],
      remove:['End access','The person loses access to this learner. A new invitation is needed to return. History remains.','removed','ended access for']
    }
    function actionReview(){
      const r=rec,a=changes[action]
      if(action==='proof')return card('Verify a second parent','Maya Chen is reviewing '+r.name+' for '+p+'.',
        facts([['Account',r.email],['Email verification','Confirmed in this example'],['Current role','Co-parent with selected permissions']])+
        info('A separate check is required','Only a verified parent can request this change. The invited person cannot verify their own authority.')+
        buttons(cancel(),b('proofCheck','Request example verification',true)),'shield-check')
      if(action==='promote')return card('Review equal parent authority','The example verification passed for '+r.name+'.',
        facts([['Learner',p],['Account',r.email],['Current parent',actor.name]])+
        info('What will change','Both verified parents can manage family access and consent decisions. Billing stays with the current account holder. At least one verified parent must remain.')+
        buttons(cancel(),b('promote','Confirm equal parent authority',true)),'shield-check')
      return card(a[0]+' for '+r.name+'?',a[1],facts([['Learner',p],['Recipient',r.email]])+
        (r.verified?info('Parent access','This would end verified parent access for this learner. The other verified parent remains. Billing stays separate.'):permissions(r))+
        buttons(cancel(),b('apply','Confirm '+a[0].toLowerCase(),true)),'shield-check')
    }
    function invitee(){
      const r=rec,role=roles[r.role].label
      const preview='<div class="ivPreview"><span class="pale">'+ico('eye')+' Recipient preview</span>'+returned()+'</div>'
      let view
      if(!['active','pending'].includes(r.status)){
        view=card('No active access','This invitation or relationship is no longer available.',info('Next step','Contact the adult who invited you if you need help.'),'lock')
      }else if(r.status==='pending'){
        if(page==='wrong')view=card('Use the invited account','This account does not match the invitation. No information has been shared.',buttons(b('preview','Try another account',true)),'lock')
        else if(page==='accept'||page==='decline'){
          const accept=page==='accept'
          view=card(accept?'Review acceptance':'Review decline',accept?'The example account and role match. We will check the invitation again before granting access.':'No access will be granted. The parent will see your decision.',
           permissions(r)+buttons(b('preview','Go back'),b('recipientConfirm',accept?'Confirm acceptance':'Confirm decline',true)),'clipboard-check')
        }else view=card('You have a family invitation',role+' · '+mask(r.email),
          permissions(r)+(r.role==='second'?info('Co-parent invitation','This invitation gives the listed permissions. Equal parent authority requires separate verification.'):'')+
          (auth?info('Example account verified','The account matches the invitation and role. You can choose whether to accept.')+
            buttons(b('decline','Decline invitation'),b('accept','Accept invitation')):
            buttons(b('match','Use matching example account',true))+sample('wrong','Try a different account')),'mail')
      }else{
        const teen=p==='Jordan'
        const details={progress:teen?'Reading practice focused on vowel patterns.':'Reading practice focused on the main idea.',work:teen?'Saved word groups · train, rain, wait':'Saved report · Our robot at the school fair',homework:'One home activity is complete.',messages:'A private conversation with the inviting parent is available.',assignments:'Read the shared passage together.',schedule:'Shared reading · Saturday morning',goals:'Choose a way to ask for a break.',observations:'You can report what you notice during practice.',notes:'Practice asking for help in the next session.'}
        view=card(p+' · '+(r.verified?'Verified parent':role),r.name+' · '+(r.verified?'Family workspace':r.duration),
          facts(r.scope.map(k=>[labels[k],details[k]]))+
          (r.verified?info('Equal authority','You and Maya Chen can both manage family invitations for this learner.')+buttons(b('coManage','Manage family invitations',true)):
           r.role==='second'?info('Selected permissions only','A verified parent must confirm any change to your parent authority.'):'')+
          (!r.verified?'<p class="subtle">Only information shared with this role appears here.</p>':''),roles[r.role].icon)
      }
      return '<div class="onSingle ivGuest">'+preview+view+'</div>'
    }
    function draw(focus=true){
      ctx.isolate?.(recipient||actor!==owner)
      const parentBody=()=>page==='home'?home():page==='editor'?editor():page==='review'?review():page==='action'?actionReview():detail()
      node.innerHTML=(recipient?invitee():(actor===owner?'':'<div class="ivPreview"><span class="pale">'+esc(actor.name)+' · Verified parent preview</span>'+b('owner','Return to Maya')+'</div>')+
        (page==='home'?parentBody():'<div class="onSingle">'+parentBody()+'</div>'))+
        '<p class="subtle ivFoot">Fictional family · No invitation is sent and no real permission changes.</p>'
      if(focus){node.querySelector('h2')?.focus({preventScroll:true});window.scrollTo(0,0)}
    }
    const go=(next,msg='')=>{page=next;notice=msg;draw()}
    const back=()=>{recipient=false;auth=false;go('detail')}
    function submit(event){
      if(!event.target.matches('[data-ivform]'))return
      event.preventDefault()
      if(!account()||recipient||page!=='editor')return
      const f=event.target,form=new FormData(f)
      const fail=(msg,key)=>{const warning=f.querySelector('[data-iverr]');warning.textContent=msg;warning.hidden=false;f.querySelector('[name="'+key+'"]')?.focus()}
      const name=draft.id?draft.name:String(form.get('ivName')||'').trim()
      const email=draft.id?draft.email:String(form.get('ivEmail')||'').trim().toLowerCase()
      const scope=roles[draft.role].scope.filter(k=>form.getAll('ivScope').includes(k))
      const duration=form.get('ivLength')
      if(!name)return fail('Enter a fictional name.','ivName')
      if(!/^\S+@[^@\s]+\.[^@\s]+$/.test(email))return fail('Check the example email address.','ivEmail')
      if(busy(email,draft.id))return fail('This address has an invitation or access already. Choose another address.','ivEmail')
      if(!scope.length)return fail('Choose at least one permission.','ivScope')
      if(!lengths.includes(duration))return fail('Choose an access duration.','ivLength')
      Object.assign(draft,{name,email,scope,duration})
      go('review')
    }
    function click(event){
      const cmd=event.target.closest('button[data-iv]')?.dataset.iv
      if(!cmd||!account())return
      if(cmd==='return')return back()
      if(cmd==='owner'){actor=owner;recipient=false;return go('home')}
      if(recipient){
        if(cmd==='coManage'&&rec.verified&&rec.status==='active'){actor=rec;recipient=false;return go('home')}
        if(cmd==='preview')return go('guest')
        if(rec?.status!=='pending')return
        if(cmd==='match'){auth=true;return go('guest')}
        if(cmd==='wrong'){auth=false;return go('wrong')}
        if(auth&&['accept','decline'].includes(cmd))return go(cmd)
        if(auth&&cmd==='recipientConfirm'&&['accept','decline'].includes(page)){
          const accept=page==='accept';rec.status=accept?'active':'declined'
          log(rec.name,accept?'accepted the invitation. The account and role were verified.':'declined the invitation.')
          auth=false;return go('guest')
        }
        return
      }
      if(cmd==='exit'||cmd==='district'){ctx.isolate?.(false);return cmd==='district'?ctx.go('district'):ctx.exit?ctx.exit():ctx.go('team')}
      if(cmd==='home')return go('home')
      if(cmd==='cancel')return go(rec?'detail':'home')
      if(cmd.startsWith('person-')){rec=h.people.find(r=>r.id===Number(cmd.slice(7)));if(rec)return go('detail');return}
      if(cmd.startsWith('new-')&&rolesList.includes(cmd.slice(4))&&space(cmd.slice(4))){rec=null;draft=fresh(cmd.slice(4));return go('editor')}
      if(cmd==='edit')return go('editor')
      if(cmd==='confirm'&&page==='review'&&draft){
        if(draft.id){
          if(!rec||rec.status!=='active'||rec.verified||rec.id!==draft.id)return go('home','Access changed. Review the latest record.')
          rec.scope=draft.scope;rec.duration=draft.duration;log(actor.name,'changed permissions for '+rec.name+'.')
          return go('detail','Access updated in this preview.')
        }
        if(!space(draft.role)||busy(draft.email))return go('home','That place or address is already in use.')
        rec={...draft,id:++h.serial,status:'pending',verified:false};h.people.push(rec)
        log(actor.name,'invited '+rec.name+' as '+roles[rec.role].label.toLowerCase()+'.')
        return go('detail','Invitation prepared. No one has access yet.')
      }
      if(!rec)return
      if(cmd==='preview'){auth=false;recipient=true;return go('guest')}
      if(cmd==='again'&&!takesSeat(rec)&&space(rec.role)){draft={...rec,id:null};return go('editor')}
      if(cmd==='adjust'&&rec.status==='active'&&!rec.verified){draft={...rec};return go('editor')}
      if(cmd==='expired'&&rec.status==='pending'){rec.status='expired';log('Example service','marked the invitation for '+rec.name+' as expired.');return go('detail')}
      const promotable=()=>rec.role==='second'&&rec.status==='active'&&!rec.verified&&actor!==rec
      if(cmd==='proof'&&promotable()){action='proof';return go('action')}
      if(cmd==='proofCheck'&&action==='proof'&&promotable()){action='promote';return go('action')}
      if(cmd==='promote'&&action==='promote'&&promotable()){rec.verified=true;log(actor.name,'verified '+rec.name+' as an equal parent.');return go('detail','Parent authority confirmed in this preview.')}
      const allowed=op=>rec!==actor&&({pending:['resend','revoke'],active:rec.verified?['remove']:['pause','remove'],paused:['restore','remove']}[rec.status]||[]).includes(op)
      if(Object.hasOwn(changes,cmd)&&allowed(cmd)){action=cmd;return go('action')}
      if(cmd==='apply'&&page==='action'&&allowed(action)){
        const rule=changes[action];rec.status=rule[2];if(rec.status==='removed')rec.verified=false
        log(actor.name,rule[3]+' '+rec.name+'.')
        return go('detail',action==='resend'?'A replacement is ready. The previous link no longer works.':badges[rec.status]+' in this preview.')
      }
    }
    node.addEventListener('submit',submit,opts)
    node.addEventListener('click',click,opts)
    node.addEventListener('change',event=>{
      if(ctx.plan||recipient||event.target.name!=='ivTier'||!Object.hasOwn(tiers,event.target.value))return
      actor=owner;db.plan=event.target.value;({plan,household:h}=dbFor(ctx));rec=null;draft=null;go('home')
    },opts)
    draw(false)
    return ()=>{controller.abort();if(recipient||actor!==owner)ctx.isolate?.(false)}
  }
})()
