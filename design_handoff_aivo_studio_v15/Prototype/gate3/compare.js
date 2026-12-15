'use strict'
const el=id=>document.getElementById(id), value=id=>el(id).value,fields=['lesson','slot','world','age']
const frames=[el('first'),el('second')],ready=[false,false]
let lessons,hw,plan,profiles,assets
function opt(id,entries){
 const s=el(id);s.replaceChildren();for(const [k,v] of Object.entries(entries))s.add(new Option(v,k))
}
function slots(){
 const page=value('lesson')
 opt('slot',page==='homework'?{photo:'Sample photo',assignment:'Teacher work',scratch:'Scratch pad',finish:'Reflection'}:Object.fromEntries(plan.slots.map((x,i)=>[i,x.name])))
}
function draw(){
 const page=value('lesson'),desk=page==='homework',slot=value('slot'),obj=desk?hw:lessons[page],world=value('world'),age=value('age')
 el('twoTitle').textContent=assets.packs[world]+' · '+(age==='teen'?'Teen':'Early')
 const cfg=[{world:'trains',age:'middle'},{world,age}]
 cfg.forEach((v,i)=>{
 const state=desk?slot:'first',index=desk?null:Number(slot)
 el(i?'two':'one').href='./?page='+page+'&world='+v.world+'&age='+v.age+'&state='+state+(!desk?'&slot='+slot:'')
 if(ready[i])frames[i].contentWindow.postMessage({...v,kind:!desk&&index>0?'jump':'scenario',page,index,state,profile:profiles,quietComparison:i===1},location.origin)
 })
 el('payload').textContent=JSON.stringify({inputs:cfg,scene:slot,activity:obj},null,2)
}
window.addEventListener('message',e=>{const i=frames.findIndex(f=>f.contentWindow===e.source);if(i<0||e.origin!==location.origin||e.data.kind!=='ready')return;ready[i]=true;if(ready.every(Boolean))draw()})
Promise.all(['lessons','homework','../gate1/plan','../gate1/supports','../gate1/assets'].map(s=>fetch(s+'.json').then(r=>r.json()))).then(([l,h,p,c,a])=>{
 lessons=l;hw=h;plan=p;assets=a;profiles={...Object.fromEntries(c.profile.map(([k,t,v])=>[k,v])),amount:'all',confirm:'off',lang:'en',key:'Space',hold:'550'}
 opt('lesson',Object.fromEntries(['nova','sage','harmony','spark','homework',...Object.keys(l).filter(x=>!l[x].brief)].map(k=>[k,k==='homework'?'Homework desk':l[k].identity.name+' · '+l[k].title])))
 opt('world',Object.fromEntries(Object.entries(a.packs).filter(([k])=>k!=='trains')));el('world').value='ocean';slots()
 for(const k of fields)el(k).onchange=()=>{if(k==='lesson')slots();draw()}
 frames.forEach(f=>f.src='app.html')
})
