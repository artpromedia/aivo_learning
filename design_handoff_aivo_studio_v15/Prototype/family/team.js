/* Gate A component specimens. All examples reset at unmount. No network or storage. */
(() => {
  'use strict'
  const people = {
    parent:{ name:'Maya Chen', initials:'MC', role:'Parent', scope:['Learning activities and completed work','Support settings and family invitations'], end:'While the parent relationship is active' },
    caregiver:{ name:'Jo Park', initials:'JP', role:'Caregiver', scope:['Today’s activities and assigned tasks','Instructions for helping during a session','The talk board used in this session','Assigned reading goal and observation request'], end:'December 13, 2026' },
    teacher:{ name:'Sam Rivera', initials:'SR', role:'Teacher', scope:['Work and progress in the assigned class','Classroom supports and instructions','Class reports, reading replay and the shared Talk board'], end:'When the class assignment ends' },
    therapist:{ name:'Casey Lee', initials:'CL', role:'Therapist', scope:['Assigned goals and practice activities','Communication supports for the assigned sessions','Preview current supports and prepare suggestions'], end:'When the assignment ends' }
  }
  const allContacts = ['caregiver','teacher','therapist']
  const esc = value => String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const icon = (name,size=20)=>window.ico(name,size)
  const button = (action,label,kind='',symbol='')=>`<button type="button" class="tl-button ${kind}" data-act="${action}">${symbol?icon(symbol,18):''}${label}</button>`
  const avatar = key=>`<span class="tl-mark" aria-hidden="true">${people[key].initials}</span>`
  const copy = (name,sub)=>`<span class="tl-copy"><strong>${name}</strong><span class="tl-sub">${sub}</span></span>`
  const chip = label=>`<span class="tl-chip">${icon('check',17)}${label}</span>`
  const note = (content,key='shield-check')=>`<div class="tl-note">${icon(key,21)}<div>${content}</div></div>`
  const list = rows=>`<ul>${rows.map(label=>`<li class="tl-check">${icon('check',18)}<span>${label}</span></li>`).join('')}</ul>`
  const meta = rows=>`<dl class="tl-meta">${rows.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`
  const events = rows=>`<ol class="tl-events">${rows.map(([day,time,body])=>`<li><span class="tl-mark">${icon('clock',17)}</span><div class="tl-copy"><span>${body}</span><span class="tl-small">Dec ${day}, 2026 · ${time}</span></div></li>`).join('')}</ol>`
  const option = (id,selected,mark,title,sub)=>`<li><button type="button" class="tl-option" data-act="${id}" aria-pressed="${selected}">${mark}${copy(title,sub)}${selected?icon('check',19):''}</button></li>`
  const layout=(aside,main)=>`<div class="tl-grid"><section class="tl-card sheet">${aside}</section><div class="tl-stack"><section class="tl-card sheet" data-detail>${main}</section></div></div>`
  const title=label=>`<h2 tabindex="-1" data-focus>${label}</h2>`
  const appt = key=>key==='teacher'?'Class assignment':key==='therapist'?'Assigned sessions':key==='parent'?'Parent account':'Family invitation'

  window.teamMount = (root,role,learner,tab='team',ctx={})=>{
    const lab=document.createElement('div')
    lab.className='teamLab'
    root.replaceChildren(lab)
    if (!Object.hasOwn(people,role) || !['Alex','Jordan'].includes(learner) || !['team','messages','alerts'].includes(tab)) {
      lab.textContent='This view is unavailable. Return to your home screen.'
      return
    }
    const parent=role==='parent'
    const teamState=(ctx.state||{}).team??={events:[],threads:{},relations:{}}
    const contacts=ctx.familyOnly?['caregiver','therapist']:allContacts
    const inviteRoles=ctx.state?.selectedPlan==='Aivo Free'?[]:ctx.state?.selectedPlan==='Aivo Pro'?['caregiver']:allContacts
    const scopeFor=key=>ctx.familyOnly&&key==='teacher'?['Home learning shared by the parent','Support instructions for this activity']:people[key].scope
    const managed=key=>key==='caregiver'||(ctx.familyOnly&&key==='therapist')
    const isAlex=learner==='Alex'
    let selected=parent?'caregiver':role
    let mode='read', inviteRole='caregiver', scope=[], draft='', alertIndex=0
    let simulated=teamState.relations[selected]
    const inviteMail=()=>`sample.${inviteRole}@example.org`
    const teamHistory=()=>`<details class="tl-card sheet tl-activity" ${simulated?'open':''}><summary>${icon('clock')}Access history${icon('chevron-down',18)}</summary>${events([
      ...teamState.events,
      [7,'4:25 PM','Jo Park accepted the caregiver invitation.'],
      [7,'4:10 PM','Maya Chen invited Jo Park to help with sessions.'],
    ])}</details>`
    const person=(key,asSelf=false)=>`<div class="tl-line">${avatar(key)}${copy(people[key].name,people[key].role+(asSelf?' · You':''))}</div>`
    const back=()=>button('back','Cancel')
    const buttons=(...items)=>`<div class="tl-buttons">${items.join('')}</div>`
    const finish=(label,text)=>title(label)+note(`<p role="status">${text}</p>`,'check')+button('back','Done','tl-primary')
    const inviteForm=()=>title('Invite an adult')+`<p>Choose what to share with this person. Use the sample address for this preview.</p>
      <label class="tl-field">Role<select data-invite>${inviteRoles.map(key=>`<option value="${key}" ${key===inviteRole?'selected':''}>${people[key].role}</option>`).join('')}</select></label>
      ${meta([['Sample address',`<bdi>${inviteMail()}</bdi>`]])}
      <fieldset><legend>What can this person see?</legend>${scopeFor(inviteRole).map((item,i)=>`<label class="tl-consent"><input type="checkbox" data-scope="${i}" ${scope.includes(i)?'checked':''}>${item}</label>`).join('')}</fieldset>
      <p class="tl-sub">An invitation alone gives no access. The recipient must verify their account and the relationship must be active.</p>
      <div role="alert" data-error hidden></div>${buttons(button('review-invite','Review invitation','tl-primary'),back())}`
    function teamPanel(){
      const p=people[selected]
      if (parent && mode==='invite') return inviteForm()
      if (parent && mode==='review-invite') return title('Review invitation')+
        meta([['For',learner+' Chen'],['Recipient',`<bdi>${inviteMail()}</bdi>`],['Role',people[inviteRole].role],['Access ends',inviteRole==='caregiver'?people[inviteRole].end:'When the family ends this shared access']])+
        `<div><h3>Proposed access</h3>${list(scope.map(i=>scopeFor(inviteRole)[i]))}</div>`+
        note('The invitation shows the role and terms. It does not identify the learner before acceptance.')+
        buttons(button('confirm-invite','Confirm preview','tl-primary'),button('edit-invite','Edit'),back())
      if (parent && ['pause','remove'].includes(mode) && managed(selected)) {
        const pause=mode==='pause'
        return title(pause?'Review the pause':'Review removal')+person(selected)+
          `<div><h3>Access that would stop</h3>${list(p.scope)}</div>`+
          note(pause?`${p.name} would lose access to ${learner}’s shared information until you restore it or the invitation period ends.`:`${p.name} would lose this access to ${learner}’s information. A new invitation would be required to return. The access history would remain.`)+
          buttons(button('confirm-'+mode,pause?'Confirm pause preview':'Confirm removal preview','tl-primary'),back())
      }
      if (parent && mode==='done' && simulated) return finish(simulated.label,simulated.text)
      const paused=managed(selected) && simulated && ['pause','remove'].includes(simulated.action)
      return `<div class="tl-top"><div class="tl-copy">${title(parent?p.name:'Your access')}<p class="tl-sub">${p.role} · ${managed(selected)?'Family invitation':appt(selected)}</p></div>
        ${paused?`<span class="tl-chip">${simulated.action==='pause'?'Paused':'Removed'} · Preview</span>`:chip('Active')}</div>`+
        (paused?note('This example shows how access would stop. No permissions changed.'):`<div><h3>${parent&&selected!=='parent'?'What they can see':'What you can see'}</h3>${list(p.scope)}</div>`)+
        meta([['Learner',learner+' Chen'],['Access ends',ctx.familyOnly&&selected==='therapist'?'When the family ends this shared access':p.end]])+
        (parent && managed(selected) ? (paused?button('reset','Reset preview'):buttons(button('pause','Pause access','','pause'),button('remove','Remove access','','user-minus'))) :
          parent && selected!=='parent' ? note('The organization that assigned this role manages access.') :
          parent ? note('You can manage the family invitations you sent.') :
          note('You can see only the information shared for this role. Ask the person who arranged access if something is missing.'))
    }
    function team(){
      const aside=parent?
        `<h2>People helping ${learner}</h2><ul class="tl-options">${['parent',...contacts].map(key=>option('see-'+key,mode==='read'&&key===selected,avatar(key),people[key].name,people[key].role+(teamState.relations[key]?' · Inactive':'')+(key===role?' · You':''))).join('')}</ul>${button('invite','Invite an adult','tl-primary','plus')}` :
        `<h2>People you work with</h2>${person(role,true)}${person('parent')}<p class="tl-sub">These are the people connected to this part of ${learner}’s plan.</p>`
      return layout(aside,teamPanel())
    }
    function messages(){
      const who=people[selected]
      const other=parent?selected:'parent'
      const conversations={
        teacher:[isAlex?'Reading in class':'Planning a project',isAlex?'We paused after each paragraph today.':'We made a short outline before writing.',isAlex?'We can try that with the next story at home.':'We can use the same outline at home.'],
        caregiver:[isAlex?'Reading together':'Getting started',isAlex?'Would you like me to read with Alex this afternoon?':'Should we use the same checklist this afternoon?',isAlex?'Yes. Let Alex choose the story.':'Yes. Jordan can choose which step comes first.'],
        therapist:['Practice at home',`Would ${learner} like to choose a picture for our next session?`,'Yes. We can choose one this evening.']
      }
      const [topic,fromOther,fromMaya]=conversations[selected]
      const aside=`<h2>Conversations</h2>`+(parent?`<ul class="tl-options">${contacts.map(key=>option('thread-'+key,key===selected,avatar(key),people[key].name,conversations[key][0])).join('')}</ul>`:person('parent'))+
        `<p class="tl-sub">Only people in a conversation can read it.</p>`
      const audience=note(`<strong>Who can read this</strong><p>Maya Chen (parent) and ${who.name} (${who.role.toLowerCase()}) only.</p>`)
      const row=(key,time,body)=>`<li class="${key===role?'tl-mine':''}"><div class="tl-small">${key===role?'You':people[key].name} · ${time}</div><p class="tl-bubble">${body}</p></li>`
      let detail=title(topic)+audience
      if(teamState.relations[selected])detail+=note('This conversation is unavailable. The family invitation is no longer active.');else if(mode==='message-review') detail+=`<div class="tl-copy"><h3>Review your reply to ${people[other].name}</h3><p class="tl-bubble" dir="auto">${esc(draft)}</p></div>`+buttons(button('confirm-message','Preview sending','tl-primary'),button('edit-message','Edit reply'),back())
      else if(mode==='message-done') detail+=note('Reply added to this preview. Nothing was sent.','check')+button('back','Back to conversation')
      else detail+=`<div class="tl-copy"><p class="tl-small">December 9, 2026</p><ol class="tl-thread">${row(selected,'8:05 AM',fromOther)}${row('parent','8:18 AM',fromMaya)}${(teamState.threads[selected]||[]).map(t=>row('parent','Preview only',esc(t))).join('')}</ol></div>
      <label class="tl-field">Reply to ${people[other].name}<textarea data-reply dir="auto" rows="3" maxlength="600" autocomplete="off" placeholder="Use sample text only.">${esc(draft)}</textarea></label>
      <div role="alert" data-error hidden></div>${buttons(button('review-message','Review reply','tl-primary','message-circle'))}`
      return layout(aside,detail)
    }
    function alerts(){
      if (!parent && role!=='teacher') return `<section class="tl-card sheet">${title('You’re up to date')}<p>No new notifications for your role.</p>${buttons(button('home','Back to home','tl-primary'))}</section>`
      const records=isAlex?[
        ['Home','Asked for an adult',8,[['5:12 PM','Alex asked for an adult during a lesson.'],['5:12 PM','Delivered to Maya Chen, parent.'],['5:14 PM','Maya Chen responded in person.'],['5:18 PM','Maya Chen closed the request.']]],
        ['School','Stopped responding',7,[['10:20 AM','The lesson stopped receiving responses. The reason was unknown.'],['10:20 AM','Delivered to Sam Rivera, supervising teacher.'],['10:21 AM','Delivered to Maya Chen, parent.'],['10:23 AM','Sam Rivera checked in with Alex.'],['10:25 AM','Sam Rivera closed the request.']]],
        ['Home','Said they felt sick',4,[['4:30 PM','Alex said they felt sick.'],['4:30 PM','Delivered to Maya Chen, parent.'],['4:32 PM','Maya Chen responded in person.'],['4:36 PM','Maya Chen closed the request.']]]
      ].filter(row=>parent||row[0]==='School'):[]
      if(!records.length)return `<section class="tl-card sheet">${title('No requests need your attention')}<p>There are no check-ins to show for ${learner}.</p>${buttons(button('home','Back to home','tl-primary'))}</section>`
      const [place,reason,day,log]=records[alertIndex]
      const aside=`<h2>Recent check-ins</h2><p class="tl-sub">No requests need your attention.</p><ul class="tl-options">${records.map(([where,,d,history],i)=>option('alert-'+i,alertIndex===i,`<span class="tl-mark">${icon('bell')}</span>`,where+' · Resolved',`Dec ${d} · ${history[0][0]}`)).join('')}</ul>`
      const detail=`<div class="tl-top"><div class="tl-copy">${title(reason)}<p class="tl-sub">${learner} Chen · ${place} · Dec ${day}, 2026</p></div>${chip('Resolved')}</div>
        <h3>Who was told and what happened</h3>${events(log.map(([time,text])=>[day,time,text]))}
        ${note('This list shows routine check-ins. Safety concerns follow a separate, protected route.')}`
      return layout(aside,detail)
    }
    function draw(focus=false) {
      lab.innerHTML=(tab==='team'?team():tab==='messages'?messages():alerts())+
        `<p class="tl-small tl-sample">${icon('shield-check',17)}Design preview. All names and events are examples. Changes stay in this tab.</p>`
      if(tab==='team' && parent) lab.querySelector('.tl-stack').insertAdjacentHTML('beforeend',teamHistory())
      if(focus)lab.querySelector('[data-focus]')?.focus()
    }
    function warn(message,target){
      const error=lab.querySelector('[data-error]')
      if(error){ error.hidden=false; error.textContent=message; lab.querySelector(target)?.focus() }
    }
    lab.addEventListener('change',event=>{
      const control=event.target
      if(!parent||tab!=='team'||mode!=='invite')return
      if(control.matches('[data-invite]') && inviteRoles.includes(control.value)){
        scope=[]; inviteRole=control.value; draw()
        lab.querySelector('[data-invite]').focus()
      } else if(control.matches('[data-scope]')) {
        scope=Array.from(lab.querySelectorAll('[data-scope]:checked'),el=>Number(el.dataset.scope))
        lab.querySelector('[data-error]').hidden=true
      }
    })
    lab.addEventListener('click',event=>{
      const act=event.target.closest('button[data-act]')?.dataset.act
      if(!act)return
      if(act==='invite')return ctx.go('invitations')
      if(act==='home') return window.navigateAdult('home')
      if(act==='back'){ simulated=teamState.relations[selected];mode='read'; draft=''; scope=[] }
      else if(tab==='alerts' && act.startsWith('alert-')) alertIndex=Number(act.slice(6))
      else if(tab==='team' && parent){
        if(act.startsWith('see-')) { selected=act.slice(4); simulated=teamState.relations[selected]; mode='read' }
        else if(act==='invite'){ mode=act; inviteRole='caregiver'; scope=[] }
        else if(act==='edit-invite')mode='invite'
        else if(act==='review-invite'){
          if(!scope.length)return warn('Choose at least one item to share.','[data-scope]')
          mode=act
        }else if(act==='reset'){ simulated=teamState.relations[selected]=null; mode='read' }
        else if(['pause','remove'].includes(act) && managed(selected)) mode=act
        else if(act==='confirm-invite'&&mode==='review-invite'){
          simulated={ action:'invite',label:'Invitation preview',text:'The invitation would be pending. No email was sent and no access was granted.', history:`Preview · Maya Chen prepared a ${inviteRole} invitation. No email was sent.` }
          teamState.events.unshift([9,'9:15 AM',simulated.history]);if(simulated.action!=='invite')teamState.relations[selected]=simulated;mode='done'
        }else if(managed(selected) && ['pause','remove'].includes(mode) && act==='confirm-'+mode){
          const word=mode==='pause'?'paused':'removed'
          simulated={action:mode,label:'Access '+word+' · Preview',text:'This example shows the change in the access history. No real access has changed.',history:`Preview · Maya Chen ${word} ${people[selected].name}’s family access.`}
          teamState.events.unshift([9,'9:15 AM',simulated.history]);if(simulated.action!=='invite')teamState.relations[selected]=simulated;mode='done'
        }else return
      }else if(tab==='messages'){
        if(parent && act.startsWith('thread-')) { selected=act.slice(7); mode='read'; draft='' }
        else if(act==='review-message'){
          draft=lab.querySelector('[data-reply]').value.trim()
          if(!draft)return warn('Write a sample reply first.','[data-reply]')
          mode='message-review'
        }else if(act==='edit-message')mode='read'
        else if(act==='confirm-message'&&mode==='message-review'){ (teamState.threads[selected]??=[]).push(draft);mode='message-done'; draft='' }
        else return
      }else return
      draw(true)
      if(act==='edit-message')lab.querySelector('[data-reply]').focus()
    })
    draw()
  }
})()

