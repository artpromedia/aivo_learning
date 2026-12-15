/* Gate B • One family’s local design examples. No release flags or account writes. */
(()=> {
  'use strict'
  const source=document.currentScript.src
  const url=p=>new URL('../'+p,source).href
  const fetchDesign=async p=>{const response=await fetch(url(p));if(!response.ok)throw Error('Preview unavailable');return response.json()}
  const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
  const icon=k=>window.ico?.(k,21)||''
  const button=(id,label,primary=false,symbol='',props='')=>'<button type="button" data-rt="'+id+'" '+props+' class="'+(primary?'primary':'')+'">'+(symbol?icon(symbol):'')+esc(label)+'</button>'
  const title=(iconName,heading)=>'<h2 class="feature">'+icon(iconName)+esc(heading)+'</h2>'
  const choices=(k,label,items,value)=>'<label class="rtField"><span>'+label+'</span><select name="'+k+'">'+Object.entries(items).map(([id,text])=>'<option value="'+id+'" '+(id===value?'selected':'')+'>'+esc(text)+'</option>').join('')+'</select></label>'
  const describe=(a,b)=>'<div class="rtPair"><dt>'+esc(a)+'</dt><dd>'+esc(b)+'</dd></div>'
  const dateText=day=>new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'))
  const modes={open:'Usual Studio',one:'One activity at a time'}
  const lengths={none:'No daily guide',15:'15 minutes',20:'20 minutes',30:'30 minutes',45:'45 minutes',60:'60 minutes'}
  const intervals={free:'Whenever we choose',one:'After each activity',two:'After two activities'}
  const breakModes={rest:'Rest for the whole break',read:'One optional reading activity',math:'One optional math activity',both:'One optional activity in each subject'}
  const holidayDefault={from:'2026-12-21',to:'2027-01-03',mode:'rest'}
  const focusDefault={limit:'none',mode:'open',pause:'free'}
  const mounts=new WeakMap()
  window.routineMount=(root,ctx)=>{
    mounts.get(root)?.()
    const outer=document.createElement('div');outer.className='familyRoutine';root.replaceChildren(outer)
    const person=ctx.person==='Jordan'||ctx.person?.name==='Jordan'?'Jordan':'Alex',alex=person==='Alex'
    const local=ctx.state.routine??={focus:{...focusDefault},holiday:null}
    local.focus??={...focusDefault}
    const active=ctx.screen
    let current=active==='focus'?'focus':active==='calendar'?'agenda':'choose',subject=alex?'nova':'sage',proposal=null,notice='',session=null
    const cleanup=()=>{if(session){session.signal.abort();session.modal.close();ctx.isolate?.(false);session=null}outer.remove()}
    mounts.set(root,cleanup)
    const q=s=>outer.querySelector(s)
    const targets=alex?{nova:'Place decimals on a number line',sage:'Find the main idea of a report'}:{nova:'Find where a graph crosses the axis',sage:'Read words with ai and ay'}
    const gentle=alex?{nova:'Ask, “Can you show me one space on the line?”',sage:'Ask, “Which words tell us what the team made?”'}:{nova:'Ask, “Where does this line meet the horizontal axis?”',sage:'Ask, “Which letters make that sound?”'}
    const note=()=>notice?'<div role="status" class="rtNote">'+icon('circle-check')+'<span>'+esc(notice)+'</span></div>':''
    const agendaItem=(day,month,heading,sub,action='')=>'<li class="rtEvent"><div class="rtStamp"><span>'+month+'</span><strong>'+day+'</strong></div><div><h3>'+esc(heading)+'</h3><p class="subtle">'+esc(sub)+'</p></div>'+action+'</li>'
    const currentFocus=v=>'<dl>'+describe('Daily screen time',lengths[v.limit])+describe('Focus',modes[v.mode])+describe('Offer a break',intervals[v.pause])+'</dl>'
    function focusSettings(){
      const v=proposal||local.focus
      if(current==='focusReview')return '<section class="sheet rtNarrow">'+title('clipboard-check','Review home settings')+'<p>These choices apply to '+person+' at home. No lesson ends in the middle of a step.</p>'+currentFocus(v)+'<p class="subtle">Required supports and the Talk board stay available. No device settings will change.</p><div class="rtButtons">'+button('focus-edit','Edit')+button('focus-save','Confirm preview',true)+'</div></section>'
      return note()+'<div class="rtSplit"><section class="sheet">'+title('clock-3','Time at home')+
      '<p>Choose a daily guide and when to offer a break. '+person+' can pause at any time.</p><form data-routine="focus">'+choices('limit','Daily screen time',lengths,v.limit)+choices('pause','Offer a break',intervals,v.pause)+choices('mode','Focus during learning',modes,v.mode)+
      '<p class="subtle">This preview cannot limit screen time or lock a device.</p><div class="rtButtons"><button class="primary" type="submit">Review settings</button>'+button('focus-reset','Undo edits')+'</div></form></section>'+
      '<aside class="sheet" aria-label="Setting preview">'+title('eye','What changes for '+person)+'<div class="rtLive" aria-live="polite"></div><p class="subtle">These preferences leave the skill and assigned supports in place.'+(ctx.familyOnly?'':' School schedules are separate.')+'</p></aside></div>'
    }
    function showEffect(){
      const v=Object.fromEntries(new FormData(q('[data-routine=focus]')))
      q('.rtLive').innerHTML='<div class="rtTint"><h3>'+esc(v.mode==='one'?'One activity':'Usual Studio')+'</h3><p>'+(v.mode==='one'?'Only the current activity is shown. Help, breaks and communication stay within reach.':'The usual picture plan stays available before and after a lesson.')+'</p></div><h3>Time and breaks</h3><p>'+(v.limit==='none'?'There is no daily screen-time guide.':'After '+lengths[v.limit]+', Studio would offer to stop at the next natural pause. No clock appears on screen.')+'</p><p>'+(v.pause==='free'?'A break is available whenever '+person+' asks.':intervals[v.pause]+', Studio would offer a break. '+person+' could continue or pause.')+'</p>'
    }
    const planSummary=plan=>'<dl>'+describe('First day',dateText(plan.from))+describe('Last day',dateText(plan.to))+describe('During the break',breakModes[plan.mode])+'</dl>'
    function calendar(){
      const plan=local.holiday, v=proposal||plan||holidayDefault
      if(current==='holiday'){
        return '<section class="sheet rtNarrow">'+title('calendar-range',plan?'Change the holiday plan':'Plan a break')+
        '<p>Choose the first and last day, including weekends. Taking the whole break off is fine.</p><form data-routine="holiday"><div class="rtDates">'+[['from','First day'],['to','Last day']].map(([key,label])=>'<label class="rtField">'+label+'<input type="date" name="'+key+'" min="2026-12-09" required value="'+v[key]+'"></label>').join('')+'</div>'+
        choices('mode','Holiday learning',breakModes,v.mode)+'<div class="rtLive" aria-live="polite"></div><p class="rtError" role="alert"></p><div class="rtButtons"><button class="primary" type="submit">Review holiday plan</button>'+button('agenda','Cancel')+'</div></form></section>'
      }
      if(current==='holidayReview'||current==='removeReview'){
        const remove=current==='removeReview'
        return '<section class="sheet rtNarrow">'+title('calendar-check',remove?'Remove this break?':'Review the holiday plan')+planSummary(v)+
        '<p>'+(remove?'The usual home plan would return. Saved work stays in place.':'The usual home plan would resume after the last day. There is no work to catch up on.')+'</p><p class="subtle">Only this calendar preview changes.'+(ctx.familyOnly?'':' School assignments stay as they are.')+'</p><div class="rtButtons">'+button(remove?'agenda':'holiday',remove?'Keep the break':'Edit')+button(remove?'remove':'schedule',remove?'Remove from preview':'Confirm holiday plan',true)+'</div></section>'
      }
      if(current==='return')return afterBreak()
      const dates=[['2026-12-09','Read together',targets.sage,button('read','Open',false,'book-open','aria-label="Open reading together"')],['2026-12-12','Math together',targets.nova,button('math','Open',false,'shapes','aria-label="Open math together"')]]
      const events=dates.filter(([date])=>!plan||date<plan.from||date>plan.to)
      if(plan)events.push([plan.from,'Family break',dateText(plan.from)+' – '+dateText(plan.to)+' · '+breakModes[plan.mode]])
      const agenda=events.sort(([a],[b])=>a.localeCompare(b)).map(([date,label,text,action])=>agendaItem(Number(date.slice(8)),dateText(date).split(' ')[0],label,text,action)).join('')
      return note()+'<div class="rtSplit"><section class="sheet">'+title('calendar-days','Coming up')+'<p class="subtle">Home calendar for '+person+' · From Dec 9, 2026. All activities are optional.</p><ol class="rtAgenda">'+agenda+'</ol><div class="rtButtons">'+button('holiday',plan?'Edit holiday plan':'Plan a break',true,'calendar-range')+(plan?button('remove-check','Remove break'):'')+'</div></section>'+
        '<aside class="sheet">'+title('history','After the last break')+'<p class="subtle">Nov 23–29, 2026</p><p>'+(alex?'Alex found the main idea again. An example helped Alex get started.':'Jordan found a point on the graph independently after seeing an example.')+'</p>'+button('return','Compare before and after',false,'arrow-right')+'</aside></div>'
    }
    function holidayEffect(){
      const v=q('[name=mode]').value
      q('.rtLive').innerHTML='<div class="rtTint"><h3>'+(v==='rest'?'Time to rest':'Optional activities')+'</h3>'+(v==='rest'?'<p>No lessons or reminders are planned for these dates.</p>':(v!=='math'?'<p>Sage · '+targets.sage+'</p>':'')+(v!=='read'?'<p>Nova · '+targets.nova+'</p>':'')+'<p>'+person+' can leave these for later or skip them.</p>')+'</div>'
    }
    function afterBreak(){
      const skill=alex?'Find the main idea':'Graph a quadratic', other=alex?'Compare decimals':'Read words with ai and ay'
      const summary=alex?'Alex found the main idea alone once. Alex also used one prompt and one example.':'Jordan marked one point without help. A worked example helped with the other point.'
      const support=alex?'Alex needed more help getting started than before the break.':'Jordan used an example for a step previously done alone.'
      const measurements=alex?[[2,1,0],[1,1,1]]:[[2,0,0],[1,0,1]]
      return '<div class="rtSplit"><section class="sheet">'+title('book-open-check','What stayed familiar')+'<p>'+summary+'</p><div class="rtTint"><h3>Where more help was useful</h3><p>'+support+' A single return visit cannot show lasting change.</p></div>'+
      '<div class="rtTable" role="region" aria-label="Before and after the break" tabindex="0"><table class="dataTable"><caption>'+skill+' · Studio actions around the Nov 23–29 break</caption><thead><tr><th scope="col">Visit</th><th scope="col">Alone</th><th scope="col">With a prompt</th><th scope="col">Shown how</th></tr></thead><tbody>'+measurements.map((m,i)=>'<tr><th scope="row">'+(i?'After · Dec 2':'Before · Nov 20')+'</th>'+m.map(val=>'<td>'+val+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><p><strong>'+other+'</strong></p><p class="subtle">Not measured yet after this break.</p></section>'+
      '<aside class="sheet">'+title('heart-handshake','At home')+'<p>Try one familiar step together. Let '+person+' choose how to respond. A break is always available.</p><div class="rtButtons">'+button(alex?'read':'math','Learn together',true)+button('agenda','Back to calendar')+'</div></aside></div>'
    }
    const handCode=String(crypto.getRandomValues(new Uint16Array(1))[0]%9000+1000)
    function together(){
      if(current==='recap'){
        return '<section class="sheet rtNarrow">'+title('users','Your time together')+'<p>'+person+' and you opened '+(subject==='sage'?'Sage’s reading lesson.':'Nova’s math lesson.')+'</p><div class="rtTint"><h3>'+targets[subject]+'</h3><p>'+esc(local.lastSession)+'</p></div><p>Asking for help is part of learning. Shared practice is kept separate from independent work.</p><p class="subtle">This practice did not send a score or save a learner record.</p><div class="rtButtons">'+button('again','Choose another activity')+button('calendar','Go to calendar',true)+'</div></section>'
      }
      return '<div class="rtSplit"><section class="sheet">'+title('users','Choose an activity together')+
      '<p>Let '+person+' take the lead. You can sit beside '+person+' and read the directions aloud.</p><div role="group" class="rtActivities" aria-label="Shared activity">'+['sage','nova'].map(k=>'<button type="button" class="rtPick" data-rt="select-'+k+'" aria-pressed="'+(k===subject)+'">'+icon(k==='sage'?'book-open':'shapes')+'<span><strong>'+(k==='sage'?'Sage · Reading':'Nova · Math')+'</strong><small>'+targets[k]+'</small></span>'+icon(subject===k?'circle-check':'circle-dashed')+'</button>').join('')+'</div>'+
      '<div class="rtTint"><h3>If '+person+' wants help</h3><p>'+gentle[subject]+' Wait for a gesture, a word or a message on the Talk board.</p></div></section>'+
      '<aside class="sheet">'+title('lock-keyhole','Before you hand over the screen')+'<p>Remember this practice code. You need it to return to the parent view.</p><div class="rtPin" dir="ltr">'+handCode+'</div><p class="subtle">Use this sample code only. The live app would need adult verification.</p>'+button('start','Open learner view',true,'arrow-right')+'<p class="rtError" role="alert"></p></aside></div>'
    }
    function render(move=true){
      outer.innerHTML=(active==='focus'?focusSettings():active==='calendar'?calendar():together())
      if(current==='focus')showEffect()
      if(current==='holiday')holidayEffect()
      if(move){const head=q('h2');if(head){head.tabIndex=-1;head.focus()}}
    }
    async function start(){
      const btn=q('[data-rt=start]');btn.disabled=true;btn.textContent='Opening Studio…'
      let config,example
      try{[config,example]=await Promise.all([fetchDesign('gate1/supports.json'),fetchDesign('gate3b/'+(alex?'workshop':'concert')+'.json')])}
      catch{if(btn.isConnected){btn.disabled=false;btn.textContent='Try again';q('.rtError').textContent='Studio could not open. No session started.'}return}
      if(!btn.isConnected||session)return
      btn.disabled=false;btn.textContent='Open learner view'
      const modal=document.createElement('dialog');modal.className='rtSession'
      modal.setAttribute('aria-label','Learning together')
      modal.innerHTML='<div class="rtFull"><div class="rtPass">'+button('hand','Give to my adult',false,'hand-heart')+'</div><iframe title="My Studio"></iframe></div><div class="rtCurtain" hidden></div>'
      outer.append(modal);ctx.isolate?.(true);modal.showModal()
      const iframe=modal.querySelector('iframe'),cover=modal.querySelector('.rtCurtain'),full=modal.querySelector('.rtFull')
      const signal=new AbortController()
      session={modal,signal}
      const preferences={...Object.fromEntries(config.profile.map(([key,label,value])=>[key,value])),...example.supports,confirm:'off',lang:'en',hold:'550',key:'Space'}
      let worked=false,finished=false
      const returnScreen=()=>{
        if(!full.hidden)iframe.contentWindow?.speechSynthesis?.cancel()
        full.hidden=true;cover.hidden=false
        cover.innerHTML='<form><h2>Give the screen to your adult.</h2><label class="rtField">Adult practice code<input name="code" type="password" inputmode="numeric" autocomplete="off" maxlength="4" dir="ltr" required></label><p class="rtError" role="alert"></p><button class="primary" type="submit">Return to adult view</button>'+button('resume','Back to Studio')+'<p class="subtle">Forgot the practice code? Close this preview and open it again.</p></form>'
        cover.querySelector('input').focus()
      }
      modal.addEventListener('cancel',e=>{e.preventDefault();if(!full.hidden)returnScreen()})
      modal.querySelector('[data-rt=hand]').onclick=returnScreen
      cover.addEventListener('click',event=>{if(event.target.closest('[data-rt=resume]')){cover.hidden=true;cover.innerHTML='';full.hidden=false;modal.querySelector('[data-rt=hand]').focus()}})
      cover.addEventListener('submit',event=>{
        event.preventDefault();event.stopPropagation()
        const field=cover.querySelector('input')
        if(field.value!==handCode){field.value='';cover.querySelector('.rtError').textContent='That code did not open the adult view. Try again.';field.focus();return}
        signal.abort();modal.close();modal.remove();session=null;ctx.isolate?.(false)
        local.lastSession=finished?'The lesson reached its closing screen.':worked?'You stopped together after trying part of the lesson.':'You ended this preview before an activity was recorded.'
        current='recap';render()
      })
      window.addEventListener('message',event=>{
        if(!modal.isConnected){signal.abort();return}
        if(event.origin!==location.origin||event.source!==iframe.contentWindow)return
        const d=event.data
        if(d?.kind==='ready')iframe.contentWindow.postMessage({kind:'scenario',page:subject,profile:preferences,world:example.world,age:example.age,plan:example.plan,firstName:example.name,batch:example.batch,hints:example.hints,gradeKey:'practice-'+subject},location.origin)
        if(d?.kind==='report'){
          if(d.page==='completion'&&d.current===subject)finished=true
          if(d.current===subject&&d.log?.some(row=>row.support!=='Presentation'))worked=true
        }
      },{signal:signal.signal})
      iframe.src=url('gate3b/app.html')
    }
    outer.addEventListener('change',e=>{
      if(e.target.closest('[data-routine=focus]'))showEffect()
      if(e.target.closest('[data-routine=holiday]')){q('.rtError').textContent='';holidayEffect()}
    })
    outer.addEventListener('submit',e=>{
      const f=e.target
      if(!f.dataset.routine)return
      e.preventDefault()
      const draft=Object.fromEntries(new FormData(f))
      if(f.dataset.routine==='holiday'&&draft.to<draft.from){q('.rtError').textContent='The last day must be on or after the first day.';f.elements.to.focus();return}
      proposal=draft;current=f.dataset.routine+'Review';render()
    })
    outer.addEventListener('click',e=>{
      const action=e.target.closest('[data-rt]')?.dataset.rt
      if(!action||session)return
      notice=''
      switch(action){
        case 'focus-edit':current='focus';break
        case 'focus-reset':proposal=null;current='focus';notice='The previous settings are back.';break
        case 'focus-save':local.focus={...proposal};proposal=null;current='focus';notice='Home settings updated in this preview.';break
        case 'holiday':current='holiday';break
        case 'remove-check':proposal=null;current='removeReview';break
        case 'remove':local.holiday=null;proposal=null;current='agenda';notice='The break was removed from this calendar preview.';break
        case 'schedule':local.holiday={...proposal};proposal=null;current='agenda';notice='Your holiday plan is on the preview calendar.';break
        case 'agenda':proposal=null;current='agenda';break
        case 'return':current='return';break
        case 'calendar':ctx.go('calendar');return
        case 'read':case 'math':local.next=action==='read'?'sage':'nova';ctx.go('together');return
        case 'select-nova':case 'select-sage':subject=action.slice(7);render(false);q('[data-rt='+action+']').focus({preventScroll:true});return
        case 'start':start();return
        case 'again':current='choose';break
        default:return
      }
      render()
    })
    if(active==='together'&&['nova','sage'].includes(local.next)){subject=local.next;delete local.next}
    render(false)
    return cleanup
  }
})()
