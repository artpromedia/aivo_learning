(() => {
 const ar=document.documentElement.lang==='ar', t=(en,arabic)=>ar?arabic:en
 const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
 const dialog=$('#pop'), query=new URLSearchParams(location.search)
 const modal=(title,content)=>{
  $('#pop-title').textContent=title
  $('#pop-body').innerHTML=content
  dialog.showModal()
 }
 const today=$('#today-vm') ? JSON.parse($('#today-vm').textContent) : null
 const lesson=t(today?.primary?.title || 'Put fractions on a number line','الكسور على خط الأعداد')
 if(today){
  const task=today.primary, start=$('#start')
  if(!task || task.state!=='ready' || task.target.kind!=='lesson' || task.target.tutorId!=='nova') start.hidden=true
  else {
   start.dataset.state=task.state
   start.dataset.target=task.target.kind
   if($('.lesson-info h1'))$('.lesson-info h1').textContent=lesson
  }
 }
 const link=(label,key,val)=>{
  const url=new URL(location.href)
  url.searchParams.set(key,val)
  return '<a href="'+url.href.replaceAll('"','%22')+'" class="btn">'+label+'</a>'
 }
 const row=(a,b)=>'<div class="pop-row"><div><b>'+a+'</b><small>'+b+'</small></div></div>'
 const actions={
  plan:()=>modal(t('My plan','خطتي'),row(lesson,t('Math with Nova','الرياضيات مع نوفا'))+'<a class="btn primary" href="'+$('#start').href+'">'+t('Start','ابدأ')+'</a>'),
  tutors:()=>modal(t('Tutors','المعلّمون'),row(t('Nova · Math','نوفا · الرياضيات'),lesson)+row(t('Sage · Reading & writing','سيج · القراءة والكتابة'),t('Practice · Main idea and details','تدريب · الفكرة الرئيسية والتفاصيل'))+row(t('Homework help','مساعدة في الواجب'),t('Any subject','أي مادة'))),
  work:()=>modal(t('My work','أعمالي'),'<p>'+t('No saved work to show here.','لا توجد أعمال محفوظة لعرضها هنا.')+'</p>'),
  display:()=>modal(t('Display','العرض'),link(t('Standard','عرض عادي'),'calm','0')+link(t('Low stimulation','مؤثرات أقل'),'calm','1')+(ar?'':link('Inter','type','neutral')+link('Fredoka + Nunito','type','round')+link('Atkinson Hyperlegible','type','readable')))
 }
 all('[data-panel]').forEach(b=>b.onclick=()=>actions[b.dataset.panel]())
 const scene=$('[data-scene]')
 if(scene){
  const change=next=>{
    document.body.dataset.sceneMode=next
    $('button[data-scene] span').textContent=next==='space'?'City forms':'Sound lab'
    const u=new URL($('#start').href)
    u.searchParams.set('scene',next)
    $('#start').href=u.href
  }
  change(query.get('scene')==='space'?'space':'sound')
  scene.onclick=()=>change(document.body.dataset.sceneMode==='space'?'sound':'space')
 }
 if(!$('#task'))return
 if(document.body.classList.contains('teen')){
   const city=query.get('scene')==='space'
   const a=$('.exit-link')
   if(a){const u=new URL(a.href);u.searchParams.set('scene',city?'space':'sound');a.href=u.href}
   const target=$(".type-in"),thru=new URL(target.href);thru.searchParams.set("scene",city?"space":"sound");target.href=thru.href
   $('.activity-topic').textContent=(city?'City forms':'Sound lab')+' · '+lesson
 }
 $('#beat-toggle').onclick=e=>{const b=e.currentTarget;b.setAttribute('aria-expanded',b.getAttribute('aria-expanded')!=='true')}
 let selected=null
 const marks=all('[data-point]')
 const say=()=>t('Your mark','علامتك')+' · '+selected.getAttribute('aria-label')
 marks.forEach(b=>b.onclick=()=>{
  selected=b
  marks.forEach(m=>m.setAttribute('aria-pressed',m===b))
  $('#picked').textContent=say()
 })
 $('#review-point').onclick=()=>{
  if(!selected){$('#picked').textContent=t('Choose a mark first.','اختر علامة أولاً.');marks[0].focus();return}
  modal(t('Review your mark','راجع علامتك'),'<p>'+say()+'</p><p>'+t('This is a practice preview. Nothing is graded or sent.','هذه معاينة للتدريب. لن تُقيّم إجابتك أو تُرسل.')+'</p><button class="btn" id="edit-mark">'+t('Change my mark','غيّر علامتي')+'</button><button class="btn primary" id="keep-mark">'+t('Keep my mark','احتفظ بعلامتي')+'</button>')
  $('#edit-mark').onclick=()=>{dialog.close();selected.focus()}
  $('#keep-mark').onclick=()=>{dialog.close();$('#picked').textContent=t('Kept on this page','محفوظة في هذه الصفحة')+' · '+selected.getAttribute('aria-label')}
 }
})()
