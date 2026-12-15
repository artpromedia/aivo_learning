(() => {
  'use strict';
  const here = new URL('.', document.currentScript?.src || document.baseURI);
  const esc = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ic = (n,w=19)=>window.ico?.(n,w)||'';
  const kinds = {Presentation:'No response needed',Independent:'Did it alone',Prompted:'With a prompt',Modelled:'Was shown how'};
  const stepNames = ['Meet the team','Name the project','See an example','Find the result','Order the steps','Explain the idea','Read the notes','Choose a change'];
  const levels = ['Time to think','Visual cue','Partial example','Full example'];
  const summary = [
    'Sage introduced the team and the reading task.',
    'Alex highlighted the sentence that names the project.',
    'Sage linked two details to the main idea of a report.',
    'Alex highlighted the result of the repair.',
    'Alex put the three sentences in order.',
    'Alex grouped the two details under one main idea.',
    'Alex marked the sentence about both suggestions.',
    'Alex chose bigger buttons for the robot. This was a personal choice.'
  ];
  const pieces = [
    'Our team built a robot for the school fair. Read or listen to our report.',
    '<mark>We built a robot for the school fair.</mark> Jo put on the wheels. I added a small speaker.',
    '“Our team made a sign.” Jo drew a robot. I wrote our team name.',
    'Our robot kept turning left. Jo found a loose wheel. She fixed the wheel. <mark>The robot drove in a straight line.</mark>',
    '<ol><li>We packed our robot for the trip.</li><li>First, we lined a box with foam.</li><li>Then we set the robot on the foam.</li></ol>',
    '<mark>We taught people to drive the robot.</mark><ul><li>Jo drew a map of the controls.</li><li>I showed how to stop the robot.</li></ul>',
    'Ari asked for bigger buttons. Sam wanted a light to show when the robot was on. <mark>Visitors gave us ideas to improve our robot.</mark>',
    'Ari asked for <mark>bigger buttons.</mark> Sam wanted a light to show when the robot was on.'
  ];
  let serial=0;
  window.workMount=async function workMount(root,role) {
    const id = 'review-work-'+(++serial);
    const host=document.createElement('div');
    host.className='workLab';root.replaceChildren(host);
    if(!['parent','teacher'].includes(role)){
      host.innerHTML='<div class="wkDenied"><h3>You do not have access to this.</h3><details><summary>How to check access</summary><p>Ask the person who invited you to check your access. Nothing has been shared.</p></details></div>';
      return;
    }
    host.innerHTML='<p role="status">Opening the saved steps…</p>';
    let frames,css;
    try{
      const res=await fetch(new URL('work-frames.json',here));
      if(!res.ok)throw Error();
      ({frames,css}=await res.json());
      if(!Array.isArray(frames)||frames.length!==8||frames.some((f,i)=>f.id!=='s'+(i+1)||!Object.hasOwn(kinds,f.support)||!Array.isArray(f.used)||!f.html))throw Error();
    }catch{
      if(root.contains(host)){
        host.innerHTML='<p role="status">The steps could not open. Your work is unchanged.</p><button type="button">Try again</button>';
        host.querySelector('button').onclick=()=>workMount(root,role);
      }
      return;
    }
    if(!root.contains(host))return;
    let at=3;
    const counts=['Independent','Prompted','Modelled'].map(k=>frames.filter(f=>f.support===k).length);
    const strip=()=>'<div class="wkCounts">'+[['user-round','Alone'],['message-square-text','With a prompt'],['presentation','Shown how']].map(([icon,label],i)=>'<span>'+ic(icon,18)+'<strong>'+counts[i]+'</strong> '+label+'</span>').join('')+'</div>';
    const nav=()=>'<ol class="wkRail" aria-label="Lesson steps">'+frames.map((f,i)=>'<li><button type="button" data-step="'+i+'"><span>'+(i+1)+'</span><span>'+stepNames[i]+'<small>'+kinds[f.support]+'</small></span></button></li>').join('')+'</ol>';
    const picker=()=>'<label class="wkPick"><span>Lesson step</span><select>'+frames.map((f,i)=>'<option value="'+i+'">'+(i+1)+' · '+stepNames[i]+'</option>').join('')+'</select></label>';
    const arrows = '<button type="button" data-move="-1" aria-label="Previous step">'+ic('chevron-left')+'</button><button type="button" data-move="1" aria-label="Next step">'+ic('chevron-right')+'</button>';
    host.innerHTML='<header class="wkHeader"><div><p class="wkLabel">Alex · Sage · Reading</p><h3>Our robot at the school fair</h3></div>'+strip()+'</header>'+
      '<p class="wkFine">This example shows six actions and two teaching steps. It records the help Alex used. It does not show what Alex can do every time.</p>'+
      '<div class="wkLayout">'+nav()+'<section class="wkSheet" aria-label="Selected work">'+picker()+
      '<div class="wkTools"><span aria-live="polite" aria-atomic="true"></span><div>'+arrows+'</div></div>'+
      '<div class="wkDetail"></div><button type="button" class="wkView">'+ic('eye')+'View learner screen</button></section></div>'+
      '<dialog aria-labelledby="'+id+'" class="wkModal"><div class="wkModalBar"><div><strong id="'+id+'">Learner screen</strong><p class="wkFine">Read-only · Sound off</p></div><div class="wkModalMoves">'+arrows+'</div><button type="button" data-work-close>Close</button></div><div class="wkClip" tabindex="0" role="region" aria-label="Scroll through the saved screen"></div></dialog>';
    const one=q=>host.querySelector(q),all=q=>Array.from(host.querySelectorAll(q));
    const modal=one('dialog'),clip=one('.wkClip'),open=one('.wkView');
    let observer;
    function preview(){
      observer?.disconnect();
      const f=frames[at], frame=document.createElement('iframe');
      frame.title='Read-only learner screen · '+stepNames[at];
      frame.setAttribute('sandbox','allow-same-origin');
      frame.setAttribute('tabindex','-1');
      one('.wkModalBar strong').textContent='Step '+(at+1)+' · '+stepNames[at];
      clip.replaceChildren(frame);
      clip.scrollTop=0;
      const measure=()=>{
        const inner=frame.contentDocument?.querySelector('#frame');
        if(!inner||!modal.open)return;
        frame.style.height='550px';
        const h=inner.scrollHeight;
        frame.style.height=(h+3)+'px';
      };
      frame.onload=()=>{
        measure();
        frame.contentDocument?.fonts.ready.then(measure);
        if(!frame.isConnected||!modal.open)return;
        let width=clip.clientWidth;
        observer=new ResizeObserver(()=>{
          if(width!==clip.clientWidth){width=clip.clientWidth;measure()}
        });
        observer.observe(clip);
      };
      frame.srcdoc='<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="'+esc(new URL('../',here).href)+'"><title>'+esc(f.title)+'</title>'+css.map(h=>'<link rel="stylesheet" href="'+esc(h)+'">').join('')+
        '<style>*{animation:none!important;transition:none!important}#frame{scrollbar-gutter:auto}body{pointer-events:none}</style></head>'+
        '<body class="'+esc(f.body)+'" data-age="'+esc(f.age)+'" data-method="'+esc(f.method)+'">'+f.html+'</body></html>';
      const desc=document.createElement('p');
      desc.className='wkAlt';desc.textContent='Sage said “'+f.line+'” '+summary[at]+' '+f.what;
      clip.prepend(desc);
    }
    function show(){
      const f=frames[at];
      all('[data-step]').forEach((b,i)=>i===at?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'));
      all('[data-move]').forEach(b=>b.setAttribute('aria-disabled',String(at+Number(b.dataset.move)<0||at+Number(b.dataset.move)>=frames.length)));
      one('select').value=String(at);
      one('.wkTools>span').textContent='Step '+(at+1)+' of 8 · '+kinds[f.support];
      const help=f.used.length?'<details class="wkSupport" open><summary>Support used · '+levels[f.used.length-1]+'</summary><ol>'+f.used.map((hint,i)=>'<li><b>'+levels[i]+'</b> “'+esc(hint)+'”</li>').join('')+'</ol></details>':
        '<p class="wkFine">'+(f.support==='Presentation'?'This teaching step is separate from Alex’s attempts.':'Alex did not open a hint for this step.')+'</p>';
      one('.wkDetail').innerHTML='<h4>'+esc(f.title)+'</h4><p>'+esc(summary[at])+'</p><div class="wkPaper"><div>'+ic(f.support==='Presentation'?'book-open':'file-text',17)+(f.support==='Presentation'?'Sage’s example':'My robot team report')+'</div><div>'+pieces[at]+'</div></div>'+help;
      if(modal.open)preview();
    }
    all('[data-step]').forEach(b=>b.onclick=()=>{at=Number(b.dataset.step);show()});
    all('[data-move]').forEach(b=>b.onclick=()=>{if(b.getAttribute('aria-disabled')!=='true'){at+=Number(b.dataset.move);show()}});
    one('select').onchange=e=>{at=Number(e.target.value);show()};
    open.onclick=()=>{modal.showModal();preview();one('[data-work-close]').focus()};
    one('[data-work-close]').onclick=()=>modal.close();
    modal.onclose=()=>{observer?.disconnect();clip.replaceChildren();open.focus({preventScroll:true})};
    show();
  };
})();
