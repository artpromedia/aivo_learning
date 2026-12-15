function makePlan(){
 const from=card('<h2>'+icon('book')+'From my teacher</h2>'+grid([goTile('classwork',early()?'Reading':'Classwork','Find the main idea',prop(1)),goTile('quiz',early()?'Halves':'Quiz','Make equal parts',prop(3))]));
 const you=card('<h2>'+icon('bulb')+textByAge('More choices','Choose an activity','Other activities')+'</h2>'+grid([goTile('recall','Review','Remember fourths',icon('replay')),goTile('homework','Homework help','Use a picture or type',icon('photo')),goTile('projects','Projects','Make your own scene',icon('gallery')),goTile('echo','Practice with Echo','Pictures, text or voice',bot('echo'))]));
 let paused=Object.keys(s.sessions).filter(k=>!s.sessions[k].ended&&s.sessions[k].started&&k!=='entry'&&k!=='discovery');
 if(s.canvas.length&&!s.projectSaved)paused.push('project');
 return surface(early()?'My plan':'Today’s plan',textByAge('Pick one.','You can choose what to work on.','Choose what to work on next.'),plan()+(paused.length?card('<h2>'+icon('bookmark')+'Continue</h2>'+grid(paused.map(k=>goTile(k,catalogue[k].name,'Saved in this tab',icon('bookmark'))))):'')+from+you)
}
function showTutors(){
 const people=Object.keys(roster);
 return surface('My tutors',textByAge('Pick a tutor.','Choose a tutor to see their path.','Select a tutor to view their activities.'),card(grid((s.high?people.slice(2*(s.metPage||0),2*(s.metPage||0)+2):people).map(id=>btn('tutor',bot(id)+'<b>'+roster[id].name+'</b><small>'+roster[id].subject+'</small>','friend j-person',id)),s.high?2:4,'meet-grid')+(s.high?row(action('metpage',s.metPage?'Back':'More','people')):'')))
}
function pathItems(id){
 const l=id==='echo'?null:spec(id);
 const list={
 nova:[['discovery','Sharing lunch',3],['lesson',l?.title,3],['recall','Remember fourths',3]],
 sage:[['discovery','Reading clues',1],['lesson',l?.title,1],['classwork','Reading for evidence',1]],
 harmony:[['discovery','Notice a sound',2],['lesson',l?.title,2],['calm','My quiet space',2]],
 echo:[['board','My messages',0],['echo','Practice a request',0],['project','Make a picture story',0]]
 }[id];
 return list.map(([k,label,pic])=>({k,label,pic,done:k==='lesson'?s.done.includes(id):k==='discovery'?s.introduced||s.day!=='first':!!s.activityDone[k]}))
}
function tutorJourney(){
 const t=roster[s.where],items=pathItems(s.where),i=items.findIndex(x=>!x.done);
 const path=items.map(({k,label,pic,done},j)=>{
 let state=done?'Done':j===i?'Now':'Later';
 return '<li class="'+state+'">'+btn('pathitem','<span class="step-dot">'+(done?icon('check',17):'')+'</span>'+(s.where==='echo'?icon(['board','mic','gallery'][j],38):prop(pic))+'<span class="pname"><b>'+esc(label)+'</b></span><span class="status">'+state+'</span>','row',k,'',state==='Now'?'aria-current="step"':'')+'</li>'
 }).join('');
 return surface(t.name+' · '+t.subject,t.promise,'<section class="panel plan"><h2>'+icon('path')+textByAge('My path','My learning path','Activities')+'</h2><ol>'+path+'</ol></section>'+row(to('tutors','All tutors','people')),s.where)
}
function choosePage(){
 switch(s.route){
 case 'home':return flow.home();
 case 'plan':return makePlan();
 case 'tutors':return showTutors();
 case 'path':return tutorJourney()
 }}
function homeLesson(id,fresh=false){
 if(!ids.includes(id))return;
 const ix=s.works.findIndex(w=>w.id===id&&!w.key);
 if(s.done.includes(id)&&!fresh&&ix>=0)return openWork(ix);
 s.id=id;
 if(fresh||!s.runs[id]?.started){s.entryFor=id;go('entry',{fresh:true})}
 else go('lesson')
}
function chooseAction(cmd,v){
 switch(cmd){
 case 'home':if(authLocked())return go('signin');return go('home');
 case 'jump':return go(v==='things'?'work':v);
 case 'tutor':s.where=v;return go('path');
 case 'pathitem':
 if(v==='lesson')return homeLesson(s.where);
 if(v==='calm'||v==='board')return go(v,{overlay:true});
 return go(v);
 case 'choose':case 'start':return homeLesson(v);
 case 'work':return openWork(Number(v));
 default:return false
 }}
