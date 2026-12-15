function lessonPage(){
 const project=s.route==='project',r=project?null:run(),l=project?{title:textByAge('Make a picture','My workspace','Project workspace')}:spec(),full=s.route==='lesson';
 const teacher=l.origin==='teacher';
 const intro='<div class="j-tasktitle">'+(teacher?'<span class="j-origin">'+icon('book',21)+' From my teacher · '+(s.route==='quiz'?'Quiz':'Classwork')+'</span>':'')+'<h1 id="focushead" tabindex="-1">'+esc(l.title)+'</h1></div>';
 const bar=full?'<h1 id="focushead" class="sr" tabindex="-1">'+esc(l.title)+', step '+(r.i+1)+' of 6</h1>'+path():intro;
 const tutor=project?'<section class="coach">'+bot(who())+'<div class="speech"><div class="speaker"><b>'+roster[who()].name+'</b>'+btn('listen',icon('sound'),'listen','','Hear again')+'</div>'+caption(projectLine())+'</div></section>':tutorPanel();
 let play=project?projectStage():flow.stage();
 if(s.route==='helpwork'){
 const input=fileshot?'<img src="'+fileshot+'" alt="Your homework photo">':s.problem&&r.i===0?'<p>'+esc(s.problem)+'</p>':'';
 if(input)play=play.replace('<div id="activity"','<div class="j-source">'+input+'</div><div id="activity"')
 }
 if(!full&&!project&&r.passed)play=play.replace('Tried</b>','Saved</b>').replace('Step complete</b>','Saved</b>');
 return '<main class="wrap lesson">'+bar+'<div class="studioGrid">'+tutor+play+'</div></main>'
}
function journeyFooter(){
 if(s.page!=='lesson')return flow.footer();
 const project=s.route==='project',r=project?{}:run();
 const last=!project&&r.i===spec().beats.length-1;
 const endName={entry:'Start',discovery:'My Studio'};
 const label=project?'Save work':r.passed?last?endName[s.route]||'Finish':'Next':s.route==='lesson'?gentle()?'Save choice':'Check':'Continue';
 return '<footer class="foot"><div class="wrap frow lessonbar">'+btn('break',labeled('pause','I need a break'),'calmbtn')+btn('hint',labeled('help','I’m stuck'),'soft stuck','','',r.passed?'disabled':'')+'<div class="spacer"></div>'+btn(project?'projectfinish':'advance',label,'primary checkbtn')+'</div></footer>'
}
function endActivity(){
 const r=run(),k=s.route,l=spec();r.ended=true;s.activityDone[k]=true;
 if(k==='entry'){s.entryFor=null;return go('lesson',{fresh:true})}
 if(k==='discovery'){s.introduced=true;return go('home')}
 if(k==='lesson')s.done=[...new Set([...s.done,s.id])];
 const obj={id:l.tutor,age:s.age,world:l.world,source:k,a:structuredClone(r.a),label:l.preview.product,step:structuredClone(beat()),text:answerLabel(beat(),r.a),steps:r.results.map(x=>x.what)};
 if(k!=='lesson')obj.key=k;
 if(k==='helpwork'){obj.step.config.context='';obj.text=obj.steps.join(' · ');clearUpload();s.problem=''}
 recordWork(obj);go('complete')
}
function checkNext(){
 const r=run(),b=beat();
 if(r.passed){
 if(r.i===spec().beats.length-1)return endActivity();
 Object.assign(r,{i:r.i+1,passed:false,hint:0,feedback:'',a:{},before:''});return go(s.route)
 }
 const out=evaluateBeat(b,r.a,r.hint);
 if(!out.ready){
 r.feedback=(b.primitive==='TeachBack'&&r.a.mode&&r.a.mode!=='pieces'?'Add your words first.':b.config.prompt)+' You can ask for help.';
 return render({top:true,read:true,focus:$('#ac-explanation')?'#ac-explanation':'.ac-btn'})
 }
 stopVoice();if(!s.confirm)return acceptStep();
 const save=s.route!=='lesson'||gentle();
 dialog('confirm',save?'Keep this choice?':'Ready to share?',workHTML(b,r.a)+'<p class="artifact">'+esc(out.what)+'</p>',btn('close','Change it','outline')+btn('submit',save?'Save':'Send','primary'))
}
function acceptStep(){
 const r=run(),b=beat(),out=evaluateBeat(b,r.a,r.hint);
 if(!out.ready)return;closePop(false);
 const l=spec(),ev={...out,id:l.tutor,primitive:b.primitive,i:r.i,before:r.before||'',gentle:gentle()};
 s.log.push(ev);
 if(out.met||gentle()){
 r.results[r.i]=ev;r.passed=true;
 r.feedback=s.route==='lesson'?(gentle()?'I saved your choice.':out.review?'I saved your words.':r.hint===4?'We did this step together.':r.i===5?'You explained it.':'That works. You can go on.'):({discovery:'I saved what you did.',entry:'You can start when you are ready.',helpwork:'I saved that part of your plan.',echo:'I saved your message.',quiz:'I saved your response.'}[s.route]||'I saved your work.')
 }else{r.feedback='You can try again. '+b.hints[1];r.hint=Math.max(2,r.hint)}
 render({read:true,top:true,focus:r.passed?'.checkbtn':'.ac-btn'})
}
function journeyHint(){
 if(s.route==='project')return dialog('tip','Make a scene','<p>Choose a picture. Put it in a space. You can move it later.</p>',action('close','Go back','back','primary'));
 const l=spec(),r=run(),limit=l.policy?.maxHint||4;
 if(!l.policy?.keepAttempt)return hint();
 if(r.hint>=limit)return dialog('tip','Take your time','<p>'+esc(beat().hints[limit-1])+'</p>',action('close','Keep going','next','primary'));
 r.hint++;r.feedback='';render({read:true,top:true,focus:'#focushead'})
}
function homeworkStart(){
 const submit=row(action('sample','Try an example','book','soft'),action('hwbegin','Work with Sage','next','primary'));
 return surface(textByAge('My homework','Homework help','Homework support'),textByAge('Add a picture or words.','Show me the task. We can plan how to start.','Add your assignment. We can plan the first step.'),card(
 '<label for="problem" class="j-fieldname">Type your problem</label><textarea id="problem" maxlength="700" rows="3" placeholder="What do you need to do?">'+esc(s.problem)+'</textarea>'+
 (fileshot?'<div class="j-source"><img src="'+fileshot+'" alt="Your chosen homework photo">'+action('clearphoto','Remove photo','undo','soft')+'</div>':'')+
 '<input type="file" accept="image/jpeg,image/png,image/webp" id="hwphoto" hidden>'+row(action('photo',fileshot?'Choose another photo':'Choose a photo','photo'))+
 notes('Use sample work with no personal details. Photos stay on this page.')+'<p id="hwstatus" role="status"></p>'+submit),'sage','j-medium')
}
function clearUpload(){if(fileshot)URL.revokeObjectURL(fileshot);fileshot=''}
document.addEventListener('input',e=>{if(e.target.id==='problem'){s.problem=e.target.value;saveState()}});
document.addEventListener('change',e=>{
 if(e.target.id!=='hwphoto')return;
 const file=e.target.files[0];if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)){ $('#hwstatus').textContent='Choose a JPG, PNG or WebP picture.';return }
 clearUpload();fileshot=URL.createObjectURL(file);refresh('[data-cmd=photo]')
});
function learnAction(cmd,v){
 switch(cmd){
 case 'advance':return checkNext();
 case 'submit':return acceptStep();
 case 'hint':return journeyHint();
 case 'sample':s.problem='I have 12 shells. I share them equally between 3 friends. How many does each friend get?';return refresh('#problem');
 case 'hwbegin':if(!s.problem.trim()&&!fileshot){$('#hwstatus').textContent='Add a picture or type your problem. You can also use the example.';$('#problem').focus();return}return go('helpwork',{fresh:true});
 case 'photo':return $('#hwphoto').click();
 case 'clearphoto':clearUpload();return refresh('[data-cmd=photo]');
 default:return false
 }}
