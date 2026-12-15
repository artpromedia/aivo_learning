/* Gate 2 review. Renders learner-visible scene fields. No target or scoring logic. */
(() => {
  'use strict';
  const seq = n => Array.from({length:n}, (_,i)=>i);
  const wrap = (cl,html,more='') => '<div class="pr-'+cl+'" '+more+'>'+html+'</div>';
  const text = t => '<bdi>'+esc(t)+'</bdi>';
  const note = t => '<p class="pr-note" role="status">'+text(t)+'</p>';
  const btn = (op,label,v='',style='',aria='',attrs='') => b('pr-'+op,label,'soft pr-btn '+style,String(v),aria,attrs);
  const press = val => 'aria-pressed="'+!!val+'"';
  const pick = (body,i,selected,label,style='') => btn('pick',body,i,'pr-source '+style,label,'data-pick '+press(selected));
  const target = (body,i,selected,label,style='',attrs='') => btn('drop',body,i,'pr-target '+style,label,'data-drop '+press(selected)+' '+attrs);
  const sym = ctx => ctx.symbols ? '<span aria-hidden="true" lang="en" class="pr-symbol">licensed symbol set (Mulberry)</span>' : '';
  /* The feeling kit uses the same person and changes only the expression.
     These are subject illustrations. The communication-symbol slot stays empty. */
  function figure(ctx,id,size){
    if(!['kit.feelings.tense','kit.feelings.smile','kit.feelings.calm'].includes(id))return ctx.pic(id,size);
    const mouth=id.endsWith('.smile')?'M34 54q14 16 28 0Z':id.endsWith('.tense')?'M37 61q11-9 22 0':'M39 56q9 3 18 0';
    const brows=id.endsWith('.tense')?'M28 35l11-4m18 0 11 4':'M28 33q6-4 11-1m18 0q6-3 11 1';
    const eyes=id.endsWith('.calm')?'M29 41q5 6 10 0m18 0q5 6 10 0':'M34 40v4m28-4v4';
    return '<svg viewBox="0 0 96 96" width="'+size+'" height="'+size+'" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path fill="var(--tint)" d="M15 91q0-18 26-20h14q26 2 26 20"/><path fill="#e5ad84" d="M41 65v10q7 8 14 0V65"/><path fill="#f1c09c" d="M19 35Q19 9 48 9t29 26v10q-3 28-29 28T19 45z"/><path fill="#3f3548" d="M15 40Q9 5 45 5q33-1 36 32Q63 34 55 18 45 29 25 29l-6 12Z"/><path d="'+brows+'M47 43l-2 6 4 1"/><path stroke-width="3.7" d="'+eyes+'"/><path d="'+mouth+'" fill="white"/></svg>';
  }
  const pic = (ctx,id,size=48) => '<span class="pr-pic" aria-hidden="true">'+figure(ctx,id,size)+'</span>';
  function sceneHead(c,ctx,a){
    const map=c.setting==='kit.feelings.body';
    const placed=Object.entries(a.placed||{}).find(([i,j])=>c.actions[i]&&c.places[j]);
    const body=map?pic(ctx,c.setting,102):pic(ctx,c.actor,83);
    const onScene=placed&&!a.pass ? '<span class="pr-liveplacement">'+pic(ctx,c.actions[placed[0]].assetId,39)+'<span>'+text(c.actions[placed[0]].label)+'<small>'+text(c.places[placed[1]].label)+'</small></span></span>':'';
    const scene=!map?'pr-setting':'pr-bodymap';
    return '<div class="pr-scene '+scene+'">'+(!map&&ctx.age!=='teen'?'<span class="pr-bg" aria-hidden="true">'+ctx.pic(c.setting,270)+'</span>':'')+body+'<span class="pr-scenetitle">'+text(title(ctx,c.setting))+'</span>'+onScene+'</div>';
  }
  const title = (ctx,id) => ctx.asset(id)?.name||'';
  const cap = ctx => Math.max(1, Number(ctx.amount)||99);
  const page = (n,kind,a,ctx) => {
    const size=cap(ctx), total=Math.max(1,Math.ceil(n/size));
    const now = (a['page_'+kind]||0)%total, left=now*size;
    return {left, active:i=>i>=left&&i<left+size, ids:seq(n).slice(left,left+size),more:total>1?btn('page',icon('replay',21)+text((now===total-1?'First ':'More ')+kind),kind+'|'+total,'pr-more'):''};
  };
  const marked = yes => yes?'<span class="pr-checked" aria-hidden="true">'+icon('check',17)+'</span>':'';
  const summary = (title,content) => wrap('intro',title+content);
  const active = (a,i) => a.pick===i;
  const clipboard = (label,a) => '<label class="pr-field">'+text(label)+'<textarea data-pr-note maxlength="280" rows="3" dir="auto">'+esc(a.note||'')+'</textarea></label>';
  const tabs = (html,n,cl='') => wrap('grid '+cl,html,'style="--pr-count:'+Math.max(1,Math.min(4,n))+'"');
  const cutter = '<svg viewBox="0 0 24 24" width="27" height="27" aria-hidden="true" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linecap="round"><circle cx="6" cy="6" r="3.3"/><circle cx="6" cy="18" r="3.3"/><path d="m8 8 13 12m0-16L8 16"/></svg>';
  const tool = id => id==='cut'?cutter:icon('bookmark',27);
  const product = c => c.source==='collection'?'object':'piece';
  function assetBar(ctx,binding){
    const name=binding==='world.whole'?ctx.world:'plain';
    return '<span class="pr-material" data-surface="'+esc(name)+'" aria-hidden="true"><i></i></span>';
  }
  function welcome(c,a,ctx){
    const pg=page(c.objects.length,'objects',a,ctx);
    const item=Number.isInteger(a.object)?c.objects[a.object]:null;
    const back=c.scene;
    const tiles=pg.ids.map(i=>{
      const o=c.objects[i],name=title(ctx,o);
      const art=o==='world.whole'?wrap('sample',assetBar(ctx,o)):pic(ctx,o,ctx.age==='teen'?64:82);
      return btn('explore',art+text(name)+marked(a.object===i),i,'pr-object',name,press(a.object===i));
    }).join('');
    return wrap('board',summary(pic(ctx,back,70),'<b>'+text(title(ctx,back))+'</b>')+tabs(tiles,pg.ids.length,'pr-objectrow')+pg.more+(item?note(title(ctx,item)+'.'):'')); 
  }
  function teach(c,a,ctx){
    const i=Math.min(c.steps.length-1,a.model||0),part=c.steps[i],n=c.zones.filter(z=>z==='kit.fractions.piece').length;
    let model='';
    if(n>1 && c.zones.includes('kit.fractions.bar')){
      const where=c.zones[part.toZone],index=where==='kit.number-line.line'?part.fromZone:part.toZone;
      const unit=c.zones.slice(0,index+1).filter(z=>z==='kit.fractions.piece').length;
      const whole=where==='kit.fractions.bar';
      model=wrap('example',wrap('fractions',seq(whole?1:n).map(k=>'<i class="'+(k<unit?'pr-shown':'')+'"></i>').join(''))+(where==='kit.number-line.line'?wrap('trace',seq(n+1).map(k=>'<span class="'+(k===unit?'pr-marked':'')+'">'+(k===0?'0':k===n?'1':'')+'</span>').join('')):''),'dir="ltr" aria-hidden="true"');
    }else{
      const here=c.zones[part.toZone],from=c.zones[part.fromZone];
      const panel=(id,focus)=>'<div class="pr-modelitem '+(focus?'pr-emphasis':'')+'">'+pic(ctx,id,ctx.age==='teen'?60:78)+'<b>'+text(title(ctx,id))+'</b></div>';
      model=wrap('modelart',(part.fromZone!==part.toZone?panel(from,false)+icon('path',25):'')+panel(here,true));
    }
    const controls=(i?btn('prevmodel','Back one step'):'')+btn('hear',icon('sound',22)+'Read this step')+(i<c.steps.length-1?btn('model','Show next step','','outline'):btn('replay',icon('replay',23)+'Watch again'));
    return wrap('board',model+'<p class="pr-modeltext" aria-live="polite" data-pr-speech>'+text(part.line)+'</p>')+wrap('row',controls);
  }
  function split(c,a,ctx){
    const pg=page(c.intervals-1,'marks',a,ctx), cuts=a.cuts||[], picked=a.pick!=null;
    const stage='<div class="pr-plank" role="group" aria-label="'+esc(title(ctx,c.whole))+'" dir="ltr" style="--pr-ticks:'+c.intervals+'">'+assetBar(ctx,c.whole)+seq(c.intervals-1).map(i=>{
      const k=i+1, on=cuts.includes(k),x=k*100/c.intervals;
      const tag=pg.active(i)?target(on?icon('check',25):'<span aria-hidden="true">'+k+'</span>',k,on,(on?'Remove cut':'Cut')+' at mark '+k,'pr-pin'):'<span class="pr-point">'+k+'</span>';
      return '<span class="pr-boundary '+(on?'pr-incised ':'')+(k%2===0?'pr-even':'')+'" style="left:'+x+'%">'+tag+'</span>';
    }).join('')+'</div>';
    return wrap('row',pick(tool('cut')+text(picked?'Cutter ready':'Pick up cutter')+sym(ctx),0,picked,'Pick up cutter','pr-tool')+pg.more)
      +'<div class="pr-scale pr-split '+(c.intervals>=6?'pr-many':'')+'" tabindex="0" role="group" aria-label="Cutting guide">'+stage+'</div>'
      +note((cuts.length+1)+' '+(cuts.length?'parts.':'whole.')+' '+(cuts.length===c.parts-1?'You can move a cut.':cuts.length>=c.parts?'Tap a cut to remove it.':'Choose a mark to cut.'));
  }
  function line(c,a,ctx){
    const ticks=c.intervals+1,pg=page(ticks,'places',a,ctx),parts=page(c.markers.length,'markers',a,ctx);
    const start=c.left.numerator/c.left.denominator,end=c.right.numerator/c.right.denominator;
    const bar=parts.ids.map(i=>{const m=c.markers[i];return pick('<strong>'+text(m.label)+'</strong>'+text(active(a,i)?'Picked up':a.placed?.[i]!=null?'Move marker':'Pick up')+sym(ctx),i,active(a,i),'Pick up '+m.label,'pr-token')}).join('');
    const guide=seq(ticks).map(i=>{
      const placed=c.markers.flatMap((m,k)=>a.placed?.[k]===i?[m.label]:[]),yes=placed.length>0;
      const tip=i===0?String(start):i===ticks-1?String(end):'';
      const name=tip||'mark '+i+' after '+start;
      const node=(yes?text(placed.join(', ')):'<i aria-hidden="true"></i>')+(tip?'<span class="pr-axisname">'+esc(tip)+'</span>':'');
      const cl='pr-tick'+(yes?' pr-loaded':'');
      return pg.active(i)?target(node,i,yes,'Place at '+name+(yes?', '+placed.join(', ')+' here':''),cl):'<span class="pr-tick pr-still '+(yes?'pr-loaded':'')+'" role="img" aria-label="'+esc(name+(yes?', '+placed.join(', ')+' here':''))+'">'+node+'</span>';
    }).join('');
    return wrap('row',bar+parts.more)+'<div class="pr-scale"><div class="pr-numberline" role="group" aria-label="'+(c.axis==='kit.timeline.axis'?'Timeline':'Number line')+'" dir="ltr" style="--pr-n:'+ticks+'">'+guide+'</div></div>'+wrap('row',pg.more)+note(a.pick!=null?'Choose a dashed circle.':a.placed?describe({template:'place-on-a-line',scene:c},a):'Pick up the marker. Then place it on the line.');
  }
  function passage(c,a,ctx){
    const pg=page(c.segments.length,'phrases',a,ctx),ranges=a.ranges||[],pending=a.start!=null;
    const body=c.segments.map((s,i)=>{
      const marked=ranges.some(([l,h])=>l<=i&&i<=h),start=i===a.start,style='pr-phrase'+(marked?' pr-lit':'')+(start?' pr-anchor':'');
      const content='<span>'+text(s)+'</span>';
      let semantic=(start?'Start of highlight. ':marked?'Highlighted. ':'')+s;
      return pg.active(i)?btn('phrase',content,i,style,semantic,press(start||marked)):'<span class="'+style+' pr-muted" aria-label="'+esc(semantic)+'">'+content+'</span>';
    }).join(' ');
    return '<p class="pr-claim">'+text(c.claim)+'</p>'+wrap('passage',body,'dir="auto" role="group" aria-label="Passage"')
      +wrap('row',btn('hear',icon('sound',22)+'Read passage')+pg.more+(pending||ranges.length?btn('undo',icon('replay',22)+(pending?'Cancel start':'Undo highlight')):''))
      +note(pending?'Mark the last phrase.':ranges.length?'You can mark more words.':'Mark the first phrase. Then mark the last phrase.');
  }
  function setup(t,c){
    switch(t){
      case 'share-out':return {items:seq(c.count).map(i=>({assetId:c.piece,label:(c.source==='collection'?'Object ':'Piece ')+(i+1)})),zones:c.destinations,source:'pieces',dest:'places'};
      case 'sort-into-groups':return {items:c.items,zones:c.groups,source:'cards',dest:'groups'};
      case 'teach-it-back':return {items:c.pieces,zones:c.places,source:'pieces',dest:'places'};
      case 'act-in-scene':return {items:c.actions,zones:c.places,source:'actions',dest:'places'};
      case 'put-in-order':return {items:c.items,zones:seq(c.items.length).map((_,i)=>({label:String(i+1),assetId:'kit.steps.slot'})),source:'cards',dest:'places'};
    }
  }
  function board(t,c,a,ctx){
    const {items,zones,source,dest}=setup(t,c);
    const order=t==='put-in-order',share=t==='share-out',act=t==='act-in-scene',teachBack=t==='teach-it-back';
    const pg=page(items.length,source,a,ctx),dg=page(zones.length,dest,a,ctx),p=a.placed||{},picked=a.pick!=null;
    const limited=cap(ctx)<99;
    const shown=picked&&limited?[a.pick]:pg.ids;
    const sourceButtons=shown.map(i=>{
      const m=items[i],on=active(a,i),label=m.label,assigned=p[i]!=null;
      const art=share&&c.source==='one-whole'?wrap('slice',assetBar(ctx,'world.whole')):pic(ctx,m.assetId,act?58:38);
      const state=on?'Picked up':assigned?(order?'Place '+(p[i]+1):zones[p[i]].label):'';
      let body=art+'<span class="pr-label">'+text(label)+(state?'<small>'+text(state)+'</small>':'')+'</span>'+sym(ctx);
      if(limited&&picked)return btn('cancel',art+'<span class="pr-label">'+text(label)+'<small>Put down</small></span>',i,'pr-card pr-selected','Put down '+label);
      return pick(body,i,on,(on?'Put down ':assigned?'Move ':'Pick up ')+label+(assigned?', '+state:''),'pr-card'+(assigned?' pr-done':''));
    }).join('');
    const targets=dg.ids.map(i=>{
      const z=zones[i],here=items.filter((m,k)=>p[k]===i),filled=here.length>0;
      const art=order?'<span class="pr-num">'+(i+1)+'</span>':act&&c.setting==='kit.feelings.body'?icon('bookmark',27):pic(ctx,z.assetId,share?45:36);
      const body=art+(!order?'<b>'+text(z.label)+'</b>':'')+(filled?wrap('contents',here.map(m=>'<span>'+text(m.label)+'</span>').join('')):(order?'<span class="pr-empty">Place here</span>':'<span class="pr-blank" aria-hidden="true"></span>'));
      const label=(order?'Place '+(i+1):z.label)+(filled?', '+here.map(v=>v.label).join(', '):', empty');
      const cl='pr-zone'+(filled?' pr-filled':'');
      return !picked&&limited?'<div class="'+cl+' pr-static" data-drop data-cmd="pr-drop" data-v="'+i+'">'+body+'</div>':target(body,i,filled,'Place in '+label,cl);
    }).join('');
    const top=act?sceneHead(c,ctx,a):teachBack?summary(pic(ctx,c.listener,68),'<span>'+text(c.situation)+'</span>'):'';
    const instructions=picked?'Choose a '+(dest==='groups'?'group':'place')+'.':act?(c.setting==='kit.feelings.body'?'Pick a feeling. Then place it.':'Pick an action. Then place it.'):share?'Pick a piece. Then choose a place.':order?'Move each card to its place.':teachBack?'Pick a piece. Then place it.':'Move each card to a group.';
    const bank=tabs(sourceButtons,shown.length,'pr-bank'+(share?' pr-share':''));
    const list=tabs(targets,dg.ids.length,'pr-zones'+(order?' pr-order':'')+(share?' pr-share':''));
    const pager=picked?dg.more:pg.more+(ctx.method==='drag'?dg.more:'');
    const replay=(order||teachBack)&&Object.keys(p).length?btn('hear',icon('sound',22)+'Play my work'):'';
    const skip=act?btn('pass',a.pass?'Try the scene':'Pass for now','','pr-skip','',press(!!a.pass)):'';
    const extra=teachBack?(a.writing?clipboard('My words',a):btn('write',icon('book',22)+'Add words')):'';
    return top+note(a.pass?'You passed this scene.':a.last||instructions)+bank+list+wrap('row',pager+replay+skip+extra);
  }
  /* The saved figure contains learner placements only. It can also be used as the reflection target. */
  function art(step,a,ctx,reflection=null){
    for(const ext of [window.Tech,window.Human])if(ext?.has(step?.template))return ext.art(step,a,ctx,reflection);
    if(!step?.scene||!a)return '';
    const c=step.scene,t=step.template,p=a.placed||{},s=reflection;
    const nodes=[];
    if(t==='place-on-a-line'){
      const lo=c.left.numerator/c.left.denominator,hi=c.right.numerator/c.right.denominator;
      seq(c.intervals+1).forEach((i)=>{
        const labels=c.markers.flatMap((m,j)=>p[j]===i?[m.label]:[]).join(', ');
        const name=i===0?String(lo):i===c.intervals?String(hi):'';
        nodes.push({html:'<span class="pr-dot">'+(labels?text(labels):'<i></i>')+'</span><span class="pr-artend">'+esc(name)+'</span>',name:name||'position '+i+' after '+lo,marked:!!labels});
      });
    }else if(t==='highlight-in-passage'){
      c.segments.forEach((label,i)=>nodes.push({html:text(label),name:label,marked:(a.ranges||[]).some(([l,h])=>l<=i&&i<=h)}));
    }else if(t==='sort-into-groups'){
      Object.entries(p).forEach(([i,pos])=>{let label=c.items[i].label+' · '+c.groups[pos]?.label;nodes.push({html:text(label),name:label})});
    }else if(t==='put-in-order'){
      Object.entries(p).sort((a,b)=>a[1]-b[1]).forEach(([i,pos])=>nodes.push({html:'<span class="pr-num">'+(pos+1)+'</span>'+text(c.items[i].label),name:c.items[i].label}));
    }else return '<span class="pr-writeup">'+text(describe(step,a))+'</span>';
    const pg=s?page(nodes.length,'places',s,ctx):null;
    const mode=t==='place-on-a-line'?'axis':t==='highlight-in-passage'?'text':'cards';
    const cells=nodes.map((o,k)=>{
      const pinned=s?.anchor===k&&s.pinned;
      const cl='pr-cell'+(o.marked?' pr-on':'')+(pinned?' pr-pinon':'');
      const data=(pinned?marked(true):'')+o.html;
      return s&&pg.active(k)?target(data,k,pinned,'Mark '+o.name,cl):'<span class="'+cl+'">'+data+'</span>';
    });
    const result='<span class="pr-art pr-art-'+mode+(s?' pr-edit':'')+'" '+(mode==='axis'?'dir="ltr" ':'dir="auto" ')+(s?'role="group" aria-label="My work"':'role="img" aria-label="'+esc(describe(step,a))+'"')+'>'+cells.join(mode==='text'?' ':'')+'</span>';
    return result+(s&&pg.more?wrap('row',pg.more):'');
  }
  function reflection(c,a,ctx){
    const current=ctx.previous||a.previous||'', trace=ctx.trace;
    if(!current&&!trace?.step)return note('No earlier work is open. You can add a note.')+clipboard('My note',a);
    const marker=pick(pic(ctx,c.marker,34)+text(a.pick!=null?'Mark ready':'Pick up mark')+sym(ctx),0,a.pick!=null,'Pick up mark','pr-tool');
    const here=trace?.step&&trace.a?art(trace.step,trace.a,ctx,a):target((a.pinned?marked(true):'')+'<span>'+text(current)+'</span>',0,!!a.pinned,'Mark my work. '+current,'pr-reflection');
    return wrap('row',marker)+here+note(a.pinned?'You marked your work.':'Put the mark on your work.')+(a.writing?clipboard('My note',a):wrap('row',btn('write',icon('book',22)+'Add a note')));
  }
  let edit=null;
  if(typeof document!=='undefined')document.addEventListener('input',event=>{
    if(!event.target.matches('[data-pr-note]')||!edit)return;
    edit.a.note=event.target.value.slice(0,280);edit.ctx.save?.();
  });
  function html(step,a,ctx){
    for(const ext of [window.Tech,window.Human])if(ext?.has(step?.template))return ext.html(step,a,ctx);
    const t=step.template,c=step.scene;
    if(t==='look-back'||t==='teach-it-back')edit={a,ctx};
    let body='';
    if(t==='welcome')body=welcome(c,a,ctx);
    else if(t==='teach')body=teach(c,a,ctx);
    else if(t==='split-into-parts')body=split(c,a,ctx);
    else if(t==='place-on-a-line')body=line(c,a,ctx);
    else if(t==='highlight-in-passage')body=passage(c,a,ctx);
    else if(t==='look-back')body=reflection(c,a,ctx);
    else body=board(t,c,a,ctx);
    return '<div class="pr" data-template="'+esc(t)+'"><div class="pr-body">'+body+'</div></div>';
  }
  function act(cmd,v,step,a,ctx){
    for(const ext of [window.Tech,window.Human])if(ext?.has(step?.template))return ext.act(cmd,v,step,a,ctx);
    const t=step.template,c=step.scene,n=Number(v);
    const speak=s=>ctx.speak?.(s);
    if(cmd==='pr-explore'){a.object=n;speak(title(ctx,c.objects[n]));return}
    if(cmd==='pr-page'){
      const [kind,length]=String(v).split('|');
      a['page_'+kind]=((a['page_'+kind]||0)+1)%Number(length);delete a.last;return;
    }
    if(cmd==='pr-undo'){
      if(a.start!=null)delete a.start;
      else a.ranges?.pop();
      return;
    }
    if(cmd==='pr-phrase'){
      if(a.start==null){a.start=n;return}
      if(a.start===n){delete a.start;return}
      const start=Math.min(n,a.start),end=Math.max(n,a.start);
      a.ranges=(a.ranges||[]).filter(([l,r])=>r<start||l>end);
      a.ranges.push([start,end]);delete a.start;return;
    }
    if(cmd==='pr-write'){a.writing=true;return}
    if(cmd==='pr-pass'){a.pass=!a.pass;delete a.last;delete a.pick;return}
    if(cmd==='pr-model'||cmd==='pr-prevmodel'||cmd==='pr-replay'){
      a.model=cmd==='pr-replay'?0:Math.max(0,Math.min(c.steps.length-1,(a.model||0)+(cmd==='pr-model'?1:-1)));
      speak(c.steps[a.model].line);return;
    }
    if(cmd==='pr-hear'){
      const line=t==='teach'?c.steps[a.model||0].line:t==='highlight-in-passage'?c.segments.join(' '):describe(step,a);
      speak(line);return;
    }
    if(cmd==='pr-cancel'){delete a.pick;delete a.last;return}
    if(cmd==='pr-pick'){
      a.pick=a.pick===n?null:n;
      delete a.last;delete a.pass;return;
    }
    if(cmd!=='pr-drop')return;
    if(t==='split-into-parts'){
      const cuts=a.cuts||[];a.cuts=cuts.includes(n)?cuts.filter(i=>i!==n):[...cuts,n].sort((l,r)=>l-r);delete a.pick;return;
    }
    if(t==='look-back'){
      a.pinned=!a.pinned||a.anchor!==n;
      a.previous=ctx.previous||'';
      if(a.pinned)a.anchor=n;else delete a.anchor;
      delete a.pick;return;
    }
    if(t==='place-on-a-line'){
      if(a.pick==null && c.markers.length!==1)return;
      a.placed={...a.placed,[a.pick??0]:n};delete a.pick;return;
    }
    const {items,zones}=setup(t,c);
    if(a.pick==null){
      const entry=Object.keys(a.placed||{}).find(i=>a.placed[i]===n);
      if(entry!=null){a.pick=Number(entry);a.last='Move '+items[entry].label+'.'}
      else a.last='Pick up a piece first.';
      return;
    }
    const i=a.pick,m=items[i],z=zones[n];
    if(!m||!z)return;
    const p=a.placed||{};
    if(t==='put-in-order'){
      const old=Object.keys(p).find(k=>p[k]===n);
      if(old!=null&&Number(old)!==i){if(p[i]!=null)p[old]=p[i];else delete p[old]}
    }
    if(t==='act-in-scene'&&Object.keys(p).length>=c.turns){
      const first=Object.keys(p)[0];delete p[first];
    }
    p[i]=n;a.placed=p;delete a.pick;delete a.pass;
    a.last='You put “'+m.label+'” '+(t==='put-in-order'?'in place '+(n+1):'with “'+z.label+'”')+'.';
  }
  function ready(step,a){
    for(const ext of [window.Tech,window.Human])if(ext?.has(step?.template))return ext.ready(step,a);
    const t=step.template,c=step.scene,count=Object.keys(a.placed||{}).length;
    switch(t){
      case 'welcome':return true;
      case 'teach':return (a.model||0)>=c.steps.length-1;
      case 'split-into-parts':return (a.cuts||[]).length===c.parts-1;
      case 'share-out':return count===c.count;
      case 'place-on-a-line':return count===c.markers.length;
      case 'highlight-in-passage':return !!a.ranges?.length&&a.start==null;
      case 'sort-into-groups':case 'put-in-order':return count===c.items.length;
      case 'teach-it-back':return count>0||!!a.note?.trim();
      case 'act-in-scene':return count>0||!!a.pass;
      case 'look-back':return !!a.pinned||!!a.note?.trim();
      default:return false;
    }
  }
  function describe(step,a){
    for(const ext of [window.Tech,window.Human])if(ext?.has(step?.template))return ext.describe(step,a);
    const t=step.template,c=step.scene,p=a.placed||{},n=Object.keys(p).length;
    switch(t){
      case 'welcome':return Number.isInteger(a.object)?'You explored an object in the scene.':'You opened the scene.';
      case 'teach':return ready(step,a)?'You reached the end of the example.':'You opened the example.';
      case 'split-into-parts':{
        const cuts=a.cuts||[];
        return cuts.length?'You made '+(cuts.length+1)+' parts. You cut at '+(cuts.length===1?'mark ':'marks ')+cuts.join(', ')+'.':'The whole has no cuts yet.';
      }
      case 'place-on-a-line':return n?Object.entries(p).map(([i,v])=>'You put '+c.markers[i].label+' at '+(v===0?'the start':v===c.intervals?'the end':'mark '+v+' after '+(c.left.numerator/c.left.denominator))+'.').join(' '):'The marker is ready to move.';
      case 'highlight-in-passage':return a.ranges?.length?'You marked '+a.ranges.map(([l,r])=>'“'+c.segments.slice(l,r+1).join(' ')+'”').join(' and '):'The passage has no highlights yet.';
      case 'look-back':return (a.pinned?'You marked your work.':'')+(a.note?.trim()?' You added “'+a.note.trim()+'”':'');
      case 'put-in-order':return n?'You arranged these steps. '+Object.entries(p).sort((l,r)=>l[1]-r[1]).map(([k,index])=>(index+1)+'. '+c.items[k].label).join(' '):'You have not placed a card yet.';
      case 'act-in-scene':if(a.pass)return 'You chose to pass this scene.';break;
    }
    const {items,zones}=setup(t,c);
    if(t==='share-out')return n?'You shared '+n+' '+(n===1?product(c):product(c)+'s')+'. '+zones.map((z,i)=>z.label+' has '+Object.values(p).filter(x=>x===i).length+'.').join(' '):'You have not shared a piece yet.';
    if(t==='teach-it-back'&&a.note?.trim()&&!n)return 'You wrote “'+a.note.trim()+'”';
    if(!n)return 'You have not moved a piece yet.';
    const line=Object.entries(p).map(([k,i])=>'“'+items[k].label+'” with “'+zones[i].label+'”').join(', ');
    return 'You put '+line+'.'+(a.note?.trim()?' You added “'+a.note.trim()+'”':'');
  }
  window.Prim={html,act,ready,describe,art};
})();
