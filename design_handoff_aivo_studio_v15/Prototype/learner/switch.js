/* Loaded after the Studio and review shell. No interval, timeout or auto-advance. */
function switchHelp(){
  const key=s.switchKey==='F8'?'F8':'Space';
  return s.scanType==='steps'
    ? 'Press '+key+' to move. Press Enter or tap Choose to select.'
    : 'Tap '+key+' to move. Hold for '+Number(s.holdMs)/1000+' seconds and release to choose.';
}
(()=>{
  if(!['Space','F8'].includes(s.switchKey))s.switchKey='Space';
  if(!['hold','steps'].includes(s.scanType))s.scanType='hold';
  if(!Number.isFinite(Number(s.holdMs))||Number(s.holdMs)<=0)s.holdMs=600;
  let press=null,browsing=null,options=null;
  const active=()=>s.method==='scan';
  const area=()=>document.querySelector('dialog[open]')||document.querySelector('#canvas');
  const input='textarea,input:not([type=button],[type=submit],[type=reset],[type=checkbox],[type=radio],[type=file],[type=image],[type=range]),[contenteditable=true]';
  const selectors='button,a[href],summary,textarea,select,input:not([type=hidden]),[contenteditable=true],[tabindex]:not([tabindex="-1"])';
  const usable=n=>!!n?.isConnected&&area()?.contains(n)&&n.matches(selectors)&&!n.matches(':disabled,[aria-disabled=true],.pad,[data-scan-op]')&&!n.closest('[hidden],[inert],[aria-hidden=true]')&&!!n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden';
  function current(){return usable(document.activeElement)?document.activeElement:usable(scanTarget)?scanTarget:null}
  function focus(n,preview=false){
    if(!n)return;
    scanTarget=n;browsing=preview&&n.matches(input)?n:null;
    n.focus({preventScroll:true});
    n.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function closeOptions(refocus=true){
    if(!options)return;
    const {field,list}=options;options=null;list.remove();
    if(refocus&&usable(field))focus(field)
  }
  function selectOptions(field){
    closeOptions(false);
    const list=document.createElement('div');list.className='scan-options';list.setAttribute('role','group');list.setAttribute('aria-label',field.getAttribute('aria-label')||'Choices');
    const add=(name,act,selected)=>{
      const b=document.createElement('button');b.type='button';b.className='outline';b.textContent=(selected?'✓ ':'')+name;
      if(selected!==undefined)b.setAttribute('aria-pressed',String(selected));
      b.onclick=act;list.append(b)
    };
    for(const opt of field.options){
      if(opt.disabled||opt.hidden||opt.parentElement.disabled)continue;
      add(opt.label,()=>{
        if(field.multiple)opt.selected=!opt.selected;else field.selectedIndex=opt.index;
        closeOptions();field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}))
      },opt.selected)
    }
    add('Cancel',()=>closeOptions());
    field.insertAdjacentElement('afterend',list);options={list,field};focus(list.querySelector('button'))
  }
  scanMove=function(){
    if(!active())return;
    if(options&&!options.list.isConnected)options=null;
    const candidates=[...(options?.list||area()).querySelectorAll(selectors)].filter(usable);
    if(!candidates.length)return;
    scanIndex=(candidates.indexOf(current())+1)%candidates.length;
    focus(candidates[scanIndex],true)
  };
  function choose(){
    const n=current();
    if(!n)return scanMove();
    if(n.tagName==='SELECT')return selectOptions(n);
    focus(n);
    if(n.matches(input)){
      n.click();const live=document.getElementById('live');
      if(live)live.textContent='You can type now. Press F8 to move on.';
    }else n.click()
  }
  // A scanned field is a stop until selected. Tab, touch and ordinary typing go straight to editing.
  window.addEventListener('focusin',e=>{
    if(!active())return;
    if(e.target!==browsing)browsing=null;
    if(usable(e.target))scanTarget=e.target;
    if(options&&e.target!==options.field&&!options.list.contains(e.target)&&!e.target.closest('[data-scan-op],.pad'))closeOptions(false)
  },true);
  const cancel=()=>{press=null;held=null};
  function finish(){
    const down=press;cancel();if(!down||down.scope!==area()||!active())return;
    const select=down.op==='choose'||(down.op==='hold'&&performance.now()-down.start>=Number(s.holdMs));
    if(select)choose();else scanMove()
  }
  function onKey(e){
    if(!active())return;
    if(e.key==='Escape'&&options?.list.isConnected){e.preventDefault();e.stopImmediatePropagation();closeOptions();return}
    const code=e.code||({' ':'Space',F8:'F8'}[e.key]);
    if(!['Space','F8'].includes(code)){
      if(e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey)browsing=null;
      if(e.key==='Enter'&&e.target===browsing){e.preventDefault();choose()}
      return
    }
    // Override the original document-level Space/F8 handler without disabling native editing.
    e.stopPropagation();
    if(e.target.closest('#review-tools')||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
    const editing=e.target.matches(input)&&e.target!==browsing;
    if(editing&&code==='Space')return;
    if(code!==s.switchKey&&!(editing&&code==='F8'))return;
    if(e.target.closest('[data-scan-op]')&&code==='Space')return;
    e.preventDefault();
    if(!e.repeat&&!press)press={key:code,start:performance.now(),scope:area(),op:s.scanType}
  }
  window.addEventListener('keydown',onKey,true);
  window.addEventListener('keyup',e=>{
    const code=e.code||({' ':'Space',F8:'F8'}[e.key]);
    if(!active()||!['Space','F8'].includes(code))return;
    e.stopPropagation();if(press?.key===code){e.preventDefault();finish()}
  },true);
  const control=e=>e.target.closest('.scanbar .pad,.pop-pad .pad,[data-scan-op]');
  window.addEventListener('pointerdown',e=>{
    if(!active())return;
    const pad=control(e);
    if(!pad){browsing=null;return}
    if(e.button!==0||!e.isPrimary)return;
    e.preventDefault();e.stopPropagation();pad.setPointerCapture(e.pointerId);
    press={id:e.pointerId,scope:area(),start:performance.now(),op:pad.dataset.scanOp||s.scanType,pad}
  },true);
  window.addEventListener('pointerup',e=>{
    if(!press||press.id!==e.pointerId)return;
    e.preventDefault();e.stopPropagation();
    const r=press.pad.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return cancel();
    finish()
  },true);
  window.addEventListener('pointercancel',cancel,true);
  window.addEventListener('blur',cancel);
  window.addEventListener('click',e=>{
    if(!active())return;
    const pad=control(e);if(!pad)return;
    e.preventDefault();e.stopPropagation();
    // Native Enter, Space and assistive click events have no prior pointer sequence.
    if(!e.detail){if(pad.dataset.scanOp==='choose')choose();else scanMove()}
  },true);
  function sync(){
    if(!active()){cancel();closeOptions(false);return}
    const key=[s.switchKey,s.scanType,s.holdMs].join(':');
    for(const group of document.querySelectorAll('.scanbar,.pop-pad')){
      if(group.dataset.scanReady===key)continue;
      group.dataset.scanReady=key;
      const exit=group.querySelector('[data-cmd=stopscan]');
      const steps=s.scanType==='steps';
      group.innerHTML=steps
      ? '<button type="button" class="pad" data-scan-op="move">Move</button><button type="button" class="pad" data-scan-op="choose">Choose</button>'
      : '<button type="button" class="pad" data-scan-op="hold" aria-label="Switch pad. '+switchHelp()+'">Switch pad</button>';
      if(exit){
        if(!steps){const n=document.createElement('span');n.textContent='Tap to move. Hold to choose.';group.append(n)}
        group.append(exit)
      }
    }
  }
  const observer=new MutationObserver(sync);
  for(const n of [document.getElementById('canvas'),document.getElementById('pop')])if(n)observer.observe(n,{childList:true,subtree:true});
  sync()
})();
