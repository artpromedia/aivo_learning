function arrival(){
 const me='Alex',teen=s.age==='teen';
 switch(s.route){
 case 'signin':return fullpage('<section class="hero j-sign">'+
 '<img class="scenery" src="'+worldURL(s.world)+'" alt="">'+
 '<div class="hcopy">'+bot('nova')+'<h1 tabindex="-1" id="focushead">'+textByAge('Hi, Alex!','Welcome, Alex!','Welcome back, Alex.')+'</h1><div class="brow">'+caption(textByAge('Tap your picture.','Choose your picture to sign in.','Select your profile to sign in.'))+btn('listen',icon('sound'),'listen','','Hear again')+'</div>'+
 btn('go','<span class="profile-pic">'+prop(0)+'</span><span>'+me+'</span>'+icon('next',26),'primary profile-go','pin','Sign in as Alex')+'</div></section>'+row(action('get','I need a different picture','people','soft')),'j-entry');
 case 'pin':return fullpage(card('<div class="j-user">'+prop(0)+'<div><h1 tabindex="-1" id="focushead">'+(early()?'My PIN':'Enter your PIN')+'</h1><div class="intro">'+caption(pinLine||'Use the demo PIN. It is 1, 2, 3, 4.')+'</div></div>'+btn('listen',icon('sound'),'listen','','Hear again')+'</div>'+
 '<div class="pin-display" role="status" aria-label="'+pinEntry.length+' of 4 digits entered">'+[0,1,2,3].map((i)=>'<span aria-hidden="true" class="'+(pinEntry[i]?'filled':'')+'"></span>').join('')+'</div>'+
 grid([1,2,3,4,5,6,7,8,9,'erase',0,'enter'].map(k=>btn('digit',k==='erase'?icon('erase',30):k==='enter'?icon('next',27):k,k==='enter'?'primary':'soft',k,k==='erase'?'Delete a digit':k==='enter'?'Sign in':String(k))),3,'j-pad')+
 row(to('signin','Go back','back','soft'),action('digit','Clear','undo','soft','clear')),'j-pin'),'j-lock');
 case 'interests':{
 const choices=worlds.map(w=>btn('interest','<img src="'+worldURL(w)+'" alt=""><span>'+(s.world===w?icon('check',21):'')+w+'</span>','j-picture',w,w,pressed(s.world===w)));
 return surface(textByAge('My world','Choose your world','Choose a theme'),textByAge('Pick a picture.','Choose a picture you like. You can change it later.','Choose the setting for your activities.'),card(grid(s.high?choices.slice(worldPage*2,worldPage*2+2):choices,2,'j-worlds')+row(s.high?action('worldpage',worldPage?'Back':'More',worldPage?'back':'next','soft'):'',major('meet',early()?'Next':'Meet my tutors'))))
 }
 case 'meet':{
 const t=roster[s.met], people=Object.keys(roster);
 return surface(textByAge('My tutors','Meet your tutors','Your tutors'),textByAge('Pick a tutor.','Choose a tutor to hear their voice.','Select a tutor to hear their introduction.'),card(grid((s.high?people.slice((s.metPage||0)*2,(s.metPage||0)*2+2):people).map(id=>btn('meet',bot(id)+'<b>'+roster[id].name+'</b><small>'+roster[id].subject+'</small>','friend j-person',id,roster[id].name,pressed(s.met===id))),s.high?2:4,'meet-grid')+
 '<div class="j-quote"><b>'+t.name+'</b><p>'+caption(t.promise)+'</p>'+btn('promise',icon('sound'),'listen','','Hear '+t.name)+'</div>'+
 row(s.high?action('metpage',s.metPage?'Back':'More','people','soft'):'',major('preferences','Next'))),s.met)
 }
 case 'preferences':return surface(textByAge('How I answer','How do you like to answer?','Choose an input method'),textByAge('Try a way to answer.','Choose one. You can change it later.','You can change this in Settings.'),card(grid(Object.keys(methods).map((v,i)=>btn('pref',picture(['hand','path','card','eye'][i],methods[v]),'soft pref-option',v,'',pressed(s.pref===v))),2)+
 '<p class="j-note">'+methodNotes[s.pref]+'</p>'+row(action('settings','More supports','settings','soft'),action('begin',textByAge('Explore','Start Discovery','Start Discovery'),'play','primary'))),'nova','j-medium')
 }
}
function doDigit(v){
 if(v==='erase')pinEntry=pinEntry.slice(0,-1);
 else if(v==='clear')pinEntry='';
 else if(v==='enter'){
  if(pinEntry==='1234'){pinEntry='';s.inApp=true;if(!s.introduced){seed('first');defaults();go('interests')}else go('home');return}
  pinLine=pinEntry.length<4?'Enter four numbers. The demo PIN is 1, 2, 3, 4.':'Try again. The demo PIN is 1, 2, 3, 4.';pinEntry='';announce(pinLine);refresh('#focushead',true);return
 }else if(pinEntry.length<4)pinEntry+=v;
 const el=$('.pin-display');el.setAttribute('aria-label',pinEntry.length+' of 4 digits entered');[...el.children].forEach((x,i)=>x.className=pinEntry[i]?'filled':'');announce(pinEntry.length===4?'PIN ready. Choose Sign in.':pinEntry.length+' digits entered.')
}
document.addEventListener('keydown',e=>{
 if(pop.open||e.target.closest('#review-tools')||e.target.matches('textarea,input,select'))return;
 if(s.route==='pin'&&$('.pin-display')){
 if(/^[0-9]$/.test(e.key)||e.key==='Backspace'){e.preventDefault();doDigit(e.key==='Backspace'?'erase':e.key)}
 if(e.key==='Enter'&&!e.target.closest('button')){e.preventDefault();doDigit('enter')}
 }
 if(e.key==='Escape'&&helpers.includes(s.route))popPage()
});
function arrivalAction(cmd,v){
 switch(cmd){
 case 'digit':return doDigit(v);
 case 'interest':s.world=v;return refresh(cue(v));
 case 'worldpage':worldPage=1-worldPage;return refresh('[data-cmd=interest]');
 case 'metpage':s.metPage=s.metPage?0:1;return refresh(s.route==='tutors'?'[data-cmd=tutor]':'[data-cmd=meet]');
 case 'meet':s.met=v;refresh('[data-cmd=meet]'+cue(v));if(s.sound)readMarked($('.j-quote [data-say]'));return;
 case 'promise':return readMarked($('.j-quote [data-say]'));
 case 'pref':s.pref=v;refresh('[data-cmd=pref]'+cue(v));if(s.sound)speak(methodNotes[v]);return;
 case 'begin':s.method=s.pref;s.introduced=true;return go('discovery',{fresh:true});
 default:return false
 }}
