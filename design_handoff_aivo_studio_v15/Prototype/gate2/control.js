'use strict'
const $=q=>document.querySelector(q), $$=q=>Array.from(document.querySelectorAll(q)),main=$('#canvas'),prefs=$('#prefs')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const cap=s=>s[0].toUpperCase()+s.slice(1).replaceAll('_',' '),json=o=>'<pre tabindex="0">'+esc(JSON.stringify(o,null,2))+'</pre>',chip=(t,c='')=>'<span class="tag '+c+'">'+esc(t)+'</span>',link=(url,name)=>'<a href="'+url+'" download class="action">'+name+'</a>'
const table=(headers,items,label)=>'<div class="tablewrap" role="region" aria-label="'+esc(label||headers.join(', '))+'" tabindex="0"><table><thead><tr>'+headers.map(x=>'<th scope="col">'+x+'</th>').join('')+'</tr></thead><tbody>'+items.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
const intro=(h,s,side='')=>'<div class="introline"><div><h1>'+h+'</h1><p class="leadcopy">'+s+'</p></div>'+side+'</div>'
const options=(o,v)=>Object.entries(o).map(([k,l])=>'<option value="'+esc(k)+'" '+(v===k?'selected':'')+'>'+esc(l)+'</option>').join('')
const select=(id,name,o,v)=>'<label>'+name+'<select id="'+id+'">'+options(o,v)+'</select></label>'
const choices=(arr,all)=>Object.fromEntries([['',all],...arr.map(x=>[x,cap(x)])])
const list=(a,cls='gridlist')=>'<div class="'+cls+'">'+a.map(r=>'<section><h3>'+r.name+'</h3><p class="copy">'+r.body+'</p></section>').join('')+'</div>'
const prefsDataEl=$('#prefs'),report=$('#report'),learner=$('#learner')
let prefsData,profile={},lessons,homework,plan,help,reportData={},view='web',page='home',age='middle',state='normal'
const pages={home:'Home',nova:'Nova',sage:'Sage',harmony:'Harmony',homework:'Homework',plan:'Plan',tutors:'Tutors',work:'My work'}
const states={normal:'Normal day',first:'First visit',finished:'All done',calm:'Calm',loading:'Loading',error:'Error',offline:'Offline',preparing:'Preparing',reserve:'Reserve lesson',unavailable:'Tutor unavailable',equivalent:'Access swap',adapt:'Adapt lesson',resume:'Resume · day 7'}
const cases={photo:'Sample photo',unreadable:'Unclear photo',unrelated:'Other material',assignment:'From my teacher',scratch:'Scratch pad',finish:'Reflection'}
const devices={web:'Web',wide:'Landscape',tall:'Portrait',phone:'Phone'}
const readOpts=()=>Object.fromEntries(prefsData.profile.map(([id,label,v])=>[id,v]).concat([['lang','en'],['key','Space'],['hold','550']]))
function setter(id,label,opts,about){return '<div class="setting"><label for="p-'+id+'"><b>'+label+'</b><small>'+about+'</small></label><select id="p-'+id+'" data-pref="'+id+'">'+options(opts,profile[id])+'</select></div>'}
function panel(){
 prefs.innerHTML='<div class="rowx"><h2 id="prefTitle">Adult settings</h2><button class="compact" id="done">Done</button></div><p class="copy">Change one support at a time. The task stays at the same grade. Changes last for this review session.</p>'+prefsData.profile.map(([id,l,v,o,desc])=>setter(id,l,o,({amount:'Limit active choices. Keep the whole scene visible.',method:'The task stays the same. Eye gaze uses device click events.',speed:'Change how fast the tutor speaks.',confirm:'Review your work before continuing.'})[id]||desc)).join('')+'<h3 class="group">Communication and switch access</h3>'+setter('lang','Talk board language',{es:'Español',en:'English'},'The lesson stays in English. Both boards have the same twelve messages.')+setter('key','Switch key',{Space:'Space',F8:'F8'},'A short press moves focus. A longer press activates. Device scanning can also use ordinary button activation.')+setter('hold','Hold to activate',{'350':'0.35 seconds','550':'0.55 seconds','900':'0.9 seconds'},'Only the switch gesture uses this threshold. No task has a time limit.')+'<p class="group"><button id="reset" class="compact">Restore example settings</button></p>'
 $('#done').onclick=()=>prefs.close();$('#reset').onclick=()=>{profile={...readOpts(),amount:'all',confirm:'off'};panel();push();$('#done').focus()}
 prefs.onchange=e=>{let id=e.target.dataset.pref;if(id){profile[id]=e.target.value;push()}}
}
function frameIcon(id){let [w,h]=({web:[24,15],wide:[22,15],tall:[15,20],phone:[11,20]})[id];return '<svg width="26" height="24" viewBox="0 0 26 24" aria-hidden="true" stroke="currentColor" stroke-width="1.7" fill="none"><rect x="'+(13-w/2)+'" y="'+(11-h/2)+'" width="'+w+'" height="'+h+'" rx="2.5"/>'+(id==='web'?'<path d="M13 19v3m-6 0h12"/>':'')+'</svg>'}
function send(payload){learner.contentWindow?.postMessage(payload,location.origin)}
function push(){send({kind:'profile',profile});if(prefs.open)$('#done').textContent='Done'}
function chooser(id,name,vals,current){return '<label><span class="rname">'+name+'</span><select id="'+id+'">'+options(vals,current)+'</select></label>'}
function stateOptions(){return {...states,...(page==='homework'?cases:{})}}
function configure(){send({kind:'scenario',page,state,age,profile})}
function fields(){
 $('#selectors').innerHTML=chooser('page','Show',pages,page)+chooser('age','Age register',{early:'Early · 5–7',middle:'Middle · 8–11',teen:'Teen · 12+'},age)+chooser('state','Preview state',stateOptions(),state)
 $('#page').onchange=e=>{page=e.target.value;state='normal';fields();configure();$('#page').focus()}
 $('#state').onchange=e=>{state=e.target.value;configure()}
 $('#age').onchange=e=>{age=e.target.value;send({kind:'age',age})}
}
function dataView(){
 const key=reportData.current||'nova',d=lessons[key]||lessons.nova
 const a=key==='homework'?homework:d
 report.innerHTML='<div class="rowx"><h2 id="reportTitle">Gate 2 review</h2><button id="dismiss" class="compact">Done</button></div><p class="reading">This is a private design prototype. The three lessons run from stored JSON. The browser records what happened. Live generation, grading, recognition and adult alerts are disconnected.</p>'+
 '<div class="row">'+link('Aivo-Gate-2.zip','Download review package')+'<a class="action" href="text.html">Text and voice lab</a><a class="action" href="../gate1/">Gate 1 decisions</a></div>'+
 '<h3>Open a lesson or the Homework desk</h3><div class="row">'+Object.entries({...lessons,homework:{identity:{name:'Homework'}}}).map(([id,l])=>'<button data-lesson="'+id+'" class="compact">'+l.identity.name+'</button>').join('')+'</div>'+
 (key==='homework'?'<h3>Homework desk</h3><p>Use Preview state to open the sample photo, a recovery case, a teacher assignment or the scratch pad. Local images need a typed or dictated transcript. Only the supplied sample has a prepared transcription. The helper can check process steps. It cannot grade an answer.</p>':'<h3>'+esc(d.identity.name)+' · '+esc(d.identity.room)+'</h3><p>'+esc(d.goal)+'</p><p class="quiet">Open a slot to inspect its interaction. A direct jump starts a separate preview and leaves the saved lesson intact.</p>'+table(['Slot','Beat','Activity','Prompt'],d.steps.map((s,i)=>['<button class="compact" data-jump="'+i+'">'+s.id+'</button>',plan.slots[i].beat,'<code>'+esc(s.template)+'</code>',esc(s.registers?.[age]?.prompt||s.prompt)])))+
 '<h3>Current run</h3><div class="row">'+chip(pages[key])+chip(states[state]||cases[state]||'Preview')+chip(cap(age))+chip(cap(reportData.world||'trains'))+'</div><p class="reading">'+esc(reportData.note||'Choose Start to open a lesson.')+'</p>'+
 '<details open><summary>Action and support history</summary>'+(reportData.log?.length?table(['Step','What happened','Support'],reportData.log.map(o=>[esc(o.id),esc(o.what),esc(o.support)])):'<p>No action has been recorded for this run.</p>')+'</details><details><summary>Inspect learner-facing JSON</summary>'+json(a)+'</details><details><summary>How to test the design</summary><div class="stack"><p>Choose a device, a register and a preview state. Home, Plan, Tutors and My work share one navigation. Inside a lesson, use the Aivo logo or take a break to return.</p><p>For a single switch, select One switch under Supports. Focus the learner frame. Use a short press to move and a longer press to activate. Hardware scanning can also activate any focused control. Eye gaze uses device-generated clicks.</p><p>Lessons use the same grade and actions at each register. Harmony records Tried. The review labels independent, prompted and modelled work only by the support used. These are observations without a server verdict.</p><p>Day 7 and service states are examples. A compatible reserve loads the same stored activity without a learner label. A state change creates a separate scenario. The normal session resumes when you return.</p><p>Speech synthesis and word boundaries depend on device voices. The Talk board uses placeholder frames for Mulberry. Use sample content only. This prototype stores work in the current browser.</p></div></details>'+
 '<div class="row">'+link('lessons.json','Three lessons')+link('homework.json','Homework data')+link('help.json','Support ladder')+link('text.json','Text rules')+'</div>'
 $('#dismiss').onclick=()=>report.close()
 $$('[data-lesson]').forEach(n=>n.onclick=()=>{report.close();page=n.dataset.lesson;state='normal';fields();configure()})
 $$('[data-jump]').forEach(n=>n.onclick=()=>{report.close();page=d.tutor;state='normal';fields();send({kind:'jump',page,index:+n.dataset.jump,age,profile})})
 report.showModal();report.scrollTop=0
}
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==learner.contentWindow)return
 if(e.data.kind==='ready')configure()
 if(e.data.kind==='report'){reportData=e.data;if(e.data.page&&pages[e.data.page]&&page!==e.data.page){page=e.data.page;if(!stateOptions()[state])state='normal';fields()}}
})
Promise.all(['../gate1/supports','lessons','homework','../gate1/plan','help'].map(n=>fetch(n+'.json').then(r=>r.json()))).then(r=>{
 [prefsData,lessons,homework,plan,help]=r;profile={...readOpts(),amount:'all',confirm:'off'}
 const params=new URLSearchParams(location.search)
 if(Object.hasOwn(pages,params.get('page')))page=params.get('page')
 if(['early','middle','teen'].includes(params.get('age')))age=params.get('age')
 if(Object.hasOwn(devices,params.get('device')))view=params.get('device')
 if(Object.hasOwn(stateOptions(),params.get('state')))state=params.get('state')
 $('#devices').innerHTML=Object.entries(devices).map(([k,l])=>'<button data-device="'+k+'" aria-label="'+l+'" aria-pressed="'+(k===view)+'">'+frameIcon(k)+'<span>'+l+'</span></button>').join('')
 $('.devicebox').className='devicebox '+view
 $$('[data-device]').forEach(n=>n.onclick=()=>{view=n.dataset.device;$('.devicebox').className='devicebox '+view;$$('[data-device]').forEach(c=>c.setAttribute('aria-pressed',c===n))})
 $('#edit').onclick=()=>{panel();prefs.showModal();prefs.scrollTop=0}
 $('#info').onclick=dataView;fields();learner.src='app.html'
}).catch(e=>{console.error(e);main.innerHTML='<p>The preview could not load. <button onclick="location.reload()">Try again</button></p>'})
