
(()=>{
  const root=document.querySelector('.fam-page');
  if(!root)return;
  const q=(s)=>root.querySelector(s);
  root.querySelectorAll('[data-fam-filter]').forEach(button=>button.addEventListener('click',()=>{
    const choice=button.dataset.famFilter;
    root.querySelectorAll('[data-fam-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    root.querySelectorAll('[data-fam-kind]').forEach(box=>box.hidden=choice!=='all'&&!box.dataset.famKind.split(' ').includes(choice));
    q('[data-fam-announcement]').textContent=button.dataset.famSay;
  }));
  function visit(){
    const box=document.getElementById(location.hash.slice(1));
    if(!box||!root.contains(box))return;
    if(box.hidden)q('[data-fam-filter="all"]')?.click();
    if(box.matches("details"))box.open=true;
    if(box.matches('[data-fam-kind]'))box.querySelector('details').open=true;
  }
  window.addEventListener('hashchange',visit);
  visit();
  root.querySelectorAll('[data-fam-toggle]').forEach(b=>b.addEventListener('click',()=>{
    const target=document.getElementById(b.getAttribute('aria-controls'));
    target.hidden=!target.hidden;
    b.setAttribute('aria-expanded',String(!target.hidden));
    if(!target.hidden)target.querySelector('textarea, input')?.focus();
  }));
  root.querySelectorAll('[data-fam-checked]').forEach(b=>b.addEventListener('click',ev=>{
    const input=document.getElementById(b.dataset.famChecked);
    input.setCustomValidity(input.value.trim()?'':input.dataset.famError);
    if(!input.reportValidity()){ev.preventDefault();ev.stopImmediatePropagation();}
  },true));
  root.querySelectorAll('[data-fam-draft]').forEach(b=>b.addEventListener('click',()=>{
    const box=b.closest('[data-fam-compose]'), field=box.querySelector('textarea');
    field.setCustomValidity(field.value.trim()?'':field.dataset.famError);
    if(!field.reportValidity())return;
    const result=box.querySelector('[data-fam-result]');
    result.hidden=false;
    result.querySelector('p').textContent=field.value.trim();
    result.focus();
  }));
  root.querySelectorAll('[data-fam-compose] textarea').forEach(field=>field.addEventListener('input',()=>{
    field.closest('[data-fam-compose]').querySelector('[data-fam-result]').hidden=true;
  }));
  root.querySelectorAll('[data-fam-retry]').forEach(b=>b.addEventListener('click',()=>{
    const target=b.closest('[data-fam-source]');
    target.querySelector('[data-fam-failed]').hidden=true;
    const answer=target.querySelector('[data-fam-recovered]');
    answer.hidden=false;
    answer.focus();
  }));
  root.querySelectorAll('[data-fam-setting]').forEach(field=>field.addEventListener('change',()=>{
    q('.fam-copy').dataset[field.dataset.famSetting]=field.value;
  }));
})();
