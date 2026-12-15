'use strict';
// The shell preview has a separate session. Original Studio rendering stays available at the site root.
const approved={head,footer,home,dialog,render,handle,refreshActivity,settings,moveTo,speak,closePop,positionDialog,scanMove};
const qs=new URLSearchParams(location.search),bar=$('#review-tools');
const tabs=[['home','home','Home'],['plan','path','Plan'],['tutors','people','Tutors'],['things','gallery','My work']];
const boardPairs=[
 [['yes','Yes','Yes.'],['no','No','No.']],
 [['help','Help','I need help.'],['pause','Break','I need a break.']],
 [['replay','Again','Please say that again.'],['slow','Slower','Please go slower.']],
 [['quiet','Quiet','I need quiet.'],['hand','Stop','Please stop.']],
 [['more','More','I want more.'],['done','All done','I am done.']]
];
Object.assign(icons,{
 board:'<path d="M3 4h18v13H10l-5 4v-4H3Z"/><circle cx="8" cy="10.5" r=".65"/><circle cx="12" cy="10.5" r=".65"/><circle cx="16" cy="10.5" r=".65"/>',
 yes:'<path d="M4 12 9.5 18 21 5" stroke-width="3"/>',
 no:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',
 quiet:'<path d="m11 5-6 4H2v6h3l6 4zM16 9q3 3 0 6M3 3l18 18"/>',
 more:'<path d="M4 12h16M12 4v16"/>',
 done:'<rect x="3" y="3" width="18" height="18" rx="6"/><path d="m7 12 3 3 7-7"/>',
 slow:'<path d="M4 15a7 7 0 0 1 14 0H4ZM4 12l-2 1m5 2v3m9-3v3m2-5 1-4a2 2 0 1 1 3 2l-2 4h-2M8 9l3 3 3-3"/>',
 wide:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M18 11v2"/>',
 web:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
 tall:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/>',
 phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'
});
let section='home',msg='',pair=0,reviewExpanded=false,returnStack=[];
s.review=false;s.view='studio';s.high=qs.has('support')?qs.get('support')==='on':s.high??false;
if(qs.has('support')){s.page='home';if(s.done.includes(s.id)&&!allDone())s.id=ids.find(id=>!s.done.includes(id))}
const themeKey=()=>s.high?'On':'Off';
const selectField=(name,label,opts,selected)=>'<label class="review-select"><span>'+label+'</span><select name="'+name+'" aria-label="'+label+'">'+Object.entries(opts).map(([k,v])=>'<option value="'+k+'" '+(k===selected?'selected':'')+'>'+v+'</option>').join('')+'</select>'+icon('down',16)+'</label>';
function reviewer(){
 const q=document.activeElement?.closest('#review-tools')?document.activeElement:null;
 const old=q?.name||q?.dataset.cmd;
 bar.innerHTML='<a class="to-ds" href="system/">'+icon('review')+'<span>Learner design system</span></a>'+
 '<div class="frame-options" role="group" aria-label="Device frame">'+Object.entries(devices).map(([id,name])=>btn('frame',icon(id,23)+'<span>'+({wide:'Landscape',tall:'Portrait'}[id]||name)+'</span>','frame-choice',id,name,pressed(id===s.device))).join('')+'</div>'+
 '<div class="review-picks">'+selectField('lesson','Open lesson',{pick:'Choose tutor',nova:'Nova',sage:'Sage',harmony:'Harmony'},'pick')+
 selectField('age','Age',ages,s.age)+selectField('day','Home state',reviewStates,s.day)+'</div>'+
 btn('high',icon('board',24)+'<span>High support <b>'+themeKey()+'</b></span>','high-toggle','','High support '+themeKey(),pressed(s.high))+
 btn('options',icon('settings')+'<span>Preview</span>','r-options','','Preview options','aria-expanded="'+reviewExpanded+'"');
 if(reviewExpanded)bar.insertAdjacentHTML('beforeend','<div class="compact-picks">'+selectField('frame','Device frame',devices,s.device)+selectField('lesson','Open lesson',{pick:'Choose tutor',nova:'Nova',sage:'Sage',harmony:'Harmony'},'pick')+selectField('age','Age',ages,s.age)+selectField('day','Home state',reviewStates,s.day)+btn('options','Done','outline')+'</div>');
 if(old){const target=[...bar.querySelectorAll('button,select')].find(b=>b.getClientRects().length&&(b.name===old||b.dataset.cmd===old&&(!b.dataset.v||b.dataset.v===s.device)));target?.focus({preventScroll:true})}
}
function toggleOptions(){
 reviewExpanded=!reviewExpanded;reviewer();if(reviewExpanded)bar.querySelector('.compact-picks select').focus();else bar.querySelector('.r-options').focus()
}
bar.addEventListener('change',e=>{
 let {name,value}=e.target;if(!name||value==='pick')return;stopSpeech();stopVoice();
 if(name==='frame')s.device=value;
 if(name==='age')s.age=value;
 if(name==='lesson'){reviewExpanded=false;section='home';start(value,true);return}
 if(name==='day'){section='home';if(s.calm)setCalm(false);seed(value)}
 if(reviewExpanded)reviewExpanded=false;
 render({top:true,read:name==='day',focus:matchMedia('(max-width:1120px)').matches?'#focushead':null})
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&reviewExpanded){e.preventDefault();toggleOptions()}});
function appNavigation(){
 return '<nav class="app-nav" aria-label="My Studio">'+tabs.map(([key,pic,text])=>btn('jump',labeled(pic,text),'nav-dest',key,text,section===key?'aria-current="page"':'')).join('')+'</nav>'
}
function supportActions(skip=''){
 return [['calm','calm','Calm'],['get','hand','Get my adult'],['aac','board','Talk board']].filter(([key])=>key!==skip).map(([key,pic,text])=>btn(key,labeled(pic,text),key==='calm'?'calmbtn':'soft '+(key==='aac'?'aac-open':'getbtn'))).join('')
}
head=function(){
 const h=approved.head();
 const inner=s.page==='home'?appNavigation():s.page==='lesson'?'<div class="support-top">'+supportActions()+'</div>':'';
 return h.replace('<div class="spacer"></div>','<div class="spacer"></div>'+inner+'<div class="spacer extra-gap"></div>')
};
home=function(){
 const html=approved.home();return html.replace('class="wrap landing"','class="wrap landing" data-section="'+section+'"')
};
footer=function(){
 if(s.page==='lesson')return approved.footer();
 return '<footer class="foot support-foot"><div class="wrap frow homebar">'+supportActions()+'</div></footer>'
};
function jumpTo(where){
 if(s.page!=='home')return homeAgain();
 section=where;render({top:true});
 const target=section==='home'?$('#focushead'):$('.'+section+' h2');
 target.tabIndex=-1;target.focus({preventScroll:true});
 if(s.sound){if(where==='home')speak();else speak(target.textContent.trim())}
}
function addDialogSupport(){
 if(!pop.open||pop.querySelector('.dialog-safety'))return;
 const k=mode==='calm'?'calm':mode==='get'?'get':mode==='aac'?'aac':'';
 const parent=pop.querySelector('.pop-pad');
 const strip=document.createElement('div');strip.className='dialog-safety';
 strip.innerHTML=supportActions(k);pop.insertBefore(strip,parent);
 for(const b of [...pop.querySelectorAll('.popbody [data-cmd=get],.popbody [data-cmd=calm]')])b.remove()
}
dialog=function(...args){approved.dialog(...args);addDialogSupport()};
positionDialog=function(){
 approved.positionDialog();const box=$('.frame').getBoundingClientRect();pop.style.top=(box.top-(innerHeight-box.bottom))+'px';
 pop.style.maxHeight=Math.max(190,Math.min(box.height-18,innerHeight*.94))+'px'
};
function saveDialog(){
 if(!pop.open)return;
 returnStack.push({msg,pair,html:pop.innerHTML,kind:mode,cls:pop.className,focus:[...pop.querySelectorAll('button')].indexOf(document.activeElement),scroll:pop.scrollTop})
}
closePop=function(focus=true){
 if(focus&&returnStack.length){
  stopSpeech();const saved=returnStack.pop();msg=saved.msg;pair=saved.pair;mode=saved.kind;pop.innerHTML=saved.html;pop.className=saved.cls;pop.scrollTop=saved.scroll;scanTarget=null;
  const row=pop.querySelectorAll('button');(row[saved.focus]||row[0])?.focus({preventScroll:true});return
 }
 returnStack=[];approved.closePop(focus)
};
settings=function(){
 approved.settings();
 pop.querySelector('.options').insertAdjacentHTML('afterbegin',btn('toggle','<span>Show fewer choices</span><b>'+themeKey()+'</b>','opt','high','',pressed(s.high)));
};
function showMessageBoard(){
 const set=s.high?boardPairs[pair]:boardPairs.flat();
 const body='<div id="aac-words" role="status" aria-live="polite">'+(msg?esc(msg):'Choose a message.')+'</div>'+
 '<div class="aac-set '+(s.high?'paired':'')+'">'+set.map(([i,n,phrase])=>btn('saycard',icon(i,38)+'<span>'+n+'</span>','aac-key',phrase,n,pressed(msg===phrase))).join('')+'</div>'+
 (s.high?'<div class="aac-browse">'+btn('pair','Previous','soft','-1')+btn('pair','More messages','soft','1')+'</div>':'')+
 '<p class="aac-note">Show your message or say it aloud.</p>';
 dialog('aac','Talk board',body,btn('clearcard','Clear','outline','','',msg?'':'disabled')+btn('readcard',labeled('sound','Say it'),'primary','','',msg?'':'disabled'),'aac-dialog');
}
function showQuiet(isBreak){
 const action=btn('quiet',s.calm?'Leave calm mode':'Turn on calm mode','soft');
 dialog(isBreak?'break':'calm',isBreak?'Take a break':'Calm corner','<div class="quietpic">'+icon('calm',64)+'</div><p>'+(isBreak?'Your work is saved. ':'')+'Rest here as long as you like.</p>'+action,
 (isBreak?btn('home','Save and go home','outline'):'')+btn('close',isBreak?'Keep going':'Go back','primary'),'quiet-dialog')
}
function speakMessage(){
 if(!msg)return;
 if(!window.speechSynthesis){$('.aac-note').textContent='Voice is unavailable. You can show the message.';return}
 stopSpeech();const u=speech=new SpeechSynthesisUtterance(msg);u.lang='en-US';u.rate=early()?.82:.93;
 const area=$('#aac-words');area.innerHTML=msg.split(' ').map(w=>'<span>'+esc(w)+'</span>').join(' ');
 u.onboundary=e=>{let i=0;for(const w of area.children){let j=i+w.textContent.length;w.classList.toggle('speaking',e.charIndex>=i&&e.charIndex<j);i=j+1}};
 u.onerror=()=>{if($('.aac-note'))$('.aac-note').textContent='Voice is unavailable. Show the message to someone.'};
 u.onend=()=>{area.textContent=msg};speechSynthesis.speak(u)
}
function selectMessage(v){
 msg=v;$('#aac-words').textContent=v||'Choose a message.';
 for(const b of $$('.aac-key'))b.setAttribute('aria-pressed',String(b.dataset.v===v));
 for(const b of $$('#pop [data-cmd="clearcard"],#pop [data-cmd="readcard"]'))b.disabled=!msg;
 if(!msg)pop.querySelector('.aac-key')?.focus()
}
function showAdultDoor(){
 dialog('door','Adult view','<div class="quietpic">'+icon('lock',44)+'</div><p>Give the device to your adult.</p><p class="sub">Adult sign-in is not connected in this preview.</p>',btn('close','Go back','primary'))
}
handle=function(cmd,v,button){
 if(cmd==='options')return toggleOptions();
 if(cmd==='frame'||cmd==='high'){
  if(cmd==='frame')s.device=v;else s.high=!s.high;
  render({top:cmd==='frame'});return
 }
 if(cmd==='jump'){stopSpeech();jumpTo(v);return}
 if(['get','calm','aac'].includes(cmd)){stopVoice();stopSpeech();saveDialog()}
 switch(cmd){
 case 'adult':return showAdultDoor();
 case 'calm':return showQuiet(false);
 case 'break':return showQuiet(true);
 case 'aac':msg='';pair=0;return showMessageBoard();
 case 'saycard':stopSpeech();return selectMessage(v);
 case 'clearcard':stopSpeech();return selectMessage('');
 case 'readcard':return speakMessage();
 case 'pair':stopSpeech();pair=(pair+Number(v)+boardPairs.length)%boardPairs.length;showMessageBoard();$('.aac-key').focus();return;
 case 'choose':case 'home':case 'start':section='home';break;
 case 'quiet':setCalm(!s.calm);returnStack=[];closePop(false);render({focus:'#focushead'});return;
 case 'close':stopSpeech();return closePop()
 }
 return approved.handle(cmd,v,button)
};

function wordMarkup(n){
 const raw=n.textContent;n.innerHTML=raw.split(/(\s+)/).map(t=>t.trim()?'<span class="spoken-part">'+esc(t)+'</span>':t).join('')
}
speak=function(other){
 stopSpeech();if(!window.speechSynthesis)return;
 const bubble=$('[data-say]');if(!bubble&&!other)return;
 let cue=s.page==='home'&&section==='home'?$('#focushead'):null;
 const prompt=s.page==='lesson'&&!run().passed?$('.ac-prompt'):null;
 let words=[],text='';
 const add=(node,sel)=>{if(!node)return;if(text)text+=' ';const start=text.length;const part=node.textContent;let i=0;
  node.querySelectorAll(sel).forEach(w=>{const x=part.indexOf(w.textContent,i);i=x+w.textContent.length;words.push([w,start+x,start+i])});text+=part};
 if(other){text=other;if(s.page==='lesson'&&!pop.open){let i=0;for(const w of $$('.passage-word')){let p=text.indexOf(w.textContent,i);if(p===-1)continue;words.push([w,p,p+w.textContent.length]);i=p+w.textContent.length}}}
 else{
  if(cue){wordMarkup(cue);add(cue,'.spoken-part')}
  add(bubble,'.word');
  if(prompt&&!text.includes(prompt.textContent)){wordMarkup(prompt);add(prompt,'.spoken-part')}
 }
 if(!text)return;
 const u=speech=new SpeechSynthesisUtterance(text);u.rate=early()?.82:.93;u.lang='en-US';
 u.onboundary=e=>{if(u===speech)for(const [w,a,b] of words)w.classList.toggle('speaking',e.charIndex>=a&&e.charIndex<b)};
 u.onend=u.onerror=()=>{if(speech===u){words.forEach(([w])=>w.classList.remove('speaking'));speech=null}};
 window.speechSynthesis.speak(u)
};
render=function(opts={}){
 const say=opts.read;approved.render({...opts,read:false,focus:null});
 const fr=$('.frame');fr.dataset.page=s.page;fr.dataset.high=s.high?'yes':'no';
 if(s.page==='home')fr.querySelector('.top').insertAdjacentHTML('afterend','<div class="sub-nav">'+appNavigation()+'</div>');
 if(s.page==='lesson')fr.querySelector('.top').insertAdjacentHTML('afterend','<div class="sub-nav"><div class="support-top">'+supportActions()+'</div></div>');
 if(s.page==='complete')fr.querySelector('.lesson').insertAdjacentHTML('afterend',footer());
 if(s.page==='lesson'&&s.high&&run().passed){
  const tile=fr.querySelector('#activity');
  tile.removeAttribute('inert');tile.className='rc-submitted';
  tile.innerHTML=workHTML(beat(),run().a);
  fr.querySelector('.readpass')?.remove();
 }
 if(s.page==='home'&&section!=='home'&&opts.focus==='#focushead')opts.focus='.'+section+' h2';
 if(s.page==='lesson'&&s.high&&!run().passed)installReduced();
 if(s.page==='home'){
  const g=fr.querySelector('.landing');g.dataset.section=section;
  if(section!=='home')g.querySelector('.'+section+' h2')?.setAttribute('tabindex','-1');
 }
 if(opts.focus){const dest=$(opts.focus);if(dest?.getClientRects().length)dest.focus({preventScroll:true});else if(!pop.open)fr.querySelector('.ac-btn:not([hidden]),h1')?.focus({preventScroll:true})}
 if(say&&s.sound)speak(s.page==='home'&&section!=='home'?fr.querySelector('.'+section+' h2')?.textContent:undefined);
 reviewer();
};
refreshActivity=function(action,v,el){
 approved.refreshActivity(action,v,el);
 if(s.high&&action!=='p-text'&&action!=='p-voice'&&typeof reducedAfterAction==='function')reducedAfterAction(action)
};
document.addEventListener('focusin',e=>{if(s.method==='scan'&&e.target.matches('button:not(.pad),summary,textarea')&&!e.target.closest('#review-tools'))scanTarget=e.target});
document.removeEventListener('keydown',keyDown,true);
document.addEventListener('keydown',e=>{
 if(e.code==='Space'&&e.target.matches('textarea,input,select'))return;
 if(e.target.closest('#review-tools')&&e.code!=='F8')return;
 keyDown(e)
},true);
render({top:true,read:true})
