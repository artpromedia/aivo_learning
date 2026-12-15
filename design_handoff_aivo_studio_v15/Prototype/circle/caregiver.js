// Caregiver design review. All records, invitations and permission decisions are local examples.
(() => {
  'use strict'
  const source=document.currentScript.src
  const asset=path=>new URL('../'+path,source).href
  const pages={
    home:['Today','house'],invite:['Caregiver invitation','mail-open'],
    session:['Sit beside a learner','book-open'],tasks:['My tasks','list-checks'],
    observations:['Observations','notebook-pen'],progress:['Shared progress','book-open-check'],access:['My access','shield-check']
  }
  const nav=[['home','Today','house'],['tasks','Tasks','list-checks'],['observations','Notes','notebook-pen'],['progress','Progress','book-open-check'],['access','Access','shield-check']]
  const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const ico=(name,size=21)=>window.ico(name,size)
  const b=(act,label,icon='',cls='')=>'<button type="button" data-cg="'+act+'" class="'+cls+'">'+(icon?ico(icon,19):'')+esc(label)+'</button>'
  const primary=(act,label,icon)=>b(act,label,icon,'primary')
  const link=(act,label,icon)=>b(act,label,icon,'linklike')
  const buttons=(...items)=>'<div class="cgActions">'+items.join('')+'</div>'
  const secondary=txt=>'<p class="subtle">'+txt+'</p>'
  const badge=(label,icon='')=>'<span class="pale">'+(icon?ico(icon,16):'')+esc(label)+'</span>'
  const title=(name,icon)=>'<h2 class="feature" tabindex="-1">'+ico(icon,22)+'<span>'+esc(name)+'</span></h2>'
  const card=(label,icon,content,cls='')=>'<section class="sheet cgCard '+cls+'">'+title(label,icon)+content+'</section>'
  const pair=(a,b)=>'<div class="cgPair">'+a+b+'</div>'
  const col=(...items)=>'<div class="cgCol">'+items.join('')+'</div>'
  const item=(label,value)=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>'
  const facts=(...rows)=>'<dl class="cgFacts">'+rows.join('')+'</dl>'
  const info=(heading,body)=>'<div class="noteBox"><h3>'+esc(heading)+'</h3><p>'+esc(body)+'</p></div>'
  const previewNote=()=>secondary('Fictional example. Nothing is sent or changed outside this preview.')
  const endDate='December 13, 2026'
  const scopes=['View the shared reading activity, supports and Talk board.','Sit beside the learner and update assigned tasks.','See the reading and communication goals and the reading progress summary.','Record observations for the parent.','See shared dates, resources and messages with the parent.']
  const rights=()=>'<ul class="cgGrant">'+scopes.map(s=>'<li>'+ico('check',20)+'<span>'+esc(s)+'</span></li>').join('')+'</ul>'
  const helpTypes={alone:'Did it alone',prompt:'With a prompt',shown:'Was shown how',unclear:'I could not tell'}
  const demoState=()=>({done:{},entries:[],lastSession:'',draft:null})
  const names=['Alex','Jordan']
  function mount(root,ctx){
    const host=document.createElement('div')
    host.className='cgWrap'
    root.replaceChildren(host)
    const signal=new AbortController()
    const {page,person}=ctx
    const db=ctx.state.care??=Object.create(null)
    const s=db[person]??=demoState()
    const alex=person==='Alex'
    const course=alex?'Our robot at the school fair':'On the way to a show'
    const goal=alex?'Find the main idea in a report':'Read words with ai and ay'
    const counts=alex?[3,2,1]:[4,1,1]
    const request=alex?'What helped Alex find the main idea?':'What helped Jordan read a word with ai or ay?'
    const asked=()=>s.entries.some(e=>e.kind==='reply')
    const sampleNote=alex?'Alex pointed to the heading. After I read it aloud, Alex chose a sentence about the robot.':'Jordan chose the sound tile for “ay” and read “play” without help.'
    const ownNote=alex?'Alex opened the Talk board and chose a message without a reminder.':'Jordan asked to hear the sentence again, then read the word “train”.'
    const supportGoal='Choose a way to ask for help'
    const sharedGoal=key=>key==='help'?supportGoal:goal
    const guide=alex?'Ask, “Which words tell you what the team made?”':'Ask, “Which letters make that sound?”'
    const skill=alex?'Alex found the main idea of a report.':'Jordan read words that share a vowel sound.'
    const countsLine=counts[0]+' actions alone, '+counts[1]+' with a prompt and '+counts[2]+' after an example.'
    const board=['I need help','I need a break','I feel sick','I hurt','Bathroom','Too loud','I am scared','Yes','No','I do not know','More','Finished']
    const activity=()=>'<div class="cgActivity"><div class="cgBook">'+ico('book-open',29)+'</div><div><span class="subtle">Sage · Reading</span><h3>'+course+'</h3><p>'+goal+'.</p></div></div>'
    const tasks=[
      {id:'ready',title:'Set up a quiet place',copy:'Put the device within reach. Ask if the sound is comfortable.',owner:'Maya Chen · Parent'},
      {id:'sit',title:'Read together',copy:'Sit beside '+person+'. Let '+person+' decide when to pause.',owner:'Maya Chen · Parent'},
      {id:'reply',title:'Answer the reading request',copy:request,owner:'Maya Chen · Parent'}
    ]
    const isDone=id=>id==='reply'?asked():!!s.done[id]
    const left=()=>tasks.filter(t=>!isDone(t.id))
    let mode=page==='invite'?'verify':'main',flash='',session=null,pending=false,active=true,isolated=false
    const setIsolated=flag=>{if(flag!==isolated){isolated=flag;ctx.isolate(flag)}}
    const by=sel=>host.querySelector(sel)
    const only=body=>'<div class="cgSingle">'+body+'</div>'
    const hint=()=>flash?'<div class="cgNotice" role="status">'+ico('circle-check')+'<span>'+esc(flash)+'</span></div>':''
    const quick=()=>'<div class="cgQuick">'+[['calendar','Shared dates','calendar-days'],['messages','Messages','mail'],['alerts','Notifications','bell'],['resources','Resources','library'],['settings','Settings','settings']].map(([k,t,i])=>b('go:'+k,t,i)).join('')+'</div>'
    function today(){
      const open=left()
      const snapshot='<section class="snapshot"><div class="snapicon">'+ico('message-circle',25)+'</div><div><h2 tabindex="-1">Maya shared a check-in</h2><p>“'+person+' wanted to read together today.” · Parent report</p></div></section>'
      const learned=card('What '+person+' learned','book-open-check','<p>'+skill+'</p>'+secondary('This week · '+countsLine)+buttons(link('go:progress','See the shared goal','arrow-right')))
      const main=card(open.length?'How you can help':'Your tasks are done','heart-handshake',open.length?activity()+info('Let '+person+' lead','Wait for a word, a gesture or a message. Offer a hint only if asked.')+
        buttons(!isDone('sit')?primary('go:session','Sit beside '+person,'book-open'):!asked()?primary('reply','Answer Maya’s request','notebook-pen'):primary('go:tasks','Open my tasks','list-checks')):'<p>You can finish here. Your notes are available in this preview.</p>'+buttons(b('go:observations','See my notes','notebook-pen')))
      const list=card('My tasks','list-checks',tasks.map(t=>'<div class="cgTaskMini">'+ico(isDone(t.id)?'circle-check':'circle',19)+'<span>'+t.title+'</span><span class="subtle">'+(isDone(t.id)?'Done':'To do')+'</span></div>').join('')+buttons(link('go:tasks','View my tasks','arrow-right')))
      return snapshot+pair(col(learned,main),col(list,card('Useful links','calendar-days',quick()+secondary('Access through '+endDate+'.')+buttons(link('go:access','Check what I can see','shield-check')))))
    }
    function taskList(){
      const rows=tasks.map(t=>{
        const done=isDone(t.id)
        return '<article class="cgTask"><div class="row"><h3>'+t.title+'</h3>'+badge(done?'Done':'To do',done?'circle-check':'circle')+'</div><p>'+t.copy+'</p>'+secondary('Assigned by '+t.owner)+
        buttons(t.id==='reply'?b(done?'go:observations':'reply',done?'See my response':'Answer request','notebook-pen',done?'':'primary'):
          b('toggle:'+t.id,done?'Reopen task':'Mark done',done?'undo-2':'check',done?'':'primary').replace('<button ', '<button aria-label="'+(done?'Reopen task':'Mark done')+' · '+t.title+'" ')+(t.id==='sit'&&!done?b('go:session','Start together','book-open'):''))+'</article>'
      })
      return pair(card('Shared with me','list-checks',secondary('Wednesday, December 9 · '+(left().length?left().length+' to do':'All done'))+secondary('Marking a task done records your help. The learner’s work stays separate.')+rows.join('')),col(card('How to help','hand-heart','<p>Give '+person+' time to respond. '+guide+' Stop if '+person+' wants a break.</p>'+buttons(link('go:session','See supports and Talk board','arrow-right'))),card('After the activity','notebook-pen','<p>Record what you saw, even if the activity stopped early.</p>'+buttons(b('new','Add an observation','plus')))))
    }
    const notes=()=>s.entries.length?'<ol class="cgLog">'+s.entries.slice().reverse().map(e=>'<li>'+badge(e.kind==='reply'?'Reply to Maya':'My observation')+'<h3>'+esc(sharedGoal(e.goal))+'</h3><p class="cgQuote" dir="auto">'+esc(e.note)+'</p>'+secondary(esc(helpTypes[e.help])+' · Jo Park · Dec 9')+'</li>').join('')+'</ol>':secondary('You have no observations here yet.')
    function recordPage(){
      const d=s.draft,reply=d?.kind==='reply'
      if(mode==='review'&&d)return only(card('Review your observation','clipboard-check',
        badge('Adult report','user-round')+facts(item('Learner',person),item('Shared goal',sharedGoal(d.goal)),item('Help I saw',helpTypes[d.help]),item('Author','Jo Park · Caregiver'),item('Audience','You and Maya Chen · Parent'))+
        '<p class="cgQuote" dir="auto">'+esc(d.note)+'</p>'+secondary('This stays separate from the learner’s measured work. Nothing is sent outside this preview.')+buttons(b('edit','Edit'),primary('save',reply?'Save sample reply':'Save observation','check'))))
      if(mode==='edit'&&d)return only(card(reply?'Answer Maya’s request':'Record an observation','notebook-pen',badge('Adult report','user-round')+
        (reply?info('Maya Chen · Parent',request):secondary('Use fictional details. Record what happened and what help you offered.'))+
        '<form class="cgForm" data-care-form="report">'+
        (reply?'<p><strong>Shared goal</strong> · '+goal+'</p>':'<label>Shared goal<select name="goal">'+['read','help'].map(k=>'<option value="'+k+'" '+(d.goal===k?'selected':'')+'>'+sharedGoal(k)+'</option>').join('')+'</select></label>')+
        '<label>Help I saw<select name="help" required><option value="">Choose one</option>'+Object.entries(helpTypes).map(([k,v])=>'<option value="'+k+'" '+(d.help===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
        '<label>What I saw<textarea name="note" rows="4" required maxlength="420" dir="auto">'+esc(d.note)+'</textarea></label>'+
        secondary('Only you and Maya Chen can read this observation.')+
        '<div class="cgActions">'+b('cancel-note','Cancel')+'<button class="primary" type="submit">Review observation</button></div></form>'+
        '<details><summary>Example for this preview</summary>'+b('fill','Use a fictional observation','notebook-pen')+'</details>'))
      return pair(col(!asked()?card('Maya’s request','mail',badge('Waiting for your reply')+'<p>'+request+'</p>'+buttons(primary('reply','Answer request','notebook-pen'))):'',
          card('My observations','notebook-pen',secondary('Adult reports · Shared with Maya Chen')+notes())),
        card('Something else you noticed?','message-circle','<p>You can add a note about a shared goal. It will stay separate from measured progress.</p>'+buttons((asked()?primary:b)('new','Add an observation','plus'))))
    }
    function progress(){
      const remembered=alex?'Not measured yet.':'Jordan read the same vowel patterns again after four days.'
      const recovered=alex?'On Dec 2, one example helped Alex return to the main idea after a break.':'Not measured yet.'
      const skillRows=['Did it alone','With a prompt','Was shown how'].map((k,i)=>'<tr><th scope="row">'+k+'</th><td>'+counts[i]+'</td></tr>').join('')
      return pair(card('Shared reading goal','target',badge('Measured in Studio','book-open')+'<h3>'+goal+'</h3><p>'+skill+' '+countsLine+'</p>'+
        '<table class="dataTable"><caption>Dec 7 to 9 · Recorded reading actions</caption><thead><tr><th scope="col">Help used</th><th scope="col">Actions</th></tr></thead><tbody>'+skillRows+'</tbody></table>'+
        '<div class="cgSection"><h3>Remembered later</h3><p>'+remembered+'</p></div><div class="cgSection"><h3>After a break</h3><p>'+recovered+'</p></div>'),
        col(card('Next time together','book-open','<p>'+guide+' Let '+person+' show you in any way they choose.</p>'+buttons(primary('go:session','Open shared activity','arrow-right'))),card('What I reported','notebook-pen',secondary('Adult reports stay separate from the recorded actions.')+notes()+buttons(link('go:observations','Open observations','arrow-right')))))
    }
    const supports=()=>facts(item('Choices',alex?'Two at a time':'All available choices'),item('Response','Pick an item, then choose where it goes.'),item('Symbols',alex?'Shown beside words':'Words only'),item('Read aloud','On with captions'),item('Talk board','English · Available during reading'))
    function sit(){
      if(mode==='recap')return only(card('Your time together','users',activity()+'<p>'+esc(s.lastSession)+'</p>'+
        secondary('Shared practice stays separate from independent work. No score was sent.')+
        buttons(b('go:tasks','Review tasks','list-checks'),!asked()?primary('reply','Answer Maya’s request','notebook-pen'):primary('new','Add an observation','plus'))+buttons(link('again','Return to activity setup','arrow-left'))))
      return pair(col(card('Read together','book-open',activity()+info('Let '+person+' choose','Offer to read the directions. '+guide+' Give '+person+' time to respond.')),
        card('Supports for this session','sliders-horizontal',supports()+
          '<details class="cgBoard"><summary>See Talk board messages</summary><p class="subtle">The learner can open the board at any time.</p><ul>'+board.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details>')),
        card('Before you hand over the screen','lock-keyhole','<p>Remember this practice code. You will need it to return to your view.</p><div class="cgCode" dir="ltr">'+passcode+'</div>'+
        secondary('Use this code only in the example. It does not sign you in.')+
        buttons(primary('start','Open learner view','arrow-right'))+'<div role="alert" class="cgError"></div>'+buttons(link('go:tasks','Back to my tasks','list-checks'))))
    }
    const passcode=String(1000+crypto.getRandomValues(new Uint16Array(1))[0]%9000)
    const leave=()=>b('exit','Leave example','arrow-left')
    function invitation(){
      const wrap=(t,i,c)=>only(card(t,i,c+previewNote()+buttons(leave())))
      if(mode==='other')return wrap('This account does not match','user-round','<p>Open the invitation with the account it was sent to.</p>'+buttons(primary('verify','Try another account')))
      if(mode==='declined')return wrap('Invitation declined','mail','<p>No access began. The family can send a new invitation later.</p>'+buttons(b('verify','Restart invitation example')))
      if(mode==='confirm-decline')return wrap('Decline the invitation?','mail','<p>You will have no access through this invitation.</p>'+buttons(b('scope','Go back'),b('decline','Confirm decline')))
      if(mode==='confirm-accept')return wrap('Accept caregiver access?','shield-check',facts(item('Account','Jo Park'),item('Role','Caregiver'),item('Access','December 7 to 13, 2026'))+rights()+buttons(b('scope','Go back'),primary('accept','Confirm acceptance')))
      if(mode==='scope')return wrap('Review the invitation','shield-check',badge('Caregiver · One week')+'<p>The parent has offered these permissions from December 7 to 13, 2026.</p>'+rights()+
        secondary('Only items shared for this week are available. The parent can change or end access.')+buttons(b('confirm-decline','Decline invitation'),b('confirm-accept','Accept invitation')))
      if(mode==='accepted')return only(card('Caregiver access is active','circle-check','<p>Jo Park can now help '+person+' through '+endDate+'.</p>'+buttons(b('go:access','See my access'),primary('go:home','Open Today','arrow-right'))+previewNote()))
      return wrap('An invitation to help','mail-open','<p>Check that you are using the account that received this caregiver invitation.</p>'+secondary('No learner details are available until you accept.')+
        buttons(primary('scope','Use matching example account','user-round'),b('other','Try a different account')))
    }
    function access(){
      if(mode==='denied')return only(card('You do not have access to this','shield-check','<p>Check that you are using the right account. Ask the person who shared the link if you need help.</p>'+buttons(primary('again','Back to my access'))))
      if(mode==='expiry')return only(card('Preview the end of access','calendar-days','<p>After December 13, this caregiver view closes. Shared notes remain with the family. This check only affects the preview.</p>'+buttons(b('again','Go back'),primary('end','Show expired access'))))
      return pair(card('What Maya shared','shield-check',badge('Active · Caregiver','circle-check')+facts(item('Learner',person),item('Your account','Jo Park'),item('Shared by','Maya Chen · Parent'),item('Dates','December 7 to 13, 2026'))+rights()+secondary('Only these shared items are available. Maya can change access at any time.')),
        col(card('A week of support','calendar-days','<p>See your shared dates or review the tasks Maya assigned.</p>'+buttons(primary('go:tasks','View my tasks'),b('go:calendar','Shared dates'))),
        card('Review access examples','eye',secondary('Use a fictional invitation or check what happens when a link does not open.')+
          buttons(b('go:invite','Open invitation example'),b('denied','Try an unshared link'),b('expiry','Preview access ending')))))
    }
    const views={home:today,tasks:taskList,progress,session:sit,invite:invitation,observations:recordPage,access}
    function render(next=mode,notice='',move=true){
      if(!active||session)return
      mode=next;flash=notice
      const unavailable=!names.includes(person)||!Object.hasOwn(views,page)
      setIsolated(unavailable||page==='invite'||mode==='denied')
      host.innerHTML=unavailable?only(card('You do not have access to this','shield-check',buttons(leave()))):hint()+views[page]()
      if(move){const el=by('h2');el?.focus({preventScroll:true});host.scrollIntoView?.({block:'start'})}
    }
    function goNote(kind){
      if(kind==='reply'&&asked())return ctx.go('observations')
      s.draft={kind,goal:kind==='reply'?'read':'help',help:'',note:''}
      if(page==='observations')render('edit')
      else {s.startDraft=true;ctx.go('observations')}
    }
    function closeSession(){
      if(!session)return
      session.abort.abort()
      session.frame.contentWindow?.speechSynthesis?.cancel()
      session=null
      host.innerHTML=''
      setIsolated(false)
    }
    async function start(){
      if(pending||session||!active||page!=='session')return
      pending=true
      const btn=by('[data-cg="start"]')
      btn.disabled=true;btn.textContent='Opening Studio…'
      try{
        const fetchJSON=async p=>{const res=await fetch(asset(p),{signal:signal.signal});if(!res.ok)throw Error();return res.json()}
        const [cfg,example]=await Promise.all([fetchJSON('gate1/supports.json'),fetchJSON('gate3b/'+(alex?'workshop':'concert')+'.json')])
        if(!active||!btn.isConnected)return
        const profile={...Object.fromEntries(cfg.profile.map(([k,,v])=>[k,v])),...example.supports,confirm:'off',lang:'en',key:'Space',hold:'550'}
        setIsolated(true)
        host.innerHTML='<div class="cgSession"><div class="cgFull"><div class="cgHand">'+b('hand','Give to my adult','hand-heart')+'</div><iframe title="My Studio" allow="autoplay"></iframe></div><div class="cgReturn" hidden></div></div>'
        const frame=by('iframe'),abort=new AbortController()
        session={frame,abort,started:false,worked:false,finished:false}
        window.addEventListener('message',event=>{
          if(!session||!active||event.origin!==location.origin||event.source!==frame.contentWindow)return
          const d=event.data
          if(d?.kind==='ready'&&!session.started){
            session.started=true
            frame.contentWindow.postMessage({kind:'scenario',page:'sage',firstName:example.name,world:example.world,age:example.age,profile,plan:['sage'],batch:{sage:example.batch.sage},hints:{sage:example.hints.sage},gradeKey:'caregiver-reading'},location.origin)
          }
          if(d?.kind==='report'&&d.current==='sage'){
            if(d.page==='completion')session.finished=true
            if(d.log?.some(x=>x.support!=='Presentation'))session.worked=true
          }
        },{signal:abort.signal})
        frame.src=asset('gate3b/app.html')
        by('[data-cg="hand"]').focus()
      }catch{
        if(active&&btn.isConnected){btn.disabled=false;btn.textContent='Try again';by('.cgError').textContent='Studio could not open. No session started.'}
      }finally{pending=false}
    }
    function hand(){
      if(!session)return
      session.frame.contentWindow?.speechSynthesis?.cancel()
      by('.cgFull').hidden=true
      const curtain=by('.cgReturn');curtain.hidden=false
      curtain.innerHTML='<form data-care-form="unlock" class="sheet cgForm"><h2>Give the screen to your adult.</h2><label>Adult practice code<input name="code" type="password" inputmode="numeric" maxlength="4" autocomplete="off" required dir="ltr"></label><div role="alert" class="cgError"></div><button class="primary" type="submit">Return to adult view</button>'+b('resume','Back to Studio')+secondary('Forgot the code? Close this example and open it again.')+'</form>'
      by('[name="code"]').focus()
    }
    host.addEventListener('click',ev=>{
      const btn=ev.target.closest('button[data-cg]')
      if(!btn||!host.contains(btn)||!active)return
      const [act,k]=btn.dataset.cg.split(':')
      if(act==='exit')return ctx.exit()
      if(session){
        if(act==='hand')hand()
        if(act==='resume'){by('.cgReturn').innerHTML='';by('.cgReturn').hidden=true;by('.cgFull').hidden=false;by('[data-cg="hand"]').focus()}
        return
      }
      if(!names.includes(person))return
      if(act==='go'&&(page!=='invite'||mode==='accepted')){setIsolated(false);return ctx.go(k)}
      if(page==='invite'){
        if(act==='accept'&&mode==='confirm-accept'){s.accepted=true;return render('accepted')}
        if(act==='decline'&&mode==='confirm-decline')return render('declined')
        if(['other','verify','scope','confirm-decline','confirm-accept'].includes(act))return render(act)
        return
      }
      if(act==='start')return start()
      if(act==='again')return render('main')
      if(act==='toggle'&&page==='tasks'&&['ready','sit'].includes(k)){
        s.done[k]=!s.done[k];render('main',s.done[k]?'Task marked done.':'Task reopened.',false)
        by('[data-cg="toggle:'+k+'"]')?.focus();return
      }
      if(['new','reply'].includes(act))return goNote(act)
      if(page==='observations'){
        if(act==='cancel-note'){s.draft=null;return render('main')}
        if(act==='fill'&&s.draft){s.draft.note=s.draft.kind==='reply'?sampleNote:ownNote;s.draft.help=s.draft.kind==='reply'&&alex?'prompt':'alone';return render('edit')}
        if(act==='edit'&&s.draft)return render('edit')
        if(act==='save'&&mode==='review'&&s.draft){
          const reply=s.draft.kind==='reply'
          if(reply&&asked())return render('main')
          s.entries.push({...s.draft});s.draft=null
          return render('main',reply?'Reply recorded. The request is done.':'Observation saved in this preview.')
        }
      }
      if(page==='access'){
        if(['expiry','denied'].includes(act))return render(act)
        if(act==='end'&&mode==='expiry'){delete db[person];host.innerHTML='';return ctx.endAccess()}
      }
    },{signal:signal.signal})
    host.addEventListener('submit',ev=>{
      const f=ev.target
      if(!active||!f.dataset.careForm)return
      ev.preventDefault()
      const input=Object.fromEntries(new FormData(f))
      if(f.dataset.careForm==='unlock'&&session){
        const el=by('[name="code"]')
        if(input.code!==passcode){el.value='';by('.cgError').textContent='That code did not open the adult view. Try again.';el.focus();return}
        s.lastSession=session.finished?'The activity reached its closing screen.':session.worked?'You stopped after some shared practice.':'No shared activity was recorded.'
        closeSession()
        return render('recap')
      }
      if(f.dataset.careForm==='report'&&page==='observations'&&mode==='edit'&&s.draft){
        const note=String(input.note||'').trim().slice(0,420)
        if(!note){const el=f.querySelector('textarea');el.setCustomValidity('Enter what you saw.');el.reportValidity();el.oninput=()=>el.setCustomValidity('');return}
        if(!Object.hasOwn(helpTypes,input.help))return
        Object.assign(s.draft,{goal:s.draft.kind==='new'&&input.goal==='help'?'help':'read',help:input.help,note})
        render('review')
      }
    },{signal:signal.signal})
    if(page==='observations'&&s.startDraft&&s.draft){delete s.startDraft;mode='edit'}
    render(mode,'',false)
    return ()=>{active=false;signal.abort();closeSession();setIsolated(false);host.remove()}
  }
  window.CircleModules.caregiver={pages,nav,mount}
})()
