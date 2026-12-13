/* Gate B. All events and decisions exist only in the current fictional review session. */
(() => {
  'use strict'
  const assets = new URL('../',document.currentScript.src)
  const esc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const icon=(id,n=19)=>window.ico(id,n)
  const btn=(id,label,primary=false,symbol='')=>`<button type="button" data-fh="${id}" class="${primary?'primary':''}">${symbol?icon(symbol):''}${label}</button>`
  const row=(...items)=>`<div class="fh-row">${items.join('')}</div>`
  const actions=(...items)=>`<div class="fh-actions">${items.join('')}</div>`
  const div=(cls,...items)=>`<div class="${cls}">${items.join('')}</div>`
  const card=(...items)=>`<section class="sheet fh-card">${items.join('')}</section>`
  const cols=(a,b)=>div('fh-cols',a,b)
  const stack=(...parts)=>div('fh-stack',...parts)
  const mini=s=>`<span class="fh-mini">${s}</span>`
  const subtle=s=>`<p class="fh-meta">${s}</p>`
  const text=s=>`<p>${s}</p>`
  const h=s=>`<h2 tabindex="-1">${s}</h2>`
  const sub=s=>`<h3>${s}</h3>`
  const title=(s,t)=>div('fh-text',h(s),subtle(t))
  const tag=(s,done=false)=>`<span class="fh-tag ${done?'fh-resolved':''}">${icon(done?'circle-check':'clock',17)}${s}</span>`
  const note=(content,id='info')=>div('fh-note',icon(id,20),div('fh-text',content))
  const tip=(content,id='shield-check')=>div('fh-tip',icon(id,18),text(content))
  const preview='Design preview. No real messages or requests are sent.'
  const link=(to,symbol,label,info)=>`<button type="button" class="fh-link" data-fh="${to}">${icon(symbol,23)}<span><strong>${label}</strong><small>${info}</small></span></button>`
  const entries=rows=>`<ol class="fh-timeline">${rows.map(([time,event,symbol='clock'])=>`<li><span class="fh-dot">${icon(symbol,17)}</span><div class="fh-text"><strong>${event}</strong><span class="fh-date">${time}</span></div></li>`).join('')}</ol>`
  const options=(obj,value)=>Object.entries(obj).map(([id,label])=>`<option value="${id}" ${id===value?'selected':''}>${label}</option>`).join('')
  const names={parent:'Maya Chen',teacher:'Sam Rivera'}
  const roles={learner:'Learner',parent:'Parent',teacher:'Teacher',caregiver:'Caregiver',therapist:'Therapist'}
  const topics={content:'A lesson needs review',login:'Signing in',supports:'Support settings',access:'Access to my account'}
  const initial=(where='home')=>({where,phase:'ready',to:[],responder:'',outcome:'',previous:'',resumed:false})
  const getState=c=>{
    const key=c.familyOnly?'family':'enrolled'
    const help=c.state.help??={}
    return help[key]??={event:initial(),correctionRead:false,tickets:[],draft:'',topic:'content'}
  }
  const where=e=>e.where==='home'?'Home':'School'
  const when=(e,i=0)=>`${e.where==='home'?'4':'10'}:${String(12+i).padStart(2,'0')} ${e.where==='home'?'PM':'AM'}`
  const sent=e=>['sent','responded','closed'].includes(e.phase)
  const status=(e,p)=>{
    const visible=sent(e)&&e.to.includes('parent')
    const open=visible && e.phase!=='closed'
    const responded=visible && Boolean(e.responder)
    const closed=visible && e.phase==='closed'
    return {open,closed,responded,title:open?`${p} asked for an adult`:closed?'Check-in complete':'No open requests',
      note:closed?`${names[e.responder]} closed the request at ${when(e,6)}.`:responded?`${names[e.responder]} is checking in. The request is still open.`:open?`${where(e)} · ${when(e)}. No one has responded yet.`:'No check-ins need your attention.'}
  }
  window.helpSummary=ctx=>{
    const s=getState(ctx)
    return {...status(s.event,ctx.person),ticket:s.tickets.some(t=>t.status!=='closed')}
  }
  const lessonMessage={
    sending:'Sending your message. You can show this screen to someone nearby.',
    queued:'Your message is waiting. No one has received it yet. Show this screen to an adult nearby.',
    nobody:'No adult is available here. Show this screen to someone nearby.',
    sent:'Your message reached an adult’s inbox. No one has answered yet.',
    responded:'An adult answered your message.',
    closed:'An adult checked in with you. You can go back to your lesson.'
  }
  window.helpMount=(root,ctx)=>{
    const {screen,person:p,familyOnly}=ctx
    const host=document.createElement('div')
    host.className='famHelp'
    root.replaceChildren(host)
    if(!['Alex','Jordan'].includes(p)||!['help','corrections','alerts','j4'].includes(screen)){
      host.textContent='This view is not available.'
      return
    }
    const s=getState(ctx), teen=p==='Jordan'
    let e=s.event, role='parent', page='start', archive=0, followup='', studio=null, ticketId=0
    const linked=!familyOnly
    const roleMap={...roles}; if(!linked)delete roleMap.teacher
    const back=()=>btn('start','Cancel')
    const resetFlow=()=>{page='start';followup=''}
    const example=teen?'The concert set list':'Sharing a whole'
    const correctionPrompt=`Please tell me how the correction to “${example}” affects the work from December 7.`
    const ticketTitle=t=>({waiting:'Waiting for support',answered:'Support replied',closed:'Closed'})[t.status]||'Draft'
    function help(){
      if(page==='edit')return cols(card(
        title('Contact support',`For ${p} Chen · From Maya Chen`),
        `<label class="fh-field">What do you need help with?<select data-topic>${options(topics,s.topic)}</select></label>
          <label class="fh-field">What happened?<textarea data-draft maxlength="700" autocomplete="off" rows="4" dir="auto" placeholder="Describe the problem using sample text.">${esc(s.draft)}</textarea></label>
          <p class="fh-meta">Keep passwords, health information and private records out of this message.</p><p role="alert" data-error hidden></p>`,
        actions(btn('review','Review request',true),btn('save','Keep draft'),back())),
        card(h('Who will see it'),text('Only you and the Aivo support team can read this request.'),tip('No recordings, work samples or team conversations are attached.')))
      if(page==='review'||page==='offline')return card(
        title('Review your request','From Maya Chen to Aivo support'),
        sub(topics[s.topic]),text(`Learner · ${p} Chen`),`<div class="fh-message" dir="auto">${esc(s.draft)}</div>`,
        page==='offline'?note('You’re offline in this example. Nothing was sent. The draft stays here while this preview is open.','cloud-off'):tip(preview),
        actions(btn('submit',page==='offline'?'Preview retry':'Preview sending',true),btn('edit','Edit request'),page==='offline'?'':btn('offline','Try offline example'),back()))
      if(page==='ticket'&&s.tickets[ticketId]){
        const t=s.tickets[ticketId]
        return cols(card(row(h('Your support request'),tag(ticketTitle(t),t.status==='closed')),
          subtle(`Example H-${t.id} · December 9, 2026 · ${p} Chen`),sub(topics[t.topic]),
          `<div class="fh-message" dir="auto">${esc(t.text)}</div>`,
          t.status==='waiting'?note('The support team has the request in this example. No one has replied yet.'):
          note(sub('Aivo support · Example reply')+text(t.reply),'message-circle'),
          t.status==='waiting'?actions(btn('reply','Show example reply',true)):t.status==='answered'?actions(btn('resolve','This answers my question',true),btn('followup','I still need help')):text('You marked this question answered. You can send another request if needed.'),
          actions(btn('start','Back to help'))),
          card(h('Request history'),entries([['9:10 AM','Received by support'],...(t.status==='waiting'?[]:[['9:30 AM','Support replied']]),...(t.status==='closed'?[['9:35 AM','Marked answered']]:[])]),tip(preview)))
      }
      const a=status(e,p)
      return cols(card(title('How can we help?',`Choose a topic for ${p}.`),
        link('alerts','bell',a.title,a.open?a.note:'See previous check-ins and who responded.'),
        link('corrections','book-open-check','Lesson corrections',`${example} · ${s.correctionRead?'Read':'New notice'}`),
        link('edit','message-circle',s.draft?'Continue your draft':'Contact support','Ask about a lesson, settings or your account.')),
        card(h('Support requests'),s.tickets.length?div('fh-list',s.tickets.map((t,i)=>link('ticket-'+i,'mail',topics[t.topic],'H-'+t.id+' · '+ticketTitle(t))).join('')):text('You have no support requests yet.'),
          tip('Support requests go to Aivo support. For a learner asking for help during a lesson, open Alerts.'),
          actions(btn('j4','Try the help request preview',false,'eye'))))
    }
    function correction(){
      const before=teen?'One half of the set':'One third of the whole'
      const after=teen?'One quarter of the set':'One fourth of the whole'
      return cols(card(row(mini('Nova · Math'),tag(s.correctionRead?'Read':'Correction available',s.correctionRead)),
        title(example,'Lesson on December 7 · Notice on December 8, 2026'),
        text(teen?'The caption gave the wrong share of a four-song set. One song is a quarter of the set.':'The caption named the shaded part incorrectly. One of four equal parts is one fourth.'),
        `<figure class="fh-fig"><div aria-hidden="true" class="fh-model"><span></span><span></span><span></span><span></span></div><figcaption>${teen?'One of four songs is marked.':'One of four equal parts is shaded.'}</figcaption></figure>
        <div class="fh-comparison"><div class="fh-text"><span class="fh-meta">Earlier caption</span><strong>${before}</strong></div><div class="fh-text"><span class="fh-mini">Corrected caption</span><strong>${after}</strong></div></div>`,
        actions(btn('mark',s.correctionRead?'Mark unread':'Mark as read',true,'check'),btn('question','Ask about this correction'))),
        card(h('What this means for '+p),text(`${p} did not cause the mistake. The original work stays in the history.`),
          note('The reviewer is checking whether this affected the progress report. No change to the learning plan has been made.'),
          sub('What to do next'),text('You do not need to repeat the lesson. You can ask support about the review.'),actions(btn('help','Back to help'))))
    }
    const records=p==='Jordan'?[]:[
      ['Home','Asked for an adult',8,[['5:12 PM','Alex asked for an adult during a lesson.'],['5:12 PM','Delivered to Maya Chen, parent.'],['5:14 PM','Maya Chen responded in person.'],['5:18 PM','Maya Chen closed the request.']]],
      ...(linked?[['School','Stopped responding',7,[['10:20 AM','The lesson stopped receiving responses. The reason was unknown.'],['10:20 AM','Delivered to Sam Rivera, supervising teacher.'],['10:21 AM','Delivered to Maya Chen, parent.'],['10:23 AM','Sam Rivera checked in with Alex.'],['10:25 AM','Sam Rivera closed the request.']]]]:[]),
      ['Home','Said they felt sick',4,[['4:30 PM','Alex said they felt sick.'],['4:30 PM','Delivered to Maya Chen, parent.'],['4:32 PM','Maya Chen responded in person.'],['4:36 PM','Maya Chen closed the request.']]]
    ]
    function alerts(){
      const a=status(e,p), r=records[archive]
      return stack(card(row(title(a.title,a.note),tag(a.open?'Open':'Up to date',!a.open)),
        actions(btn('j4',a.open?'Open request':a.closed?'Review check-in':'Try a help request',true),btn('help','Help and support'))),
        r?cols(card(row(h(r[1]),tag('Resolved',true)),subtle(`${p} · ${r[0]} · December ${r[2]}, 2026`),entries(r[3]),tip('Routine check-ins appear here. Safety concerns follow a separate, protected route.')),
        card(h('Previous check-ins'),div('fh-list',records.map(([place,,d,log],i)=>`<button type="button" class="fh-link" data-fh="past-${i}" aria-pressed="${archive===i}">${icon('bell')}<span>${place} · Resolved<small>Dec ${d} · ${log[0][0]}</small></span>${archive===i?icon('check'):''}</button>`).join('')))):
        card(h('No earlier check-ins'),text('Previous check-ins will appear here.')))
    }
    const canSee=()=>sent(e) && e.to.includes(role)
    const reset=(location=e.where)=>{s.event=e=initial(location);resetFlow();dropFrame()}
    const rolesBar=()=>`<div class="fh-controls" aria-label="Design review controls">
      <label>Preview as<select data-role>${options(roleMap,role)}</select></label>
      ${role==='parent'?btn('alerts','Back to alerts'):btn('as-parent','Return to parent preview')}
      </div>`
    function recipients(){
      const roster=linked?['parent','teacher']:['parent']
      const records=roster.map(key=>[
        when(e,1),`${names[key]} · ${key==='parent'?'Parent':'Supervising teacher'} · ${e.to.includes(key)?'Sent to inbox':'Delivery not confirmed'}`,e.to.includes(key)?'mail':'cloud-off'])
      return card(h('Who was told'),entries([
        [when(e),p+' asked for an adult.','hand-heart'],...records,
        ...(e.responder?[[when(e,3),names[e.responder]+' responded.','message-circle']]:[]),
        ...(e.phase==='closed'?[[when(e,6),names[e.responder]+' confirmed the check-in and closed the request.','check']]:[])]),
        tip('A message in an inbox does not tell us whether someone read it or helped.'))
    }
    function incoming(){
      if(!canSee())return card(h('No new notifications'),text('There is nothing to respond to here.'))
      const done=e.phase==='closed', mine=e.responder===role
      const initialLine=role==='teacher'?'Supervising teacher · Sam Rivera':'Parent · Maya Chen'
      let detail=''
      if(!e.responder)detail=stack(text('No one has responded yet. Check that you can reach '+p+' before you reply.'),
        actions(btn('respond','I’ll check in',true,'hand-heart')))
      else if(done)detail=stack(note(`${names[e.responder]} checked in with ${p} ${e.outcome}.`,'circle-check'),
        text('The request is closed. The learner can return to the same activity.'),
        actions(btn('as-learner','View the learner’s return',true),...(role==='parent'?[btn('again','Start another example')]:[])))
      else if(!mine)detail=stack(note(names[e.responder]+' answered. No check-in has been confirmed yet.'),text('The person who answered can record what happened.'))
      else if(page==='checkin')detail=stack(sub('How did you check in?'),text('Choose a method only if you reached '+p+'.'),
        actions(btn('in-person','We spoke in person'),btn('board','We used the Talk board')),actions(btn('start','Keep request open')))
      else if(page==='confirm')detail=stack(sub('Review the check-in'),text(`${names[role]} checked in with ${p} ${followup}.`),
        note('Closing ends this request for the people who received it. The learner can ask again.'),
        actions(btn('close','Confirm and close',true),btn('checkin','Edit'),btn('start','Keep open')))
      else detail=stack(note('You answered. The request stays open until you confirm a check-in.','message-circle'),
        actions(btn('checkin','Record a check-in',true)),text('If you have not reached '+p+', keep this request open.'))
      return cols(card(row(mini(initialLine),tag(done?'Resolved':e.responder?'Responding':'Open',done)),
        title(`${p} asked for an adult`,`${where(e)} lesson · December 9, 2026 · ${when(e)}`),detail),recipients())
    }
    function beforeRequest(){
      const selectPlace=linked?div('fh-actions',...['home','school'].map(k=>`<button type="button" data-fh="place-${k}" aria-pressed="${e.where===k}">${icon(k==='home'?'house':'school',18)}${k==='home'?'At home':'At school'}</button>`)):mini('At home · Family account')
      return cols(card(h('Try a lesson check-in'),selectPlace,
        text(`Open ${p}’s lesson. Select “Get my adult” to start a request. Switch views to see what each person receives.`),
        actions(btn('as-learner','Open learner lesson',true,'book-open')),tip(preview)),
        card(h('Who can receive a request?'),
          text(linked?'Maya Chen is the parent. Sam Rivera supervises the class. Both are recipients in this example.':'Maya Chen is the parent and the only recipient in this family example.'),
          note(linked?'An active class enrollment can add school recipients even during a home lesson. Location alone does not decide access.':'This family has no school connection. Other adults do not automatically receive a request.')))
    }
    function controls(){
      if(role!=='learner')return ''
      if(e.phase==='ready')return tip('In the lesson, select “Get my adult”. This is a preview. No message will be sent.','eye')
      if(e.phase==='sending')return stack(sub('Choose a delivery example'),actions(
        btn('send','Show delivery',true),btn('queue','Offline'),btn('unavailable','No one available'),
        ...(linked?[btn('partial','Only one inbox receives it')]:[])))
      if(['nobody','queued'].includes(e.phase))return actions(btn('retry','Try again in the example',true),btn('again','Reset example'))
      if(e.phase==='closed')return actions(btn('finish',e.resumed?'Finish preview':'Return to the activity',true))
      return actions(...e.to.map(key=>btn('as-'+key,key==='teacher'?'View teacher inbox':'View parent inbox',key===(e.where==='school'&&e.to.includes('teacher')?'teacher':'parent'))))
    }
    function dropFrame(){
      if(!studio)return
      studio.stop.abort();studio.frame.remove();studio=null
    }
    function updateLesson(reopen=false){
      if(!studio?.ready || role!=='learner')return
      const frame=studio.frame, doc=frame.contentDocument
      if(!doc||!lessonMessage[e.phase])return
      const dialog=doc.getElementById('overlay')
      if(reopen&&!dialog.open && !e.resumed){frame.contentWindow.show?.('adult');studio.requestPanel=dialog.querySelector('.popbody')}
      if(!studio.requestPanel||studio.requestPanel!==dialog.querySelector('.popbody'))return
      if(!dialog.open ||dialog.querySelector('#heading')?.textContent!=='Get my adult')return
      const statusLine=dialog.querySelector('.popbody > p')
      if(!statusLine)return
      statusLine.setAttribute('role','status')
      statusLine.textContent=lessonMessage[e.phase]
      if(!dialog.querySelector('[data-preview]')){
        const label=doc.createElement('div');label.className='notice';label.dataset.preview='true'
        label.textContent='Practice only. No real message was sent.'
        statusLine.before(label)
      }
    }
    function lesson(){
      const section=host.querySelector('.fh-lesson')
      if(studio){section.hidden=false;updateLesson(true);return}
      const frame=document.createElement('iframe'), statusEl=document.createElement('p')
      section.hidden=false
      frame.title='Interactive Studio lesson for '+p
      frame.inert=true
      statusEl.setAttribute('role','status')
      statusEl.textContent='Opening the example lesson…'
      section.replaceChildren(statusEl,frame)
      const stop=new AbortController()
      const ref=studio={frame,stop,ready:false}
      const current=()=>studio===ref&&host.isConnected
      const fail=()=>{
        if(!current())return
        dropFrame()
        section.innerHTML=card(h('The lesson could not open'),text('No request was sent from this screen.'),actions(btn('reload','Try again',true)))
      }
      const local=async path=>{
        const res=await fetch(new URL(path,assets),{signal:stop.signal})
        if(!res.ok)throw Error('missing lesson sample')
        return res.json()
      }
      Promise.all([local('gate1/supports.json'),local('gate3b/'+(teen?'concert':'workshop')+'.json')]).then(([cfg,sample])=>{
        if(!current())return
        const profile={...Object.fromEntries(cfg.profile.map(([key,,value])=>[key,value])),...sample.supports,confirm:'off',key:'Space',hold:'550',lang:'en'}
        const handle=event=>{
          if(!current()){stop.abort();return}
          if(event.source!==frame.contentWindow||event.origin!==location.origin)return
          if(event.data?.kind==='ready'){
            frame.contentWindow.postMessage({kind:'scenario',page:'nova',world:sample.world,profile,age:sample.age,firstName:p,plan:sample.plan,batch:sample.batch,hints:sample.hints,gradeKey:'help-review-'+p,restart:true,quietComparison:true,startAt:e.slot??(teen?1:3)},location.origin)
          }
          if(event.data?.kind!=='report')return
          if(event.data.page==='nova' && Number.isInteger(event.data.slot))e.slot=event.data.slot
          if(ref.ready)return
          ref.ready=true;statusEl.remove();frame.inert=false
          const doc=frame.contentDocument
          // Keep the lesson frame mounted through the handoff. Only the generic
          // request action crosses this example boundary. Never read a board phrase.
          doc.addEventListener('click',ev=>{
            if(!current()||role!=='learner')return
            const control=ev.target.closest('button[data-cmd]')
            if(!control)return
            if(control.dataset.cmd==='adult' && !ev.composedPath().some(node=>node?.id==='overlay')){
              if(e.phase==='ready'||(e.phase==='closed'&&e.resumed))s.event=e={...initial(e.where),phase:'sending',slot:e.slot}
              ref.requestPanel=doc.querySelector('#overlay .popbody')
              updateLesson()
              host.querySelector('[data-fh-extra]').innerHTML=controls()
            }
            if(control.dataset.cmd==='back'&&e.phase==='closed'){
              e.resumed=true;host.querySelector('[data-fh-extra]').innerHTML=controls()
            }
          },{signal:stop.signal})
          updateLesson(true)
        }
        window.addEventListener('message',handle,{signal:stop.signal})
        frame.addEventListener('error',fail,{once:true})
        frame.src=new URL('adult/support-frame.html',assets).href
      }).catch(fail)
    }
    function drawJourney(){
      ctx.isolate?.(role!=='parent')
      const nav=host.querySelector('[data-fh-nav]'),extra=host.querySelector('[data-fh-extra]'),stage=host.querySelector('[data-fh-stage]'),framePane=host.querySelector('.fh-lesson')
      nav.innerHTML=rolesBar()
      extra.innerHTML=controls()
      framePane.hidden=role!=='learner'
      if(role==='learner'){
        stage.replaceChildren()
        lesson()
      }else{
        if(role!=='parent'&&!canSee())dropFrame()
        stage.innerHTML=role==='parent'&&e.phase==='ready'?beforeRequest():incoming()
        if(role==='parent'&&!['ready','closed'].includes(e.phase)){
          stage.insertAdjacentHTML('beforeend',div('fh-actions',btn('as-learner','Open learner preview',false,'eye'),btn('again','Reset example')))
        }
      }
    }
    function draw(focus=true){
      if(screen==='j4'){drawJourney();ctx.refreshAlerts?.()}
      else host.innerHTML=stack(screen==='help'?help():screen==='alerts'?alerts():correction(),tip(preview))
      if(!focus)return
      const first=role==='learner'?host.querySelector('[data-role]'):host.querySelector('h2')
      first?.focus()
    }
    const switchRole=next=>{
      if(!Object.hasOwn(roleMap,next))return
      resetFlow();role=next;draw()
    }
    const navigate=id=>{dropFrame();ctx.isolate?.(false);ctx.go(id)}
    host.addEventListener('change',ev=>{
      if(ev.target.matches('[data-role]'))switchRole(ev.target.value)
      if(ev.target.matches('[data-topic]')&&Object.hasOwn(topics,ev.target.value))s.topic=ev.target.value
    })
    host.addEventListener('input',ev=>{
      if(!ev.target.matches('[data-draft]'))return
      s.draft=ev.target.value
      host.querySelector('[data-error]').hidden=true
    })
    host.addEventListener('click',ev=>{
      const action=ev.target.closest('button[data-fh]')?.dataset.fh
      if(!action)return
      if(['alerts','help','corrections','j4'].includes(action))return navigate(action)
      if(action==='start'){resetFlow();return draw()}
      if(screen==='corrections'){
        if(action==='mark')s.correctionRead=!s.correctionRead
        if(action==='question'){s.topic='content';if(!s.draft.includes(correctionPrompt))s.draft=[correctionPrompt,s.draft].filter(Boolean).join('\n\n');s.newQuestion=true;return navigate('help')}
      }else if(screen==='alerts'){
        if(action.startsWith('past-'))archive=Number(action.slice(5))
      }else if(screen==='help'){
        if(action==='edit')page=action
        if(action.startsWith('ticket-')){ticketId=Number(action.slice(7));page='ticket'}
        if(action==='review'){
          if(!s.draft.trim()){
            const error=host.querySelector('[data-error]')
            error.hidden=false;error.textContent='Describe the problem in a few words.'
            host.querySelector('[data-draft]').focus();return
          }
          page='review'
        }
        if(action==='save')page='start'
        if(action==='offline')page='offline'
        if(action==='submit' && ['review','offline'].includes(page)){
          const reply=s.topic==='content'?'The example has been corrected. The review of its effect on the report is still open. We will update this notice when the review ends.':'We received the details. Please tell us which device you used. Do not include a password.'
          ticketId=0
          s.tickets.unshift({text:s.draft,topic:s.topic,status:'waiting',reply,id:204+s.tickets.length})
          s.draft='';page='ticket'
        }
        if(action==='reply'&&s.tickets[ticketId]?.status==='waiting')s.tickets[ticketId].status='answered'
        if(action==='resolve'&&s.tickets[ticketId]?.status==='answered')s.tickets[ticketId].status='closed'
        if(action==='followup'&&s.tickets[ticketId]?.status==='answered'){s.topic=s.tickets[ticketId].topic;s.draft='Following up on H-'+s.tickets[ticketId].id+'. ';page='edit'}
      }else if(screen==='j4'){
        if(action.startsWith('as-'))return switchRole(action.slice(3))
        if(action==='reload'){dropFrame();return draw()}
        if(action==='again'){reset();return switchRole('parent')}
        if(action.startsWith('place-')&&role==='parent'&&linked&&e.phase==='ready')reset(action==='place-school'?'school':'home')
        if(role==='learner'){
          if(action==='retry'&&['queued','nobody'].includes(e.phase)){e.previous=e.phase;e.phase='sending'}
          if(e.phase==='sending'){
            if(action==='queue')e.phase='queued'
            if(action==='unavailable')e.phase='nobody'
            if(action==='send'||(linked&&action==='partial')){
              e.to=linked&&action==='send'?['parent','teacher']:['parent']
              e.phase='sent'
            }
          }
          if(action==='finish'&&e.phase==='closed'){
            if(e.resumed)return navigate('alerts')
            studio?.frame.contentDocument?.querySelector('#overlay[open] [data-cmd="back"]')?.click()
            e.resumed=true
          }
          host.querySelector('[data-fh-extra]').innerHTML=controls()
          updateLesson()
          host.querySelector('[data-fh-extra] button')?.focus()
          return
        }
        if(canSee()&&action==='respond'&&e.phase==='sent'){e.responder=role;e.phase='responded'}
        if(canSee()&&e.responder===role&&e.phase==='responded'){
          if(action==='checkin')page='checkin'
          if(page==='checkin'&&['in-person','board'].includes(action)){
            followup=action==='board'?'using the Talk board':'in person';page='confirm'
          }
          if(action==='close'&&page==='confirm'&&followup){e.outcome=followup;e.phase='closed';resetFlow()}
        }
      }
      draw()
    })
    let observer
    if(screen==='j4'){
      host.innerHTML='<div class="fh-flow"><div data-fh-nav></div><div data-fh-extra aria-live="polite"></div><div data-fh-stage class="fh-stack"></div><div class="fh-lesson" hidden></div></div>'
      observer=new MutationObserver(()=>{if(!host.isConnected){dropFrame();observer.disconnect()}})
      observer.observe(document.body,{childList:true,subtree:true})
    }
    if(screen==='help'&&s.newQuestion){s.newQuestion=false;page='edit'}
    draw(false)
    return ()=>{observer?.disconnect();dropFrame()}
  }
})()

