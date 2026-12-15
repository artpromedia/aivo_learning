/* Gate 2. The four app destinations use the same Studio home sections. */
(() => {
  'use strict';
  const titles = {plan:'Today’s plan',tutors:'My tutors',work:'My work'};
  const glyphs = {plan:'path',tutors:'people',work:'gallery'};
  const age = (c,s,m,t) => c.age==='early'?s:c.age==='teen'?t:m;
  const enrolled = c => c.plan;
  const next = c => {
    const open = enrolled(c).filter(k=>!c.done.includes(k));
    return open.includes(c.tutor)?c.tutor:open[0];
  };
  const info = (c,id) => c.lessons[id]?.identity || roster[id] || {name:'Homework',subject:'Homework'};
  const paused = (c,id) => c.paused.find(item=>item.tutor===id);
  const heading = (c,key,label) => c.page===key ? '' : '<h2>'+icon(glyphs[key],26)+esc(label)+'</h2>';
  const inlineArt = (c,id,size) => '<span aria-hidden="true" class="g2thumb">'+c.pic(c.cover(id,true),size)+'</span>';
  const person = (c,id,state='idle') => c.age==='teen'||!roster[id]?inlineArt(c,id,66): bot(id,state);
  const friendlyWorld = w => String(w).charAt(0).toUpperCase()+String(w).slice(1);
  const labels = c => {
    if(c.page!=='home' && titles[c.page])return [titles[c.page],''];
    const tutor = next(c), intro = c.first && !c.done.length && !c.paused.length;
    const sal = (intro?'Welcome, ':'Hi, ')+c.name+(c.age==='teen'?'.':'!');
    if(!tutor)return [sal, age(c,'All done. You can rest.','You finished your plan. You can rest now.','Your plan is complete. Your work is on the shelf.')];
    const name=info(c,tutor).name;
    if(intro)return [sal,age(c,'I’m '+name+'. Press Start.','I’m '+name+'. Press Start when you’re ready.',name+' here. You can start with any activity.')];
    if(c.calm)return [sal,age(c,'Take your time.','Take your time. I’m here with you.','Take your time. You can pause whenever you need.')];
    if(paused(c,tutor))return [sal,age(c,'You can keep going.','You can continue where you stopped.','Your last activity is ready to continue.')];
    const whole=c.asset('world.whole')?.singular;
    const feature=whole&&c.lessons[tutor]?.steps?.[0]?.scene?.objects?.includes('world.whole');
    if(feature)return [sal,age(c,'Let’s split the '+whole+'.','I’m '+name+'. Let’s split the '+whole+' into equal parts.','You can start by dividing the '+whole+' into equal parts.')];
    return [sal,age(c,'I’m '+name+'. Let’s start.','I’m '+name+'. You can choose what to do first.','You can follow your plan or choose a different activity.')];
  };
  function greeting(c) { return labels(c).filter(Boolean).join(' '); }
  function welcome(c) {
    const id=next(c)||enrolled(c).find(k=>k===c.tutor)||enrolled(c)[0];
    const [sal,line]=labels(c), world=friendlyWorld(c.world);
    return '<section class="welcome" aria-label="'+esc(info(c,id).name)+'">'+
      (c.age==='teen'?'':person(c,id,next(c)?'idle':'pleased'))+
      '<div class="hello g2greeting"><h1 id="focushead" tabindex="-1">'+c.caption(sal)+'</h1> <div class="intro">'+c.caption(line)+'</div></div>'+
      c.replay+'<div class="spacer"></div>'+
      b('world','<span aria-hidden="true" class="g2worldpic">'+c.pic('world.mover',45)+'</span><span>'+esc(world)+'</span>'+icon('down',19),'world','','Change my world. '+world)+'</section>';
  }
  function hero(c) {
    const id=next(c);
    if(!id) return '<section class="hero rest">'+(c.age==='teen'?icon('check',55):c.pic('world.completion',125))+
      '<div><span class="brow">'+icon('check')+' '+(c.age==='teen'?'Plan complete':'All done')+'</span><h2>'+
      age(c,'Time to rest','Time to rest','Finished for today')+'</h2><p>'+
      (c.works.length?'Your work is in My work.':'You can rest now.')+'</p></div></section>';
    const l=c.lessons[id], p=paused(c,id), t=info(c,id);
    const detail=(c.age==='early'?t.name:t.subject+' with '+t.name);
    let saved=p?'<div class="herosaved"><b>'+age(c,'Keep going','Pick up where you left off','Continue your work')+'</b>'+(p.summary?'<span>'+esc(p.summary)+'</span>':'')+'</div>':'';
    return '<section class="hero">'+c.hero(id)+'<div class="hcopy"><div class="brow"><span class="next">Next up</span><span class="g2detail">'+esc(detail)+'</span></div>'+
      '<h2>'+esc(l.title)+'</h2><div class="time">'+icon('clock',20)+' About '+esc(l.minutes)+' min</div>'+saved+
      b(p?'resume':'start',icon('play')+'<span>'+(p?'Continue':'Start')+'</span>','primary go',id)+'</div></section>';
  }
  function plan(c) {
    const ids=enrolled(c), now=next(c), order=[...new Set([...c.done.filter(id=>ids.includes(id)),...(now?[now]:[]),...ids])];
    return '<section class="panel plan">'+heading(c,'plan',titles.plan)+'<ol>'+order.map(id=>{
      const l=c.lessons[id], t=info(c,id), state=c.done.includes(id)?'Done':now===id?'Now':'Later';
      const saved=paused(c,id), item=c.works.find(w=>w.tutor===id && w.type!=='homework');
      const [cmd,val]=state==='Done'?(item?['work',String(item.id)]:['page','work']):[saved?'resume':'start',id];
      const picture=c.age!=='teen'&&c.cover(id)==='world.whole'?'<span aria-hidden="true" class="g2thumb">'+c.pic('world.whole',65)+'</span>':inlineArt(c,id,65);
      const mini=esc(t.name+' · '+t.subject);
      const displayState=state;
      return '<li class="'+state+'">'+b(cmd,'<span class="step-dot">'+(state==='Done'?icon('check',18):'')+'</span>'+picture+
        '<span class="pname"><b>'+esc(l.title)+'</b><small>'+mini+'</small></span><span class="status">'+displayState+'</span>',
        'row',val,l.title+'. '+t.name+'. '+displayState+'. '+(state==='Done'?'View work':saved?'Continue':'Start'),state==='Now'?'aria-current="step"':'')+'</li>';
    }).join('')+'</ol></section>';
  }
  function resume(c) {
    return c.paused.filter(item=>item.tutor!==next(c)&&!c.done.includes(item.tutor)).map(item=>
      '<section class="panel resume">'+person(c,item.tutor)+'<div class="paused"><h2>'+age(c,'Keep going','Pick up where you left off','Continue your work')+'</h2><b>'+esc(item.title||c.lessons[item.tutor]?.title||'Homework')+
      '</b>'+(item.summary?'<div class="savedline">'+esc(item.summary)+'</div>':'')+'</div>'+
      b('resume',c.age==='teen'?'Continue':'Keep going','outline',item.tutor,'Continue '+(item.title||c.lessons[item.tutor]?.title||'homework'))+'</section>').join('');
  }
  function tutors(c) {
    return '<section class="panel tutors">'+heading(c,'tutors',titles.tutors)+'<div class="friends">'+(c.page==='tutors'?c.allTutors:enrolled(c)).map(id=>{
      const l=c.lessons[id], t=info(c,id), p=paused(c,id), done=c.done.includes(id);
      const work=c.works.find(w=>w.tutor===id&&w.type!=='homework');
      const [cmd,val]=done?(work?['work',String(work.id)]:['page','work']):[p?'resume':'start',id];
      return b(c.page==='tutors'?'pathTo':cmd,person(c,id)+'<b>'+esc(t.name)+'</b><small>'+esc(t.subject)+'</small>'+
        (c.page==='tutors'?'<span class="g2tutorTitle">'+esc(l.title)+'</span><span class="g2link">'+'Open path</span>':''),
        'friend',c.page==='tutors'?id:val,t.name+'. '+t.subject+'. '+(c.page==='tutors'?'Open path':done?'View work':p?'Continue':'Start')+' · '+l.title);
    }).join('')+'</div></section>';
  }
  function shelf(c) {
    const list=c.page==='work'?c.works:c.works.slice(0,3);
    let contents='<p class="empty">'+age(c,'Your work goes here.','Your finished work will go here.','Completed work will appear here.')+'</p>';
    if(list.length)contents='<div class="works">'+list.map(item=>{
      const id=c.lessons[item.tutor]?item.tutor:'homework';
      const picture=inlineArt(c,id,68);
      return b('work','<span class="madepic art-'+id+'">'+picture+'</span><b>'+esc(item.title)+'</b>'+
        (item.summary&&(c.page==='work'||c.age!=='early')?'<small class="g2summary">'+esc(item.summary)+'</small>':''),'piece',String(item.id),'View '+item.title+(item.summary?'. '+item.summary:''));
    }).join('')+'</div>';
    return '<section class="panel things">'+heading(c,'work',c.age==='teen'?'My work':'Things I made')+contents+
      (c.page==='home'&&c.works.length>3?b('page','See all my work','outline g2see','work'):'')+'</section>';
  }
  function homework(c){return '';
    const p=paused(c,'homework');
    return b(p?'resume':'start',icon('book',26)+'<span>'+(p?'Continue homework':'Homework help')+'</span>','soft g2hw','homework');
  }
  function html(c) {
    const simple=c.simplified&& !c.expanded, section=c.page==='work'?'things':c.page;
    const head='<main class="wrap landing g2home'+(simple&&c.page==='home'?' g2simple':'')+'" data-section="'+esc(section)+'">';
    if(c.page!=='home')return head+'<div class="g2section"><div class="g2sechead g2greeting"><h1 id="focushead" tabindex="-1">'+icon(glyphs[c.page],28)+c.caption(titles[c.page])+'</h1>'+c.replay+'</div>'+
      (c.page==='plan'?plan(c)+resume(c)+(!paused(c,'homework')?homework(c):''):c.page==='tutors'?tutors(c):shelf(c))+c.links(c.page)+'</div></main>';
    const toggle=c.simplified?b('expand',icon(c.expanded?'down':'gallery')+(c.expanded?'Show less':next(c)?'More choices':'See my work'),'outline g2expand','','','aria-expanded="'+!!c.expanded+'"'):'';
    return head+welcome(c)+'<div class="maincols"><div class="lead">'+hero(c)+(simple?'':next(c)?resume(c):'')+toggle+'</div>'+
      (simple?'': '<div class="g2plan">'+plan(c)+(next(c)&&!paused(c,'homework')?homework(c):'')+'</div>')+'</div>'+
      (simple?'':'<div class="lower">'+tutors(c)+shelf(c)+'</div>')+'</main>';
  }
  window.Home={html,greeting};
})();
