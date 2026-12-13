// Local review controls. No storage, network calls or platform actions.
(() => {
 const doc=document,root=doc.documentElement, ar=root.lang==='ar', t=(en,arabic)=>ar?arabic:en
 const q=new URLSearchParams(location.search), $=s=>doc.querySelector(s)
 const learner=doc.body.classList.contains('learner')
 for (const key of ['palette','type','action','calm','embed','path']) root.dataset[key]=q.get(key)||''
 const state=['empty','error','loading','offline'].includes(q.get('state'))?q.get('state'):'ready'
 const alt=$('#state-card')
 if(state!=='ready'){
  $('#sample').hidden=true;alt.hidden=false;const panel=alt.querySelector('[data-example="'+state+'"]')
  panel.hidden=false;alt.dataset.state=panel.dataset.state
 }
 const panel=$('.review-opts')
 function choices(name,key,all){
   if(!panel)return
   const label=doc.createElement('strong');label.textContent=name;panel.append(label)
   const group=doc.createElement('div');group.className='opts';group.setAttribute('role','group');group.setAttribute('aria-label',name)
   for(const [i,[value,caption]] of all.entries()){
    const btn=doc.createElement('button');btn.type='button';btn.textContent=caption
    btn.setAttribute('aria-pressed',(q.get(key)||all[0][0])===value)
    btn.onclick=()=>{let url=new URL(location);if(i===0)url.searchParams.delete(key);else url.searchParams.set(key,value);url.hash='';location.assign(url.href)}
    group.append(btn)
   }
   panel.append(group)
 }
 choices(t('View','العرض'),'state',[['ready',t('Ready','جاهز')],['loading',t('Loading','تحميل')],['empty',t('Empty','فارغ')],['error',t('Error','خطأ')],['offline',t('Offline','دون اتصال')]])
 choices(t('Canvas','الخلفية'),'palette',[['cool',t('Cool white','أبيض بارد')],['warm',t('Forest & cream','أخضر وكريمي')]])
 if(learner){
  if(!ar)choices('Type','type',[['neutral','Inter'],['round','Fredoka + Nunito'],['readable','Atkinson Hyperlegible']])
  choices(t('Stimulation','المؤثرات'),'calm',[['0',t('Standard','عادي')],['1',t('Low','منخفض')]])
  if($('.beat-nav'))choices(t('Phone path','مسار الدرس على الهاتف'),'path',[['compact',t('Collapsed','مختصر')],['full',t('Expanded','موسّع')]])
 }else choices('Primary action','action',[['ink','Ink'],['violet','Violet']])
 const aid=$('#aid')
 if(aid){
  const strings={
   adult:[t('Get my adult','اطلب مساعدة'),t('Show this to an adult nearby. No message has been sent.','أرِ هذه الشاشة لشخص بالغ قريب منك. لم يتم إرسال رسالة.')],
   calm:[t('Calm corner','ركن الهدوء'),t('Rest here for as long as you like. Close this space when you feel ready.','استرح هنا كما تشاء. أغلق هذه النافذة عندما تكون مستعداً.')],
   talk:[t('Talk board','لوحة التواصل'),t('Choose a message to show someone.','اختر رسالة لعرضها على شخص آخر.')],
   break:[t('Take a break','استراحة'),t('You can rest. Your work stays on this page while it’s open.','يمكنك الاستراحة. يبقى عملك هنا ما دامت الصفحة مفتوحة.')]
  }
  doc.addEventListener('click',e=>{
   const key=e.target.closest('[data-help]')?.dataset.help
   if(strings[key]){
    $('#aid-title').textContent=strings[key][0];$('#aid-p').textContent=strings[key][1]
    $('#aid-picks').hidden=key!=='talk';$('#aid-out').textContent=key==='adult'?t('I need help, please.','أحتاج إلى مساعدة من فضلك.'):''
    aid.showModal()
   }
   const word=e.target.closest('[data-say]');if(word)$('#aid-out').textContent=word.textContent.trim()
  })
 }
 if(panel)doc.querySelectorAll('a[href]').forEach(a=>{
  if(!/^[\w-]+\.html/.test(a.getAttribute('href'))||a.classList.contains('rv-index'))return
  const url=new URL(a.href)
  for(const k of ['type','calm','palette','action','path'])if(q.has(k)&&!url.searchParams.has(k))url.searchParams.set(k,q.get(k))
  a.href=url.href
 })
})()
