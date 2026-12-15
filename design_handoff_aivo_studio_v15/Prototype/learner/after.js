function recordWork(item){
 item.uid='piece-'+(++s.runStamp)+'-'+Date.now();item.artifact=true;
 s.works.unshift(item);s.artId=0;s.receipt=item;s.activityDone[item.key||'lesson']=true;
 s.mementos??=[];s.mementos.unshift({label:item.label,world:item.world,id:item.id,pic:s.recPic||'leaf',idref:item.uid});
 saveState()
}
function workData(w){
 if(w.key==='project')return {art:projectArt(w),txt:w.notes||w.text||'My picture story'};
 const b=w.step||flow.lessonFor(w.id,w.world,w.age).beats[5];
 return {art:workHTML(b,w.a),txt:w.text||answerLabel(b,w.a)}
}
workPic=function(w){
 if(!w)return '';
 return '<div class="madepic art-'+w.id+'">'+workData(w).art+'</div>'
};
function openWork(i){s.artId=Math.max(0,i);go('artifact')}
function finishView(){
 const w=s.receipt||s.works[0];
 if(!w)return emptyWork();
 let trail=w.key||!s.runs[w.id]?'':path();
 const msg=storeError?'I could not save this work. You can download a copy.':textByAge('Your work is here.','Your work is in My work.','Your work is saved in this tab.');
 return '<main class="wrap lesson">'+trail+card(bot(w.id,'pleased')+'<h1 id="focushead" tabindex="-1">'+(w.id==='harmony'?'You made a plan.':textByAge('You did it!','You finished, Alex!','Activity complete'))+'</h1><p>'+caption(msg)+'</p>'+workPic(w)+'<strong>'+esc(workData(w).txt)+'</strong>'+
 row(major('work','My work','gallery'),to('home','Back to My Studio','home')),'finish j-finish')+'</main>'
}
function emptyWork(){return surface('My work',textByAge('Your pictures go here.','Your finished work will go here.','Your saved activities will appear here.'),card('<div class="j-empty">'+icon('gallery',64)+'<h2>Your shelf is empty.</h2></div>'+row(major('home','My Studio','home'))))}
function myWork(){
 if(!s.works.length&&!s.canvas.length)return emptyWork();
 const items=s.works.map((w,i)=>btn('work',workPic(w)+'<b>'+esc(w.label)+'</b><small>'+roster[w.id].name+' · '+w.world+'</small>','piece',i));
 return surface('My work',textByAge('Pick one to see it.','Choose something you made to see it again.','Open a piece to view it or download a copy.'),
 (s.canvas.length&&!s.projectSaved?goTile('project','My picture story','Keep working',icon('pencil')):'')+
 (items.length?card('<h2>'+icon('gallery')+(s.age==='teen'?'Portfolio':'Things I made')+'</h2>'+grid(items,3,'j-gallery')):'')+
 row(to('recognition','My collection','leaf','outline')))
}
function workDetail(){
 const w=s.works[s.artId]||s.works[0];if(!w)return emptyWork();
 const obj=workData(w);
 return surface(w.label,roster[w.id].name+' · '+w.world,card('<div class="j-art">'+workPic(w)+'<p>'+esc(obj.txt)+'</p></div>'+
 (w.steps?.length>1?'<details class="rev"><summary>See how I made it '+icon('down')+'</summary><ol>'+w.steps.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol></details>':'')+
 row(action('download','Download','save','primary'),w.key==='project'?action('projectcopy','Make a copy','gallery','outline',s.artId):'',to('work','My work','back','soft'))+'<p role="status" id="dlstatus"></p>'),w.id,'j-medium')
}
async function downloadPiece(){
 const w=s.works[s.artId]||s.works[0];if(!w)return;
 const announceFile=t=>{if($('#dlstatus'))$('#dlstatus').textContent=t};
 try{
 const obj=workData(w),node=document.createElement('div');node.innerHTML=obj.art;
 for(const image of node.querySelectorAll('img')){
 const url=new URL(image.src,document.baseURI);if(url.origin!==location.origin)throw Error('Unavailable');
 const data=await (await fetch(url)).blob();image.src=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(data)})
 }
 const sheet=[...document.styleSheets].map(x=>{try{return [...x.cssRules].filter(r=>!r.cssText.includes('url(')&&!r.cssText.startsWith('@font-face')).map(t=>t.cssText).join('')}catch{return ''}}).join('');
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(w.label)+'</title><style>'+sheet+'html,body{height:auto;display:block;overflow:auto;background:white;font-family:system-ui}main{max-width:740px;padding:24px;margin:auto;display:grid;gap:20px}p,li{overflow-wrap:anywhere}h1{font-family:system-ui;font-size:1.9rem}.ac-work>span{display:none}</style><main><h1>'+esc(w.label)+'</h1><p>'+roster[w.id].name+' · '+esc(w.world)+'</p>'+node.innerHTML+'<p>'+esc(obj.txt)+'</p>'+(w.steps?.length>1?'<ol>'+w.steps.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol>':'')+'</main></html>';
 const file=new Blob([html],{type:'text/html;charset=utf-8'});if(tempUrl)URL.revokeObjectURL(tempUrl);tempUrl=URL.createObjectURL(file);const a=document.createElement('a');a.href=tempUrl;a.download=w.label.replace(/[^a-z0-9]+/gi,'-')+'.html';document.body.append(a);a.click();a.remove();announceFile('Your browser can save this page. Open it to view or print your work.')
 }catch{announceFile('I could not make the page. Your work is still here.')}
}
function collection(){
 const collection=s.mementos??[],pics=['leaf','star','heart','spark'];
 const collectionItems=collection.map((v,i)=>btn('keepsake',icon(v.pic,48)+'<b>'+esc(v.label)+'</b>'+'<small>'+esc(v.world)+'</small>','soft j-keepsake',i));
 const count=s.high?2:4;
 return surface(textByAge('My collection','My collection','Personal collection'),textByAge('Keep a picture for trying.','You can keep a picture for the work you tried.','Keep a reminder of your effort. You decide what to save.'),
 card('<h2>'+icon('leaf')+textByAge('Pick a picture','Make a keepsake','Choose a symbol')+'</h2>'+grid(pics.slice(s.high&&s.pairRec?2:0,(s.high&&s.pairRec?2:0)+count).map((pic,i)=>btn('pic',icon(pic,44)+({leaf:'Leaf',star:'Star',heart:'Heart',spark:'Light'}[pic]),'soft pref-option',pic,'',pressed((s.recPic||'leaf')===pic))),count,'j-pairs')+
 row(s.high?action('recpage',s.pairRec?'Back':'More','next','soft'):'',action('keep','Keep it','check','primary')))+
 card('<h2>'+icon('gallery')+textByAge('I tried','What I worked on','Effort and practice')+'</h2>'+(collectionItems.length?grid(collectionItems,3,'j-gallery'):notes('You have not kept a picture yet.')))+row(to('work','My work','back')))
}
function afterPage(){
 switch(s.route){case 'complete':return finishView();case 'work':return myWork();case 'artifact':return workDetail();case 'recognition':return collection()}
}
function afterAction(cmd,v){
 switch(cmd){
 case 'download':return downloadPiece();
 case 'pic':s.recPic=v;return refresh('[data-cmd=pic]'+cue(v));
 case 'recpage':s.pairRec=!s.pairRec;return refresh('[data-cmd=pic]');
 case 'keep':s.mementos??=[];s.mementos.unshift({pic:s.recPic||'leaf',world:s.world,label:textByAge('I tried.','I tried something.','I practiced a skill.')});return refresh('[data-cmd=keepsake]');
 case 'keepsake':{
 const m=s.mementos[+v],i=s.works.findIndex(w=>w.uid===m.idref);if(i>=0)return openWork(i);
 return dialog('show','My collection','<div class="quietpic">'+icon(m.pic,64)+esc(m.label)+'</div>',action('close','Go back','back','primary'))}
 default:return false
 }}
