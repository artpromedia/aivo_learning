'use strict'
const opts=new URLSearchParams(location.search),sample=opts.get('visit')==='concert'?'concert':'workshop',desk=document.querySelector('#learner')
const form=['web','wide','tall','phone'].includes(opts.get('frame'))?opts.get('frame'):'web'
desk.parentElement.className='devicebox '+form
Promise.all([sample+'.json','../gate1/supports.json'].map(n=>fetch(n).then(r=>r.json()))).then(([data,cfg])=>{
 const mode=opts.get('open'),page=['sage','nova'].includes(mode)?mode:mode==='talk'?'nova':'home'
 const profile={...Object.fromEntries(cfg.profile.map(([k,l,v])=>[k,v])),amount:'all',confirm:'off',lang:'en',key:'Space',hold:'550',...data.supports}
 if(['tap','drag','scan','keyboard','gaze'].includes(opts.get('access')))profile.method=opts.get('access')
 if(opts.get('calm')==='on')profile.calm='on'
 if(opts.get('board')==='es')profile.lang='es'
 window.addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==desk.contentWindow||e.data.kind!=='ready')return
  desk.contentWindow.postMessage({kind:'scenario',page,profile,world:data.world,age:data.age,plan:data.plan,firstName:data.name,batch:data.batch,hints:data.hints,gradeKey:sample,sample,startAt:page==='home'?null:3,openBoard:mode==='talk'},location.origin)
 })
 desk.src='app.html'
}).catch(()=>document.querySelector('#canvas').innerHTML='<div class="fallback"><p>My Studio could not open.</p><button onclick="location.reload()">Try again</button></div>')
