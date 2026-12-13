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
let prefsData,profile={},lessons,homework,plan,help,reportData={},view='web',page='nova',age='middle',state='normal'
const groups={"Arrival": {"signin": "Sign in", "pin": "Practice PIN", "interests": "Interests", "meet": "Meet tutors", "preferences": "My choices", "discovery": "Discovery", "entry": "Entry check"}, "Home and choosing": {"home": "Home", "world": "My world", "plan": "Plan", "tutors": "Tutors", "tutorpath": "Tutor path"}, "Studio": {"nova": "Nova", "sage": "Sage", "spark": "Spark", "chrono": "Chrono", "pixel": "Pixel", "echo": "Echo", "harmony": "Harmony", "atlas": "Atlas", "cadence": "Cadence", "vigor": "Vigor", "lingua": "Lingua", "forge": "Forge", "compass": "Compass", "muse": "Muse"}, "More math": {"arraymath": "Equal rows", "mapsmath": "Grid routes", "datamath": "Picture graphs"}, "Learning": {"homework": "Homework", "review": "Review check", "classwork": "Classwork", "quiz": "Teacher quiz", "project": "My project", "enrich": "Enrichment", "voice": "Voice practice"}, "After learning": {"completion": "Completion", "work": "My work", "portfolio": "Portfolio", "downloads": "Downloads", "rewards": "Collection"}, "Support and leaving": {"calmroom": "Calm corner", "adult": "Get my adult", "board": "Talk board", "break": "Break", "stuck": "Help ladder", "checkin": "Check-in", "end": "End early", "settings": "Settings", "supports": "My supports", "exit": "Exit", "handback": "Hand back"}}
const pages=Object.assign({},...Object.values(groups))
const params3=new URLSearchParams(location.search)
let journey=params3.get('journey')||'',world=params3.get('world')||''
function menu(){return '<label><span class="rname">Show</span><select id="page">'+Object.entries(groups).map(([k,v])=>'<optgroup label="'+esc(k)+'">'+options(v,page)+'</optgroup>').join('')+'</select></label>'}
const states={normal:'Normal day',first:'First visit',finished:'All done',calm:'Calm',loading:'Loading',error:'Error',offline:'Offline',preparing:'Preparing',reserve:'Reserve lesson',unavailable:'Tutor unavailable',equivalent:'Access swap',adapt:'Adapt lesson',resume:'Resume · day 7'}
const cases={photo:'Sample photo',unreadable:'Unclear photo',unrelated:'Other material',assignment:'From my teacher',scratch:'Scratch pad',finish:'Reflection'}
const devices={web:'Web',wide:'Landscape',tall:'Portrait',phone:'Phone'}
const readOpts=()=>Object.fromEntries(prefsData.profile.map(([id,label,v])=>[id,v]).concat([['lang','en'],['key','Space'],['hold','550']]))
function setter(id,label,opts,about){return '<div class="setting"><label for="p-'+id+'"><b>'+label+'</b><small>'+about+'</small></label><select id="p-'+id+'" data-pref="'+id+'">'+options(opts,profile[id])+'</select></div>'}
function panel(){
 prefs.innerHTML='<div class="rowx"><h2 id="prefTitle">Review settings</h2><button class="compact" id="done">Done</button></div><p class="copy">Change one support at a time. The task stays at the same grade. Changes last for this review session.</p>'+prefsData.profile.map(([id,l,v,o,desc])=>setter(id,l,o,({amount:'Limit active choices. Keep the whole scene visible.',method:'The task stays the same. Eye gaze uses device click events.',speed:'Change how fast the tutor speaks.',confirm:'Review your work before continuing.'})[id]||desc)).join('')+'<h3 class="group">Communication and switch access</h3>'+setter('lang','Talk board language',{es:'Español',en:'English'},'The lesson stays in English. Both boards have the same twelve messages.')+setter('key','Switch key',{Space:'Space',F8:'F8'},'A short press moves focus. A longer press activates. Device scanning can also use ordinary button activation.')+setter('hold','Hold to activate',{'350':'0.35 seconds','550':'0.55 seconds','900':'0.9 seconds'},'Only the switch gesture uses this threshold. No task has a time limit.')+'<p class="group"><button id="reset" class="compact">Restore example settings</button></p>'
 $('#done').onclick=()=>prefs.close();$('#reset').onclick=()=>{profile={...readOpts(),amount:'all',confirm:'off'};panel();push();$('#done').focus()}
 prefs.onchange=e=>{let id=e.target.dataset.pref;if(id){profile[id]=e.target.value;push()}}
}
function frameIcon(id){let [w,h]=({web:[24,15],wide:[22,15],tall:[15,20],phone:[11,20]})[id];return '<svg width="26" height="24" viewBox="0 0 26 24" aria-hidden="true" stroke="currentColor" stroke-width="1.7" fill="none"><rect x="'+(13-w/2)+'" y="'+(11-h/2)+'" width="'+w+'" height="'+h+'" rx="2.5"/>'+(id==='web'?'<path d="M13 19v3m-6 0h12"/>':'')+'</svg>'}
function send(payload){learner.contentWindow?.postMessage(payload,location.origin)}
function push(){send({kind:'profile',profile});updateUrl();if(prefs.open)$('#done').textContent='Done'}
function chooser(id,name,vals,current){return '<label><span class="rname">'+name+'</span><select aria-label="'+name+'" id="'+id+'">'+options(vals,current)+'</select></label>'}
const tutors=groups.Studio
const grades=Object.fromEntries(Array.from({length:13},(_,i)=>[i,i?'Grade '+i:'Kindergarten']))
const ages=Object.fromEntries(Array.from({length:14},(_,i)=>[i+5,(i+5)+' · '+(i<3?'Early':i<7?'Middle':'Teen')]))
let years=9,grade=3,packs={},course='calculus',alternate,firstSlot=null,ready=false
const register=()=>years<8?'early':years<12?'middle':'teen'
const examples={"nova": 3, "sage": 3, "harmony": 3, "spark": 5, "pixel": 3, "atlas": 3, "forge": 3, "cadence": 3, "chrono": 3, "echo": 3, "vigor": 3, "lingua": 3, "compass": 3, "muse": 3}
const key=()=>Object.values(examples).join('.')+'-'+(examples.nova===12?course:'main')
const selected=id=>examples.nova===12&&course==='statistics'&&id==='nova'?alternate.lesson:lessons[id+'-'+examples[id]]
const hinted=id=>examples.nova===12&&course==='statistics'&&id==='nova'?alternate.help:help[id+'-'+examples[id]]
function updateUrl(){
 const q=new URLSearchParams({tutor:page,grade,age:years,device:view,world,course})
 for(const [k,v] of Object.entries(profile))if(v!==(k==='amount'?'all':k==='confirm'?'off':readOpts()[k]))q.set(k,v)
 if(firstSlot!=null)q.set('slot',firstSlot)
 history.replaceState(null,'','?'+q)
 document.title=selected(page).title+' · '+tutors[page]+' · '+grades[grade]+' | Studio review'
}
function configure(index=null,restart=false){
 firstSlot=index;updateUrl()
 examples[page]=grade
 const from=f=>Object.fromEntries(Object.keys(tutors).map(id=>[id,f(id)]))
 const safe=id=>{const {grade,skill,...other}=selected(id);return other}
 send({kind:index==null?'scenario':'jump',batch:from(safe),hints:from(hinted),gradeKey:key(),page,age,profile,world,state:'normal',index,restart})
}
function fields(){
 $('#selectors').innerHTML=chooser('page','Tutor',tutors,page)+chooser('age','Age',ages,''+years)+chooser('grade','Sample content',grades,''+grade)+(grade===12&&page==='nova'?chooser('course','Course',{calculus:'Calculus',statistics:'Statistics'},course):'')
 $('#page').onchange=e=>{page=e.target.value;grade=examples[page];fields();configure();$('#page').focus()}
 $('#grade').onchange=e=>{grade=+e.target.value;examples[page]=grade;fields();configure();$('#grade').focus()}
 $('#age').onchange=e=>{years=+e.target.value;age=register();send({kind:'age',age});updateUrl()}
 if($('#course'))$('#course').onchange=e=>{course=e.target.value;configure()}
}
function dataView(){
 let d=selected(page)
 report.innerHTML='<div class="rowx"><h2 id="reportTitle">'+esc(d.identity.name)+' · '+esc(d.title)+'</h2><button id="dismiss" class="compact">Done</button></div><p class="reading">'+esc(d.goal)+'</p><div>'+chip(grades[grade])+chip('Age '+years)+chip(cap(age)+' register')+chip(prefsData.profile.find(k=>k[0]==='method')[3][profile.method])+chip('Choices · '+profile.amount)+'</div><div class="row">'+chooser('place','World',packs,world)+'<button id="restart" class="compact">Start again</button><a class="action" href="./#matrix">All tutor examples</a><a class="action" href="coverage.html">Evidence</a></div>'+
 '<h3>Eight steps in six beats</h3><p class="quiet">Open a step to try it in isolation. Your full run stays in this tab. Age and access changes keep the current task. The content control previews a different backend assignment for this subject only. Age and the other subjects stay fixed.</p>'+
 table(['Step','Beat','Activity','Learner prompt'],d.steps.map((s,i)=>['<button data-jump="'+i+'" class="compact">'+esc(plan.slots[i].name)+'</button>',esc(plan.slots[i].beat),esc(cap(s.template.replaceAll('-',' '))),esc(s.registers?.[age]?.prompt||s.prompt)]))+
 '<details open><summary>Actions and support used</summary>'+(reportData.log?.length?table(['Step','What happened','Support'],reportData.log.map(o=>[esc(o.id),esc(o.what),esc(o.support)])):'<p>No steps recorded in this run.</p>')+'</details>'+
 '<details><summary>Lesson data</summary>'+json(d)+'</details><details><summary>Four levels of help</summary>'+json(hinted(page))+'</details>'+
 '<details><summary>What this example demonstrates</summary><p>The backend uses subject placement and mastery to select the objective. This adult lab simulates those decisions. These examples illustrate instructional placement. They do not establish a curriculum sequence. Age changes the register and presentation. A learner can use a switch, symbols or a gaze device at any grade.</p><p>To use a switch, focus the frame. Press briefly to move or hold to activate. Gaze devices send clicks. The Talk board uses reserved Mulberry symbol spaces. Sound and word highlighting depend on the browser voice. This prototype has no live grading or messaging.</p></details><div class="row">'+link('Aivo-K12-review.zip','Download review pack')+'</div>'
 $('#dismiss').onclick=()=>report.close()
 if(firstSlot!=null){const returnRun=document.createElement('button');returnRun.className='compact';returnRun.textContent='Return to full lesson';returnRun.onclick=()=>{report.close();configure()};$('#restart').after(returnRun)}
 $('#restart').onclick=()=>{report.close();configure(null,true)}
 $('#place').onchange=e=>{world=e.target.value;send({kind:'world',world});updateUrl()}
 $$('[data-jump]').forEach(n=>n.onclick=()=>{report.close();configure(+n.dataset.jump)})
 report.showModal();report.scrollTop=0
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==learner.contentWindow)return
 let d=e.data
 if(d.kind==='ready'){ready=true;configure(firstSlot)}
 if(d.kind==='report'){
 reportData=d
 if(d.profile)profile=d.profile
 if(d.world)world=d.world
 if(tutors[d.page]&&page!==d.page&&!d.overlay){page=d.page;grade=examples[page];fields();firstSlot=null}
 updateUrl()
 }
})
Promise.all(['../gate1/supports','lessons','../gate1/plan','help','packs','alternate'].map(n=>fetch(n+'.json').then(r=>r.json()))).then(r=>{
 [prefsData,lessons,plan,help,packs,alternate]=r;profile={...readOpts(),amount:'all',confirm:'off'}
 const query=k=>params3.get(k),valid=(k,o,f)=>Object.hasOwn(o,query(k))?query(k):f
 page=valid('tutor',tutors,page);grade=+valid('grade',grades,grade);years=+valid('age',ages,years);age=register();view=valid('device',devices,view);world=valid('world',packs,'trains');course=valid('course',{statistics:1,calculus:1},course)
 examples[page]=grade
 if(params3.has('slot')&&Number.isInteger(+query('slot'))&&selected(page).steps[+query('slot')])firstSlot=+query('slot')
 for(const [k,l,v,o] of prefsData.profile)profile[k]=valid(k,o,profile[k])
 if(query('lang')==='es')profile.lang='es'
 profile.key=valid('key',{Space:1,F8:1},profile.key);profile.hold=valid('hold',{350:1,550:1,900:1},profile.hold)
 $('#devices').innerHTML=Object.entries(devices).map(([k,l])=>'<button data-device="'+k+'" aria-label="'+l+'" aria-pressed="'+(k===view)+'">'+frameIcon(k)+'<span>'+l+'</span></button>').join('')
 $('.devicebox').className='devicebox '+view
 $$('[data-device]').forEach(n=>n.onclick=()=>{view=n.dataset.device;$('.devicebox').className='devicebox '+view;$$('[data-device]').forEach(c=>c.setAttribute('aria-pressed',c===n));updateUrl()})
 $('#edit').onclick=()=>{panel();prefs.showModal();prefs.scrollTop=0}
 $('#info').onclick=dataView;fields();learner.src='app.html'
}).catch(e=>{console.error(e);main.innerHTML='<p>The preview could not load. <button onclick="location.reload()">Try again</button></p>'})
