(() => {
  'use strict';
  const {read,href,lang,modules,byKey,states}=window.FocusKit;
  const root=document.querySelector('#view');
  let cleanup,ctx;
  function draw(raw){
    if(typeof cleanup==='function')cleanup();
    const c=ctx=read(raw);
    if(!c.state){
      if(!states.length)return;
      return draw('#'+states[0].key);
    }
    const app=modules[c.area];
    lang(c);
    c.go=next=>{
      const key=next.includes('/')?next:c.area+'/'+next;
      if(!byKey.has(key)){console.error('Unknown Focus state '+key);return}
      const nextHash=href(c,{key});
      if(parent!==window)parent.postMessage({action:'focusView',route:nextHash},'*');
      else if(location.hash!==nextHash)location.hash=nextHash;
      else draw(nextHash);
    };
    document.title=(c.ar?c.state.ar:c.state.en)+' · Aivo Focus';
    document.body.dataset.area=c.area;
    root.dataset.screen=c.key;
    root.innerHTML=app.render(c);
    cleanup=app.afterRender?.(c,root);
    window.scrollTo(0,0);
    if(parent!==window)parent.postMessage({action:'focusReady',key:c.key},'*');
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-go]');
    if(!b||b.disabled||b.getAttribute('aria-disabled')==='true'||e.defaultPrevented)return;
    e.preventDefault();ctx.go(b.dataset.go);
  });
  addEventListener('hashchange',()=>draw(location.hash));
  addEventListener('message',e=>{
    if(parent!==window&&e.source===parent&&e.data?.action==='focusRoute'&&typeof e.data.route==='string')draw(e.data.route);
  });
  if(window.focusInitial||location.hash||parent===window)draw(window.focusInitial||location.hash);
})();
