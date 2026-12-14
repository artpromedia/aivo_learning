
(()=>{
 const ar=document.documentElement.dir==='rtl';
 function selectSection(){
  const nav=document.querySelector('.case-tabs');
  if(!nav)return;
  const sections=Array.from(document.querySelectorAll('[data-case]'));
  const active=sections.find(s=>s.id===location.hash.slice(1))||sections[0];
  sections.forEach(panel=>panel.hidden=panel!==active);
  nav.querySelectorAll('a').forEach(a=>{if(a.hash==='#'+active.id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 }
 selectSection();window.addEventListener('hashchange',selectSection);
 document.querySelectorAll('form.case-form').forEach(f=>{
  const field=f.querySelector('textarea');
  const status=f.querySelector('output');
  const apply=f.querySelector('[type="submit"]');
  const conflict=f.querySelector('[data-conflict]');
  const setReady=()=>{apply.disabled=false;status.textContent=ar?'تعديلات غير محفوظة':'Unsaved changes'};
  field.addEventListener('input',()=>{field.setCustomValidity('');if(!conflict||conflict.hidden)setReady()});
  f.querySelectorAll('[data-choose]').forEach(b=>b.addEventListener('click',()=>{
   if(b.dataset.choose==='newer')field.value=f.querySelector('[data-newer]').textContent;
   conflict.hidden=true;setReady();field.focus();
  }));
  f.addEventListener('submit',e=>{
   e.preventDefault();if(!field.value.trim()){field.setCustomValidity(ar?'اكتب ملاحظة قبل الحفظ.':'Enter a note before saving.');field.reportValidity();return}
   status.textContent=ar?'حُفظت هذه الفقرة في مسودّة المعاينة فقط.':'Row saved in this preview draft only.';
   field.defaultValue=field.value;apply.disabled=true;status.focus();
  });
 });
 const suspend=document.querySelector('[data-disable]');
 if(suspend){
  const box=document.getElementById('support-confirm'),reason=box.querySelector('textarea');
  const historyState=document.querySelector('[data-history-state]');
  // The native anchor jump runs before the destination panel is unhidden.
  window.addEventListener('hashchange',()=>{
   const title=location.hash==='#versions'?document.getElementById('history-title'):
    location.hash==='#supports'?document.getElementById('support-heading'):null;
   if(title){
    title.focus({preventScroll:true});
    title.closest('[data-case]').scrollIntoView({block:'start'});
   }
  });
  const showHistory=()=>{
   document.querySelectorAll('[data-history-view]').forEach(view=>view.hidden=view.dataset.historyView!==historyState.value);
  };
  historyState.onchange=showHistory;
  document.querySelector('[data-history-retry]').onclick=()=>{
   historyState.value='ready';showHistory();document.getElementById('history-title').focus();
  };
  suspend.onclick=()=>{box.showModal();reason.focus()};
  reason.addEventListener('input',()=>reason.setCustomValidity(''));
  box.querySelector('[data-accept]').onclick=()=>{
   if(!reason.value.trim()){reason.setCustomValidity(ar?'أدخل سببًا للمتابعة.':'Enter a reason to continue.');reason.reportValidity();return;}
   const entry=document.getElementById('history-entry').content.cloneNode(true);
   entry.querySelector('[data-history-reason]').textContent=reason.value.trim();
   document.querySelector('[data-history-view="ready"]').prepend(entry);
   historyState.value='ready';showHistory();
   box.close();suspend.hidden=true;
   const msg=document.getElementById('support-state');
   msg.textContent=ar?'أُوقفت البطاقة في المعاينة فقط. يظهر السبب في سجلّ الخطة حتى تعيد تحميل الصفحة.':'Off in this preview only. Your reason appears in plan history until you reload the page.';
   msg.focus();reason.value='';
  };
 }
 document.querySelectorAll('[data-choice-group]').forEach(group=>group.addEventListener('preview-confirm',()=>{
   group.querySelectorAll('button').forEach(b=>b.disabled=true);
 }));
})();


(() => {
  const root = document.getElementById('lesson-skills');
  if (!root) return;
  const q = selector => root.querySelector(selector);
  const ar = document.documentElement.dir === 'rtl';
  const t = (en,arabic) => ar ? arabic : en;
  const num = n => n.toLocaleString(ar ? 'ar-EG' : 'en-US');
  const rows = [...q('#pick-results').children];
  const key = row => row.dataset.graph + '/' + row.dataset.skill;
  const state = q('[data-pick-state]');
  const target = q('[data-pick-target]');
  const search = q('[data-pick-search]');
  const area = q('[data-pick-subject]');
  const band = q('[data-pick-band]');
  const save = q('[data-save-picks]');
  const note = q('[data-pick-note]');
  const goal = {picks: new Set([key(rows[0])]), legacy:true, savedLegacy:true};
  const objective = {picks: new Set(),legacy:false,savedLegacy:false};
  let draft = goal, page = 0, replacing = false, replacement = null;
  const pageSize = 3;
  function changed(line) {
    note.textContent = line || t('Unsaved changes','تغييرات غير محفوظة');
  }
  function list() {
    const available = !['failed','loading'].includes(state.value);
    const term = search.value.trim().toLowerCase();
    const matches = rows.filter(row =>
      (!area.value || row.dataset.area===area.value) && (!band.value || row.dataset.band===band.value) &&
      [row.querySelector('strong').textContent,row.querySelector('bdi').textContent,row.dataset.skill]
        .some(s=>s.toLowerCase().includes(term)));
    const max = Math.max(1, Math.ceil(matches.length/pageSize));
    page = Math.max(0, Math.min(page, max-1));
    const visible = matches.slice(page*pageSize,(page+1)*pageSize);
    rows.forEach(row => {
      row.hidden = !available || !visible.includes(row);
      const button = row.querySelector('[data-add]');
      button.disabled = draft.picks.has(key(row));
      button.firstChild.nodeValue = button.disabled ? t('Added','أُضيفت') :
        replacing ? t('Replace with this skill','الاستبدال بهذه المهارة') : t('Add','إضافة');
    });
    q('#pick-results').hidden = !available || !matches.length;
    q('[data-pick-error]').hidden = state.value !== 'failed';
    q('[data-pick-pages]').hidden = !available || max === 1;
    const pageText = t('Page ','الصفحة ') + num(page+1) + t(' of ',' من ') + num(max);
    q('[data-pick-page]').textContent = pageText;
    q('[data-prev]').disabled = page===0;
    q('[data-next]').disabled = page===max-1;
    q('[data-pick-count]').textContent = state.value === 'loading' ? t('Loading skills…','جارٍ تحميل المهارات…') :
      state.value === 'failed' ? t('Could not load the list.','تعذّر تحميل القائمة.') :
      !matches.length ? t('No matches. Change the search or filters.','لا توجد نتائج. غيّر كلمات البحث أو عوامل التصفية.') :
      t('Matching skills · ','المهارات المطابقة ') + num(matches.length) + (max>1 ? ' · '+pageText : '');
  }
  function render() {
    const selected = q('[data-chosen]');
    selected.replaceChildren();
    rows.filter(row=>draft.picks.has(key(row))).forEach(row=>{
      const item = row.cloneNode(true);
      item.hidden = false;
      const button = item.querySelector('[data-add]');
      button.removeAttribute('data-add');
      button.disabled = false;
      button.firstChild.nodeValue = t('Remove','حذف');
      button.onclick = () => {
        draft.picks.delete(key(row));
        if (key(row)===replacement) replacement = null;
        changed(); render(); search.focus();
      };
      selected.append(item);
    });
    q('[data-no-choice]').hidden = draft.legacy || draft.picks.size>0;
    q('[data-previous]').hidden = !draft.legacy;
    q('[data-pick-replace]').textContent = replacing ? t('Cancel replacement','إلغاء الاستبدال') : t('Replace','استبدال');
    q('[data-pick-restore]').hidden = !draft.savedLegacy || draft.legacy;
    q('[data-pick-objective]').hidden = draft!==objective;
    save.textContent = draft===objective ? t('Save objective row','حفظ صف الهدف المرحلي') : t('Save goal row','حفظ صف الهدف');
    save.disabled = state.value==='conflict' || replacing;
    q('[data-pick-conflict]').hidden = state.value!=='conflict';
    q('[data-pick-refusal]').hidden = state.value!=='refused';
    const other = rows.find(row=>!draft.picks.has(key(row))) || rows[1];
    q('[data-new-selection]').replaceChildren(other.querySelector('.pick-info').cloneNode(true));
    q('[data-pick-rejected]').replaceChildren(other.querySelector('.pick-info').cloneNode(true));
    list();
  }
  rows.forEach(row=>row.querySelector('[data-add]').onclick=()=>{
    draft.picks.add(key(row));
    if(replacing){draft.legacy=false;replacement=key(row);replacing=false;}
    if(state.value==='refused')state.value='ready';
    changed(t('Skill added to draft.','أُضيفت المهارة إلى المسودّة.'));
    render();search.focus();
  });
  q('[data-pick-replace]').onclick=()=>{
    replacing=!replacing;
    changed(replacing ? t('Choose a replacement below. The earlier reference stays until then.',
      'اختر مهارة بديلة أدناه. يبقى المرجع السابق حتى اختيار البديل.') : t('Earlier reference kept.','احتُفظ بالمرجع السابق.'));
    render(); if(replacing)search.focus();
  };
  q('[data-pick-remove]').onclick=()=>{
    draft.legacy=false;replacing=false;replacement=null;changed();render();
    q('[data-pick-restore] button').focus();
  };
  q('[data-pick-restore] button').onclick=()=>{
    draft.legacy=true;if(replacement)draft.picks.delete(replacement);replacement=null;
    changed(t('Earlier reference restored.','أُعيد المرجع السابق.'));render();q('[data-pick-replace]').focus();
  };
  q('[data-pick-objective] textarea').oninput=event=>{event.target.setCustomValidity('');changed()};
  save.onclick=()=>{
    const objectiveText=q('[data-pick-objective] textarea');
    if(draft===objective&&!objectiveText.value.trim()){
      objectiveText.setCustomValidity(t('Enter an objective.','اكتب الهدف المرحلي.'));objectiveText.reportValidity();return;
    }
    draft.savedLegacy=draft.legacy;replacement=null;
    if(state.value==='refused')state.value='ready';
    changed(t('Row saved in this preview only. The active plan is unchanged.','حُفظ الصف في المعاينة فقط. لم تتغير الخطة السارية.'));
    render();note.focus();
  };
  target.onchange=()=>{
    draft=target.value==='goal'?goal:objective;replacing=false;replacement=null;
    state.value='ready';page=0;area.value=band.value=search.value='';note.textContent='';render();
  };
  q('[data-pick-retry]').onclick=()=>{state.value='ready';render();search.focus()};
  q('[data-pick-latest]').onclick=()=>{
    const other=rows.find(row=>!draft.picks.has(key(row))) || rows[1];
    draft.picks=new Set([key(other)]);state.value='ready';replacing=false;
    changed(t('Newer selection loaded. Review it before saving.','حُمّل الاختيار الأحدث. راجعه قبل الحفظ.'));render();note.focus();
  };
  q('[data-pick-own]').onclick=()=>{state.value='ready';changed();render();note.focus()};
  state.onchange=()=>{replacing=false;note.textContent='';render();q('[data-pick-count]').scrollIntoView({block:'nearest'})};
  [area,band].forEach(field=>field.onchange=()=>{page=0;list()});
  search.oninput=()=>{page=0;list()};
  function move(delta) {
    page+=delta;list();
    (q('#pick-results li:not([hidden]) button:not(:disabled)')||search).focus();
  }
  q('[data-prev]').onclick=()=>move(-1);
  q('[data-next]').onclick=()=>move(1);
  render();
})();
