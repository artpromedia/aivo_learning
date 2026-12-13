const adultModes={ready:'Ready',sending:'Sending',sent:'Sent',queued:'Queued',unavailable:'Nobody available'};
const supportNotes={
 ready:['I need help','Please come sit with me.','hand'],
 sending:['Sending','Your adult has not confirmed yet.','path'],
 sent:['Sent','The message reached your adult’s device. They may not have seen it yet.','check'],
 queued:['Waiting to send','Your adult has not received the message. Find an adult nearby.','offline'],
 unavailable:['No adult is available','No one received your request. Show this screen to an adult nearby.','people']
};
function readMarked(node,force=false){
 if(!node)return;
 stopSpeech();const text=node.textContent;
 const missing=()=>{const n=$('#voiceinfo');if(n)n.textContent='Voice is unavailable. You can show these words.'};
 if(!window.speechSynthesis){missing();return}
 let spoken='',words=[];
 node.innerHTML=text.split(/(\s+)/).map(part=>{const from=spoken.length;spoken+=part;if(!part.trim())return part;words.push([from,spoken.length]);return '<span class="word">'+esc(part)+'</span>'}).join('');
 const u=speech=new SpeechSynthesisUtterance(text);u.lang='en-US';u.rate=s.speed||(early()?.82:.93);
 const spans=[...node.querySelectorAll('.word')];
 u.onboundary=e=>spans.forEach((x,i)=>x.classList.toggle('speaking',words[i][0]<=e.charIndex&&e.charIndex<words[i][1]));
 u.onend=()=>{spans.forEach(x=>x.classList.remove('speaking'));if(speech===u)speech=null};
 u.onerror=()=>{missing();u.onend()};speechSynthesis.speak(u)
}
function dialogPage(h,line,body,ico,cls=''){
 return fullpage(card('<div class="j-modal-title">'+icon(ico,37)+'<h1 tabindex="-1" id="focushead">'+h+'</h1>'+btn('listen',icon('sound'),'listen','','Hear again')+'</div><div class="j-modal-copy">'+caption(line)+'</div>'+body,'j-modal '+cls))
}
function adultPage(){
 const [h,msg,pic]=supportNotes[alertStatus];
 const test=alertStatus!=='ready';
 return dialogPage(test?'Practice · '+h:h,test?'No message was sent. '+msg:msg,'<div class="j-signal">'+icon('hand',60)+'<b>Please come sit with me.</b></div>'+
 notes(test?'This is a sample. Show this screen to an adult nearby.':'Show this screen to an adult. This demo does not send messages.')+
 row(action('call','Say it aloud','sound','primary'),panelBack())+
 row(test?(alertStatus==='sending'?action('adultstate','Show sample result','next','outline','sent'):action('adultstate','Back to request','back','soft','ready')):action('adultstate','Try a practice request','hand','outline','sending'))+
 '<p id="voiceinfo" role="status"></p>',pic)
}
function quietPage(){
 const tools={look:['Look at one thing.','Choose one thing you can see. Notice its shape.', 'eye'],breathe:['Breathe at your own pace.','Breathe in gently. Breathe out when you want to.', 'leaf'],rest:['Rest here.','You can stay here as long as you like.', 'calm']};
 const a=tools[s.quietTool]||tools.rest;
 return dialogPage(textByAge('Calm','Calm corner','Quiet space'),a[0],'<div class="j-quiet">'+icon(a[2],90)+'<p>'+esc(a[1])+'</p></div>'+
 row(...Object.keys(tools).filter(k=>k!==(s.quietTool||'rest')).map(k=>action('tool',{look:'Look',breathe:'Breathe',rest:'Rest'}[k],tools[k][2],'soft',k)))+
 row(panelBack('Go back'),action('stayquiet','Keep calm mode','calm','outline')),'calm','j-soothe')
}
function boardPageView(){
 const pairs=s.high?boardPairs[boardPage]:boardPairs.flat();
 return surface('Talk board',textByAge('Pick a picture.','Choose a message to show or say.','Select a message. You control when it is spoken.'),
 card('<div id="aac-words" role="status">'+esc(boardPhrase||'Choose a message.')+'</div>'+
 grid(pairs.map(([i,n,phrase])=>btn('boardmsg',icon(i,42)+'<span>'+n+'</span>','soft pref-option j-message',phrase,n,pressed(boardPhrase===phrase))),s.high?2:5,'j-pairs board-cols')+
 (s.high?row(action('msgpage','Previous','back','soft','-1'),action('msgpage','More messages','next','soft',1)):'')+
 row(panelBack(),action('emptymsg','Clear','undo','soft','',boardPhrase?'':'disabled'),action('saymsg','Say it','sound','primary','',boardPhrase?'':'disabled'))+
 '<p id="voiceinfo" role="status"></p>'),'nova','j-board')
}
function settingsPage(){
 const opt=(k,name)=>btn('preftoggle','<span>'+name+'</span><b>'+((k==='simpler'?s.high:s[k])?'On':'Off')+'</b>','opt',k,'',pressed(k==='simpler'?s.high:s[k]));
 const activeSpeed=s.speed?String(s.speed):'usual';
 const method=s.method==='scan'?switchHelp():methodNotes[s.method];
 const scan=s.method==='scan'?'<h3>Switch key</h3>'+choices('scanpref-key',{Space:'Space',F8:'F8'},s.switchKey)+'<h3>How I choose</h3>'+choices('scanpref-mode',{hold:'Press and hold',steps:'Move and choose'},s.scanType)+(s.scanType==='hold'?'<h3>How long I hold</h3>'+choices('scanpref-hold',{'400':'0.4 s','600':'0.6 s','1000':'1 s'},String(s.holdMs),'three'):''):'';
 return fullpage(card('<div class="j-modal-title">'+icon('settings',32)+'<h1 id="focushead" tabindex="-1">My supports</h1>'+btn('back',icon('close'),'round','','Close settings')+'</div>'+
 '<div class="j-example"><div>'+caption(textByAge('This is my voice.','I can change how I learn.','I can adjust how I use the Studio.'))+'</div>'+btn('listen',icon('sound'),'listen','','Preview voice')+'</div>'+
 '<div class="options">'+opt('sound','Read aloud')+'</div><h3>Reading speed</h3>'+choices('speed',{'0.7':'Slower',usual:'Usual','1.1':'Faster'},activeSpeed,'three')+
 '<div class="options">'+opt('big','Larger text')+opt('readable','Plain font')+(s.age==='teen'?opt('simpleArt','Less artwork'):'')+opt('calm','Calm mode')+opt('simpler','Show fewer choices')+opt('confirm','Ask before I send')+'</div>'+
 '<h3>How I answer</h3>'+choices('inputmethod',methods,s.method)+'<p class="j-note">'+method+'</p>'+scan+
 '<div class="j-example"><span>'+esc(s.demoAnswer?'You moved the leaf.':'Move the leaf to the box.')+'</span><div class="j-try">'+btn('trymove',icon('leaf',33),s.pickLeaf?'soft selected':'soft','','Leaf',pressed(!!s.pickLeaf))+
 btn('tryplace',s.demoAnswer?icon('leaf',32)+icon('check',20):icon('folder',33),'soft','','Box')+'</div></div>'+
 row(action('back','Done','check','primary'),s.inApp?action('exit','Leave My Studio','exit','soft'):'')+'<div id="voiceinfo" role="status"></div>','j-modal j-settings'))
}
function savePlace(){
 const k=s.savedRoute||'lesson',p=k==='lesson'?s.runs[s.id]:s.sessions[k];
 if(k==='project')return s.notes||'Your picture is here.';
 if(p?.a){const l=k==='lesson'?spec():journeySpec(k==='helpwork'?'homework':k,s.age,p.world,{id:s.id,problem:s.problem});const b=l.beats[p.i];return answerLabel(b,p.a)||b.config.prompt}
 return 'You can return to this activity.'
}
function helpPage(){
 const back=panelBack('Keep going');
 switch(s.route){
 case 'calm':return quietPage();
 case 'adult':return adultPage();
 case 'board':return boardPageView();
 case 'settings':return settingsPage();
 case 'break':return dialogPage('Take a break',textByAge('Rest here.','Rest here as long as you like.','Take as much time as you need.'),'<div class="j-signal">'+icon('pause',68)+'</div>'+row(action('back','Keep going','play','primary'),action('endsave','Save and stop','bookmark','outline'))+row(action('checkin','Check in with me','heart','soft')),'pause');
 case 'idle':return dialogPage('Are you OK?','You can keep going, take a break or get help.',row(action('back','Keep going','play','primary'),action('break','Take a break','pause','outline')),'heart');
 case 'saved':return dialogPage(storeError?'Keep this tab open.':'Your work is paused.',storeError?'I could not save this change.':'You can come back to it in this tab.',card('<h2>'+icon('bookmark')+esc(catalogue[s.savedRoute||'lesson'].name)+'</h2><p>'+esc(savePlace())+'</p>')+row(major('home','My Studio','home'),to(s.savedRoute||'lesson','Continue','play')),'bookmark');
 case 'exit':return dialogPage('Leave My Studio?',storeError?'I could not save this change. You can go back.':'Your work stays in this tab.',row(action('leave','Leave','exit','primary'),panelBack('Stay here')),'exit');
 case 'handback':return dialogPage('All done',textByAge('Give this to your adult.','Please give the device to your adult.','Return the device to your adult.'),'<div class="j-signal">'+icon('adult',66)+'</div>'+row(major('signin','Sign in','key')),'lock')
 }}
const shortSettings=settings;
settings=function(){
 shortSettings();
 const details=action('allsettings','All supports and previews','settings','outline');
 const exit=s.inApp?action('exitsettings','Leave My Studio','exit','soft'):'';
 pop.querySelector('.popbody').insertAdjacentHTML('afterbegin',details);
 pop.querySelector('.actions').insertAdjacentHTML('beforeend',exit);
 if(s.method==='scan')pop.querySelector('.popbody p').textContent=switchHelp()
};
function supportAction(cmd,v,el){
 switch(cmd){
 case 'allsettings':closePop(false);return go('settings',{overlay:true});
 case 'exitsettings':closePop(false);return go('exit',{overlay:true});
 case 'settings':if(s.route==='settings')return popPage();return settings();
 case 'exit':case 'break':case 'calm':case 'get':case 'aac':{
 if(pop.open)return flow.handle(cmd,v,el);
 const key={get:'adult',aac:'board'}[cmd]||cmd;
 if(key===s.route)return popPage();
 if(cmd==='break')s.savedRoute=hasTask()||s.route==='project'?s.route:s.savedRoute||'lesson';
 if(key==='calm')s.quietTool='rest';
 return go(key,{overlay:true})
 }
 case 'back':return popPage();
 case 'checkin':return go('idle',{overlay:true});
 case 'adultstate':alertStatus=v;return render({top:true,focus:'#focushead',read:true});
 case 'call':if(!pop.open)return readMarked($('.j-signal b'));return flow.handle(cmd,v,el);
 case 'tool':s.quietTool=v;return refresh('#focushead');
 case 'stayquiet':s.quietBefore={sound:false,calm:true};return popPage();
 case 'boardmsg':s.activityDone.board=true;boardPhrase=v;return refresh('[data-cmd=boardmsg]'+cue(v));
 case 'msgpage':boardPage=(boardPage+(+v)+boardPairs.length)%boardPairs.length;return refresh('[data-cmd=boardmsg]');
 case 'emptymsg':boardPhrase='';return refresh('[data-cmd=boardmsg]');
 case 'saymsg':return readMarked($('#aac-words'));
 case 'preftoggle':{
 if(v==='calm')setCalm(!s.calm);else if(v==='simpler')s.high=!s.high;else s[v]=!s[v];
 refresh('[data-cmd=preftoggle]'+cue(v));if(v==='sound'&&s.sound)readMarked($('[data-say]'));
 return
 }
 case 'speed':s.speed=v==='usual'?0:Number(v);refresh('[data-cmd=speed]'+cue(v));return readMarked($('[data-say]'));
 case 'inputmethod':case 'scanpref-key':case 'scanpref-mode':case 'scanpref-hold':{
 const field={inputmethod:'method','scanpref-key':'switchKey','scanpref-mode':'scanType','scanpref-hold':'holdMs'}[cmd];
 s[field]=field==='holdMs'?Number(v):v;if(field==='method')s.pref=v;return refresh('[data-cmd='+cmd+']'+cue(v))
 }
 case 'trymove':s.pickLeaf=!s.pickLeaf;s.demoAnswer=false;return refresh('[data-cmd=tryplace]');
 case 'tryplace':if(!s.pickLeaf){announce('Choose the leaf first.');return}
 if(s.confirm)return dialog('try','Move the leaf?','<div class="j-signal">'+icon('leaf',48)+'</div>',action('close','Change it','back','soft')+action('trysend','Move it','check','primary'));
 case 'trysend':closePop(false);s.pickLeaf=false;s.demoAnswer=true;return refresh('[data-cmd=trymove]');
 case 'endsave':s.savedRoute=s.savedRoute||'lesson';return go('saved');
 case 'leave':clearUpload();s.problem='';s.history=[];s.inApp=false;boardPhrase='';return go('handback');
 default:return false
 }}
