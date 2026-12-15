'use strict';
const journeyTasks=['discovery','entry','lesson','recall','helpwork','classwork','quiz','echo'];
const arrivalKeys=['signin','pin','interests','meet','preferences','discovery','handback'];
const helpers=['settings','board','calm','adult','break','idle','exit'];
const reviewStates3={normal:'Normal use',first:'First visit',done:'All done',loading:'Loading',error:'Something went wrong',offline:'Offline',calm:'Calm mode'};
let previewState='normal',beforeScene=null,pinEntry='',pinLine='',alertStatus='ready',boardPage=0,boardPhrase='',awake=false,worldPage=0;
let simKey='',sandboxScene=null,posting=false,fileshot='',tempUrl='',previousRoute='';
const flow={head,footer,home,handle,stage,dialog,bot,workPic,lessonFor,settings,render,showMessageBoard,speak,hero};
roster.echo={name:'Echo',subject:'Communication',color:'#10B981',tint:'#ECFDF5',ink:'#076748',promise:'You can use pictures, words or your voice.',art:0};
Object.assign(icons,{
 back:'<path d="M20 12H4m7-7-7 7 7 7"/>',next:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
 exit:'<path d="M10 3H4v18h6m4-14 5 5-5 5M9 12h10"/>',
 save:'<path d="M12 2v14m-5-5 5 5 5-5M3 16v5h18v-5"/>',
 photo:'<rect x="2" y="6" width="20" height="15" rx="3"/><path d="M7 6l2-3h6l2 3"/><circle cx="12" cy="13" r="4"/>',
 pencil:'<path d="M4 15 16 3q1-1 2 0l3 3q1 1 0 2L9 20l-6 1zM14 5l5 5M5 15l4 4"/>',
 folder:'<path d="M3 5h7l3 3h8v12H3z"/>',
 undo:'<path d="M4 9h11a6 6 0 0 1 0 12m-6-6-6-6 6-6"/>',
 person:'<circle cx="12" cy="7" r="4"/><path d="M3 21a9 9 0 0 1 18 0"/>',
 key:'<circle cx="8" cy="9" r="5"/><path d="m12 12 8 8m-4-4 3-3m-1 5 3-3"/>',
 erase:'<path d="M9 5h12v14H9l-7-7 7-7Zm3 4 6 6m0-6-6 6"/>',
 offline:'<path d="m3 3 18 18M3 9q2-2 4-2m4-1q7-1 11 3M6 13q2-2 5-2m-2 6q3-3 6 0M12 20h.01"/>',
 card:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 9h8m-8 5h5"/>'
});
bot=function(id,state='idle'){
 if(id==='echo')return flow.bot('nova',state).replace('class="bot ','class="bot echo-art ').replace('</span>',state==='idle'?'<i>'+icon('mic',24)+'</i></span>':'</span>');
 return flow.bot(id,state)
};
const textByAge=(a,b,c)=>s.age==='early'?a:s.age==='teen'?c:b;
const picture=(i,l)=>icon(i,25)+'<span>'+l+'</span>';
const action=(cmd,text,ico='',style='outline',value='',opt='')=>btn(cmd,ico?picture(ico,text):text,style,value,'',opt);
const to=(key,label,pic,cl='outline')=>action('go',label,pic,cl,key);
const major=(key,label,pic='next')=>to(key,label,pic,'primary');
const row=(...items)=>'<div class="j-row">'+items.join('')+'</div>';
const grid=(items,cols=2,extra='')=>'<div class="j-grid '+extra+'" style="--cols:'+cols+'">'+items.join('')+'</div>';
const card=(body,cls='')=>'<section class="panel j-card '+cls+'">'+body+'</section>';
const titleBar=(h,line='',id='nova',pic=true)=>'<div class="welcome j-heading">'+(pic?bot(id):'')+'<div class="hello"><h1 id="focushead" tabindex="-1">'+esc(h)+'</h1>'+(line?'<div class="intro">'+caption(line)+'</div>':'')+'</div>'+(line?btn('listen',icon('sound',24),'listen','','Hear again'):'')+'</div>';
const surface=(h,line,body,id='nova',cls='')=>'<main class="wrap landing j-surface '+cls+'">'+titleBar(h,line,id)+body+'</main>';
const goTile=(key,h,sub,art,more='')=>btn('go',art+'<span class="j-txt"><b>'+h+'</b>'+(sub?'<small>'+sub+'</small>':'')+'</span>'+icon('next',21),'j-tile soft '+more,key);
const fullpage=(body,cl='')=>'<main class="wrap landing j-center '+cl+'">'+body+'</main>';
const announce=message=>{$('#live').textContent=message};
const firstFocus=()=>document.querySelector('#focushead');
const hasTask=()=>journeyTasks.includes(s.route);
const authLocked=()=>!s.inApp||['signin','pin','handback'].includes(s.route);
function defaults(){
 if(!s.route)Object.assign(s,{route:'signin',inApp:false});
 s.sessions??={};s.history??=[];s.activityDone??={};s.where??='nova';s.way??='normal';s.problem??='';s.notes??='';s.canvas??=[];s.artId??=0;s.picked??=null;s.runStamp??=0;s.met??='nova';s.pref??='tap';s.method??='tap';s.tour??=false;s.palette??=0;
 s.works.forEach((w,i)=>w.uid??='sample'+i);
}
function who(){
 if(s.route==='project')return 'nova';if(s.page==='lesson')return activeSpec(s.id).tutor;
 if(s.route==='complete')return s.receipt?.id||s.id;
 if(['meet','tutors','path'].includes(s.route))return s.route==='meet'?s.met:s.where;
 if(s.route==='calm')return 'harmony';
 if(['homework','classwork'].includes(s.route))return 'sage';
 if(arrivalKeys.includes(s.route))return 'nova';return s.id
}
function activeSpec(id){
 if(s.page==='lesson'&&s.route!=='lesson'&&s.route!=='project'){
 let sess=s.sessions[s.route];
 return journeySpec(s.route==='helpwork'?'homework':s.route,s.age,sess?.world||s.world,{id:s.id,problem:s.problem,photo:!!fileshot})
 }
 const w=s.runs[id]?.world||s.world;
 return registerLesson(flow.lessonFor(id,w,s.age),s.age,w)
}
function memoryKey(){return s.route==='lesson'?s.id:s.route}
function newSession(k,fresh=false){
 const pool=k==='lesson'?s.runs:s.sessions, key=k==='lesson'?s.id:k;
 if(fresh||!pool[key]||pool[key].ended)pool[key]=makeRun();
 pool[key].started=true;
 if(k==='lesson')s.done=s.done.filter(id=>id!==s.id)
}
function resetReview(){previewState='normal';beforeScene=null;simKey='';sandboxScene=null}
function go(k,opts={}){
 if(!catalogue[k])return;
 const leaving=s.route;
 if(leaving==='calm'&&k!=='calm'&&!opts.overlay&&!opts.back&&s.quietBefore){Object.assign(s,s.quietBefore);delete s.quietBefore}
 if(!opts.preview){resetReview();reviewExpanded=false}
 if(opts.overlay&&k!==leaving)s.history.push({k:leaving,calm:s.calm,sound:s.sound,adult:alertStatus,phrase:boardPhrase,pair:boardPage});
 else if(!opts.back&&!opts.overlay)s.history=[];
 stopSpeech();stopVoice();closePop(false);inputStatus='';$('#live').textContent='';
 if(k==='signin'||k==='handback'){s.inApp=false;pinEntry='';pinLine=''}
 if(k==='pin'&&!opts.back){pinEntry='';pinLine=''}
 if(k==='home'&&s.done.includes(s.id))s.id=ids.find(v=>!s.done.includes(v))||s.id;
 if(k==='home'&&!opts.back)s.inApp=true;
 if(k==='adult'&&!opts.back)alertStatus='ready';
 if(k==='board'&&!opts.back){boardPhrase='';boardPage=0}
 if(k==='calm'&&!opts.back){awake=false;s.quietBefore={sound:s.sound,calm:s.calm};setCalm(true)}
 if(k==='interests')worldPage=0;
 if(k==='preferences'&&!opts.back)s.pref=s.method;
 if(k==='project'&&!opts.back)s.picked=null;
 if(k==='helpwork'&&!s.problem&&!fileshot)s.problem='I have 12 shells. I share them between 3 friends.';
 s.route=k;s.page=hasTask()||k==='project'?'lesson':k==='complete'?'complete':'home';
 if(hasTask())newSession(k,opts.fresh);
 section=({'plan':'plan','tutors':'tutors','path':'tutors','work':'things','artifact':'things','recognition':'things','homework':'plan','projects':'plan'})[k]||(['home'].includes(k)?'home':'');
 previousRoute=leaving;render({top:true,read:true,focus:opts.startup?null:'#focushead'})
}
function popPage(){
 const prev=s.history.pop();
 if(s.route==='calm'&&s.quietBefore){s.calm=s.quietBefore.calm;s.sound=s.quietBefore.sound;delete s.quietBefore}
 if(prev){alertStatus=prev.adult;boardPhrase=prev.phrase;boardPage=prev.pair;go(prev.k,{back:true})}
 else go(s.inApp?'home':'signin')
}
function panelBack(label='Go back'){return action('back',label,'back','soft')}
function refresh(q,read=false){render({focus:q,read})}
function cue(v){return '[data-v="'+CSS.escape(v)+'"]'}
function notes(content){return '<p class="j-note">'+content+'</p>'}
function trySave(){saveState();return storeError?'I could not save this change.':'Saved in this tab.'}
