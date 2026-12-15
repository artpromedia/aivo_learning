'use strict'
const $=q=>document.querySelector(q),frame=$('#frame'),pop=$('#overlay'),live=$('#live')
let cfg,task,p={},pick=false,locationId=null,offset=0,rung=0,sound=true,quiet=false,phrase=null,dlg='',source='',receipt=false,tts=null,started=false,pointer=null
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const sym=()=>'<span class="slot" aria-hidden="true" lang="en">'+cfg.symbolFrame+'</span>'
const b=(id,html,cls='soft',attrs='')=>'<button type="button" data-x="'+id+'" class="'+cls+'" '+attrs+'>'+html+'</button>'
const tools=all=>'<div class="navtools">'+b('calm',icon('calm')+(quiet?'Calm on':'Calm'),'calmbtn','aria-pressed="'+quiet+'"')+b('adult',icon('people')+'Get my adult')+b('board',icon('review')+'Talk board','outline')+(all?b('break',icon('pause')+'I need a break')+b('stuck',icon('help')+'I’m stuck'):'')+'</div>'
const words=s=>s.split(/(\s+)/).map(w=>w.trim()?'<span class="word">'+esc(w)+'</span>':w).join('')
function cancel(){tts=null;window.speechSynthesis?.cancel();document.querySelectorAll('.word').forEach(w=>w.style.backgroundColor='')}
function speak(el,lang,force=false){
 cancel();if(!el||(!force&&!sound))return
 const unavailable=()=>{let m=el.closest('.popbody,.speech')?.querySelector('.modnote');if(m)m.textContent=lang==='es'?'No hay voz disponible. Puedes mostrar este mensaje.':'Voice is unavailable. You can read the words here.'}
 if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return unavailable()
 const all=Array.from(el.querySelectorAll('.word')),text=el.textContent,utter=new SpeechSynthesisUtterance(text)
 let k=0;const offsets=all.map(w=>{const j=text.indexOf(w.textContent,k);k=j+w.textContent.length;return j})
 utter.lang=lang==='es'?'es-US':'en-US';utter.rate=lang==='es'?1:+p.speed;tts=utter
 function highlight(i){all.forEach((w,j)=>{w.style.backgroundColor=i===j?'#ffe393':'';w.style.borderRadius='4px'})}
 utter.onboundary=e=>{if(tts===utter&&e.name!=='sentence')highlight(offsets.findLastIndex(i=>i<=e.charIndex))}
 utter.onend=()=>highlight(-1);utter.onerror=e=>{highlight(-1);if(tts===utter&&!['canceled','interrupted'].includes(e.error))unavailable()}
 window.speechSynthesis.speak(utter)
}
const focus=x=>{let el=[...(pop.open?pop:frame).querySelectorAll('button')].find(n=>n.dataset.x===x);if(el)el.focus()}
function post(){parent.postMessage({kind:'receipt',record:locationId===null?null:{taskId:task.taskId,slot:task.slot,template:task.template,action:'place',markerId:task.markerId,tickIndex:locationId,supportRung:['none','wait','cue','partial','full'][rung],status:receipt?'local-preview':'editing'}},location.origin)}
function render(focusId){
 document.body.dataset.method=p.method;document.body.dataset.age=task.register;document.body.className=(p.size!=='regular'?'magnified ':'')+(quiet?'is-calm ':'')+(p.font==='readable'?'readable':'')
 document.documentElement.style.fontSize={regular:'100%',large:'116%',xl:'128%'}[p.size]
 const labels=['Start','Watch','Together','My turn','Extra','Show'],t=roster[task.tutor],caption=task.tutorLines[0]
 frame.innerHTML='<header class="top"><div class="wrap nav"><div class="logo"><img src="aivo.png" alt="Aivo Learning"></div><div class="identity"><strong>'+t.name+' · '+t.subject+'</strong><small>'+t.promise+'</small></div><div class="spacer"></div>'+b('sound',icon(sound?'sound':'mute'),'round','aria-label="Read aloud" aria-pressed="'+sound+'"')+b('settings',icon('settings'),'round','aria-label="My settings"')+b('lock',icon('adult')+'<span>Adult view</span>','soft adult','aria-label="Adult view"')+'</div><div class="promise">'+t.name+' · '+t.subject+'<br>'+t.promise+'</div>'+tools(false)+'</header>'+
 '<main class="lesson wrap"><ol class="path" aria-label="Lesson path">'+labels.map((v,i)=>'<li class="'+(i<5?'past':'current')+'" '+(i===5?'aria-current="step"':'')+'><span>'+(i<5?icon('check',20)+'<span class="sr">Done</span>':'6')+'</span><b>'+v+'</b></li>').join('')+'</ol><div class="studioGrid"><section class="coach" aria-label="Tutor">'+(task.register==='teen'?'':bot(task.tutor))+'<div class="speech"><div class="speaker"><b>'+t.name+'</b>'+b('replay',icon('sound'),'listen','aria-label="Read again"')+'</div><p id="caption">'+words(caption)+'</p><div class="modnote" role="status"></div></div></section><section class="panel stage" aria-labelledby="topic" id="play"></section></div></main>'+
 '<footer class="foot"><div class="wrap frow lessonbar">'+b('break',icon('pause')+'I need a break')+b('stuck',icon('help')+'I’m stuck','outline')+'<div class="spacer"></div>'+b('send','Check','primary checkbtn')+'</div></footer>'
 stage(focusId)
}
function stage(focusId){
 const n=task.intervals+1,cap=Math.min(n,parseInt(p.amount)||n),selected=locationId!==null
 const cue=pick?'Choose a dashed circle.':selected?'You can move the marker again.':p.method==='drag'?'Drag the marker to a dashed circle.':'Pick up the marker.'
 const status=selected?('Your marker is on '+task.tickLabels[locationId]+'.'):''
 let line='<div class="line" role="group" aria-label="Number line" style="--pad:'+50/n+'%;--n:'+n+'">'
 for(let i=0;i<n;i++){
 const active=i>=offset&&i<offset+cap,placed=locationId===i,txt=(placed?task.markerText:'')+(i===0||i===n-1?'<span class="endpt">'+(i===0?task.start:task.end)+'</span>':'')
 const name=task.tickLabels[i]+(placed?', marker here':'')
 line+=active?b('mark'+i,txt,'tick'+(placed?' placed':''),'aria-label="Place at '+name+'" aria-pressed="'+placed+'"'):'<span role="img" aria-label="'+name+'" class="tick passive'+(placed?' placed':'')+'">'+txt+'</span>'
 }
 line+='</div>'
 $('#play').innerHTML='<h2 id="topic">'+task.prompt+'</h2><p class="guide">'+cue+'</p>'+b('pick','<b>'+task.markerText+'</b>'+(pick?'Picked up':selected?'Move marker':'Pick up')+(p.symbols==='on'?sym():''),'outline marker'+(p.symbols==='on'?' symbol':''),'aria-pressed="'+pick+'" aria-label="'+(pick?'Put down':selected?'Move':'Pick up')+' '+task.spokenMarker+'"')+line+'<div class="moretools">'+(cap<n?b('page',icon('replay')+(offset+cap>=n?'First places':'More places')+(p.symbols==='on'?sym():''),'soft'+(p.symbols==='on'?' symbol':'')):'')+(selected?b('undo','Clear'):'')+'</div>'+(status?'<p>'+status+'</p>':'')
 frame.querySelector('[data-x=send]').textContent=receipt?'Review':'Check';post()
 if(focusId)focus(focusId)
}
function place(i){if(i<0||i>task.intervals)return;locationId=i;pick=false;receipt=false;stage('mark'+i);live.textContent='Your marker is on '+task.tickLabels[i]+'.'}
function modal(id){
 if(!pop.open)source=document.activeElement?.dataset.x||'pick'
 dlg=id;cancel();let title='',content='',first='back'
 const act=(name='Back to my work')=>b('back',name,'primary')
 if(id==='board'){
 const lang=p.lang,es=lang==='es';title=es?'Mi tablero':'Talk board';first='m0'
 content='<div lang="'+lang+'"><div id="say" role="status">'+(phrase===null?(es?'Elige un mensaje.':'Choose a message.'):words(cfg.board[lang][phrase]))+'</div><div class="modnote" role="status"></div><div class="boardrow">'+(phrase===null?'':b('adult',icon('adult')+(es?'Mostrar a un adulto':'Show my adult'),'outline'))+'</div><div class="board">'+cfg.board[lang].map((v,i)=>b('m'+i,sym()+'<span>'+v+'</span>','soft','aria-pressed="'+(phrase===i)+'"')).join('')+'</div></div>'
 }else if(id==='adult'){
 title='Get my adult';content='<div id="say" lang="'+(phrase===null?'en':p.lang)+'">'+words(phrase===null?'I need help.':cfg.board[p.lang][phrase])+'</div><p>No message was sent. Show this screen to an adult near you.</p>'+act()
 }else if(id==='break'){title='Take a break';content='<p>Your marker will stay here while this page is open.</p>'+act('I’m ready')}
 else if(id==='lock'){title='Adult view';content='<p>Adult sign-in is unavailable here. Ask your adult to use the review controls.</p>'+act()}
 else if(id==='settings'){title='My settings';content='<p>'+cfg.profile.filter(r=>['method','speed','size','amount'].includes(r[0])).map(r=>r[1]+' · '+r[3][p[r[0]]]).join('<br>')+'</p><p>An adult can change these settings.</p>'+b('sound',sound?'Stop reading aloud':'Turn on read-aloud')+act()}
 else if(id==='stuck'){
 title='A little help';content='<p>'+task.parallelHints[rung-1]+'</p>'+(rung>=2?'<div class="previewArt" role="img" aria-label="A separate example with two equal parts"><i></i><i></i></div>':'')+(rung<4?b('nextHint','Show me more','outline'):'')+act()
 }else if(id==='empty'){title='Place your marker';content='<p>Pick up the marker. Choose a circle on the line.</p>'+act()}
 else if(id==='confirm'){title='Keep this placement?';content='<p>Your marker is on '+task.tickLabels[locationId]+'.</p>'+b('finish','Keep it','primary')+b('back','Move it')}
 else{title='Your placement';content='<p>You placed '+task.spokenMarker+' on '+task.tickLabels[locationId]+'.</p><p>This preview cannot check your work. Nothing was sent.</p>'+act()}
 pop.innerHTML='<div class="pophead"><h2 id="heading" lang="'+(id==='board'?p.lang:'en')+'">'+title+'</h2>'+b('back',id==='board'&&p.lang==='es'?'Volver':'Back','soft again')+'</div><div class="popbody">'+content+tools(true)+'</div>'
 if(!pop.open)pop.showModal();pop.scrollTop=0;if(id==='board'&&phrase!==null){$('#say').tabIndex=-1;$('#say').focus()}else focus(first)
}
function closePop(){cancel();phrase=null;pop.close();dlg='';focus(source)}
pop.oncancel=e=>{e.preventDefault();closePop()}
function click(id){
 if(id==='back')return closePop()
 if(id==='sound'){sound=!sound;cancel();render('sound');if(pop.open)modal(dlg);else if(sound)speak($('#caption'),'en');return}
 if(id==='replay')return speak($('#caption'),'en',true)
 if(id==='calm'){quiet=!quiet;render('calm');if(pop.open){modal(dlg);focus('calm')}return}
 if(id==='pick'){pick=!pick;stage(pick?'mark'+offset:'pick');live.textContent=pick?'Choose a place.':'Marker released.';return}
 if(id==='page'){let cap=parseInt(p.amount)||4;offset=offset+cap>task.intervals?0:offset+cap;stage('mark'+offset);live.textContent='Available from '+task.tickLabels[offset]+'.';return}
 if(id.startsWith('mark')){if(!pick){focus('pick');$('.guide').textContent='Pick up the marker first.';live.textContent='Pick up the marker first.';return}return place(+id.slice(4))}
 if(id==='undo'){locationId=null;receipt=false;pick=false;stage('pick');return}
 if(/^m\d+$/.test(id)){phrase=+id.slice(1);modal('board');if(p.output==='on')speak($('#say'),p.lang,true);return}
 if(['stuck','nextHint'].includes(id)){rung=Math.min(4,rung+1);post();return modal('stuck')}
 if(id==='send'){if(locationId===null)return modal('empty');if(receipt)return modal('receipt');if(p.confirm==='on')return modal('confirm');id='finish'}
 if(id==='finish'){receipt=true;post();modal('receipt');stage();return}
 modal(id)
}
document.addEventListener('click',e=>{const id=e.target.closest('button')?.dataset.x;if(id)click(id)})
document.addEventListener('pointerdown',e=>{let b=e.target.closest('[data-x=pick]');if(!b)return;pointer={x:e.clientX,y:e.clientY,id:e.pointerId};b.setPointerCapture(e.pointerId)})
document.addEventListener('pointermove',e=>{if(pointer?.id!==e.pointerId)return;let dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;if(Math.hypot(dx,dy)>9){pointer.drag=true;let node=$('.marker');node.style.cssText='position:relative;z-index:4;pointer-events:none;transform:translate('+dx+'px,'+dy+'px)';document.querySelectorAll('.hot').forEach(n=>n.classList.remove('hot'));document.elementFromPoint(e.clientX,e.clientY)?.closest('button.tick')?.classList.add('hot')}})
document.addEventListener('pointerup',e=>{if(pointer?.drag){let zone=document.elementFromPoint(e.clientX,e.clientY)?.closest('button.tick');if(zone)place(+zone.dataset.x.slice(4));else stage('pick')}pointer=null})
document.addEventListener('pointercancel',()=>{if(pointer)stage('pick');pointer=null})
let down=null
document.addEventListener('keydown',e=>{
 const btns=[...(pop.open?pop:frame).querySelectorAll('button:not([disabled])')],i=btns.indexOf(document.activeElement)
 if(p.method==='scan'&&e.code===p.key){e.preventDefault();if(!e.repeat)down=performance.now();return}
 if(['ArrowLeft','ArrowRight'].includes(e.key)&&!pop.open&&pick&&document.activeElement?.classList.contains('tick')){
 const next=Number(document.activeElement.dataset.x.slice(4))+(e.key==='ArrowLeft'?-1:1)
 if(next>=0&&next<=task.intervals){e.preventDefault();const cap=parseInt(p.amount)||task.intervals+1;offset=Math.floor(next/cap)*cap;stage('mark'+next);return}
 }
 if(e.key.startsWith('Arrow')){e.preventDefault();btns[(i+(['ArrowRight','ArrowDown'].includes(e.key)?1:-1)+btns.length)%btns.length]?.focus()}
})
document.addEventListener('keyup',e=>{if(p.method!=='scan'||e.code!==p.key||down===null)return;e.preventDefault();const bs=[...(pop.open?pop:frame).querySelectorAll('button:not([disabled])')],idx=bs.indexOf(document.activeElement);if(performance.now()-down>=+p.hold&&idx>=0)bs[idx].click();else bs[(idx+1)%bs.length]?.focus();down=null})
window.addEventListener('blur',()=>down=null)
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==parent||e.data.kind!=='profile')return
 const next=e.data.profile;if(next.amount!==p.amount)offset=0;if(next.calm!==p.calm)quiet=next.calm==='on'
 p=next;if(!task)return;cancel();render();if(pop.open)modal(dlg);if(!started){started=true;speak($('#caption'),'en')}
})
Promise.all(['supports','example'].map(n=>fetch('gate1/'+n+'.json').then(r=>r.json()))).then(([a,t])=>{cfg=a;const axis=t.model.axis,marker=t.options[0],intervals=Math.round((axis.max-axis.min)/axis.step);
 task={...t,...cfg.exampleContext,tutorLines:t.stimulus,start:axis.min,end:axis.max,intervals,markerId:marker.id,markerText:marker.label,
 tickLabels:Array.from({length:intervals+1},(_,i)=>i===0?'the start, '+axis.min:i===intervals?'the end, '+axis.max:'mark '+i+' after '+axis.min)};if(parent===window){p={...Object.fromEntries(cfg.profile.map(([id,l,d])=>[id,d])),lang:cfg.language,key:'Space',hold:'550'};render();speak($('#caption'),'en')}else parent.postMessage({kind:'ready'},location.origin)}).catch(()=>{frame.innerHTML='<p>The activity could not open. Reload this page.</p><button onclick="location.reload()">Try again</button>'})
