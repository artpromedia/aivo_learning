/* Open-ended scene composition. Drafts remain separate from finished snapshots. */
const storyObjects={ari:['Ari',()=>actFigure(0,'excited')],kai:['Kai',()=>actFigure(1)],book:['Book',()=>prop(1)],lunch:['Lunch',()=>prop(3)],heart:['Heart',()=>prop(2)],star:['Star',()=>icon('star',54)]};
const storyKeys=Object.keys(storyObjects);
const projectPositions=['Top left','Top middle','Top right','Bottom left','Bottom middle','Bottom right'];
const projectName=(type)=>type==='pattern'?textByAge('My pattern','My picture pattern','Pattern study'):textByAge('My story','My picture story','Visual story');
const storyWorld=(w)=>Object.hasOwn(STUDIO_WORLDS,w)?w:'Trains';
function storyKey(v){return Object.hasOwn(storyObjects,v)?v:typeof v==='number'?storyKeys[v]:null}
function storyObject(v){
 const i=storyKey(v);return i?'<span class="pj-object" aria-hidden="true">'+storyObjects[i][1]()+'</span>':''
}
function projectArt(item){
 const world=storyWorld(item.world||s.world),bits=item.canvas||[],names=[];
 const cells=projectPositions.map((p,i)=>{
  const k=storyKey(bits[i]);if(k)names.push(storyObjects[k][0]+' at '+p.toLowerCase());
  return '<span>'+storyObject(k)+'</span>'
 }).join('');
 return '<span class="pj-art" role="img" aria-label="'+esc([world,...names].join('. '))+'"><img class="pj-land" src="'+worldURL(world)+'" alt="">'+cells+'</span>'
}
function projectLine(){
 if(s.picked)return s.picked==='erase'?'Choose a picture to remove.':textByAge('Pick a space.','Choose a place for '+storyObjects[s.picked][0]+'.','Choose a position. You can replace an image.');
 if(s.projectType==='pattern')return textByAge('Repeat a picture.','Make a pattern with pictures. You choose what repeats.','Arrange the symbols to make a repeating pattern.');
 return textByAge('Pick a picture. Then a space.','Choose a picture. Put it in your scene.','Arrange the images to tell a story. Add a caption if you like.')
}
function activeProject(){
 return {canvas:structuredClone(s.canvas||[]),notes:s.notes||'',world:storyWorld(s.projectWorld||s.world),type:s.projectType||'story'}
}
function projectsPage(){
 const active=activeProject(),drafts=s.projectDrafts||[];
 const saved=(item,idx)=>btn('projectresume',projectArt(item)+'<span class="j-txt"><b>'+projectName(item.type)+'</b><small>'+esc(item.notes||item.world)+'</small></span>'+icon('next'),'j-tile soft pj-resume',String(idx),'Continue '+projectName(item.type)+' in '+item.world);
 const open=(!s.projectSaved&&(active.canvas.some(storyKey)||active.notes.trim())?[saved(active,-1)]:[]).concat(drafts.map(saved));
 const ideas=[['story',['ari','kai','book',null,'lunch',null]],['pattern',['heart','star','heart','star','heart','star']]];
 const choices=ideas.map(([type,canvas])=>btn('projectnew',projectArt({world:s.world,canvas})+'<span>'+projectName(type)+icon('next')+'</span>','j-picture pj-idea',type,'Start '+projectName(type)));
 return surface(textByAge('Make a picture','Projects','Creative projects'),textByAge('Choose a picture.','Choose what to make. Your changes stay in this tab.','Choose a project. Your drafts stay in this tab.'),
 (open.length?card('<h2>'+icon('bookmark')+'Pick up where you left off</h2>'+grid(open,2)):'')+
 card('<h2>'+icon('pencil')+textByAge('Start','New project','Start a project')+'</h2>'+grid(choices,2))+row(to('plan','My plan','path','soft')),'nova','j-medium')
}
function projectStage(){
 const world=storyWorld(s.projectWorld||s.world),high=s.high,page=s.palette||0,group=s.projectGroup||0;
 const show=high?storyKeys.slice(2*page,2*page+2):storyKeys;
 const palette=show.map(k=>btn('projectpick',storyObject(k)+'<span>'+(k===s.picked?'✓ ':'')+storyObjects[k][0]+'</span>','soft pj-pick',k,storyObjects[k][0],pressed(s.picked===k)+' data-story-source="'+k+'"')).join('');
 const cells=projectPositions.map((p,i)=>{
  const k=storyKey(s.canvas?.[i]),label=p+(k?', '+storyObjects[k][0]:', empty');
  const showCell=!high||Math.floor(i/2)===group;
  const art=storyObject(k)||'<span aria-hidden="true" class="pj-plus">+</span>';
  if(!showCell)return '<span class="pj-passive" role="img" aria-label="'+esc(label)+'">'+(k?art:'')+'</span>';
  return btn('projectput',art,'pj-cell'+(k?' has-picture':''),String(i),label+(s.picked?'. '+(s.picked==='erase'?'Remove picture.':'Place '+storyObjects[s.picked][0]+'.'):''),'data-story-target="'+i+'"')
 }).join('');
 const browse=(cmd,n,total,kind)=>row(action(cmd,'Back','back','soft','-1',n?'':'disabled'),action(cmd,'More '+kind,'next','soft','1',n+1<total?'':'disabled'));
 const changed=!!s.canvas?.some(storyKey)||!!s.notes?.trim();
 return '<section class="stage panel pj-stage" aria-label="Picture workspace"><h2>'+projectName(s.projectType)+'</h2>'+
 '<div class="pj-palette '+(high?'pj-pair':'')+'" role="group" aria-label="Pictures">'+palette+'</div>'+
 (high?browse('projectpalette',page,3,'pictures'):'')+
 '<div class="pj-scene" role="group" aria-label="'+world+' scene"><img class="pj-land" src="'+worldURL(world)+'" alt="">'+cells+'</div>'+
 (high?browse('projectgroup',group,3,'spaces'):'')+
 '<div class="pj-tools">'+action('projectundo','Undo','undo','soft','',''+(s.projectUndo?.length?'':'disabled'))+
 action('projectpick',s.picked==='erase'?'✓ Remove':'Remove','erase','soft','erase',pressed(s.picked==='erase')+(!s.canvas.some(storyKey)?' disabled':''))+
 '<span id="pj-save" role="status">'+(storeError?'Could not save.':changed?'Saved in this tab.':'')+'</span></div>'+
 '<label class="pj-notes" for="pj-notes">'+textByAge('Add words if you want.','Add a caption if you want.','Caption (optional)')+'<textarea id="pj-notes" rows="2" maxlength="400">'+esc(s.notes||'')+'</textarea></label></section>'
}
function loadProject(item){
 if(!s.projectSaved&&(s.canvas?.some(storyKey)||s.notes?.trim()))(s.projectDrafts??=[]).unshift(activeProject());
 Object.assign(s,{canvas:structuredClone(item.canvas||[]),notes:item.notes||'',projectWorld:item.world||s.world,projectType:item.type||item.projectType||'story',projectGroup:0,palette:0,picked:null,projectUndo:[],projectSaved:false});
 go('project')
}
function projectAction(cmd,v,el){
 const focusOn=(q,read=false)=>{refresh(q,read);document.querySelector(q)?.scrollIntoView({block:'nearest',inline:'nearest'})};
 const pick='[data-cmd="projectpick"]',target='[data-cmd="projectput"]';
 switch(cmd){
 case 'projectnew':return loadProject({type:v,world:s.world});
 case 'projectresume':if(+v<0)return go('project');if(s.projectDrafts?.[v])loadProject(s.projectDrafts.splice(+v,1)[0]);return;
 case 'projectcopy':if(s.works[+v]?.key==='project')loadProject(s.works[+v]);return;
 case 'projectpalette':s.palette=Math.min(2,Math.max(0,(s.palette||0)+Number(v)));s.picked=null;return focusOn(pick);
 case 'projectgroup':s.projectGroup=Math.min(2,Math.max(0,(s.projectGroup||0)+Number(v)));return focusOn(target);
 case 'projectpick':
  s.picked=s.picked===v?null:v;
  if(s.picked==='erase'&&s.high)s.projectGroup=Math.floor(s.canvas.findIndex(storyKey)/2);
  return focusOn(s.picked?target:pick+cue(v),true);
 case 'projectput':{
  const i=Number(v),was=storyKey(s.canvas[i]);
  if(!s.picked){if(was){s.picked=was;return focusOn(target+cue(v),true)}focusOn(pick);announce('Choose a picture first.');return}
  const k=s.picked==='erase'?null:s.picked;
  if(!k&&!was){announce('This space is empty.');return}
  s.projectWorld||=s.world;
  (s.projectUndo??=[]).push(s.canvas.slice());if(s.projectUndo.length>40)s.projectUndo.shift();
  s.canvas=projectPositions.map((p,j)=>j===i?k:storyKey(s.canvas[j]));
  if(!s.canvas.some(storyKey))s.canvas=[];
  s.picked=null;s.projectSaved=false;saveState();
  focusOn(pick);announce((k?storyObjects[k][0]+' added.':'Picture removed.')+(storeError?' I could not save this change.':''));return
 }
 case 'projectundo':
  if(s.projectUndo?.length){s.canvas=s.projectUndo.pop();s.projectSaved=false;s.picked=null;saveState();focusOn(s.projectUndo.length?'[data-cmd="projectundo"]':pick);announce('Last change undone.')}return;
 case 'projectfinish':
  if(!s.canvas?.some(storyKey)&&!s.notes?.trim()){focusOn(pick);$('#pj-save').textContent='Add a picture or some words first.';return}
  if(s.confirm)return dialog('projectconfirm','Save this work?',projectArt(activeProject())+'<p class="artifact">'+esc(s.notes)+'</p>',action('close','Keep editing','','outline')+action('projectcommit','Save work','','primary'));
  return projectAction('projectcommit');
 case 'projectcommit':{
  closePop(false);
  const item=activeProject();
  s.projectSaved=true;s.activityDone.project=true;
  recordWork({...item,id:'nova',key:'project',label:projectName(item.type),age:s.age,text:item.notes.trim()||item.canvas.map(storyKey).filter(Boolean).map(k=>storyObjects[k][0]).join(' · ')});
  go('complete');return
 }
 default:return false
 }}
document.addEventListener('input',e=>{
 if(e.target.id!=='pj-notes')return;
 s.notes=e.target.value;s.projectSaved=false;s.projectWorld||=s.world;
 const status=trySave();if($('#pj-save').textContent!==status)$('#pj-save').textContent=status;
});
(()=>{
 let dragPJ=null;
 function cancel(){dragPJ?.ghost?.remove();dragPJ?.dest?.classList.remove('pj-over');dragPJ=null}
 document.addEventListener('pointerdown',e=>{
  const src=e.target.closest('[data-story-source]');
  if(e.button!==0||!src||!e.isPrimary)return;
  dragPJ={src,x:e.clientX,y:e.clientY,id:e.pointerId}
 });
 document.addEventListener('pointermove',e=>{
  const d=dragPJ;if(!d||e.pointerId!==d.id)return;
  if(!d.src.isConnected)return cancel();
  if(!d.ghost&&Math.hypot(d.x-e.clientX,d.y-e.clientY)<9)return;
  if(!d.ghost){d.src.setPointerCapture(d.id);d.ghost=document.createElement('div');d.ghost.className='dragghost';d.ghost.textContent=storyObjects[d.src.dataset.storySource][0];document.body.append(d.ghost)}
  d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';
  d.dest?.classList.remove('pj-over');d.dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-story-target]');d.dest?.classList.add('pj-over');
  const frame=$('.frame'),rect=frame.getBoundingClientRect();
  if(e.clientY>rect.bottom-130)frame.scrollTop+=16;else if(e.clientY<rect.top+100)frame.scrollTop-=16
 });
 document.addEventListener('pointerup',e=>{
  if(!dragPJ||dragPJ.id!==e.pointerId)return;
  const {src,ghost,dest}=dragPJ;cancel();if(!ghost)return;
  ignoreClick=true;
  if(dest?.isConnected){s.picked=src.dataset.storySource;projectAction('projectput',dest.dataset.storyTarget)}
 });
 document.addEventListener('pointercancel',cancel);window.addEventListener('blur',cancel);
})();
