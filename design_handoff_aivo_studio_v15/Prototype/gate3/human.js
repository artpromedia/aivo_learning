/* Shared expressive scenes. No answer key or inferred speech or movement. */
(() => {
'use strict';
const L='listen-and-say', V='move-along', M='make-and-describe';
const has=t=>[L,V,M].includes(t);
const seq=n=>Array.from({length:n},(_,i)=>i);
const txt=s=>'<bdi>'+esc(s)+'</bdi>';
const row=s=>s?'<div class="pr-row">'+s+'</div>':'';
const note=s=>'<p role="status" class="pr-note">'+txt(s)+'</p>';
const press=on=>'aria-pressed="'+!!on+'"';
const button=(k,t,v='',aria='',style='',attributes='')=>b('pr-'+k,t,'soft pr-btn '+style,v,aria,attributes);
const sym=ctx=>ctx.symbols?'<span aria-hidden="true" class="pr-symbol">licensed symbol set (Mulberry)</span>':'';
const cap=ctx=>Math.max(1,Number(ctx.amount)||99);
const svg=(n,paths)=>'<svg width="'+n+'" height="'+n+'" viewBox="0 0 80 80" fill="none" stroke="#34334b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
const pic=(key,size=60)=>{
 const head='<circle cx="39" cy="15" r="9" fill="#d6ab87"/>';
 const trunk='<path d="M30 28Q39 23 48 28L50 50H28Z" fill="#a9dfcf"/>';
 const art={
 'kit.movement.standing':head+trunk+'<path d="M30 30 15 48M48 30l15 18M34 51l-4 19h-7M44 51l4 19h7" stroke-width="5"/>',
 'kit.movement.seated':head+trunk+'<path d="M22 23v33h27m-23 0v15M31 31l-3 10 21 4M39 51h17v19h8" stroke-width="5"/>',
 'kit.movement.observe':'<path d="M5 40q35-46 70 0Q40 84 5 40Z" fill="#fff"/><circle cx="40" cy="40" r="15" fill="#a9dfcf"/><circle cx="40" cy="40" r="6" fill="#34334b"/>',
 'kit.art.canvas':'<path d="m40 10-26 62M40 10l26 62M10 57h60" stroke-width="5"/><rect x="10" y="15" width="60" height="40" rx="4" fill="white"/><circle cx="26" cy="29" r="8" fill="#ffb54a"/><path d="m15 50 17-13 11 7 13-15 10 21Z" fill="#76bcd4"/>',
 'kit.art.palette':'<path d="M6 42C6 18 27 6 48 8 77 10 81 42 60 45 48 46 46 51 56 59 62 67 51 73 39 72 20 70 6 58 6 42Z" fill="#fdf6e8"/><circle cx="19" cy="36" r="6" fill="#f5b33e"/><circle cx="34" cy="22" r="6" fill="#e56f64"/><circle cx="53" cy="24" r="6" fill="#8d79d1"/><circle cx="25" cy="53" r="6" fill="#55af9d"/><ellipse cx="40" cy="58" rx="5.5" ry="4.5" fill="#fff"/>',
 'kit.art.brush':'<path d="M26 48 62 8q8-6 8 4L36 55Z" fill="#e6b06a"/><path d="m26 48 7-8 11 9-8 6Z" fill="#c9d4e7"/><path d="M26 48q-9-1-11 11-1 7-8 9 26 8 29-13Z" fill="#62c1ae"/>',
 'kit.art.shape':'<path d="m10 54 20-40 20 40Z" fill="#ffcf69"/><circle cx="52" cy="47" r="19" fill="#83c5dc"/>',
 'kit.language.sound':'<rect x="6" y="8" width="68" height="64" rx="15" fill="#eee9ff"/><path d="M16 35v10m12-21v32m12-40v48m12-37v26m12-18v10" stroke="#6542b0" stroke-width="5"/>',
 'kit.language.word':'<path d="M9 14h62v40H39L22 69V54H9Z" fill="#e2edf8"/><path d="M20 29h40M20 40h24" stroke-width="4"/>',
 'kit.language.syllable':'<rect x="5" y="22" width="31" height="36" rx="7" fill="#c8b4f4"/><rect x="44" y="22" width="31" height="36" rx="7" fill="#d0e3ed"/><path d="M13 40h15m24 0h15"/>',
 'kit.language.letter':'<rect x="12" y="10" width="56" height="60" rx="10" fill="#e0ecfc"/><path d="m25 55 15-30 15 30m-25-9h20" stroke-width="5"/>',
 'kit.steps.card':'<rect x="18" y="7" width="45" height="66" rx="8" fill="#fff4dc"/><path d="M26 42h28M26 54h18m-16-29 5 5 12-12" stroke-width="4"/>',
 'kit.steps.slot':'<rect x="12" y="8" width="56" height="64" rx="8" fill="#f4f4fb" stroke-dasharray="6 6"/><path d="M27 40h26M40 27v26" stroke-width="4"/>',
 'kit.steps.pair':'<rect x="5" y="20" width="30" height="40" rx="5" fill="#fce4a8"/><rect x="45" y="20" width="30" height="40" rx="5" fill="#b4dbd2"/><path d="M12 33h16M12 42h10M52 33h16M52 42h10"/>'
 };
 return art[key]?svg(size,art[key]):'';
};
function page(a,ctx,name,n){
 const size=cap(ctx),pages=Math.max(1,Math.ceil(n/size)),now=(a['pg'+name]||0)%pages,first=now*size;
 return {ids:seq(n).slice(first,first+size),shown:i=>i>=first&&i<first+size,more:pages>1?button('page',icon('replay',20)+txt((now+1===pages?'First ':'More ')+name),name+'|'+pages,'','pr-more'):''};
}
const mark=(yes)=>yes?'<span aria-hidden="true" class="pr-checked">'+icon('check',18)+'</span>':'';
const grad=['#ff9b35','#ffda52','#ed786f','#3a8dc4','#3db5a9','#9373ce'];
const shapes=['<circle cx="40" cy="40" r="33"/>','<path d="M40 6 75 71H5Z"/>','<rect x="8" y="8" width="64" height="64" rx="5"/>','<path d="M4 26q18-18 36 0t36 0v31q-18 18-36 0T4 57Z"/>','<path d="m40 4 36 36-36 36L4 40Z"/>','<path d="M8 70V37a32 32 0 0 1 64 0v33H51V38a11 11 0 0 0-22 0v32Z"/>'];
function swatch(m,i,size=50){
 const at=['circle','triangle','square','wave','diamond','arch'].findIndex(k=>m.label.toLowerCase().includes(k)),j=at>=0?at:i%shapes.length;
 return svg(size,'<g fill="'+grad[j]+'">'+shapes[j]+'</g>');
}
let edit;
if(typeof document!=='undefined')document.addEventListener('input',e=>{
 if(!e.target.matches('[data-human-note]')||!edit)return;
 const {a,ctx}=edit;a.note=e.target.value.slice(0,280);delete a.pass;if(a.note.trim())a.route='type';ctx.save?.();
});
const writing=(a,caption)=>'<label class="pr-field">'+txt(caption)+'<textarea rows="2" maxlength="280" data-human-note dir="auto">'+esc(a.note||'')+'</textarea></label>';
const pass=a=>button('pass',a.pass?'Try this step':'Pass for now','','','pr-skip',press(a.pass));
const language=(s,ctx)=>s.locale||(ctx.tutor==='lingua'?'es':'en');
const phrase=(c,a)=>seq(c.models[a.example||0].units.length).map(i=>c.tiles[a.cells?.[i]]?.label||'').join(c.tiles[0]?.assetId==='kit.language.word'?' ':'').trim();
function bank(items,a,ctx,artMode){
 const limited=cap(ctx)<99,pg=page(a,ctx,artMode?'shapes':'tiles',items.length),selected=a.pick!=null;
 if(limited&&(a.marking||a.erase))return '';
 if(limited&&selected)return row(button('cancel',txt('Put down '+items[a.pick].label)));
 return row(pg.ids.map(i=>{
 const m=items[i],picked=a.pick===i;
 return button('pick',(artMode?swatch(m,i,39):'')+txt(m.label)+sym(ctx)+mark(picked),i,(picked?'Put down ':'Pick up ')+m.label,'pr-card hu-item','data-pick '+press(picked));
 }).join('')+pg.more);
}
function slots(c,a,ctx,artMode){
 const n=artMode?c.rows*c.cols:c.models[a.example||0].units.length,pg=page(a,ctx,'places',n),has=a.pick!=null||a.marking||a.erase;
 const cells=seq(n).map(i=>{
 const idx=a.cells?.[i],obj=(artMode?c.materials:c.tiles)[idx],name=artMode?'Row '+(Math.floor(i/c.cols)+1)+', column '+(i%c.cols+1):'Place '+(i+1);
 const body=(obj?artMode?swatch(obj,idx):txt(obj.label):'<span aria-hidden="true">'+(artMode?'+':i+1)+'</span>')+mark(a.detail===i);
 const cl='hu-cell'+(obj?' hu-filled':'');
 const attrs='data-drop '+press(a.detail===i);
 if(!pg.shown(i)||(!has&&cap(ctx)<99))return '<span class="'+cl+'" '+(pg.shown(i)?'data-drop data-cmd="pr-drop" data-v="'+i+'" ':'')+'role="img" aria-label="'+esc(name+', '+(obj?.label||'empty'))+'">'+body+'</span>';
 return button('drop',body,i,name+', '+(obj?.label||'empty'),cl,attrs);
 }).join('');
 return '<div class="hu-board" role="group" aria-label="'+(artMode?'My canvas':'My sound strip')+'"><div class="'+(artMode?'hu-grid':'hu-strip')+'" style="--hu-cols:'+(artMode?c.cols:n)+'">'+cells+'</div></div>'+row((has||ctx.method==='drag')?pg.more:'');
}
function listen(s,a,ctx){
 const c=s.scene,m=c.models[a.example||0],lang=language(s,ctx);
 return '<div class="hu-model"><span lang="'+esc(lang)+'">'+txt(m.text)+'</span>'+button('h-play',icon('sound',23)+'Listen')+(c.models.length>1?button('h-example','Another example'):'')+'</div>'+
 note(a.last||(a.pick!=null?'Choose a place for the tile.':'Move the tiles. You can also type or speak.'))+
 bank(c.tiles,a,ctx,false)+slots(c,a,ctx,false)+
 row((phrase(c,a)||a.writing||a.note?.trim()?button('h-hear',icon('sound',22)+'Play my words'):'')+(a.undo?.length?button('undo',icon('replay',20)+'Undo'):'')+button('write',icon('book',24)+'Type words')+button('h-spoke','I said it','','','',press(a.route==='speech'))+pass(a))+
 (a.writing?writing(a,'My words'):'')+'<small class="pr-note">No microphone is needed. Nothing is recorded.</small>';
}
function paint(s,a,ctx){
 const c=s.scene;
 return note(a.last||(a.marking?'Choose a shape to mark.':a.erase?'Choose a shape to remove.':a.pick!=null?'Choose a space for the shape.':'Pick a shape. Then choose a space.'))+
 bank(c.materials,a,ctx,true)+slots(c,a,ctx,true)+
 row((a.undo?.length?button('undo',icon('replay',21)+'Undo'):'')+
 (Object.keys(a.cells||{}).length?button('h-mark',icon('bookmark',21)+'Mark a detail','','','',press(a.marking))+button('h-erase','Remove a shape','','','',press(a.erase)):'')+
 button('write',icon('book',21)+'Add words')+pass(a))+(a.writing?writing(a,c.frames[0]):'');
}
const modes={standing:'Stand',seated:'Sit',observe:'Watch only'};
const routeName=key=>key.split('.').pop();
function pose(step,chosen){
 const sitting=chosen==='seated',high=/lift/i.test(step.name),turn=/turn/i.test(step.name),open=/open/i.test(step.name);
 let hand=turn?'<path d="M-6-2q6 8 12 0" fill="#e8b78a"/>':open?'<path d="M-4 3v-8m3 5v-8m3 8v-7m3 9v-6m-9 7q4 6 9-1" stroke-width="1.9"/>':'<circle r="4" fill="#e8b78a"/>';
 const y=high?25:turn?38:sitting?47:51,x=high?11:turn||open?13:20;
 return svg(117,'<circle cx="40" cy="12" r="8" fill="#d9ab85"/><path d="M32 23h16l4 24H28Z" fill="#a9dfcf"/>'+(sitting?'<path d="M22 24v30h34m-32 0v17M36 48h24v22h8" stroke-width="5"/>':'<path d="M34 47l-4 23h-7M46 47l4 23h7" stroke-width="5"/>')+'<path d="M32 25 22 36 '+x+' '+y+'M48 25 58 36 '+(80-x)+' '+y+'" stroke-width="4"/><g transform="translate('+x+' '+y+')">'+hand+'</g><g transform="translate('+(80-x)+' '+y+')">'+hand+'</g>');
}
function move(s,a,ctx){
 const c=s.scene,pg=page(a,ctx,'ways',c.routes.length),key=a.mode,index=Math.min(a.pos||0,c.steps.length-1),step=c.steps[index],done=a.pos===c.steps.length;
 const routes=key&&!a.changing?row(button('h-change',pic('kit.movement.'+key,36)+txt(modes[key]+' · Change way'))):row(pg.ids.map(i=>{const k=routeName(c.routes[i]);return button('h-route',pic(c.routes[i],43)+txt(modes[k])+mark(key===k)+sym(ctx),i,modes[k],'hu-route',press(key===k))}).join('')+pg.more);
 let stage='';
 if(key&&!a.changing){
 const card=pose(step,key)+'<span><strong>'+txt(step.name)+'</strong><span>'+txt(step[key])+'</span></span>';
 stage=done?note('You reached the end of the cards.')+row(button('h-again',icon('replay',20)+'Review again')):row((a.pick!=null?button('cancel',icon('bookmark',22)+'Put down mark'):button('pick',icon('bookmark',22)+'Pick up mark',0,'Pick up mark','','data-pick'))+(cap(ctx)<99&&a.pick==null?'<div class="hu-move hu-static" data-drop data-cmd="pr-drop" data-v="'+index+'">'+card+'</div>':button('drop',card,index,'Mark '+step.name+'. '+step[key],'hu-move','data-drop')))+
 row(button('h-read',icon('sound',21)+'Read this card')+(index>0?button('h-previous','Previous card'):'')+button('h-next',index+1===c.steps.length?'Finish cards':'Next card','','','outline'));
 }
 return note(a.last||'Choose how to join. You can change or stop at any step.')+routes+stage+row(pass(a));
}
function html(s,a,ctx){
 edit={a,ctx};
 return '<div class="pr" data-template="'+esc(s.template)+'"><div class="pr-body hu">'+(s.template===V?move:s.template===M?paint:listen)(s,a,ctx)+'</div></div>';
}
function act(cmd,v,s,a,ctx){
 const c=s.scene,n=Number(v),t=s.template;delete a.last;
 const say=(msg,lang='en')=>ctx.speak?.(msg,lang);
 if(cmd==='pr-page'){let [k,total]=v.split('|');a['pg'+k]=((a['pg'+k]||0)+1)%Number(total);return}
 if(cmd==='pr-pass'){a.pass=!a.pass;delete a.pick;delete a.marking;delete a.erase;if(a.pass)a.last='You chose to pass this step.';return}
 delete a.pass;
 if(cmd==='pr-write'){a.writing=true;return}
 if(cmd==='pr-h-play'){say(c.models[a.example||0].text,language(s,ctx));return}
 if(cmd==='pr-h-hear'){const words=a.route==='type'&&a.note?.trim()?a.note:phrase(c,a)||a.note;if(words?.trim())say(words,language(s,ctx));else a.last='Type words or place a tile first.';return}
 if(cmd==='pr-h-example'){const next=((a.example||0)+1)%c.models.length;Object.keys(a).forEach(k=>delete a[k]);a.example=next;return}
 if(cmd==='pr-h-spoke'){a.route='speech';a.last='You said you tried it aloud.';return}
 if(cmd==='pr-h-change'){a.changing=true;delete a.pick;return}
 if(cmd==='pr-h-route'){delete a.changing;a.mode=routeName(c.routes[n]);if((a.pos||0)<c.steps.length)say(c.steps[a.pos||0][a.mode]);return}
 if(cmd==='pr-h-read'){say(c.steps[a.pos||0][a.mode]);return}
 if(cmd==='pr-h-again'){a.pos=0;a.seen=[];delete a.pick;return}
 if(cmd==='pr-h-previous'){a.pos=Math.max(0,(a.pos||0)-1);delete a.pick;a.seen?.pop();return}
 if(cmd==='pr-h-next'||(t===V&&cmd==='pr-drop')){
  if(!a.mode||(a.pos||0)>=c.steps.length)return;
  if(cmd==='pr-drop'&&a.pick==null){a.last='Pick up the mark or use the next button.';return}
  delete a.pick;a.seen=[...(a.seen||[]),a.mode];a.pos=(a.pos||0)+1;if(a.pos<c.steps.length)say(c.steps[a.pos][a.mode]);return;
 }
 if(cmd==='pr-h-mark'||cmd==='pr-h-erase'){const old=cmd==='pr-h-mark'?'marking':'erase',was=!!a[old];delete a.pick;delete a.marking;delete a.erase;a[old]=!was;return}
 if(cmd==='pr-undo'){const prev=a.undo?.pop();if(prev){a.cells=prev.cells;a.detail=prev.detail}delete a.pick;delete a.erase;delete a.marking;return}
 if(cmd==='pr-cancel'){delete a.pick;return}
 if(cmd==='pr-pick'){a.pick=a.pick===n?null:n;delete a.erase;delete a.marking;return}
 if(cmd!=='pr-drop'||t===V)return;
 a.cells=a.cells||{};
 const current=a.cells[n];
 if(a.pick==null&&!a.marking&&!a.erase){
  if(current!=null){a.pick=current;a.last='Choose a new place for a copy.'}else a.last=t===M?'Pick a shape first.':'Pick a tile first.';return
 }
 if((a.marking||a.erase)&&current==null){a.last='Choose a space with a shape.';return}
 a.undo=[...(a.undo||[]).slice(-49),{cells:{...a.cells},detail:a.detail}];
 if(a.marking){a.detail=n;delete a.marking;a.last='You marked the '+c.materials[current].label.toLowerCase()+'.';return}
 if(a.erase){if(a.detail===n)delete a.detail;delete a.cells[n];delete a.erase;a.last='You removed a shape.';return}
 if(a.pick==null)return;
 const object=(t===M?c.materials:c.tiles)[a.pick];if(!object)return;
 a.cells[n]=a.pick;a.route='tiles';delete a.pick;
 a.last='You placed “'+object.label+'” '+(t===M?'in row '+(Math.floor(n/c.cols)+1)+', column '+(n%c.cols+1):'in place '+(n+1))+'.';
}
function ready(s,a){
 if(a.pass)return true;
 if(s.template===V)return a.pos===s.scene.steps.length;
 const count=Object.keys(a.cells||{}).length;
 if(s.template===M)return count>0;
 return count===s.scene.models[a.example||0].units.length||a.route==='speech'||!!a.note?.trim();
}
function need(s,a){return s.template===M?'Put a shape on the canvas or pass.':s.template===V?(a.mode?'Go through the movement cards or pass.':'Choose how to join or pass.'):'Complete the strip, type your words, say them or pass.'}
function describe(s,a){
 if(a.pass)return 'You chose to pass this step.';
 const c=s.scene,n=Object.keys(a.cells||{}).length;
 if(s.template===V)return a.seen?.length?'You reviewed '+a.seen.length+(a.seen.length===1?' card. ':' cards. ')+[...new Set(a.seen.map(k=>modes[k]))].join(', ')+'.':'No movement cards marked yet.';
 if(s.template===M)return n?'You placed '+n+(n===1?' shape.':' shapes.')+(a.detail!=null?' You marked the '+c.materials[a.cells[a.detail]].label.toLowerCase()+'.':'')+(a.note?.trim()?' “'+a.note.trim()+'”':''):'The canvas is empty.';
 if(a.route==='speech')return 'You reported saying “'+c.models[a.example||0].text+'”.';
 if(a.note?.trim()&&a.route==='type')return 'You typed “'+a.note.trim()+'”.';
 return n?'You built “'+phrase(c,a)+'” with tiles.':'The strip is empty.';
}
function art(s,a,ctx,r=null){
 const c=s.scene,summary=describe(s,a);
 if(s.template!==M||a.pass||!Object.keys(a.cells||{}).length)return r?button('drop',txt(summary),0,'Mark this part','pr-reflection',press(r.pinned)+' data-drop'):'<span class="pr-writeup">'+txt(summary)+'</span>';
 const filled=Object.keys(a.cells).map(Number),pg=r?page(r,ctx,'places',filled.length):null;
 const blocks=seq(c.rows*c.cols).map(i=>{
  const j=a.cells[i],m=c.materials[j],here=r?.pinned&&r.anchor===i,content=(m?swatch(m,j,58):'')+mark(here||a.detail===i);
  if(m&&r&&pg.shown(filled.indexOf(i)))return button('drop',content,i,'Mark '+m.label+', row '+(Math.floor(i/c.cols)+1)+', column '+(i%c.cols+1),'hu-cell hu-filled','data-drop '+press(here));
  return '<span class="hu-cell" '+(m?'role="img" aria-label="'+esc(m.label)+'"':'aria-hidden="true"')+'>'+content+'</span>';
 }).join('');
 return '<div class="hu-board"><div class="hu-grid" style="--hu-cols:'+c.cols+'">'+blocks+'</div></div>'+(pg?row(pg.more):'')+(a.note?.trim()?'<p dir="auto">'+txt(a.note)+'</p>':'');
}
window.Human={has,html,act,ready,describe,art,pic,need}
})();
