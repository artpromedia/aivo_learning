let storeError=false;
'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s)), esc=actEsc;
const ids=Object.keys(roster), worlds=Object.keys(STUDIO_WORLDS);
const reviewStates={first:'First visit',normal:'Normal day',finished:'All done',calm:'Calm mode'};
const ages={early:'Early · 5–7',middle:'Middle · 8–11',teen:'Teen · 12+'};
const devices={web:'Web',wide:'Tablet landscape',tall:'Tablet portrait',phone:'Phone'};
const methods={tap:'Tap, then tap',drag:'Drag',keys:'Keyboard',scan:'One switch'};
const methodNotes={tap:'Choose an item, then choose where it goes.',drag:'Move an item onto a space. You can also tap.',keys:'Use Tab to move. Press Enter or Space to choose.',scan:'Tap Space to move. Hold it for a moment and release to choose. You can also use the switch pad.'};
const stages=['Start','Watch','Together','Your turn','Practice','Show'];
const root=$('#canvas'),pop=$('#pop');
let s={id:'nova',age:'middle',world:'Trains',page:'home',day:'normal',name:'Alex',device:'web',review:false,inspect:false,sound:true,calm:false,method:'tap',big:false,feedback:'',passed:false,view:'studio',runs:{},done:[],works:[],log:[],confirm:true},speech=null,voice=null,restore=null,mode='',inputStatus='',wasSound=true;
const spec=(id=s.id)=>typeof activeSpec==='function'?activeSpec(id):lessonFor(id,s.world,s.age);
const run=()=>s.page==='lesson'&&s.route!=='lesson'?s.sessions[s.route]:s.runs[s.id];
const beat=()=>spec().beats[run().i];
const title=(id=s.id)=>spec(id).title;
const current=()=>roster[who()];
const early=()=>s.age==='early';
const gentle=()=>spec().scoring==='gentle'||!!spec().policy?.acceptAttempt;
const allDone=()=>ids.every(id=>s.done.includes(id));
const makeRun=()=>({world:s.world,i:0,a:{},hint:0,passed:false,feedback:'',results:[],started:false});
function saveState(){try{sessionStorage.setItem((document.documentElement.hasAttribute('data-app-shell')?'aivo-full-review-3':'aivo-review-3'),JSON.stringify(s));storeError=false}catch{storeError=true}}
function seed(day){
 s.day=day;s.id='nova';s.page='home';s.view='studio';s.calm=day==='calm';s.done=[];s.works=[];s.runs={};s.log=[];
 if(s.calm){wasSound=s.sound;s.sound=false}
 if(day==='first')return;
 const finished=day==='finished';
 s.done=finished?['harmony','nova','sage']:['harmony'];
 s.works=(finished?['sage','nova','harmony']:['harmony','nova','sage']).map(id=>{
 const l=spec(id),b=l.beats[5];return {id,world:s.world,age:s.age,a:modelAnswer(b),label:l.preview.product,sample:true}});
 if(!finished){
  const r=makeRun(),l=spec('sage');r.started=true;r.i=2;r.a={marks:[1]};r.results=l.beats.slice(0,2).map((b,j)=>({i:j,id:'sage',primitive:b.primitive,...evaluateBeat(b,modelAnswer(b),0),sample:true}));s.runs.sage=r
 }
}
seed('normal');
try{const v=JSON.parse(sessionStorage.getItem((document.documentElement.hasAttribute('data-app-shell')?'aivo-full-review-3':'aivo-review-3')));if(v&&ids.includes(v.id))s=v}catch{}
function btn(action,body,cl='',val='',aria='',other=''){
 return '<button type="button" data-cmd="'+action+'" data-v="'+esc(val)+'" class="'+cl+'"'+(aria?' aria-label="'+esc(aria)+'" title="'+esc(aria)+'"':'')+' '+other+'>'+body+'</button>'
}
const labeled=(ico,name)=>icon(ico)+'<span>'+name+'</span>';
const pressed=x=>'aria-pressed="'+!!x+'"';
function head(){
 const t=current(),home=s.page==='home';
 return '<header class="top"><div class="wrap nav">'+btn('home','<img src="aivo.png" alt="Aivo Learning">','logo','','My Studio home')+
 '<div class="identity"><strong>'+(home?'My Studio':t.name+' · '+t.subject)+'</strong>'+(!home?'<small>'+t.promise+'</small>':'')+'</div><div class="spacer"></div>'+
 btn('sound',icon(s.sound?'sound':'mute',25),'round','','Sound '+(s.sound?'on':'off'),pressed(s.sound))+
 btn('settings',icon('settings',25),'round','','Settings')+btn('adult',labeled('adult','Adult view'),'soft adult','','Adult view')+'</div>'+(!home?'<div class="promise">'+t.name+' · '+t.subject+'<br>'+t.promise+'</div>':'')+'</header>'
}
function caption(text){return '<span data-say="'+esc(text)+'">'+text.split(/(\s+)/).map(x=>x.trim()?'<span class="word">'+esc(x)+'</span>':x).join('')+'</span>'}
function greeting(){
 
 if(allDone())return 'You’re done for today. You can rest now.';
 if(s.day==='first'&&!s.done.length&&!run()?.started)return early()?'Tap Start.':s.age==='teen'?'Choose Start when you are ready.':'I’m '+current().name+'. Choose Start when you’re ready.';
 if(s.calm)return 'Take your time. I’m here with you.';
 if(early())return 'Let’s start with '+current().name+'.';
 if(s.age==='teen')return current().name+' here. Choose what you want to work on.';
 return spec().preview.greeting
}
function welcome(){
 const sal=(s.day==='first'&&!s.done.length&&!run()?.started?'Welcome, ':'Hi, ')+s.name+'!';
 return '<section class="welcome">'+bot(s.id,allDone()?'pleased':'idle')+'<div class="hello"><h1 tabindex="-1" id="focushead">'+sal+'</h1><div class="intro">'+caption(greeting())+'</div></div>'+
 btn('listen',icon('sound',23),'listen','','Hear greeting again')+'<div class="spacer"></div>'+
 btn('world',worldPic(s.world)+'<span>'+({Trains:'Train world',Ocean:'Ocean world',Space:'Space world',Dinosaurs:'Dinosaur world'}[s.world])+'</span>'+icon('down',19),'world','','Change my world. '+s.world)+'</section>'
}
function hero(){
 const t=current(),l=spec(),r=run();
 if(allDone())return '<section class="hero rest">'+prop(2)+'<div><span class="brow">'+icon('check')+' All done</span><h2>Time to rest</h2><p>Your work is on the shelf.</p></div></section>';
 return '<section class="hero">'+scene(l)+'<div class="hcopy"><div class="brow"><span class="next">Next up</span><span class="detail">'+t.subject+' with '+t.name+'</span></div><h2>'+title()+'</h2><div class="time">'+icon('clock',20)+' About '+l.minutes+' min</div>'+
 (r?.started?'<div class="herosaved"><b>Pick up where you left off</b><span>Step '+(r.i+1)+' of 6 · '+esc(answerLabel(l.beats[r.i],r.a)||r.results.at(-1)?.what||l.beats[r.i].config.prompt)+'</span></div>':'')+
 btn('start',labeled('play',r?.started?'Continue':'Start'),'primary go',s.id)+'</div></section>'
}
function plan(){
 let order=s.day==='first'?ids:['harmony','nova','sage'];
 return '<section class="panel plan"><h2>'+icon('path',26)+' Today’s plan</h2><ol>'+order.map(id=>{
 let t=roster[id],status=s.done.includes(id)?'Done':id===s.id?'Now':'Later';
 return '<li class="'+status+'">'+btn('choose','<span class="step-dot">'+(status==='Done'?icon('check',18):'')+'</span>'+prop(spec(id).preview.art)+'<span class="pname"><b>'+title(id)+'</b><small>'+t.name+' · '+t.subject+'</small></span><span class="status">'+status+'</span>','row',id,'',status==='Now'?'aria-current="step"':'')+'</li>'
 }).join('')+'</ol></section>'
}
function resumeRow(){
 const id=Object.keys(s.runs).find(k=>s.runs[k].started&&!s.done.includes(k)&&k!==s.id)||Object.keys(s.runs).find(k=>s.runs[k].started&&!s.done.includes(k));
 if(!id||allDone()||id===s.id)return '';
 const r=s.runs[id],b=spec(id).beats[r.i],txt=answerLabel(b,r.a)||r.results.at(-1)?.what||b.config.prompt;
 return '<section class="panel resume">'+bot(id)+'<div class="paused"><h2>Pick up where you left off</h2><b>'+title(id)+' · '+(r.i+1)+' of 6</b><div class="savedline">'+esc(txt)+'</div></div>'+btn('start','Keep going','outline',id)+'</section>'
}
function workPic(item){
 let l=lessonFor(item.id,item.world,item.age),b=l.beats[5];
 return '<div class="madepic art-'+item.id+'">'+workHTML(b,item.a)+'</div>'
}
function shelves(){
 return '<div class="lower"><section class="panel tutors"><h2>'+icon('people',25)+' My tutors</h2><div class="friends">'+ids.map(id=>btn('tutor',bot(id)+'<b>'+roster[id].name+'</b><small>'+roster[id].subject+'</small>','friend',id)).join('')+'</div></section>'+
 '<section class="panel things"><h2>'+icon('gallery',25)+' Things I made</h2>'+(s.works.length?'<div class="works">'+s.works.slice(0,3).map((item,i)=>btn('work',workPic(item)+'<b>'+item.label+'</b>','piece',i)).join('')+'</div>':'<p class="empty">Your finished work will go here.</p>')+'</section></div>'
}
function home(){
 return '<main class="wrap landing">'+welcome()+'<div class="maincols"><div class="lead">'+hero()+resumeRow()+'</div>'+plan()+'</div>'+shelves()+'</main>'
}
function path(){
 const r=run(),n=s.page==='complete'?6:r.i;
 return '<ol class="path" aria-label="Lesson steps">'+stages.map((name,i)=>{
 const done=i<n||(i===n&&r.passed),cur=i===n&&!done;
 let label=done?(gentle()?'Tried':r.results[i]?.review?'Saved':'Done'):name;
 return '<li class="'+(done?'past':cur?'current':'')+'" '+(cur?'aria-current="step"':'')+'><span>'+(done?icon('check',19):i+1)+'</span><b>'+label+'</b></li>'}).join('')+'</ol>'
}
function tutorLine(){
 const r=run(),b=beat();
 return r.feedback||(r.hint?b.hints[r.hint-1]:b.line)
}
function tutorPanel(){
 const r=run(),line=tutorLine(),state=r.passed?'pleased':r.hint===1?'thinking':r.hint>=2?'pointing':r.feedback?'encouraging':'idle';
 return '<section class="coach" aria-label="'+current().name+', your tutor">'+bot(who(),state)+'<div class="speech"><div class="speaker"><b>'+current().name+'</b>'+btn('listen',icon('sound',23),'listen','','Hear this step again')+'</div><div aria-live="polite">'+caption(line)+'</div>'+
 (r.hint&&!r.passed&&r.hint<4?btn('hint',labeled('bulb',['','Show a clue','Show me a part','Show an example'][r.hint]),'hintbtn'):'')+'</div></section>'
}
function stage(){
 const b=beat(),r=run();
 return '<section class="stage panel" aria-label="Activity">'+(s.method==='drag'||s.method==='keys'?'<div class="methodline">'+methodNotes[s.method]+'</div>':'')+'<div id="activity" '+(r.passed?'inert':'')+'>'+activityHTML(b,r.a,r.hint)+'</div>'+
 (b.primitive==='Highlighter'?btn('passage',labeled('book','Read passage'),'readpass'):'')+
 (r.passed?'<div class="saved"><b>'+icon('check',21)+(gentle()?'Tried':r.results[r.i].review?'Saved for review':'Step complete')+'</b></div>':'')+
 '<div id="inputstatus" role="status">'+esc(inputStatus)+'</div></section>'
}
function lesson(){
 return '<main class="wrap lesson"><h1 id="focushead" tabindex="-1" class="sr">'+title()+', step '+(run().i+1)+' of 6</h1>'+path()+'<div class="studioGrid">'+tutorPanel()+stage()+'</div></main>'
}
function completion(){
 const item=s.works[0];
 return '<main class="wrap lesson">'+path()+'<section class="panel finish">'+bot(s.id,'pleased')+'<h1 id="focushead" tabindex="-1">'+(gentle()?'You made a plan.':'You finished, '+s.name+'!')+'</h1><p>'+caption('I saved your work in Things I made.')+'</p>'+workPic(item)+'<strong>'+esc(answerLabel(beat(),item.a))+'</strong>'+btn('home','Back to My Studio','primary')+'</section></main>'
}
function footer(){
 const home=s.page==='home',r=run();
 return '<footer class="foot"><div class="wrap frow '+(home?'homebar':'lessonbar')+'">'+(home?
 btn('calm',labeled('calm','Calm corner'),'calmbtn')+btn('get',labeled('hand','Get my adult'),'soft getbtn')+'<div class="spacer"></div>'+btn('review',labeled('review','Design review'),'reviewbtn','','Design review',pressed(s.review)):
 btn('break',labeled('pause','I need a break'),'calmbtn')+btn('hint',labeled('help','I’m stuck'),'soft stuck','','',r.passed?'disabled':'')+'<div class="spacer"></div>'+btn('advance',r.passed?(r.i===5?'Finish':'Next'):gentle()?'Save choice':'Check','primary checkbtn'))+'</div></footer>'
}
function switchBar(){
 return s.method==='scan'?'<div class="scanbar">'+btn('switch','Switch pad','pad','','Tap to move. Hold and release to choose.')+'<span>Tap to move. Hold to choose.</span>'+btn('stopscan','Exit scan','soft')+'</div>':''
}
function choices(cmd,object,key,cl=''){
 return '<div class="choices '+cl+'">'+Object.entries(object).map(([v,l])=>btn(cmd,l,key===v?'selected':'',v,'',pressed(key===v))).join('')+'</div>'
}
function inspector(){
 const l=spec();
 return '<aside class="review" aria-label="Design review"><div class="rtitle"><h2>Design review</h2>'+btn('review',icon('close'),'round','','Close design review')+'</div>'+
 '<div class="tabs">'+btn('studio','Studio',s.view==='studio'?'selected':'')+btn('anatomy','Shell anatomy',s.view==='anatomy'?'selected':'')+'</div>'+
 (s.view==='anatomy'?'<p>Return to Studio to try each lesson.</p>':
 '<h3>Lesson switcher</h3>'+choices('preview',Object.fromEntries(ids.map(id=>[id,roster[id].name])),s.id,'three')+
 '<h3>Landing state</h3>'+choices('day',reviewStates,s.day)+'<h3>Age register</h3>'+choices('age',ages,s.age,'three')+
 '<h3>Frame</h3>'+choices('device',devices,s.device)+
 '<details '+(s.inspect?'open':'')+'><summary>LessonSpec · '+current().name+icon('down',20)+'</summary><pre tabindex="0">'+esc(JSON.stringify(l,null,2))+'</pre></details>'+
 '<p>Changing the landing state loads sample work. Your session stays in this tab.</p>'+btn('clean','Learner view','outline'))+'</aside>'
}
function render(opts={}){
 const prev=root.querySelector('.frame')?.scrollTop||0,side=root.querySelector('.review')?.scrollTop||0;
 const t=current(),an=s.view==='anatomy';
 document.body.dataset.age=s.age;document.body.dataset.method=s.method;
 document.body.className=(s.calm?'is-calm ':'')+(s.big?'large ':'')+(s.review?'reviewing':'');
 document.body.style.setProperty('--brand',t.color);document.body.style.setProperty('--tint',t.tint);document.body.style.setProperty('--accent',t.ink);
 root.innerHTML='<div class="desk '+(s.review?'withreview':'')+'"><div class="device '+(an?'web':s.device)+'"><div class="frame" tabindex="-1">'+(an?'<div class="anav">'+btn('studio',labeled('home','Back to Studio'),'outline')+'</div>'+anatomyHTML():head()+(s.page==='home'?home():s.page==='complete'?completion():lesson())+(s.page==='complete'?'':footer())+switchBar())+'</div></div>'+(s.review?inspector():'')+'</div>';
 $('.frame').scrollTop=opts.top?0:prev;if($('.review'))$('.review').scrollTop=side;
 if(opts.focus){const el=$(opts.focus);if(el)el.focus({preventScroll:true})}
 if(opts.read&&s.sound&&!an)speak();
 if(s.method==='scan'){scanTarget=null;if(!pop.open&&(!document.activeElement||document.activeElement===document.body))scanMove()}
 saveState()
}
function stopSpeech(){if(speech){speech.onend=null;speech.onerror=null;speech.onboundary=null}speech=null;window.speechSynthesis?.cancel();$$('.speaking').forEach(el=>el.classList.remove('speaking'))}
function speak(other){
 stopSpeech();const el=$('[data-say]');
 if(!el&&!other)return;
 const hi=s.page==='home'?$('#focushead')?.textContent+' ':'';
 const text=other||hi+el.dataset.say+(s.page==='lesson'&&!run().passed?' '+beat().config.prompt:'');
 if(!window.speechSynthesis){$('#live').textContent=text;return}
 const u=speech=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=early()?.82:.93;
 const words=other?(pop.open?[]:$$('.passage-word')):[...el.querySelectorAll('.word')];
 let pos=other?0:hi.length;
 const bounds=words.map(w=>{let i=text.indexOf(w.textContent,pos);pos=i+w.textContent.length;return [i,pos]});
 u.onboundary=e=>{
 if(speech!==u)return;
 words.forEach((w,i)=>w.classList.toggle('speaking',e.charIndex>=bounds[i][0]&&e.charIndex<bounds[i][1]))
 };
 u.onend=u.onerror=()=>{if(speech===u){words.forEach(w=>w.classList.remove('speaking'));speech=null}};
 window.speechSynthesis.speak(u)
}
function closePop(focus=true){
 if(pop.open)pop.close();pop.innerHTML='';mode='';
 scanTarget=null;if(focus&&restore?.isConnected)restore.focus({preventScroll:true});else if(focus&&s.method==='scan')scanMove();
}
function positionDialog(){
 const frame=$('.frame');if(!frame)return;
 const box=frame.getBoundingClientRect();
 const width=Math.min(510,Math.max(276,box.width-26),innerWidth-16);
 pop.style.width=width+'px';pop.style.maxHeight=Math.min(innerHeight*.92,box.height-20)+'px';
 pop.style.marginInline='0';pop.style.left=Math.max(8,box.left+(box.width-width)/2)+'px';
}
window.addEventListener('resize',()=>{if(pop.open)positionDialog()});
function dialog(kind,title,body,actions='',cl=''){
 stopSpeech();if(!pop.open)restore=document.activeElement;
 mode=kind;pop.className=cl;pop.innerHTML='<div class="pophead"><h2 id="pop-title">'+title+'</h2>'+btn('close',icon('close'),'round','','Close')+'</div><div class="popbody">'+body+'</div>'+(actions?'<div class="actions">'+actions+'</div>':'');
 if(s.method==='scan'){pop.insertAdjacentHTML('beforeend','<div class="pop-pad">'+btn('switch','Switch pad','pad')+'</div>')}
 positionDialog();if(!pop.open)pop.showModal();pop.scrollTop=0;pop.querySelector('button').focus({preventScroll:true});scanTarget=null;
}
function settings(){
 dialog('settings','Settings','<h3>How I answer</h3>'+choices('method',methods,s.method)+'<p>'+methodNotes[s.method]+'</p>'+
 '<div class="options">'+[['sound','Sound',s.sound],['calm','Calm mode',s.calm],['big','Larger text',s.big],['confirm','Ask before I send',s.confirm]].map(([k,l,v])=>btn('toggle','<span>'+l+'</span><b>'+(v?'On':'Off')+'</b>','opt',k,'',pressed(v))).join('')+'</div>',btn('close','Done','primary'))
}
function openAdult(){
 const logs=[...s.log].reverse();
 dialog('adult','Adult view','<p>Demo learner · '+s.name+'<br>'+ages[s.age]+' · '+s.world+'</p><h3>Evidence log</h3>'+
 (logs.length?'<div class="log">'+logs.map(x=>'<article><strong>'+roster[x.id].name+' · Step '+(x.i+1)+' · '+x.primitive+'</strong><div>'+esc(x.what)+'</div><b>'+x.support+' · '+(x.review?'Needs review':x.gentle?'Tried':x.met?'Met goal':'Revised')+'</b>'+(x.before?'<small>Before example · '+esc(x.before)+'</small>':'')+'</article>').join('')+'</div>':'<p>Confirmed responses from this session will appear here. Sample work is excluded.</p>')+
 '<p class="sub">This preview keeps work in this tab. Adult authentication and notifications are simulated.</p>',btn('review','Design review','outline')+btn('close','Back to Studio','primary'))
}
function setCalm(v){
 if(v&&!s.calm){wasSound=s.sound;s.sound=false;stopSpeech()}else if(!v&&s.calm)s.sound=wasSound;s.calm=v;
}
function askAdult(){
 dialog('get','I need help','<div class="helpface">'+icon('hand',60)+'<strong>Please come sit with me.</strong></div><p>Show this screen to your adult. This demo does not send a message.</p>',btn('call',labeled('sound','Say it aloud'),'outline')+btn('close','Go back','primary'))
}
function rest(br=false){
 dialog(br?'break':'calm',br?'Take a break':'Calm corner','<div class="quietpic">'+icon('calm',80)+'</div><p>'+(br?'Your work is saved. ':'')+'Rest here as long as you like.</p><div class="options">'+btn('quiet',s.calm?'Leave calm mode':'Turn on calm mode','soft')+btn('get',labeled('hand','Get my adult'),'soft')+'</div>',(br?btn('home','Save and go home','outline'):'')+btn('close',br?'Keep going':'Back to My Studio','primary'))
}
function viewWork(idx){
 const item=s.works[idx];if(!item)return;
 const b=lessonFor(item.id,item.world,item.age).beats[5];
 dialog('work',item.label,workPic(item)+'<p class="artifact">'+esc(answerLabel(b,item.a))+'</p><p class="sub">'+roster[item.id].name+' · '+item.world+'</p>',btn('close','Back to My Studio','primary'))
}
function moveTo(page){closePop(false);stopSpeech();stopVoice();inputStatus='';s.page=page;s.view='studio';$('#live').textContent='';render({top:true,read:true,focus:'#focushead'})}
function start(id,preview=false){
 if(!ids.includes(id))return;
 if(s.done.includes(id)&&!preview)return viewWork(s.works.findIndex(x=>x.id===id));
 if(preview||!s.runs[id]){s.runs[id]=makeRun();s.done=s.done.filter(x=>x!==id)}
 s.id=id;s.runs[id].started=true;
 if(matchMedia('(max-width: 960px)').matches)s.review=false;
 moveTo('lesson')
}
function homeAgain(){
 if(s.page==='complete')s.id=ids.find(x=>!s.done.includes(x))||s.id;
 moveTo('home')
}
function hint(){
 const r=run();if(!r||r.passed)return;
 if(r.hint===4){dialog('example','One example','<p>'+esc(beat().hints[3])+'</p>',btn('close','Keep my work','outline')+btn('example','Show example','primary'));return}
 r.hint++;r.feedback='';
 if(r.hint===4){r.before=answerLabel(beat(),r.a);r.a=modelAnswer(beat())}
 render({read:true,top:true,focus:r.hint<4?'.hintbtn':'.checkbtn'})
}
function advance(){
 const r=run();
 if(r.passed){
 if(r.i===5){
 s.works=s.works.filter(w=>w.id!==s.id);s.works.unshift({id:s.id,age:s.age,world:spec().world,a:structuredClone(r.a),label:spec().preview.product});
 s.done=[...new Set([...s.done,s.id])];moveTo('complete');return
 }
 r.i++;r.passed=false;r.hint=0;r.feedback='';r.before='';r.a={};moveTo('lesson');return
 }
 const out=evaluateBeat(beat(),r.a,r.hint);
 if(!out.ready){r.feedback=beat().config.prompt+' You can ask me for help.';render({read:true,top:true,focus:'.ac-btn'});return}
 stopVoice();if(!s.confirm){submit();return}
 dialog('confirm',gentle()?'Keep this choice?':'Ready to share?',workHTML(beat(),r.a)+'<p class="artifact">'+esc(out.what)+'</p>',btn('close','Change it','outline')+btn('submit',gentle()?'Save':'Send','primary'))
}
function submit(){
 const r=run(),b=beat(),out=evaluateBeat(b,r.a,r.hint);
 if(!out.ready)return;
 closePop(false);
 const e={...out,id:s.id,primitive:b.primitive,i:r.i,before:r.before||'',gentle:gentle()};
 s.log.push(e);
 if(out.met||gentle()){
 r.results[r.i]=e;r.passed=true;r.feedback=gentle()?'I saved your choice.':out.review?'I saved your words for your adult.':r.hint===4?'We did this step together.':r.i===5?'You explained it.':'That works. You can go on.';
 }else{r.feedback='Let’s try another way. '+b.hints[1];r.hint=Math.max(r.hint,2)}
 render({top:true,read:true,focus:r.passed?'.checkbtn':'.ac-btn'})
}
function refreshActivity(action,v,el){
 const r=run();if(!r||r.passed)return;
 if(action==='p-voice')return dictate();
 if(action==='p-mode')stopVoice();
 r.a=activityEvent(action,v,r.a,beat());inputStatus='';
 if(action==='p-text'){saveState();return}
 if(r.feedback)r.feedback='';
 const prev=$('.frame').scrollTop;
 const q=el?.dataset?.act?'[data-act="'+el.dataset.act+'"][data-val="'+CSS.escape(el.dataset.val||'')+'"]':null;
 render({focus:q});$('.frame').scrollTop=prev;
 if(!q||!$(q))$('.ac-btn')?.focus({preventScroll:true});
 if(s.method==='scan'||s.method==='keys')document.activeElement?.scrollIntoView({block:'nearest',inline:'nearest'});
 $('#live').textContent=answerLabel(beat(),r.a)||$('.ac-note')?.textContent||''
}
function stopVoice(){if(voice){voice.onresult=voice.onend=voice.onerror=null;voice.abort();voice=null}}
function voiceMsg(t){inputStatus=t;const node=$('#inputstatus');if(node)node.textContent=t}
function dictate(){
 if(voice){voice.stop();return}
 const V=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!V){voiceMsg('Speech input is unavailable here. Use keyboard dictation, type, or choose pieces.');$('#ac-explanation')?.focus();return}
 dialog('voice','Use the microphone?','<p>Your browser may send speech to its recognition service. You can edit your words before you send them.</p>',btn('close','Go back','outline')+btn('speaknow','Use microphone','primary'))
}
function beginVoice(){
 closePop();stopSpeech();
 try{
 const V=window.SpeechRecognition||window.webkitSpeechRecognition;
 const v=voice=new V();v.lang='en-US';v.interimResults=false;v.continuous=false;
 v.onresult=e=>{let t=e.results[0][0].transcript.slice(0,600);$('#ac-explanation').value=t;refreshActivity('p-text',t);voiceMsg('Check your words before you send them.')};
 v.onerror=()=>voiceMsg('I could not hear you. You can try again, type, or choose pieces.');
 v.onend=()=>{voice=null;if(inputStatus==='Listening…')voiceMsg('You can try again or type your words.')};
 v.start();voiceMsg('Listening…')
 }catch{voiceMsg('Speech input is unavailable. Type or choose pieces.')}
}
function reviewChange(cmd,v){
 if(cmd==='review'){const fromAdult=pop.open;closePop(false);s.review=fromAdult||!s.review;if(!s.review)s.view='studio'}
 if(cmd==='clean'){s.review=false;s.device='web';s.view='studio'}
 if(cmd==='device')s.device=v;
 if(cmd==='age')s.age=v;
 if(cmd==='anatomy'){s.view='anatomy';stopSpeech()}
 if(cmd==='studio')s.view='studio';
 if(cmd==='day'){if(s.calm)setCalm(false);seed(v)}
 if(cmd==='preview'){start(v,true);return}
 if(matchMedia('(max-width: 960px)').matches&&['day','age','device','anatomy','studio'].includes(cmd))s.review=false;
 render({top:true,read:cmd==='day',focus:s.view==='anatomy'?'#an-title':!s.review?'#focushead':cmd==='review'?'.review .round':'[data-cmd="'+cmd+'"][data-v="'+v+'"]'})
}
function handle(cmd,v,el){
 if(!['listen','passage','call','switch'].includes(cmd))stopSpeech();
 if(voice&&!['speaknow','switch'].includes(cmd))stopVoice();
 switch(cmd){
 case 'home':return homeAgain();
 case 'listen':return speak();
 case 'passage':return speak(beat().config.sentences.join(' '));
 case 'sound':s.sound=!s.sound;render({focus:'[data-cmd=sound]',read:s.sound});return;
 case 'get':return askAdult();
 case 'call':return speak('I need help. Please come sit with me.');
 case 'adult':return openAdult();
 case 'settings':return settings();
 case 'calm':return rest();
 case 'break':return rest(true);
 case 'quiet':setCalm(!s.calm);closePop(false);render({focus:'#focushead'});return;
 case 'close':return closePop();
 case 'world':return dialog('world','Choose your world','<p>New lessons use this world. Saved work stays in its original world.</p><div class="choices worlds">'+worlds.map(w=>btn('setworld',worldPic(w)+w,w===s.world?'selected':'',w,'',pressed(w===s.world))).join('')+'</div>');
 case 'setworld':
 if(v!==s.world){
 s.world=v;
 }
 closePop(false);render({read:true,focus:'.world'});return;
 case 'method':s.method=v;render();settings();pop.querySelector('[data-v="'+v+'"]')?.focus();return;
 case 'toggle':if(v==='calm')setCalm(!s.calm);else s[v]=!s[v];render();settings();pop.querySelector('[data-v="'+v+'"]')?.focus();return;
 case 'stopscan':s.method='tap';render({focus:'#focushead'});return;
 case 'work':return viewWork(+v);
 case 'tutor':{
 const t=roster[v];return dialog('tutor',t.name+' · '+t.subject,'<div class="meet">'+bot(v)+'<p>'+t.promise+'</p></div>',btn('choose',s.done.includes(v)?'See my work':title(v),'primary',v))
 }
 case 'choose':closePop(false);
 if(s.done.includes(v))return viewWork(s.works.findIndex(w=>w.id===v));
 if(s.id===v)return start(v);
 s.id=v;render({top:true,read:true,focus:'.go'});return;
 case 'start':return start(v);
 case 'advance':return advance();
 case 'submit':return submit();
 case 'speaknow':return beginVoice();
 case 'hint':return hint();
 case 'example':closePop(false);run().a=modelAnswer(beat());render({read:true,focus:'.checkbtn'});return;
 case 'switch':return;
 default:return reviewChange(cmd,v);
 }
}
let held=null,scanIndex=-1,scanTarget=null;
function scanMove(){
 const area=pop.open?pop:root;
 const list=[...area.querySelectorAll('button:not([disabled]),summary,textarea,pre[tabindex]')].filter(x=>x.dataset.cmd!=='switch'&&!x.closest('[inert]')&&x.getClientRects().length);
 if(!list.length)return;
 scanIndex=(list.indexOf(scanTarget?.isConnected?scanTarget:document.activeElement)+1)%list.length;
 scanTarget=list[scanIndex];scanTarget.focus();scanTarget.scrollIntoView({block:'nearest',inline:'nearest'})
}
function keyDown(e){
 if(s.method!=='scan'||!['Space','F8'].includes(e.code))return;
 e.preventDefault();if(!e.repeat&&held===null)held=performance.now();
}
function keyUp(e){
 if(held===null)return;e.preventDefault();
 const long=performance.now()-held>=600;held=null;
 const x=scanTarget?.isConnected&&(!pop.open||pop.contains(scanTarget))?scanTarget:document.activeElement;
 if(long&&x?.matches('button:not(.pad),summary,textarea')){x.focus();x.click()}else scanMove()
}
document.addEventListener('keydown',keyDown,true);
document.addEventListener('keyup',e=>{if(['Space','F8'].includes(e.code))keyUp(e)},true);
window.addEventListener('blur',()=>held=null);
let drag=null,ignoreClick=false;
function clearDrag(){drag?.ghost?.remove();drag?.target?.classList.remove('dropfocus');drag=null}
document.addEventListener('pointerdown',e=>{
 ignoreClick=false;
 if(e.target.closest('.pad')){e.preventDefault();held=performance.now();e.target.closest('.pad').setPointerCapture(e.pointerId);return}
 const src=e.target.closest('[data-drag]');if(!src||e.button!==0||(hasTask()&&run()?.passed))return;
 drag={src,x:e.clientX,y:e.clientY,pid:e.pointerId};
});
document.addEventListener('pointermove',e=>{
 if(!drag||drag.pid!==e.pointerId)return;
 if(!drag.ghost&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<9)return;
 e.preventDefault();
 if(!drag.ghost){
 drag.src.setPointerCapture(e.pointerId);const g=drag.ghost=document.createElement('div');g.className='dragghost';g.textContent=drag.src.getAttribute('aria-label')||drag.src.innerText||'Move';document.body.append(g);
 }
 drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px';
 drag.target?.classList.remove('dropfocus');drag.target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-drop]');drag.target?.classList.add('dropfocus');
 const fr=$('.frame'),box=fr.getBoundingClientRect();if(e.clientY>box.bottom-120)fr.scrollTop+=16;else if(e.clientY<box.top+70)fr.scrollTop-=16;
},{passive:false});
document.addEventListener('pointerup',e=>{
 if(e.target.closest('.pad')){keyUp(e);return}
 if(drag?.ghost){ignoreClick=true;const {src,target}=drag;clearDrag();if(target)refreshActivity('p-drag',JSON.stringify([src.dataset.drag,target.dataset.drop]),target)}else clearDrag()
});
document.addEventListener('pointercancel',()=>{held=null;clearDrag()});
document.addEventListener('click',e=>{
 if(ignoreClick&&e.detail){ignoreClick=false;e.preventDefault();return}
 const el=e.target.closest('button');if(!el||el.disabled||el.closest('[inert]'))return;
 if(el.dataset.act){stopSpeech();refreshActivity(el.dataset.act,el.dataset.val,el)}
 else if(el.dataset.cmd)handle(el.dataset.cmd,el.dataset.v,el);
});
document.addEventListener('input',e=>{if(e.target.dataset.act==='p-text')refreshActivity('p-text',e.target.value,e.target)});
document.addEventListener('toggle',e=>{if(e.target.matches('.review details')&&e.target.isConnected){s.inspect=e.target.open;saveState()}},true);
pop.addEventListener('cancel',e=>{e.preventDefault();closePop()});
window.addEventListener('pagehide',()=>{stopSpeech();stopVoice()});
if(!document.documentElement.hasAttribute('data-app-shell'))render({read:true})
