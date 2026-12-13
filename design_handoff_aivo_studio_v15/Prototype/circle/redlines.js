(()=>{
'use strict'
const q=s=>document.querySelector(s)
const roles={teacher:'Teacher',therapist:'Therapist',caregiver:'Caregiver',parent:'Parent'}
const sizes={phone:['Phone','smartphone',390,844],tablet:['Tablet','tablet',820,1080],desktop:['Desktop','monitor',1280,900]}
const specific={
 teacher:'In the teacher workspace, two columns collapse at 900 px of available content width. At 730 px the roster becomes labeled rows. Form fields stack at 510 px.',
 therapist:'The caseload changes to one column at 820 px of available content width. At 530 px the time moves above the visit and the prompt controls stack their icons and labels.',
 caregiver:'Caregiver cards begin in one column. At 744 px of available content width a second column opens. At 460 px and below, task buttons span the row. At 320 px and below, decorative art is removed.',
 parent:'The parent dashboard uses two columns above 740 px. At 740 px and below, work follows the learning summary and family action. At 415 px and below, shortcuts use one column.'
}
const rules=[
 ['1121 px and above','The workspace has 32 px inline padding and a 1224 px maximum outer width. The adult header has a 1352 px maximum. The default card inset is 24 px.'],
 ['961–1120 px','A single header row uses the compact logo. The workspace inset is 24 px and cards use 20 px. In the three newer workspaces, navigation icons hide from 961 to 1150 px.'],
 ['741–960 px','The navigation occupies its own row below the identity. Workspace insets are 22 px vertically and 18 px on both sides. The parent dashboard uses 17 px card padding.'],
 ['456–740 px','The five navigation destinations place icons above words. The workspace has a 14 px side inset. Snapshot actions wrap and default cards have 17 px padding.'],
 ['356–455 px','The workspace has 12 px side insets. Default cards use 15 px. At 400 px the three newer workspaces hide the date and tighten the heading gap.'],
 ['320–355 px','The content inset reduces to 9 px. The logo uses 72 px of width and utilities can wrap. The role text hides at 375 px and below.']
]
const holder=q('#frames'),states=[]
let role='teacher',display='all',dir='ltr',guide=0,draw=true
function controls(id,source){
 q('#'+id).innerHTML=Object.entries(source).map(([k,label])=>'<button type="button" data-'+id+'="'+k+'">'+label+'</button>').join('')
}
controls('roles',roles)
controls('displays',Object.fromEntries([['all','All sizes'],...Object.entries(sizes).map(([k,s])=>[k,s[0]])]))
q('#breakpoints').innerHTML=rules.map(([a,b])=>'<div class="rule"><strong>'+a+'</strong><p>'+b+'</p></div>').join('')
const fmt=n=>Math.round(n*10)/10
const attr=(el,on)=>el.setAttribute('aria-pressed',String(on))
function fit(s){
 if(s.node.hidden)return
 const available=s.stage.clientWidth-16
 if(available<=0)return
 const scale=Math.min(1,available/s.w,(display==='all'?370:880)/s.h)
 s.box.style.width=s.w*scale+'px';s.box.style.height=s.h*scale+'px'
 s.frame.style.transform='scale('+scale+')'
 s.ratio.textContent='Shown at '+Math.round(scale*100)+'% · Original dimensions below.'
 s.guide.hidden=!draw||!s.metrics?.length
 if(s.guide.hidden)return
 const v=s.metrics[guide]
 const left=Math.max(v.x,0),top=Math.max(v.y,0)
 const w=Math.max(0,Math.min(v.w,s.w-left)),h=Math.max(0,Math.min(v.h,s.h-top))
 if(w<=0||h<=0){s.guide.hidden=true;return}
 Object.assign(s.guide.style,{left:left*scale+'px',top:top*scale+'px',width:w*scale+'px',height:h*scale+'px'})
 s.guide.querySelector('span').textContent=guide+1
}
function measure(s){
 if(!s.ready||s.node.hidden)return
 const doc=s.frame.contentDocument
 const find=selector=>doc.querySelector(selector),style=el=>s.frame.contentWindow.getComputedStyle(el)
 const head=find('.appbar'),nav=find('.dest button'),work=find('.workspace'),card=find('main .sheet'),title=find('.ccHeading h1,.familyTop .as-title,.familyTop h1')
 if(!head||!nav||!work||!card||!title){s.out.textContent='Measurements unavailable. Open the workspace to inspect this layout.';return}
 const bounds=el=>{const r=el.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}}
 const hr=bounds(head),nr=bounds(nav),wr=bounds(work),cr=bounds(card),tr=bounds(title)
 const inset=parseFloat(style(work).paddingInlineStart),pad=parseFloat(style(card).paddingInlineStart),font=parseFloat(style(title).fontSize)
 const right=dir==='rtl'
 s.metrics=[
  {...hr,label:'Header height',value:fmt(hr.h)+' px'},
  {...nr,label:'First destination',value:fmt(nr.w)+' × '+fmt(nr.h)},
  {x:right?wr.x+wr.w-inset:wr.x,y:wr.y,w:inset,h:Math.min(200,wr.h),label:'Page inset',value:fmt(inset)+' px'},
  {...tr,label:'Title size',value:fmt(font)+' px'},
  {x:right?cr.x+cr.w-pad:cr.x,y:cr.y,w:pad,h:Math.min(130,cr.h),label:'Card inset',value:fmt(pad)+' px'},
  {...cr,label:'Card radius',value:fmt(parseFloat(style(card).borderTopLeftRadius))+' px'}
 ]
 s.out.innerHTML=s.metrics.map((m,i)=>'<button type="button" data-guide="'+i+'" aria-pressed="'+(guide===i&&draw)+'"><b aria-hidden="true">'+(i+1)+'</b><span>'+m.label+'</span><strong>'+m.value+'</strong></button>').join('')
 s.ok=true;fit(s)
 if(states.filter(v=>!v.node.hidden).every(v=>v.ok))q('#status').textContent=roles[role]+' · Live measurements. Select a device to enlarge it. The scaled frames are read only.'
}
function send(s){
 s.frame.contentWindow.postMessage({kind:role==='parent'?'family-config':'circle-config',role,page:'home',who:'Alex',person:'Alex',family:false,dir,actor:'',pro:false,status:'normal'},location.origin)
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin)return
 const s=states.find(v=>e.source===v.frame.contentWindow)
 if(!s)return
 const kind=e.data?.kind
 if(kind===(role==='parent'?'family-ready':'circle-ready')){s.ready=true;send(s)}
 if(kind===(role==='parent'?'family-nav':'circle-nav')&&s.ready){
  const doc=s.frame.contentDocument
  const run=()=>requestAnimationFrame(()=>{if(doc===s.frame.contentDocument)measure(s)})
  if(doc.fonts)doc.fonts.ready.then(run);else run()
 }
})
for(const [id,[label,icon,w,h]] of Object.entries(sizes)){
 const node=document.createElement('article')
 node.className='sheet device'
 node.innerHTML='<div class="deviceTop"><div class="deviceTitle">'+window.ico(icon,20)+'<h2>'+label+'</h2></div><span class="dim">'+w+' × '+h+'</span></div><div class="stage"><div class="framebox"><iframe inert aria-hidden="true" tabindex="-1" title="'+label+' example" width="'+w+'" height="'+h+'"></iframe><div class="guide" aria-hidden="true" hidden><span></span></div></div></div><div class="metrics" role="group" aria-label="'+label+' measurements"></div><p></p><a class="asbtn" target="_top">Open workspace</a>'
 holder.append(node)
 const el=sel=>node.querySelector(sel)
 const s={id,w,h,node,stage:el('.stage'),frame:el('iframe'),box:el('.framebox'),out:el('.metrics'),ratio:el('p'),link:el('a'),guide:el('.guide')}
 states.push(s);new ResizeObserver(()=>fit(s)).observe(s.stage)
}
function update(reload){
 for(const btn of document.querySelectorAll('[data-roles]'))attr(btn,btn.dataset.roles===role)
 for(const btn of document.querySelectorAll('[data-displays]'))attr(btn,btn.dataset.displays===display)
 attr(q('#toggle'),draw)
 q('#specific').textContent=specific[role]
 holder.classList.toggle('single',display!=='all')
 if(reload)q('#status').textContent='Opening the home screens…'
 for(const s of states){
  const oldHidden=s.node.hidden
  s.node.hidden=display!=='all'&&s.id!==display
  if(oldHidden&&!s.node.hidden&&s.ready)requestAnimationFrame(()=>measure(s))
  s.link.href='./?width='+s.w+(dir==='rtl'?'&dir=rtl':'')+'#'+role
  s.link.textContent='Open '+roles[role].toLowerCase()+' · '+s.w+' px'
  if(reload){
   s.ok=false;s.metrics=[];s.out.textContent='Reading layout…'
   const src=role==='parent'?'../family/preview.html':'app.html'
   if(s.frame.getAttribute('src')!==src){s.ready=false;s.frame.src=src}
   else if(s.ready)send(s)
  }
  for(const b of s.out.querySelectorAll('[data-guide]'))attr(b,draw&&+b.dataset.guide===guide)
  fit(s)
 }
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button')
 if(!b)return
 if(b.dataset.roles){role=b.dataset.roles;update(true)}
 else if(b.dataset.displays){display=b.dataset.displays;update(false)}
 else if(b.id==='toggle'){draw=!draw;update(false)}
 else if(b.dataset.guide!==undefined){guide=+b.dataset.guide;draw=true;update(false)}
})
q('#direction').onchange=ev=>{dir=ev.target.value;update(true)}
update(true)
})()
