
(() => {
  const frame = document.querySelector('.entry-flow');
  if (!frame) return;
  const get = s => frame.querySelector(s);
  const all = s => Array.from(frame.querySelectorAll(s));
  const arabic = document.documentElement.lang === 'ar';
  const panels = all('[data-entry]');
  const start = panels.find(panel => !panel.hidden);
  let current = start;
  // This demonstration counts taps only. No PIN or password is saved or checked.
  let digits = 0;
  function drawPin() {
    const field = get('[data-pin]');
    if (!field) return;
    field.textContent = '●'.repeat(digits)+'○'.repeat(4-digits);
    field.setAttribute('aria-label', arabic ? 'أُدخل من الأرقام '+digits : digits+' of 4 digits entered');
    if (digits === 4) {
      digits=0;
      location.hash = 'pin-wrong';
    }
  }
  function pick(button) {
    all('[data-pick]').forEach(item=>item.setAttribute('aria-pressed', String(item===button)));
    get('[data-who]').textContent=button.lastChild.textContent;
  }
  all('[data-pick]').forEach(button => button.addEventListener('click',()=>pick(button)));
  if (get('[data-pick]')) pick(get('[data-pick]'));
  function press(value) {
    if (value==='clear') digits=0;
    else if(value==='back') digits=Math.max(0,digits-1);
    else digits=Math.min(4,digits+1);
    drawPin();
  }
  all('[data-digit]').forEach(btn=>btn.addEventListener('click',()=>press(btn.dataset.digit)));
  document.addEventListener('keydown',e=>{
    if (current?.id!=='pin' || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^[0-9٠-٩۰-۹०-९]$/.test(e.key)) {e.preventDefault();press('digit');}
    if (e.key==='Backspace') {e.preventDefault();press('back');}
  });
  function choices(){
    all('[data-need]').forEach(button=>{
      button.disabled=!all(button.dataset.need).every(box=>box.checked);
    });
  }
  frame.addEventListener('change',choices);
  all('[data-dest]').forEach(button=>button.addEventListener('click',()=>{
    if(button.disabled) return;
    const target=button.dataset.dest;
    location.href=arabic ? target.replace(/\.html$/, '-ar.html') : target;
  }));
  function answer(){
    const radio=get('[name="teacher-observation"]:checked');
    if(!radio) return;
    const observed=Number(radio.value)<4;
    get('#answer-context').hidden=!observed;
    const context=all('#answer-context select').filter(item=>item.selectedIndex>0).map(item=>item.selectedOptions[0].textContent);
    const values={
      answer: radio.nextElementSibling.textContent,
      context: observed?context.join(' · '):'',
      example: observed?get('[data-example]').value.trim():'',
    };
    all('[data-review]').forEach(item=>{
      item.textContent=values[item.dataset.review];
      item.parentElement.hidden=!item.textContent;
    });
  }
  let saveTimer;
  get('#observe')?.addEventListener('input',()=>{
    get('#attest').checked=false;
    choices();
    answer();
    const status=get('[data-save-label]');
    status.textContent=arabic?'جارٍ الحفظ…':'Saving…';
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>{status.textContent=status.parentElement.dataset.saved;},400);
  });
  function show(shift){
    const anchor=location.hash.slice(1);
    const found=panels.find(panel=>panel.id===anchor);
    if(anchor&&!found)return;
    current=found||start;
    panels.forEach(panel=>panel.hidden=panel!==current);
    const learner=['pin','picker','pin-wrong','pin-locked','pin-error','adult-help'].includes(current.id);
    document.body.classList.toggle('entry-learner',learner);
    all('[data-stage]').forEach(node=>{
      if(node.dataset.stage===current.dataset.step)node.setAttribute('aria-current','step');
      else node.removeAttribute('aria-current');
    });
    all('.entry-preview a').forEach(link=>{
      if(link.hash==='#'+current.id)link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    });
    get('.entry-preview').open=false;
    digits=0;
    drawPin();
    answer();
    choices();
    document.querySelectorAll('a[hreflang],.tools a').forEach(link=>{
      if(/\/(access|assessment|onboarding)(-ar)?\.html$/.test(link.pathname) &&
         link.pathname.split('/').pop().replace('-ar','')===location.pathname.split('/').pop().replace('-ar','')) link.hash=anchor;
    });
    if(shift){
      current.querySelector('h2').focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  }
  frame.addEventListener('click',e=>{
    const anchor=e.target.closest('a');
    if(anchor && anchor.getAttribute('href')==='#'+current.id && !anchor.target){
      e.preventDefault();
      show(true);
    }
  });
  window.addEventListener('hashchange',()=>show(true));
  show(false);
})();
