const availableState=()=>s.route==='adult'?{...reviewStates3,sending:'Demo · Sending',sent:'Demo · Sent',queued:'Demo · Queued',unavailable:'Demo · Nobody available'}:reviewStates3;
const screenOptions=Object.fromEntries(Object.entries(catalogue).map(([key,t])=>[key,t.name]));
const navAllowed=()=>s.page==='home'&&!authLocked()&&!arrivalKeys.includes(s.route)&&!helpers.includes(s.route);
const siteNavigation=appNavigation;
appNavigation=()=>navAllowed()?siteNavigation():'';
const sbar=()=>selectField('screen','Screen',screenOptions,s.route)+selectField('state','State',availableState(),Object.hasOwn(adultModes,alertStatus)&&s.route==='adult'&&alertStatus!=='ready'?alertStatus:previewState)+selectField('age','Age',ages,s.age)+selectField('frame','Frame',devices,s.device)+(['lesson','entry'].includes(s.route)?selectField('tutor','Tutor',{nova:'Nova',sage:'Sage',harmony:'Harmony'},s.id):'');
reviewer=function(){
 const last=bar.contains(document.activeElement)?document.activeElement:null,prev=last?.name;
 bar.innerHTML='<a class="to-ds" href="system/#coverage" aria-label="Design system and coverage">'+icon('review')+'<span>Design system</span></a>'+
 '<div class="review-picks">'+sbar()+'</div>'+btn('high',icon('board',24)+'<span>High support <b>'+themeKey()+'</b></span>','high-toggle','','High support '+themeKey(),pressed(s.high))+
 btn('options',icon('settings')+'<span>Preview</span>','r-options','','Preview options','aria-expanded="'+reviewExpanded+'"')+
 (reviewExpanded?'<div class="compact-picks">'+sbar()+btn('options','Done','primary')+'</div>':'');
 if(last){const next=[...bar.querySelectorAll('select,button')].find(q=>q.getClientRects().length&&(prev?q.name===prev:q.dataset.cmd===last.dataset.cmd));next?.focus({preventScroll:true})}
};
function sampleFor(k){
 if(!s.works.length)s.works=['nova','sage','harmony'].map((id,i)=>{const l=registerLesson(flow.lessonFor(id,s.world,s.age),s.age,s.world);return {uid:'sample'+i,id,age:s.age,world:s.world,a:modelAnswer(l.beats[5]),label:l.preview.product,sample:true}});
 if(k==='complete'){s.receipt=s.works.find(x=>x.id==='nova')||s.works[0];s.id=s.receipt.id;s.runs[s.id]??=makeRun();Object.assign(s.runs[s.id],{i:5,ended:true,passed:true});s.done=[...new Set([...s.done,s.id])]}
 if(k==='artifact')s.artId=0;
 if(k==='recognition'&&!s.mementos?.length)s.mementos=s.works.map((w,i)=>({idref:w.uid,world:w.world,label:w.label,pic:['leaf','heart','star'][i%3]}));
}
function demo(k,st='normal',newScreen=false){
 if(s.route==='calm'&&s.quietBefore){Object.assign(s,s.quietBefore);delete s.quietBefore}
 if(beforeScene){const keep={age:s.age,device:s.device,high:s.high};s=Object.assign(beforeScene,keep);beforeScene=null}
 if(st!=='normal')beforeScene=structuredClone(s);
 previewState=st;reviewExpanded=false;
 if(st==='first'){
 seed('first');s.sessions={};s.mementos=[];s.notes='';s.canvas=[];s.picked=null;s.activityDone={};s.introduced=false;s.problem='';s.projectDrafts=[];s.projectSaved=false;s.savedRoute='';delete s.receipt;
 }else if(st==='done'&&['home','plan','work','tutors','path'].includes(k)){seed('finished');s.introduced=true;s.activityDone={discovery:true,recall:true,board:true,echo:true,project:true,calm:true,classwork:true}}
 else if(newScreen&&s.day==='first'&&['home','work','plan','artifact','recognition'].includes(k)&&!s.works.length){seed('normal')}
 defaults();s.inApp=!['signin','pin','handback'].includes(k);
 if(st==='calm'&&k!=='calm')setCalm(true);
 if(st!=='first'&&['work','complete','artifact','recognition'].includes(k))sampleFor(k);
 if(k==='project'&&st!=='first'&&!s.canvas.length){s.canvas=['ari',null,'book',null,null,null];s.projectWorld=s.world;s.projectSaved=false}
 if(['break','saved','idle'].includes(k)&&st!=='first'){s.savedRoute='lesson';s.runs[s.id]??=makeRun();s.runs[s.id].started=true;if(!Object.keys(s.runs[s.id].a).length)s.runs[s.id].a=modelAnswer(flow.lessonFor(s.id,s.world,s.age).beats[0])}
 if(k==='entry'&&newScreen)s.entryFor=s.id;
 if(k==='lesson'&&(newScreen||!ids.includes(s.id)))s.id='nova';
 if(k==='complete'&&ids.includes(s.receipt?.id))s.id=s.receipt.id;
 if(k==='helpwork'&&!s.problem&&!fileshot)s.problem='I have 12 shells. I share them equally between 3 friends.';
 go(k,{preview:true,fresh:newScreen&&journeyTasks.includes(k)});
 if(k==='adult'&&Object.hasOwn(adultModes,st)){alertStatus=st;render({focus:'#focushead',read:true})}
}
bar.addEventListener('change',e=>{
 const {name,value}=e.target;if(!name)return;
 const compact=!!e.target.closest('.compact-picks');reviewExpanded=false;
 if(name==='screen')return demo(value,Object.hasOwn(reviewStates3,previewState)?previewState:'normal',true);
 if(name==='state')return demo(s.route,value);
 if(name==='tutor'){s.id=value;newSession(s.route,true)}
 if(name==='age')s.age=value;if(name==='frame')s.device=value;
 render({top:true,read:name==='age'||name==='tutor',focus:compact?'#focushead':null})
});
function statusPage(kind){
 const t=catalogue[s.route],problem=kind==='error',completed=kind==='done',offline=kind==='offline',empty=kind==='first',waiting=kind==='loading';
 const iconId=({first:'gallery',done:'check',loading:'folder',offline:'offline',error:'help'})[kind];
 const cta=problem?action('recover','Try again','replay','primary'):waiting?'':offline?action('recover',authLocked()?'Try again':'Open saved view',authLocked()?'replay':'folder','primary'):completed? s.route==='exit'||s.route==='handback'?to('signin','Sign in','key'):s.route==='signin'||s.route==='pin'?major('home','My Studio','home'):row(major('home','My Studio','home'),s.inApp?to('work','My work','gallery'):''):major('home','My Studio','home');
 const sample=completed&&['lesson','project','recall','classwork','quiz','helpwork','echo','complete'].includes(s.route);
 const illustration=sample?(s.route==='project'?projectArt(activeProject()):hasTask()?workHTML(spec().beats.at(-1),modelAnswer(spec().beats.at(-1))):workPic(s.receipt||s.works[0])):icon(iconId,65);
 return fullpage(card('<div class="j-context">'+esc(t.name)+'</div><div class="j-figure">'+illustration+'</div><h1 id="focushead" tabindex="-1">'+(problem?'Let’s try again':offline?'You’re offline':waiting?'One moment':empty?'Nothing here yet':textByAge('All done','All done','Complete'))+'</h1><p role="status">'+caption(t[kind])+'</p>'+row(cta),'j-modal j-service'))
}
function renderContent(){
 const k=s.route,x=previewState;
 if(['error','offline','loading'].includes(x))return statusPage(x);
 if(x==='done'&&!['home','plan','work','tutors','path','artifact','recognition','complete','handback'].includes(k))return statusPage('done');
 if(x==='first'&&['plan','classwork','quiz','artifact','saved','complete','recall'].includes(k))return statusPage('first');
 if(hasTask()||k==='project')return lessonPage();
 if(k==='homework')return homeworkStart();if(k==='projects')return projectsPage();
 const p=arrival()||choosePage()||afterPage()||helpPage();
 return p
}
function inFrame(){
 const region=renderContent(),covered=region.includes('j-service');
 let h=flow.head();
 if(!navAllowed()&&s.page==='home')h=h.replace('<div class="spacer extra-gap"></div>','');
 if(authLocked()||['interests','meet','preferences','exit'].includes(s.route)){
 h=h.replace('data-cmd="home"','data-cmd="logo"').replace(/aria-label="My Studio home" title="My Studio home"/,'aria-label="Aivo Learning" title="Aivo Learning"')
 }
 const sub=s.page==='lesson'?'<div class="sub-nav"><div class="support-top">'+supportActions()+'</div></div>':navAllowed()?'<div class="sub-nav">'+appNavigation()+'</div>':'';
 const first=previewState==='first'&&!covered&&!['home','work','handback','signin'].includes(s.route)?'<div class="j-first">'+esc(catalogue[s.route].first)+'</div>':'';
 const foot=covered&&s.page==='lesson'?'':journeyFooter();
 return h+sub+first+region+foot+switchBar()
}
function readCurrent(){
 if(s.route==='home'&&!$('.j-service'))return flow.speak();
 if(hasTask()&&!$('.j-service'))return flow.speak();
 const t=$('[data-say]');if(t)return readMarked(t)
}
render=function(opts={}){
 const old=$('.frame')?.scrollTop||0;
 const t=current();
 document.body.dataset.age=s.age;document.body.dataset.method=s.method;
 document.body.className=(s.calm?'is-calm ':'')+(s.big?'large ':'')+(s.readable?'read-easy ':'')+(s.age==='teen'&&s.simpleArt?'simple-art':'');
 document.body.style.setProperty('--brand',t.color);document.body.style.setProperty('--tint',t.tint);document.body.style.setProperty('--accent',t.ink);
 const body=inFrame();
 root.innerHTML='<div class="desk"><div class="device '+s.device+'"><div class="frame" data-page="'+s.page+'" data-route="'+s.route+'" data-high="'+(s.high?'yes':'no')+'" tabindex="-1">'+body+'</div></div>';
 const fr=$('.frame');
 if(hasTask()&&s.high&&$('#activity')){
 if(!run().passed)installReduced();else{const tile=$('#activity');tile.removeAttribute('inert');tile.className='rc-submitted';tile.innerHTML=workHTML(beat(),run().a);fr.querySelector('.readpass')?.remove()}
 }
 if(hasTask()&&spec().assessment&&$('.ac-note')&&beat().primitive==='Highlighter')$('.ac-note').textContent=run().a.marks?.length?'Choose the mark again to remove it.':'Choose a sentence.';
 if(hasTask()&&spec().policy&&run().hint>=spec().policy.maxHint)fr.querySelector('.hintbtn')?.remove();
 if(s.route==='settings'&&$('[data-cmd=trymove]')){$('[data-cmd=trymove]').dataset.drag='leaf';$('[data-cmd=tryplace]').dataset.drop='box'}
 if(s.route==='home'&&!allDone()&&!run()?.started&&s.introduced&&s.day==='first'&&!s.done.length&&s.age==='teen'&&$('.intro [data-say]'))$('.intro [data-say]').outerHTML=caption('Your first activity is ready. Choose Start when you’re ready.');
 fr.scrollTop=opts.top?0:old;
 reviewer();
 if(opts.focus&&!pop.open){let x=$(opts.focus);if(!x?.getClientRects().length)x=fr.querySelector('h1');x?.focus({preventScroll:true});if(x&&x.id!=='focushead'&&x.closest('.frame'))x.scrollIntoView({block:'nearest'})}
 if(s.method==='scan'&&!pop.open&&(!document.activeElement||document.activeElement===document.body)){scanTarget=null;scanMove()}
 if(opts.read&&s.sound)readCurrent();
 if(!beforeScene)saveState();
};
const originalRefresh=refreshActivity;
refreshActivity=function(cmd,v,el){
 if(s.route==='settings'&&cmd==='p-drag'){s.pickLeaf=true;return supportAction('tryplace')}
 if(!hasTask())return;
 originalRefresh(cmd,v,el)
};
handle=function(cmd,v,el){
 if(!['switch','listen'].includes(cmd))stopSpeech();
 if(!['speaknow','switch'].includes(cmd)&&voice)stopVoice();
 if(cmd==='go')return go(v);
 if(cmd==='close'&&pop.open){const needsFocus=!restore?.isConnected;const wasSettings=mode==='settings';closePop();if(needsFocus&&wasSettings&&!pop.open)$('[data-cmd=settings]')?.focus();return}

 if(cmd==='logo')return authLocked()?go('signin'):go('home');
 if(cmd==='listen')return readCurrent();
 if(cmd==='recover')return demo(s.route,'normal');
 if(cmd==='sound'){s.sound=!s.sound;return render({focus:'[data-cmd=sound]',read:s.sound})}
 if(cmd==='stopscan'){s.method='tap';return render({focus:'#focushead'})}
 if(cmd==='high'){s.high=!s.high;return render()}
 if(cmd==='options')return toggleOptions();
 if(cmd==='adult')return showAdultDoor();
 if(cmd==='setworld'){s.world=v;closePop(false);return render({read:true,focus:'.world'})}
 if(cmd==='world')return flow.handle(cmd,v,el);
 for(const fn of [arrivalAction,chooseAction,learnAction,projectAction,afterAction,supportAction])if(fn(cmd,v,el)!==false)return;
 return flow.handle(cmd,v,el)
};
defaults();
if(qs.has('support'))s.high=qs.get('support')==='on';
if(Object.hasOwn(ages,qs.get('age')))s.age=qs.get('age');
if(Object.hasOwn(devices,qs.get('frame')))s.device=qs.get('frame');
if(Object.hasOwn(catalogue,qs.get('screen'))){
 const state=qs.get('state');demo(qs.get('screen'),Object.hasOwn(reviewStates3,state)||Object.hasOwn(adultModes,state)?state:'normal',true)
}else if(!s.route||!Object.hasOwn(catalogue,s.route)||s.route==='signin')go('signin',{startup:true});
else{section=({plan:'plan',tutors:'tutors',path:'tutors',work:'things',artifact:'things',recognition:'things'})[s.route]||'home';render({read:true,top:true})}
