window.circleUtility=(root,ctx)=>{
 const {role:r,person:n,page:p,state,prefs}=ctx,teacher=r==='teacher',care=r==='caregiver',icon=window.ico
 const escape=v=>String(v||'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]))
 const store=(state.utilities??={})[n]??={thread:[],seen:false,ack:false,reminders:{},saved:[]}
 const adult=Catalog.roles[r][1],other=teacher?'Maya Chen · Parent':care?'Maya Chen · Parent':'Sam Rivera · Teacher'
 const subject=teacher?'Reading at school':care?'Reading together':'Classroom communication'
 const prompt=teacher?'Which part of the report did '+n+' explain?':care?'Please give '+n+' time to answer. Tell me which support helped.':'Could you share one way to offer a turn in class?'
 const primary=(key,t,g='')=>'<button type="button" data-util="'+key+'" class="primary">'+(g?icon(g,19):'')+t+'</button>'
 const btn=(key,t,g='')=>'<button type="button" data-util="'+key+'">'+(g?icon(g,18):'')+t+'</button>'
 const card=(t,k,html)=>'<section class="sheet"><div class="feature">'+icon(k,22)+'<h2>'+t+'</h2></div>'+html+'</section>'
 const callout=(t,k,msg)=>'<div class="ccBlock">'+icon(k,22)+'<div><h3>'+t+'</h3><p>'+msg+'</p></div></div>'
 const tools=(...x)=>'<div class="ccBack">'+x.join('')+'</div>'
 const sub=t=>'<p class="subtle">'+t+'</p>'
 const field=(key,t,value='')=>'<label>'+t+'<textarea name="'+key+'" dir="auto" required rows="3" maxlength="500">'+escape(value)+'</textarea></label>'
 const submit=t=>'<button class="primary">'+t+'</button>'
 const form=(id,html,t)=>'<form data-action="'+id+'" class="ccForm">'+html+submit(t)+'</form>'
 const shared=teacher?[['09','10:15 AM','Reading group','teach'],['10','9:30 AM','Check classroom supports','supports'],['11','1:30 PM','Return feedback','assign']]:care?[['09','4:00 PM','Read together','session'],['10','4:15 PM','Share a reading observation','observations'],['11','4:00 PM','Check the shared tasks','tasks']]:[['09','11:00 AM','Communication session','session'],['10','2:15 PM','Review the client goal','goals'],['11','9:00 AM','Prepare team input','input']]
 let mode='',draft='',note=''
 const target=teacher?'input':care?'observations':'notes'
 const ab=new AbortController()
 const content=()=>{
 if(p==='messages'){
  const header=callout('Who can read this thread','users',adult+' · '+Catalog.roles[r][0]+'<br>'+other)
  if(mode==='review')return card('Review your reply','mail',header+'<p dir="auto">'+escape(draft)+'</p>'+sub('This message stays in the design preview.')+tools(btn('edit','Edit'),primary('share','Confirm example reply','send')))
  return card(subject+' · '+n,'messages-square',header+'<div class="ccTimeline"><article><h3>'+other+'</h3>'+sub('Dec 9 · 8:45 AM')+'<p>'+prompt+'</p></article>'+store.thread.map(t=>'<article class="ccReply"><h3>'+adult+'</h3>'+sub('Example reply · Visible in this tab')+'<p dir="auto">'+escape(t)+'</p></article>').join('')+'</div>'+form('message',field('reply','Your reply',draft)+sub('Use fictional details. No real messages are sent.'),'Review reply'))
 }
 if(p==='alerts')return card(teacher?'School requests':care?'Your tasks':'Your requests','bell',
  (teacher?callout(state.helpSeen?'Response recorded':'A learner asked for an adult','hand-heart',state.helpClosed?'Sam checked with Alex and stayed nearby.':state.helpSeen?'Sam Rivera acknowledged this example. The request needs a separate close.':'Alex · Classroom · Delivered to Sam Rivera at 10:12 AM.'):
   callout(care?'Observation requested':'Team input requested','clipboard-list',care?'Maya Chen asked what helped during shared reading.':'Sam Rivera asked for a classroom support suggestion.'))+
  (teacher&&!state.helpSeen?tools(primary('ack','Acknowledge request')):'')+
  (state.helpClosed?'<p class="ccTag">Closed by Sam Rivera · 10:17 AM</p>':teacher&&state.helpSeen?mode==='close'?callout('Review closure','check','Sam checked with Alex and stayed nearby. Alex chose to continue.')+tools(btn('edit','Go back'),primary('closed','Confirm closure')):tools(primary('close','Review response and close')):'')+
  (teacher?tools(btn('j4','Compare home and school','users')):tools(primary('go:'+target,care?'Answer the request':'Open notes')))+sub('Only requests sent to your current role appear here.'))
 if(p==='calendar')return card('Shared dates · Dec 2026','calendar-days',sub(n+' · Central time · Only shared activities appear here.')+shared.map(([d,time,t,k])=>'<article class="ccCal"><time datetime="2026-12-'+d+'">Dec<b>'+d+'</b></time><div><h3>'+t+'</h3>'+sub(time)+'<div class="ccBack">'+btn('go:'+k,'Open activity')+btn('remind:'+d,store.reminders[d]?'Remove reminder':'Add reminder',store.reminders[d]?'bell-off':'bell')+'</div></div></article>').join('')+sub('Example reminders stay in this tab.'))
 if(p==='settings')return card('My preferences','settings',sub('These settings apply to '+adult+' only.')+form('prefs',[
  ['activity','Show updates about shared activities'],['mail','Show replies to my messages'],['reminders','Show my calendar reminders'],...(!care?[['density','Use professional detail']]:[])].map(([k,t])=>'<label class="ccCheck"><input name="'+k+'" type="checkbox" '+((k==='density'?ctx.professional:prefs[k]!==false)?'checked':'')+'>'+t+'</label>').join('')+sub('These preferences do not change anyone’s access. Delivery is simulated.'),'Save preferences'))+
  card('My workspace','user-round',tools(btn('go:calendar','Calendar'),btn('go:resources','Resources'),btn('go:help','Help')))
 if(p==='resources')return card('Guides for '+Catalog.roles[r][0].toLowerCase()+'s','library-big',[
  ['How to give time to respond','Offer one instruction. Wait for an action, gesture, spoken reply or symbol. Ask before giving another cue.'],
  ['How to record what you saw','Write the activity, what the learner did and what support was used. Keep your interpretation separate.'],
  ['Using the Talk board','Offer the board within reach. Keep it available while listening to a spoken or typed response. The learner can also choose a symbol.'],
  ...(care?[]:[['Distinguishing prompts from independent work','Keep each prompt level with its own observation. An adult model and an independent action are separate pieces of evidence.']])
 ].map(([t,body],i)=>'<details '+(mode==='resource'+i?'open':'')+'><summary>'+t+'</summary><p>'+body+'</p>'+tools(btn('save:'+i,store.saved.includes(i)?'Remove bookmark':'Bookmark guide','bookmark'))+'</details>').join('')+sub(store.saved.length?store.saved.length+' saved in this tab.':'No saved guides yet.'))
 if(p==='help'){
  if(mode==='review')return card('Review your request','file-check-2',callout('Audience','user-round','Example support desk · '+Catalog.roles[r][0]+' workspace only.')+'<p dir="auto">'+escape(draft)+'</p>'+tools(btn('edit','Edit'),primary('ticket','Confirm example request')))
  if(store.ticket)return card('Request recorded','circle-check',sub('The example is saved in this tab. It has not been sent to a real support team.')+'<p dir="auto">'+escape(store.ticket)+'</p>'+tools(btn('go:home','Back to overview')))
  return card('Help with this workspace','circle-question-mark',callout('Access changed?','shield-check',care?'Ask the parent who invited you to check your access.':'Check your assignment with the person who invited you.')+tools(btn('go:resources','View guides','book-open'))+form('support',field('issue','What did you try to do?',draft)+sub('Use a fictional example. Leave out names and private information.'),'Review support request'))
 }
 }
 function draw(){
  root.innerHTML='<div class="ccSimple">'+(note?'<p role="status" class="ccBlock">'+escape(note)+'</p>':'')+content()+'</div>'
  note='';if(mode!=='edit')window.scrollTo(0,0)
 }
 root.addEventListener('submit',e=>{
  e.preventDefault();const f=e.target,data=new FormData(f)
  if(f.dataset.action==='prefs'){
    for(const k of ['activity','mail','reminders'])prefs[k]=data.has(k)
    if(!care&&ctx.professional!==data.has('density')){ctx.setPro(data.has('density'));return}
    note='Preferences saved in this tab.';draw();return
  }
  draft=String(data.get('issue')||data.get('reply')||'').trim()
  if(!draft){f.querySelector('textarea').focus();return}
  mode='review';draw();root.querySelector('button')?.focus()
 },{signal:ab.signal})
 root.addEventListener('click',e=>{
  let el=e.target.closest('[data-util]');if(!el)return
  const [cmd,val]=el.dataset.util.split(':')
  if(cmd==='go')return ctx.go(val)
  if(cmd==='j4')return ctx.journey('j4','teacher')
  if(cmd==='remind'){store.reminders[val]=!store.reminders[val];note=store.reminders[val]?'Example reminder added.':'Reminder removed.'}
  if(cmd==='save'){mode='resource'+val;store.saved=store.saved.includes(+val)?store.saved.filter(x=>x!==+val):[...store.saved,+val]}
  if(cmd==='ack')state.helpSeen=true
  if(cmd==='close'||cmd==='edit')mode=cmd
  if(cmd==='closed'&&mode==='close'){state.helpClosed=true;mode=''}
  if(cmd==='share'&&mode==='review'){store.thread.push(draft);draft='';mode='';note='Reply added to the example thread.'}
  if(cmd==='ticket'&&mode==='review'){store.ticket=draft;draft='';mode=''}
  draw();(root.querySelector('[data-util="'+el.dataset.util+'"]')||root.querySelector('textarea,button'))?.focus({preventScroll:true})
 },{signal:ab.signal})
 draw();return ()=>ab.abort()
}
