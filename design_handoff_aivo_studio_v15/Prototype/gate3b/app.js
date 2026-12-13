'use strict';
const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],frame=$('#frame'),pop=$('#overlay'),live=$('#live')
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const b=(cmd,html,cls='soft',v='',aria='',attrs='')=>'<button type="button" class="'+esc(cls)+'" data-cmd="'+esc(cmd)+'" data-v="'+esc(v)+'" '+(aria?'aria-label="'+esc(aria)+'" title="'+esc(aria)+'"':'')+' '+attrs+'>'+html+'</button>'
const words=s=>String(s).split(/(\s+)/).map(x=>x.trim()?'<span class="word">'+esc(x)+'</span>':x).join('')
const pressed=x=>'aria-pressed="'+!!x+'"',label=(it,t)=>icon(it)+'<span>'+esc(t)+'</span>'
const copy=x=>JSON.parse(JSON.stringify(x)),cap=s=>s.slice(0,1).toUpperCase()+s.slice(1)
const tracks=['Start','Watch','Together','My turn','Extra','Show'],phases=[0,0,1,2,3,4,5,5],sections={home:'Home',plan:'Plan',tutors:'Tutors',work:'My work'}
let activeSample='',firstName='Alex',openAt=null,adultDigits='',attempt=0
function requestAdult(){
 adultDigits='';attempt++;show('lock')
}
function pinPanel(){
 return '<p>Ask your adult to enter the practice code.</p><p id="entryStatus" role="status" aria-live="polite">Enter four digits.</p><div class="adultKeys">'+[1,2,3,4,5,6,7,8,9,'Erase',0,'Clear'].map(v=>b('adultKey',esc(v),'outline',v)).join('')+'</div>'
}
async function digit(v){
 if(dialogName!=='lock'||!activeSample||!pop.open)return
 const status=$('#entryStatus')
 if(v==='Clear')adultDigits=''
 else if(v==='Erase')adultDigits=adultDigits.slice(0,-1)
 else if(/^[0-9]$/.test(v))adultDigits=(adultDigits+v).slice(0,4)
 status.textContent=adultDigits?'● '.repeat(adultDigits.length).trim():'Enter four digits.'
 if(adultDigits.length!==4)return
 if(adultDigits!=='7264'){adultDigits='';status.textContent='That code did not open the view. Try again.';return}
 adultDigits='';const check=++attempt
 status.textContent='Opening the adult view.'
 try{
  const example=(await fetch('gate3b/adult-examples.json').then(x=>x.json()))[activeSample]
  if(check!==attempt||!pop.open||dialogName!=='lock')return
  const updates=Object.fromEntries(Object.keys(example.targets).map(k=>{const work=day.works.find(w=>w.tutor===k),run=day.runs[k],last=run?.results.filter(x=>x.support!=='Presentation').at(-1)
    return [k,work?'Saved work · '+work.title:run?.summary||last?.what||'No activity recorded in this visit.']}))
  dialogName='adultView'
  pop.innerHTML='<div class="pophead"><h2 id="heading">Adult view</h2>'+b('back','Close','primary')+'</div><div class="popbody adultBody">'+adultDetails(example,updates)+'<p>These are fictional placements. An activity alone does not establish mastery.</p>'+b('back','Return to Studio','outline')+'</div>'
  pop.scrollTop=0;focusCmd('back')
 }catch{if(check===attempt&&dialogName==='lock')status.textContent='The view could not open. Enter the practice code again.'}
}
document.addEventListener('keydown',e=>{
 if(dialogName==='lock'&&activeSample&&pop.open&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&(/^[0-9]$/.test(e.key)||e.key==='Backspace')){
  e.preventDefault();digit(e.key==='Backspace'?'Erase':e.key)
 }
})

let gradePlan=null,gradeKey="",gradeHome=null;const visits=new Map();
let data,cfg,cat,help,hw,profile={},day,current='home',age='middle',mode='normal',preview=false,loaded=false,staging='',sound=true,quiet=false,expanded=false,focusBefore,phrase=null,dialogName='',voice,cacheOK=true,returnPage='home',doneItem=null,hwView,stepLine='',tipText='',snapshot=null,notices='',pendingRead='',usedPreview=false
const keys=[],active=()=>keys.includes(current),inside=()=>active()||current==='homework'
const run=()=>day.runs[current],getStep=(id,index)=>{const s=data[id].steps[index];return {...s,...s.registers?.[age]}}
const step=()=>getStep(current,run().i),recommend=()=>planIds().find(k=>!day.done.includes(k))||planIds()[0]
const newRun=(i=0)=>({i,a:{},rung:0,results:[],started:Date.now(),updated:Date.now()})
const contextNote=()=>mode==='reserve'?'Stored reserve preview. The learner sees the same activity without a reserve label.':mode==='equivalent'?'The scene keeps its content and judgement. Pick then place is available instead of required dragging.':mode==='resume'?'Day seven preview with a saved position and a prior action.':mode==='adapt'?'The learner can replay the model, reduce repetition or turn on speech.':usedPreview?'Direct slot preview. Prior work is illustrative. No progress is written to the normal session.':inside()?'The frame records actions locally. No server grade is inferred.':'Choose a lesson or open the Homework desk.'
function announce(msg){live.textContent=msg}
function emit(){if(parent!==window)parent.postMessage({kind:'report',slot:active()?run().i:null,profile,overlay:!!previewLabel||!!dialogName,page:current==='complete'?'completion':current,current:inside()?current:(doneItem?.tutor||recommend()),world:day.world,note:contextNote()+(cacheOK?'':' Storage is unavailable. Keep the tab open.'),log:active()?run().results.map(({id,what,support})=>({id,what,support})):current==='homework'?(day.hw.log||[]):doneItem?.log||[]},location.origin)}
function save(){if(!day)return;if(!preview&&gradeKey)visits.set(gradeKey,day);emit()}
function blank(){return{world:'trains',done:[],runs:{},hw:{},works:[],first:false}}
function demoItem(k){const samples={harmony:'I can use my break card.',nova:'I placed a fraction marker on the line.',sage:'I marked details in the passage.'};return{id:'sample-'+k,tutor:k,title:data[k].product,world:'trains',summary:samples[k]||data[k].goal,type:'lesson',sample:true}}
function seed(kind){
 let y=blank();if(kind==='first'){y.first=true;return y}
 y.done=kind==='finished'?['nova','sage','harmony']:['harmony'];y.works=y.done.map(demoItem)
 if(kind!=='finished'){let saved=newRun(3);saved.sample=true;saved.a={ranges:[[0,1]]};saved.summary='You marked the opening words.';y.runs.sage=saved}
 return y
}
function normal(){try{const raw=JSON.parse(sessionStorage.getItem('aivo-g3-day'));if(raw?.runs&&raw?.works){for(const [id,r] of Object.entries(raw.runs))if(Date.now()-r.updated>604800000)delete raw.runs[id];return raw}}catch{}return seed('normal')}
function prepare(page,state,index){
 previewLabel=['board','adult','break','stuck','end','settings','world','completion','portfolio','downloads'].includes(page)?page:''; if(pop.open)pop.close();focusBefore=null;phrase=null;dialogName='';doneItem=null;returnPage='home';notices='';expanded=false;mode=state;usedPreview=index!=null;preview=usedPreview||state!=='normal';quiet=profile.calm==='on'||mode==='calm'
 day=preview?blank():(visits.get(gradeKey)||blank());day.plan=gradePlan;current=page;fromPage='home';if(!preview)visits.set(gradeKey,day);
 if(worldOverride&&Object.hasOwn(cat.packs,worldOverride))day.world=worldOverride
 if(openAt!=null&&active()&&!day.runs[page])day.runs[page]=newRun(openAt);openAt=null
 if(['board','adult','break','stuck','end','settings','world','completion','portfolio','downloads'].includes(page))current=page==='completion'?'complete':['portfolio','downloads'].includes(page)?'work':'home'
 if(page==='completion'){doneItem=day.works[0]||demoItem('nova');if(!day.works.length)day.works.push(doneItem)}
 const key=keys.includes(page)?page:recommend();if(state==='finished'&&page==='tutorpath'){day.done=keys.filter(k=>data[k].tutor===pathTutor);day.works=day.done.map(demoItem)}
 if(state==='resume'){
 const r=newRun(data[key].brief?0:4);r.updated=Date.now()-7*86400000
 r.a={nova:{cuts:[2]},sage:{placed:{0:1}},harmony:{pick:0}}[key]||{}
 r.summary={nova:'One cut is in place.',sage:'One sentence is in a group.',harmony:'One support is ready to move.'}[key]||'You can continue this step.'
 day.runs[key]=r;day.done=day.done.filter(k=>k!==key);day.works=day.works.filter(w=>w.tutor!==key)
 if(page==='homework')day.hw=HW.seed('scratch')
 }
 if(['reserve','equivalent','adapt'].includes(state)&&!inside())previewLabel=page; if(state==='equivalent'&&!inside())current=key
 if(state==='adapt'&&!inside())current=key
 if(state==='reserve'&&!inside())current=key
 if(active()){
 if(mode==='finished'){previewLabel=current;doneItem=demoItem(current);if(!day.works.some(w=>w.tutor===current))day.works.unshift(doneItem);current='complete'}
 else{
 if(day.works.some(w=>w.tutor===current&&w.sample)){
 day.done=day.done.filter(k=>k!==current);day.works=day.works.filter(w=>w.tutor!==current||!w.sample)
 }
 if(index!=null||day.runs[current]?.sample||!day.runs[current]||['adapt','equivalent','first','reserve'].includes(mode))day.runs[current]=newRun(index??(data[current].brief?0:mode==='adapt'?4:mode==='equivalent'?3:0))
 if(run().i===7&&!run().results.length){run().results.push({id:'s7',what:'Your earlier work is not in this preview.',support:'Preview only'})}
 if(mode==='equivalent')notices='Pick an item. Then choose its place.'
 if(mode==='resume')notices=run().summary
 }
 }else if(current==='homework'){
 if(['photo','unreadable','unrelated','assignment','scratch','finish'].includes(state))day.hw=HW.seed(state)
 if(state==='finished'){previewLabel=current;doneItem={title:'My homework',tutor:'homework',type:'homework',summary:'I marked two details. I used a reading example.',sample:true};day.works.unshift(doneItem);current='complete'}
 }
 staging=['loading','error','offline','preparing','unavailable','adapt'].includes(state)?state:''
 if(state==='adapt'&&current==='homework')day.hw=HW.seed('photo')
 if(index!=null)staging=''
 render('new')
 if(!staging&&['board','adult','break','stuck','end','settings','world'].includes(page))show(page==='end'?'break':page)
 if(!staging&&['portfolio','downloads'].includes(page)&&day.works.length)show('work',day.works[0].id)
}
function asset(id,w=day.world){let refs=cat.bindings[id],key=(refs?.[w]||refs)?.[age];return cat.byId[key]||null}
function backdrop(w,cls=''){const i=({ocean:1,space:2})[w]??Object.keys(cat.packs).indexOf(w),n=i-4;return '<span class="landart '+cls+'" aria-hidden="true" style="background-image:url('+(i<4?'world'+i+'.webp':'gate3/worlds.png')+');background-size:'+(i<4?'100% 100%':'200% 300%')+';background-position:'+(i<4?'center':(n%2)*100+'% '+Math.floor(n/2)*50+'%')+'"></span>'}
const svg=(size,parts)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 96 96" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">'+parts+'</svg>'
function pic(key,size=60,w=day.world){
 const custom=window.Tech?.pic?.(key,size)||window.Human?.pic?.(key,size);if(custom)return custom;
 const ss='width:'+size+'px;height:'+size+'px;max-width:100%;',teen=age==='teen'
 const image=n=>'<img class="g2obj" style="'+ss+'" src="prop'+n+'.webp" alt="">'
 if(key==='world.backdrop'||key==='world.completion'||(key==='world.mover'&&(w!=='trains'||teen)))return '<span class="mini-view" style="'+ss+'">'+backdrop(w)+'</span>'
 if(key==='world.mover')return image(0)
 if(key==='world.whole'&&w==='trains'&&!teen)return image(3)
 if(key.startsWith('kit.passage')&&!teen)return image(1)
 if(key==='kit.feelings.calm'&&!teen)return image(2)
 if(key.startsWith('world.character')){
 const ix=Number(key.at(-1)),a=['','#f8cfa5','#8a5438','#d79a6b'][ix],top=['','#6a5795','#396d6a','#566b96'][ix]
 return svg(size,'<path d="M15 86q1-30 33-30t33 30" fill="'+top+'"/><circle cx="48" cy="35" r="23" fill="'+a+'"/><path d="M24 34Q19 12 43 8Q76 5 72 38Q56 32 47 22Q39 32 24 34" fill="#493645"/><path d="M39 38v2m18-2v2M43 49h10"/>')
 }
 if(key==='kit.ten-frame.counter')return svg(size,'<circle cx="26" cy="48" r="16" fill="currentColor"/><circle cx="70" cy="48" r="16" fill="currentColor"/>')
 if(key==='kit.feelings.body')return svg(size,'<circle cx="48" cy="18" r="11"/><path d="M42 86V58h12v28h9V41l12 18 7-5-17-25H31L14 54l7 5 12-18v45Z" fill="#d8cee9"/>')
 if(key==='world.zone')return svg(size,'<rect x="8" y="20" width="80" height="58" rx="10" fill="#ece9f9"/><rect x="16" y="28" width="64" height="42" rx="8" fill="white"/>')
 if(key==='world.whole'||key.includes('fractions')||key==='world.countable'){
 const tone={trains:'#f4cb85',space:'#c8a27c',ocean:'#71a995',dinosaurs:'#eee0c2',animals:'#d9ad7c',sport:'#e3a76a',music:'#cec3fb',cooking:'#fed697',building:'#d19f72',nature:'#cadc94'}[w]
 return svg(size,'<rect x="5" y="30" width="86" height="36" rx="5" fill="'+(key.startsWith('kit.')?'#ece6fe':tone)+'"/>'+(key.startsWith('kit.')?'<path fill="#a08adf" d="M6 31h21v34H6z"/><path d="M48 31v34m21-34v34"/>':'<path d="M12 39h72M12 55h72" opacity=".4"/>'))
 }
 if(key.includes('number-line'))return svg(size,'<path d="M8 49h80M8 40v18m20-18v18m20-18v18m20-18v18m20-18v18"/><circle cx="28" cy="49" r="8" fill="#9072d2"/>')
 if(key.startsWith('kit.passage')||key.includes('steps'))return svg(size,'<rect x="18" y="9" width="60" height="78" rx="5" fill="white"/><path d="M28 26h40M28 39h40M28 52h40M28 65h25"/><path d="M28 39h40" stroke="#5bba97" stroke-width="10" opacity=".65"/>')
 return icon(key.includes('feeling')?'calm':key.includes('language')?'book':'gallery',size)
}
function cover(id,compact=false){
 const objects=data[id]?.steps?.[0]?.scene?.objects||[]
 const key=objects.find(a=>a==='world.whole'||a==='kit.feelings.calm'||a==='kit.passage.panel')||objects[0]||'kit.steps.card'
 return compact&&key==='world.whole'?'kit.fractions.bar':key
}
function hero(id){
 const key=cover(id)
 if(age==='teen')return '<div class="scenery teen-cover">'+pic(cover(id,true),180)+'</div>'
 if(key==='world.whole'&&day.world==='trains')return '<img class="scenery" src="picnic.webp" alt="A picnic sandwich to share.">'
 return '<div class="scenery">'+backdrop(day.world)+'<span class="g2subject">'+pic(key,195)+'</span></div>'
}
function getCtx(){
 const r=active()?run():null,prior=r?.results.find(x=>x.id===(step().scene.source||'s7'))
 return {page:current,name:firstName,tutor:active()?data[current].tutor:recommend(),...moreCtx(),world:day.world,age,amount:parseInt(profile.amount)||99,method:mode==='equivalent'&&!['scan','keyboard','gaze'].includes(profile.method)?'tap':profile.method,symbols:profile.symbols==='on',asset,pic,hero,cover,save,redraw:()=>render('local'),speak:(text,lang='en')=>{pendingRead=text;wordLang=lang},previous:prior?.a?prior.what:'',trace:prior?.a?{step:getStep(current,data[current].steps.findIndex(s=>s.id===prior.id)),a:prior.a}:null,
 data:hw,notify:announce,home:()=>go('home'),finish:finishHomework,
 lessons:data,done:day.done,paused:[...Object.entries(day.runs).filter(([k])=>!day.done.includes(k)).map(([k,r])=>({tutor:k,title:data[k].title,summary:r.summary||data[k].steps[r.i]?.prompt})),...(day.hw?.screen&&day.hw.screen!=='intake'?[{tutor:'homework',title:'Homework',summary:day.hw.notes?.slice(0,90)||'Continue your draft.'}]:[])],
 works:day.works,simplified:profile.home==='on',calm:quiet,first:day.first,expanded,caption:words,replay:b('replay',icon('sound'),'listen','','Read again')}
}
function cancel(){voice=null;window.speechSynthesis?.cancel();$$('.word').forEach(n=>n.classList.remove('spoken'))}
function speak(el,lang='en',force=false,rate){
 cancel();if(!el||(!force&&!sound))return
 const unavailable=()=>{const m=(pop.open?pop:frame).querySelector('.modnote');if(m)m.textContent=lang==='es'?'No hay voz. Puedes mostrar las palabras.':'Voice is unavailable. You can read the words.'}
 if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return unavailable()
 const spans=[...el.querySelectorAll('.word')],text=el.textContent.trim()
 if(!text)return
 let offset=0;const positions=spans.map(w=>{const i=text.indexOf(w.textContent,offset);offset=i+w.textContent.length;return i})
 const u=new SpeechSynthesisUtterance(text);voice=u;u.lang=lang==='es'?'es-US':lang==='en'?'en-US':lang;u.rate=Number(rate||profile.speed||1)
 const update=i=>spans.forEach((n,j)=>n.classList.toggle('spoken',i===j))
 u.onboundary=e=>{if(voice===u&&e.name!=='sentence')update(positions.findLastIndex(v=>v<=e.charIndex))}
 u.onend=()=>update(-1);u.onerror=e=>{update(-1);if(voice===u&&!['canceled','interrupted'].includes(e.error))unavailable()}
 window.speechSynthesis.speak(u)
}
function replay(force=false){speak($('#caption')||$('.g2greeting')||$('#statusText'),wordLang,force);wordLang='en'}
const replayButton=()=>b('replay',icon('sound'),'listen','','Read again')
const silentMsg='<div role="status" class="modnote"></div>'
const calmBtn=()=>b('calm',label('calm',quiet?'Calm on':'Calm'),'calmbtn','','',pressed(quiet))
const adultBtn=()=>b('adult',label('people','Get my adult'))
const boardBtn=()=>b('board',label('review','Talk board'),'outline')
const breakBtn=()=>b('break',label('pause','I need a break'))
const stuckBtn=()=>b('stuck',label('help','I’m stuck'),'outline')
function controls(all=false){return '<div class="navtools">'+calmBtn()+adultBtn()+boardBtn()+(all?breakBtn()+stuckBtn():'')+'</div>'}
function header(id){
 const insideLesson=inside(),who=data[id]?.identity||data.nova.identity,hwMode=current==='homework',subject=hwMode?'Homework desk':who.name+' · '+who.subject
 const identity=insideLesson?subject:'My Studio',promise=hwMode?(['intake','assignment','unreadable','unrelated','confirm'].includes(day.hw.screen)?'We can work on this together.':who.name+' · '+who.subject):roster[id].promise
 const nav=preLogin()?'':'<nav class="app-nav" aria-label="My Studio">'+Object.entries(sections).map(([k,n])=>b('page',label(({home:'home',plan:'path',tutors:'people',work:'gallery'})[k],n),'nav-dest',k,'',current===k?'aria-current="page"':'')).join('')+'</nav>'
 return '<header class="top"><div class="wrap nav">'+b(preLogin()?'signBack':'page','<img src="aivo.png" alt="Aivo Learning">','logo','home',preLogin()?'Back to sign in':'My Studio home')+
 '<div class="identity"><strong>'+esc(identity)+'</strong>'+(insideLesson?'<small>'+esc(promise)+'</small>':'')+'</div><div class="spacer"></div>'+(!insideLesson?nav+'<div class="spacer"></div>':'')+
 b('sound',icon(sound?'sound':'mute'),'round','','Read aloud',pressed(sound))+b('settings',icon('settings'),'round','','My settings')+b('lock',label('adult','Adult view'),'soft adult','','Adult view')+'</div>'+
 (insideLesson?'<div class="promise">'+esc(identity)+'<br>'+esc(promise)+'</div>':'<div class="smallnav">'+nav+'</div>')+'</header>'
}
function footer(main='',cmd='next'){
 return '<footer class="foot"><div class="wrap frow lessonbar">'+breakBtn()+stuckBtn()+'<div class="spacer"></div>'+(main?b(cmd,esc(main),'primary checkbtn'):'')+'</div></footer>'
}
function path(n,gentle){
 return '<ol class="path" aria-label="Lesson path">'+tracks.map((v,i)=>'<li class="'+(i<n?'past':i===n?'current':'')+'" '+(i===n?'aria-current="step"':'')+'><span>'+(i<n?icon('check',20):i+1)+'</span><b>'+(i<n&&gentle?'Tried':v)+'</b></li>').join('')+'</ol>'
}
function tutorPanel(id,line,state){
 const t=data[id].identity
 return '<section class="coach" aria-label="'+t.name+'">'+(age==='teen'?'':bot(id,state))+'<div class="speech"><div class="speaker"><b>'+t.name+'</b>'+replayButton()+'</div><p id="caption" dir="auto">'+words(line)+'</p>'+silentMsg+'</div></section>'
}
function lessonHTML(ctx,id){
 let title,line,phase,contents,action,extras='',state='idle'
 if(current==='homework'){
 const v=hwView;title=v.prompt;line=v.line;phase=v.phase;action=v.primary;contents=(['intake','confirm'].includes(day.hw.screen)&&!quiet?'<div class="deskWorld">'+backdrop(day.world)+'<span>'+esc(cat.packs[day.world])+'</span></div>':'')+v.html;state=day.hw.helpUsed?'encouraging':phase===1?'pointing':phase===5?'pleased':'idle'
 }else{
 const r=run(),s=step(),a=r.a
 title=s.prompt;line=s.tutorLines.join(' ');phase=phases[r.i]
 state=r.rung?'encouraging':r.i===7?'pleased':r.i===2?'pointing':r.i===6?'thinking':'idle'
 if(data[current].brief&&r.i===0&&data[current].intro)line=data[current].intro+' '+line;action=data[current].brief?(r.i===data[current].steps.length-1?'Finish':'Continue'):r.i===7?'Finish':r.i===0?'Begin':r.i===2?'Try it':'Continue'
 contents=Prim.html(s,a,ctx)
 if(!['welcome','teach'].includes(s.template))extras=b('reset',label('replay','Start over'),'soft edit-current','','Start this step over')
 if(['look-back','teach-it-back'].includes(s.template))extras+=b('pass','Pass for now','soft')
 }
 if(current==='project'||current==='enrich')extras+=b('tohome',label('bookmark','Save and pause'),'outline')
 if(pendingRead){line=pendingRead;pendingRead=''}
 stepLine=line
 return '<main class="lesson wrap">'+(data[current]?.brief?shortHead(data[current]):path(phase,data[current]?.identity.scoring==='gentle'))+(notices?'<p class="notice" role="status">'+esc(notices)+'</p>':'')+
 '<div class="studioGrid">'+tutorPanel(id,line,state)+'<section class="panel stage" id="play" aria-labelledby="topic"><h1 id="topic" tabindex="-1">'+esc(title)+'</h1>'+contents+(extras?'<div class="stageTools">'+extras+'</div>':'')+'</section></div></main>'+footer(action)
}
const statuses={
 loading:['Opening your work','You can open your saved work now.','Open saved work','load'],
 error:['This did not open','Your work is still here. Try opening it again.','Try again','load'],
 offline:['You are offline','You can use the copy on this device.','Open saved copy','load'],
 preparing:['Getting your lesson ready','You can trace the path while you wait.','Open a ready lesson','load'],
 unavailable:['This tutor is not ready yet','Choose another tutor. Your work will stay here.','My tutors','alternate'],
 adapt:['Would you like more help?','Your work will stay here. You can watch a different example.','Watch the example','reteach']
}
let trail=0
function statusHTML(id){
 const [heading,txt,primary,cmd]=stateCopy(staging);let extra=''
 if(staging==='preparing')extra='<div class="tracepath" aria-label="Trace a path">'+[0,1,2,3].map(i=>b('trace',i<=trail?icon('leaf'):icon('path'),'soft',i,'Path point '+(i+1),pressed(i<=trail))).join('')+'</div>'
 if(staging==='adapt')extra='<div class="stageTools">'+b('shorten','Less practice')+b('listenOn','Read it aloud')+b('load','Keep going')+'</div>'
 return '<main class="wrap quiet-card"><section class="panel">'+(age==='teen'?icon('book',55):bot(id,staging==='error'?'encouraging':'thinking'))+'<h1 tabindex="-1" id="focushead">'+esc(heading)+'</h1><p id="statusText">'+words(txt)+'</p>'+silentMsg+replayButton()+extra+'</section></main>'+footer(primary,cmd)
}
function art(w){
 if(w.type==='homework')return (w.record?.entries||[]).map(e=>'<section class="workentry"><h3>'+esc(e.title)+'</h3><p dir="auto">'+esc(e.problem)+'</p><b>What I did myself</b><p>'+esc(e.myself)+'</p><b>Where I had help</b><p>'+esc(e.help)+'</p>'+(e.notes?'<p dir="auto">'+esc(e.notes)+'</p>':'')+homeworkArt(e)+'</section>').join('')
 const source=w.source||'s7',action=w.record?.find(o=>o.id===source)?.a
 return (action?Prim.art(getStep(w.tutor,Math.max(0,data[w.tutor].steps.findIndex(s=>s.id===source))),action,getCtx()):pic(cover(w.tutor,true),110,w.world))+(w.note?'<p dir="auto">'+esc(w.note)+'</p>':'')
}
function homeworkArt(e){
 const sample=hw.problems[e.sample],figure=sample&&e.template===sample.step.template&&e.action?Prim.art(sample.step,e.action,getCtx()):''
 let graphics=''
 if(e.cells?.length)graphics+='<div class="hw-shape" aria-label="My grid" role="img">'+Array.from({length:9},(_,i)=>'<i class="'+(e.cells.includes(i)?'hw-mark':'')+'"></i>').join('')+'</div>'
 if(e.ink?.length)graphics+='<svg class="savedSketch" viewBox="0 0 600 360" aria-label="My drawing" role="img">'+e.ink.map(path=>'<polyline points="'+path.map(pt=>[Number(pt.x??pt[0]),Number(pt.y??pt[1])].join(',')).join(' ')+'" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>').join('')+'</svg>'
 return figure+graphics
}
function completion(id){
 const w=doneItem,msg=w.type==='homework'?'You kept your steps and notes.':w.summary
 return '<main class="wrap lesson">'+(data[w.tutor]?.brief?'':path(6,data[id]?.identity.scoring==='gentle'&&w.type!=='homework'))+'<div class="studioGrid">'+tutorPanel(id,msg,'pleased')+'<section class="panel stage"><h1 id="topic" tabindex="-1">'+esc(w.title)+'</h1><div class="workfigure">'+art(w)+'</div><p>'+(!cacheOK?'This browser could not save your work.':usedPreview?'This is a practice preview.':'You can see this in My work.')+'</p>'+b('page','Back home','outline','home')+'</section></div></main>'+footer('Open my work','shelf')
}
function focusCmd(cmd,v){const root=pop.open?pop:frame;let n=[...root.querySelectorAll('button')].find(n=>n.dataset.cmd===cmd&&(v===undefined||n.dataset.v===String(v)));if(n)n.focus({preventScroll:true});return n}
function render(reason='local'){
 if(!day)return
 const focused=document.activeElement?.dataset||{},oldScroll=frame.scrollTop,spoken=!!pendingRead
 cancel();let ctx=getCtx();if(current==='homework')hwView=HW.view(day.hw,ctx)
 const id=active()?data[current].tutor:current==='homework'?hwView.tutor:(doneItem?.record?.subject||data[doneItem?.tutor]?.tutor||(current==='tutorpath'?pathTutor:recommend())),t=roster[id]||roster.nova
 document.body.dataset.age=age;document.body.dataset.method=profile.method
 document.body.className=(quiet?'is-calm ':'')+(profile.font==='readable'?'readable ':'')+(profile.size!=='regular'?'magnified':'')
 document.documentElement.style.fontSize={regular:'100%',large:'116%',xl:'128%'}[profile.size]
 const desk=current==='homework'
 frame.style.setProperty('--accent',desk?'#08675f':t.ink);frame.style.setProperty('--brand',desk?hw.color:t.color);frame.style.setProperty('--tint',desk?'#effaf8':t.tint)
 frame.dataset.page=inside()?'lesson':current
 const body=staging?statusHTML(id):inside()?lessonHTML(ctx,id):current==='complete'?completion(id):outside(ctx)+silentMsg+footer()
 frame.innerHTML=header(id)+controls()+body;afterPaint(ctx)
 // Preserve each spoken unit for assistive technology while rendering counted marks as shapes.
 for(const node of frame.querySelectorAll('#topic, #play bdi,.notice,.workfigure bdi')){
  if(node.childElementCount===0&&node.textContent.includes('● Dot')){
   node.innerHTML=esc(node.textContent).replace(/● Dot[.]?/g,'<span class="count-dot" aria-hidden="true"></span><span class="sr">Dot. </span>')
  }
 }
 if(reason==='local'&&active()&&profile.amount!=='all'){
  const lane=frame.querySelector('.pr-scale .pr-numberline')
  if(lane){let tick=lane.querySelector('button');if(tick&&lane.parentElement.scrollWidth>lane.parentElement.clientWidth){lane.parentElement.scrollLeft=Math.max(0,tick.getBoundingClientRect().left-lane.getBoundingClientRect().left-50)}}
 }
 if(desk&&!staging)HW.mount(day.hw,ctx)
 if(reason==='new'){frame.scrollTop=0;const heading=$('#focushead')||$('#topic');heading?.focus({preventScroll:true})}
 else{frame.scrollTop=oldScroll;if(!pop.open&&focused.cmd){const f=focusCmd(focused.cmd,focused.v);if(!f||f.disabled){const first=$('#play button:not(:disabled)')||$('#topic');first?.focus({preventScroll:true})}}}
 if(!pop.open&&(reason==='new'||spoken||reason==='speak'))replay(spoken)
 emit()
}
function newId(){return window.crypto?.randomUUID?.()||String(Date.now())+'-'+day.works.length}
function finishHomework(title,summary,record){
 const item={id:newId(),type:'homework',tutor:'homework',title,summary,record,world:day.world,log:day.hw.log||[]}
 day.hw={};day.works.unshift(item);doneItem=item;current='complete';save();render('new')
}
function finishLesson(){
 const r=run(),l=data[current],item={id:newId(),type:'lesson',tutor:current,world:day.world,title:l.product,source:productId(l),summary:r.results.find(o=>o.id===productId(l))?.what||r.summary,note:r.a.note,record:copy(r.results),log:r.results.map(({id,what,support})=>({id,what,support}))}
 day.works.unshift(item);if(!day.done.includes(current))day.done.push(current);delete day.runs[current];current='complete';doneItem=item;notices='';save();render('new')
}
function proceed(pass=false){
 if(current==='homework')return homeworkAction('hw-next','')
 const r=run(),s=step(),what=pass?'You chose to skip this step.':Prim.describe(s,r.a)
 const support=pass||r.a.pass?'Passed':['welcome','teach'].includes(s.template)?'Presentation':data[current]?.identity.scoring==='gentle'?'Tried · '+supportFor(r.rung):data[current]?.identity.scoring==='unscored'?'Reflection':supportFor(r.rung)
 if(r.returnTo){const back=r.returnTo;day.runs[current]=back;back.rung=Math.max(3,back.rung);notices='You can continue your work.';save();return render('new')}
 r.results.push({id:s.id,what,support,a:copy(r.a)});r.summary=what;r.updated=Date.now()
 if(r.i>=data[current].steps.length-1)return finishLesson()
 r.i+=(r.short&&!data[current].brief&&r.i===4)?2:1;r.a={};r.rung=0;notices=['welcome','teach'].includes(s.template)?'':what
 save();render('new')
}
function supportFor(n){return n>=3?'Modelled':n?'Prompted':'Independent'}
function need(s,a){for(let ext of [window.Tech,window.Human])if(ext?.has(s.template))return ext.need?.(s,a)||'Try an action in the scene. You can ask for help.';return ({teach:'Use Show next step to see the example.', 'split-into-parts':'Make '+(s.scene.parts-1)+' '+(s.scene.parts===2?'cut.':'cuts. You can remove a cut by tapping it.'),'place-on-a-line':'Move the marker to a place on the line.','share-out':'Give every piece a place.','act-in-scene':'Move a support or pass for now.','put-in-order':'Give each card a place.','sort-into-groups':'Put each piece in a group.','highlight-in-passage':a.start!=null?'Mark the other end of the sentence.':'Mark the start and end of a sentence.','look-back':'Mark your work, write a note or pass.','teach-it-back':'Place a piece, add words or pass.'})[s.template]||'Choose a place to start.'}
function submit(){
 if(active()&&!Prim.ready(step(),run().a)){tipText=need(step(),run().a);return show('missing')}
 if(profile.confirm==='on'&&((active()&&!['welcome','teach'].includes(step().template))||(current==='homework'&&hwView.resumeConfirm)))return show('confirm')
 proceed()
}
function go(page){
 previewLabel='';if(pop.open)dismiss();staging='';notices='';if(page!=='complete'&&!['supports','calmroom','exit','checkin'].includes(page))doneItem=null;expanded=false
 if(!['supports','calmroom','exit','checkin'].includes(current))fromPage=current
 current=page;save();render('new')
}
function launch(id,fresh){
 if(usedPreview){day=visits.get(gradeKey)||blank();day.plan=gradePlan;mode='normal';preview=false;usedPreview=false}
 if(keys.includes(id)){if(fresh||!day.runs[id])day.runs[id]=newRun()
 delete day.runs[id].sample;if(fresh)day.done=day.done.filter(k=>k!==id)
 }else if(fresh)day.hw={}
 day.first=false;go(id)
}
function homeworkAction(cmd,val){
 const h=day.hw,prev=h.screen
 const result=HW.act(cmd,val,h,getCtx());if(result===false)return
 if(prev!==h.screen){h.hintIndex=0;notices=''}
 save();render(prev!==h.screen||['hw-next','hw-ask','hw-subject'].includes(cmd)?'new':'local')
}
function sayMessage(id){phrase=Number(id);show('board');const t=$('#say');t.tabIndex=-1;t.focus();if(profile.output==='on')speak(t,profile.lang,true)}
function show(name,v){
 if(!pop.open)focusBefore=[document.activeElement?.dataset.cmd,document.activeElement?.dataset.v]
 cancel();dialogName=name;let title='',body='',lang='en',startFocus='back'
 const back=(t='Back to my work')=>b('back',t,'primary'),pr=(key,msg='',cl='primary')=>b(key,esc(msg),cl)
 if(name==='board'){
 lang=profile.lang;const spanish=lang==='es';title=spanish?'Mi tablero':'Talk board';startFocus='phrase'
 body='<div lang="'+lang+'"><div id="say" role="status">'+(phrase==null?(spanish?'Elige un mensaje.':'Choose a message.'):words(cfg.board[lang][phrase]))+'</div>'+silentMsg+'<div class="boardrow">'+(phrase==null?'':b('adult',label('people',spanish?'Mostrar a un adulto':'Show my adult'),'outline'))+'</div><div class="board">'+cfg.board[lang].map((s,i)=>b('phrase','<span class="slot" aria-hidden="true" lang="en">'+esc(cfg.symbolFrame)+'</span><span>'+esc(s)+'</span>','soft',i,'',pressed(i===phrase))).join('')+'</div></div>'
 }else if(name==='adult'){
 title='Get my adult';body=adultMessage()||'<div id="say" lang="'+(phrase==null?'en':profile.lang)+'">'+esc(phrase==null?'I need help.':cfg.board[profile.lang][phrase])+'</div><p>No message was sent. Show this screen to an adult near you.</p>'+back()
 }else if(name==='lock'){title='Adult view';body=activeSample?pinPanel():'<p>Ask your adult to open their own view.</p>'+back()}
 else if(name==='settings'){title='My settings';body=pr('tools','My supports')+pr('room','Calm corner','soft')+pr('leave','Exit','outline')+'<p>'+cfg.profile.filter(r=>['method','amount','speed','size'].includes(r[0])).map(([k,t,,vals])=>esc(t)+' · '+esc(vals[profile[k]])).join('<br>')+'</p><p>Ask an adult to change your settings.</p>'+pr('sound',sound?'Stop reading aloud':'Read aloud','soft')+back()}
 else if(name==='break'){title='Take a break';save();body='<p>'+(!cacheOK||preview?'Your work is here while this page stays open.':'Your work is saved in this tab.')+'</p>'+back('I’m ready')+pr('room','Calm corner','soft')+pr('checkin','Check in','soft')+pr('leave','Exit','outline')+(inside()?pr('tohome','Save and go Home','outline'):pr('tohome',preLogin()?'Back to sign in':'Go home','outline'))}
 else if(name==='stuck'){
 title='A little help';let r=active()?run():current==='homework'?day.hw:day,prop=active()?'rung':'hintIndex'
 const hints=staging?[stateCopy(staging)[1]]:active()?(help[current][step().id]||[run().i===2?'Move through the example. You can watch it again.':'Explore the picture. Press Begin when you are ready.']):current==='homework'?hwView.hints:window.Life?.hints?.(current)||['Open Home to see your plan.','Choose a picture to open an activity.','Press Get my adult for help.']
 r[prop]=Math.min((r[prop]||0)+1,hints.length)
 if(current==='homework')day.hw.helpUsed=true;save()
 body='<div id="hintline">'+words(hints[r[prop]-1])+'</div>'+silentMsg+'<div class="stageTools">'+b('hintSpeak',label('sound','Read again'))+(r[prop]<hints.length?pr('stuck','Show me more','outline'):'')+'</div>'+back()
 }else if(name==='world'){title='Choose my world';body='<div class="packs">'+Object.entries(cat.packs).map(([k,title])=>b('pickworld',backdrop(k,'thumb')+'<span>'+esc(title)+(day.world===k?' · Now':'')+'</span>','soft',k,'',pressed(k===day.world))).join('')+'</div>'}
 else if(name==='confirm'){
 title='Keep this work?';body='<p>'+esc(active()?Prim.describe(step(),run().a):'You can look at your steps again.')+'</p>'+pr('commit','Keep it')+pr('back','Change it','soft')
 }else if(name==='missing'){title='One more step';body='<p id="hintline">'+words(tipText)+'</p>'+silentMsg+back('Back to the activity')}
 else if(name==='work'){
 selectedWork=v;const w=day.works.find(i=>i.id===v);if(!w)return
 title=w.title;body='<div class="workfigure">'+art(w)+'</div>'+(w.type!=='homework'||!w.record?'<p>'+esc(w.summary)+'</p>':'')+downloadWork(v)+(w.type==='lesson'?b('again','Try again','outline',w.tutor):'')+back('Close work')
 }
 pop.innerHTML='<div class="pophead"><h2 id="heading" lang="'+lang+'">'+esc(title)+'</h2>'+pr('back',lang==='es'?'Volver':'Back','soft')+'</div><div class="popbody">'+body+controls(true)+'</div>'
 if(!pop.open)pop.showModal();pop.scrollTop=0;focusCmd(startFocus)
 if($('#hintline'))speak($('#hintline'))
}
function dismiss(){const clear=dialogName==='adultView'||dialogName==='lock';attempt++;adultDigits='';if(clear)pop.innerHTML='';previewLabel='';cancel();phrase=null;pop.close();dialogName='';if(focusBefore?.[0])focusCmd(...focusBefore);focusBefore=null}
pop.oncancel=e=>{e.preventDefault();dismiss()}
function handle(cmd,v){
 if(cmd==='lock'&&activeSample)return requestAdult();if(cmd==='adultKey')return digit(v)
 if(preLogin()&&['tohome','alternate','shelf'].includes(cmd))return go('signin');if(moreActions(cmd,v))return;
 if(cmd.startsWith('hw-'))return homeworkAction(cmd,v)
 if(cmd.startsWith('pr-')){
 const r=run();Prim.act(cmd,v,step(),r.a,getCtx());r.updated=Date.now();notices=''
 if(!['welcome','teach'].includes(step().template))r.summary=Prim.describe(step(),r.a)
 save();return render()
 }
 switch(cmd){
 case 'next':return submit()
 case 'pass':return proceed(true)
 case 'commit':dismiss();return proceed()
 case 'back':return dismiss()
 case 'page':return go(v)
 case 'shelf':return go('work')
 case 'tohome':return go('home')
 case 'again':dismiss();return launch(v,true)
 case 'start':return launch(v,true)
 case 'resume':return launch(v,false)
 case 'expand':expanded=!expanded;return render()
 case 'pickworld':day.world=v;dismiss();save();return render()
 case 'phrase':return sayMessage(v)
 case 'hintSpeak':return speak($('#hintline'),'en',true)
 case 'sound':sound=!sound;cancel();render();if(pop.open)show('settings');else if(sound)replay();return
 case 'replay':return replay(true)
 case 'calm':quiet=!quiet;render();if(pop.open){pop.querySelectorAll('[data-cmd="calm"]').forEach(n=>{n.innerHTML=label('calm',quiet?'Calm on':'Calm');n.setAttribute('aria-pressed',quiet)})}return
 case 'reset':run().a={};run().summary='';notices='';save();return render()
 case 'trace':trail=Number(v);return render()
 case 'alternate':return go('tutors')
 case 'shorten':if(active())run().short=!data[current].brief;else day.hw.screen='work';notices=active()?(data[current].brief?'You can keep working on this step.':'We will leave out one practice activity.'):'You can start with your own problem.';staging='';return render('new')
 case 'reteach':if(active()&&data[current].brief){staging='';return show('stuck')}if(active()){const old=run();day.runs[current]={...newRun(2),returnTo:old}}else{day.hw.screen='model';day.hw.modelStep=0}staging='';return render('new')
 case 'listenOn':sound=true;staging='';return render('new')
 case 'load':staging='';render('new');if(previewLabel&&['board','adult','break','stuck','end','settings','world'].includes(previewLabel))show(previewLabel==='end'?'break':previewLabel);return
 default:show(cmd,v)
 }
}
let drag=null,ignoreClick=false
document.addEventListener('click',e=>{let n=e.target.closest('button[data-cmd]');if(!n||n.disabled)return;if(ignoreClick&&e.detail!==0){ignoreClick=false;return}handle(n.dataset.cmd,n.dataset.v)})
document.addEventListener('pointerdown',e=>{
 ignoreClick=false;const n=e.target.closest('[data-pick]');if(!n||n.disabled||!e.isPrimary)return
 drag={n,id:e.pointerId,x:e.clientX,y:e.clientY};n.setPointerCapture(e.pointerId)
})
function cleanDrag(){drag?.clone?.remove();drag=null;$$('.drop-target').forEach(n=>n.classList.remove('drop-target'))}
document.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return
 if(!drag.clone&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>9){
 const clone=drag.n.cloneNode(true);clone.classList.add('ghost');clone.setAttribute('aria-hidden','true');clone.inert=true;clone.style.width=drag.n.offsetWidth+'px';document.body.append(clone);drag.clone=clone}
 if(!drag.clone)return
 drag.clone.style.left=e.clientX+'px';drag.clone.style.top=e.clientY+'px'
 $$('.drop-target').forEach(n=>n.classList.remove('drop-target'));document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop]')?.classList.add('drop-target')
})
document.addEventListener('pointerup',e=>{
 if(!drag||drag.id!==e.pointerId)return
 const n=drag.n,drop=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop]'),dragged=!!drag.clone;cleanDrag()
 if(dragged){ignoreClick=true;if(drop){if(n.getAttribute('aria-pressed')!=='true')handle(n.dataset.cmd,n.dataset.v);handle(drop.dataset.cmd,drop.dataset.v)}}
})
document.addEventListener('pointercancel',cleanDrag)
const scanTargets=()=>[...(pop.open?pop:frame).querySelectorAll('a[href],button:not(:disabled),textarea:not(:disabled),input:not([type=hidden]):not(:disabled),select')].filter(n=>n.getClientRects().length>0&&n.getAttribute('aria-hidden')!=='true')
let down=null
document.addEventListener('keydown',e=>{
 const editable=e.target.matches('input,textarea,select,[contenteditable]'),scanning=profile.method==='scan'&&e.code===profile.key
 if(scanning&&!(editable&&profile.key==='Space'&&!e.target.dataset.scanned)){e.preventDefault();if(!e.repeat)down=performance.now();return}
 if(editable||!e.key.startsWith('Arrow'))return
 const ns=scanTargets(),i=ns.indexOf(document.activeElement);e.preventDefault();ns[(i+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)+ns.length)%ns.length]?.focus()
})
document.addEventListener('keyup',e=>{
 if(profile.method!=='scan'||e.code!==profile.key||down===null)return
 e.preventDefault();const ns=scanTargets(),i=ns.indexOf(document.activeElement),long=performance.now()-down>=Number(profile.hold);down=null
 if(long&&i>=0){const el=ns[i];if(el.matches('textarea,input,select')){delete el.dataset.scanned;el.click();announce('You can use the device keyboard.')}else el.click()}
 else{const n=ns[(i+1)%ns.length];if(n?.matches('textarea,input,select'))n.dataset.scanned='yes';if(n)n.focus()}
})
window.addEventListener('blur',()=>down=null)
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||e.source!==parent||!loaded)return;const d=e.data
 if(d.kind==='world'&&Object.hasOwn(cat.packs,d.world)){day.world=d.world;save();render();return}
 if(d.kind==='age'){age=d.age;render('speak');if(pop.open)show(dialogName,selectedWork||day.works[0]?.id);return}
 if(d.kind==='profile'){if(profile.calm!==d.profile.calm)quiet=d.profile.calm==='on';profile=d.profile;render();if(pop.open&&['settings','board'].includes(dialogName))show(dialogName);return}
 if(!['scenario','jump'].includes(d.kind)||!d.batch||!(d.page==='home'||Object.hasOwn(d.batch,d.page)))return;
 if(!Object.values(d.batch).every(l=>l.steps?.length===8&&roster[l.tutor]))return;
 activeSample=['concert','workshop'].includes(d.sample)?d.sample:'';firstName=d.firstName||'Alex';openAt=d.startAt??null
 data=d.batch;help=d.hints;
 keys.splice(0,keys.length,...Object.keys(d.batch));gradeKey=d.gradeKey;gradePlan=d.plan||[...new Set([d.page,'nova','sage','harmony'])].slice(0,3);
 if(d.restart){const v=visits.get(gradeKey);if(v){delete v.runs[d.page];v.done=v.done.filter(x=>x!==d.page)}}
 if(d.quietComparison)sound=false;journey=d.journey||'';worldOverride=d.world||'';age=d.age;profile=d.profile;prepare(d.page,d.state||'normal',d.kind==='jump'?d.index:null);if(d.openBoard)show('board')
})
Promise.all(['gate1/supports','gate1/assets','gate3/homework','gate3/roster'].map(n=>fetch(n+'.json').then(x=>x.json()))).then(a=>{
 [cfg,cat,hw]=a;Object.assign(roster,a[3]);cat.byId=Object.fromEntries(cat.assets.map(row=>[row.id,row]));loaded=true
 if(parent!==window)parent.postMessage({kind:'ready'},location.origin)
 else location.replace('view.html')
}).catch(e=>{console.error(e);frame.innerHTML='<p>This activity could not open.</p><button onclick="location.reload()">Try again</button>'})
