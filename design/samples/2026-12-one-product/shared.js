(()=>{
  const ar = document.documentElement.dir === 'rtl';
  const modal = document.getElementById('confirm-action');
  let trigger;
  function announce(btn, text) {
    const area = btn.closest('.card, .soft, article, form, section, main') || document.querySelector('main');
    let note = area.querySelector(':scope > .announcement');
    if(!note){note=document.createElement('div');note.className='announcement';note.setAttribute('role','status');note.tabIndex=-1;area.append(note)}
    note.textContent = text;
    note.focus();
  }
  document.addEventListener('click',event=>{
    const el=event.target.closest('[data-demo],[data-confirm],[data-print]');
    if(!el || event.defaultPrevented)return;
    event.preventDefault();
    if(el.dataset.print!==undefined){window.print();return;}
    if(el.dataset.confirm){
      trigger=el;
      modal.querySelector('h2').textContent=el.innerText;
      modal.querySelector('p').textContent=el.dataset.confirm;
      modal.showModal();
    }else announce(el,el.dataset.demo);
  });
  modal.addEventListener('close',()=>{
    if(trigger&&modal.returnValue==='confirm'){
      announce(trigger,trigger.dataset.done || (ar?'سُجّل الاختيار في المعاينة فقط.':'Choice recorded in this preview only.'));
      trigger.dispatchEvent(new CustomEvent('preview-confirm',{bubbles:true}));
    }
    modal.returnValue='';
    trigger=null;
  });
  for (const event of ['click','focusin']) document.addEventListener(event, e=>document.querySelectorAll('.tools details[open]').forEach(d=>{if(!d.contains(e.target))d.open=false}));
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape') document.querySelectorAll('.tools details[open]').forEach(d=>{d.open=false;d.querySelector('summary').focus()});
  });
  document.querySelectorAll('table').forEach(table=>{
    const heads=Array.from(table.querySelectorAll('thead tr:last-child th'), th=>th.textContent.trim());
    if(!heads.length)return;
    table.classList.add('responsive');
    table.querySelectorAll('tbody tr').forEach(row=>{
      if(row.cells.length!==heads.length)return;
      Array.from(row.cells).forEach((cell,i)=>{if(heads[i])cell.dataset.column=heads[i]});
    });
  });
  document.querySelectorAll('form').forEach(f=>{if(f.method!=='dialog')f.addEventListener('submit',e=>e.preventDefault())});
  function current(){
    const target=location.hash.slice(1);
    const tabs=document.querySelectorAll('.primary a');
    if(tabs.length && ['messages','care-messages'].includes(target)){
      tabs.forEach(a=>{if(a.hash===location.hash)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
    }
    const d=document.getElementById(target);
    if(d?.matches('details'))d.open=true;
    const parent=d?.closest('details');
    if(parent)parent.open=true;
  }
  current();window.addEventListener('hashchange',current);
})();
