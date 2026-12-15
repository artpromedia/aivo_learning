/* Private design study. The eight parent sections and options are derived from the shared role instrument at 968c6514. */
window.parentIntake=({s,name,teen,nav,render,lab,esc,box,button,main,actions,stage,facts,pick,manual,ctx,j1,goHome})=>{
 const {sections,knowledge,subjects,settings,recency,support}=window.AIVO_PARENT
 const titles=['Education context','Strengths and interests','Communication and access','Attention and regulation','Home routines and family priorities','Primary communication','Using a device','How to respond']
 const hints=['Tell us where learning happens. This does not give a school access.','Choose what you have seen at home.','All ways of communicating count. AAC means augmentative and alternative communication.','Describe what you notice in this setting.','You can leave personal history blank. Use fictional details only.','This helps us present activities. It says nothing about understanding.','Choose what works most often.','Choose the most comfortable way to answer.']
 const d=s.intake??={step:0,a:{},extra:{},status:'draft',editing:false}
 const v=id=>d.a[id],has=(id,...opts)=>[].concat(v(id)||[]).some(o=>opts.includes(o))
 const unknown=id=>knowledge.find(k=>k.id===v(id))
 const active=q=>{
  switch(q.id){
   case 'EDU-SCHOOL':return has('EDU-MODE','in_school','hybrid')
   case 'EDU-SUBJECTS':return has('EDU-MODE','hybrid')
   case 'COM-AAC-01':return has('COM-01','AAC device or app','Pictures or symbols')||has('communicationMode','aac_device')
   case 'ACC-SW-01':return has('ACC-01','Switch access','Eye gaze')||has('deviceInteraction','switch_access','eye_gaze')||has('responseMethod','switch_scan','eye_gaze')
   case 'ACC-PARTNER-01':return has('ACC-01',"With a partner's help")||has('deviceInteraction','partner_assisted','hand_over_hand')||has('responseMethod','partner_response')
   case 'SEN-01':return has('REG-01','Quiet space','Music or headphones','Movement breaks','Deep pressure')||has('HIS-01','Sensory processing','Autism spectrum')
   case 'TRAN-01':return teen
   default:return true
  }
 }
 const questions=i=>sections[i].questions.filter(active).map(q=>({...q,id:i>=5?sections[i].key:q.id}))
 const label=(q,x)=>q.optLabels?.[x]||x
 const answered=q=>q.id==='EDU-SUBJECTS'?subjects.every(k=>v(k)):!!v(q.id)?.length
 const missing=i=>questions(i).find(q=>!q.optional&&!answered(q))
 const summary=q=>q.id==='EDU-SUBJECTS'?subjects.map(k=>k.replaceAll('_',' ')+' · '+v(k)).join(', '):!answered(q)?'Not provided':unknown(q.id)?q.id==='EDU-CONFIRM'?'Not confirmed':unknown(q.id).label:[].concat(v(q.id)).map(x=>label(q,x)).join(', ')
 const mapped=rows=>Object.fromEntries([['','No selection'],...rows.map(x=>typeof x==='string'?[x,x]:[x.id,x.label])])
 function extra(q){
  const x=d.extra[q.id]||{},id='ctx-'+q.id+'-'
  return '<details class="paExtra" '+(d.open?.includes(q.id)?'open':'')+' data-extra="'+q.id+'"><summary>'+(Object.values(x).some(Boolean)?'Edit context':'Add context')+' · '+esc(q.label)+'</summary><div class="onFields">'+pick(id+'where','Where',x.where,mapped(settings))+pick(id+'when','When',x.when,mapped(recency))+pick(id+'help','Help used',x.help,mapped(support))+
    '<label class="onField">Example, if useful<textarea rows="2" maxlength="240" name="'+id+'example" dir="auto">'+esc(x.example)+'</textarea></label></div></details>'
 }
 function question(q){
  const id=q.id,edu=id.startsWith('EDU-'),multi=q.type==='multi'
  const item=(val,txt,k=false)=>'<label><input name="'+id+'" type="'+(multi&&!k?'checkbox':'radio')+'" value="'+esc(val)+'" '+(has(id,val)?'checked':'')+'><span>'+esc(txt)+'</span></label>'
  let opts=q.opts
  if(id==='EDU-YEAR')opts=['2026-2027','2027-2028']
  if(id==='EDU-SCHOOL')opts=['Lakeview School · Example district','Example district only']
  const choices=id==='EDU-SUBJECTS'?'<div class="onFields">'+subjects.map(k=>pick(k,k.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase()),v(k),{'':'Choose who leads',school:'School',home:'Home'})).join('')+'</div>':
     '<div class="paOpts">'+opts.map(x=>item(x,label(q,x))).join('')+'</div>'+
     (id==='EDU-CONFIRM'?'<div class="paOther">'+item('unsure','I’m not ready yet',true)+'</div>':id==='EDU-MODE'?'':'<div class="paOther">'+knowledge.map(k=>item(k.id,k.label,true)).join('')+'</div>')
  return '<fieldset class="paQuestion" id="q-'+id+'"><legend>'+esc(q.stem.replaceAll('{name}',name))+(q.optional?' <small>Optional</small>':'')+'</legend>'+
    (id==='COM-01'?'<p class="subtle">Choose all that apply.</p>':'')+(d.error===id?'<p class="paError" role="alert">Choose an answer before continuing. You can say when you are unsure.</p>':'')+choices+
    (edu||unknown(id)?'':extra(q))+'</fieldset>'
 }
 const save=()=>button('pa-save','Save and leave')
 function view(){
  if(s.page==='intakeSaved')return stage('Draft saved in this tab','Return to J1 to continue. Reloading clears the example.',actions(button('home','Go home'),main('pa-resume','Resume parent assessment')),'notebook-pen')
  if(s.page==='intakeIntro')return stage('Parent assessment','Maya, share what you have seen at home before '+name+' starts Discovery.',
   '<div class="paIntro">'+titles.map((t,i)=>'<div><span>'+(i+1)+'</span>'+t+'</div>').join('')+'</div>'+
   box('Your observations stay separate','You can say when you are unsure. You will review your answers before submitting. Your draft stays in this tab.','notebook-pen')+
   actions(button('plan','Back to plans'),main('pa-begin','Start parent assessment'))+
   '<details><summary>Prepare for Discovery with other adults</summary><p>You can request input from another parent or a support professional after your assessment. You can also continue on your own.</p></details>'+
   (!Object.keys(d.a).length?manual('pa-example','Review a filled example'):''),'clipboard-list')
  if(s.page==='intake'){
   const i=d.step
   return stage(titles[i],hints[i],'<div class="paProgress"><b>Parent assessment · '+(i+1)+' of 8</b><span>Draft in this tab</span></div>'+
    '<form data-submit="pa-section" autocomplete="off">'+questions(i).map(question).join('')+
    (i===0&&v('EDU-CONFIRM')==='unsure'?box('Learning setting unconfirmed','This will stay open for review. You can confirm it later.'):'')+
    actions(button('pa-prev',d.editing?'Back to review':'Back'),save(),'<button class="primary" type="submit">'+(d.editing?'Save and review':i===7?'Review answers':'Save and continue')+'</button>')+'</form>','clipboard-list')
  }
  if(s.page==='intakeReview')return stage('Review your parent assessment',name+' · Parent reported · Maya Chen',
   (d.example?box('Fictional example','These sample answers are here for review. Edit any section before confirming.','eye'):'')+
   titles.map((t,i)=>'<section class="paReview"><div class="row"><h3>'+t+'</h3>'+button('pa-edit-'+i,'Edit '+t.toLowerCase())+'</div>'+facts(questions(i).filter(q=>!q.optional||answered(q)).map(q=>{const x=d.extra[q.id]||{};return [esc(q.label),esc(summary(q))+(unknown(q.id)?'':'<small>'+esc([x.where,mapped(recency)[x.when],mapped(support)[x.help],x.example].filter(Boolean).join(' · '))+'</small>')]}))+'</section>').join('')+
   '<form data-submit="pa-attest"><section class="paReview"><h3>Starting activity · Math</h3><p>Proposed assessment question. This helps choose what to try first. Only the learner’s actions count toward placement.</p>'+pick('mathReport','What have you seen '+name+' do independently?',d.math||'unknown',window.DiscoveryPreview.options)+'</section><label class="onCheck"><input type="checkbox" required name="attested"><span>I confirm these answers reflect what I have observed in this example.</span></label>'+
   '<details><summary>Preview submission conditions</summary>'+pick('sync','Example service response','synced',{synced:'Submission confirmed',sync_pending:'Submitted, still syncing',sync_failed:'Sync failed'})+'</details>'+
   actions(save(),'<button type="submit" class="primary">Submit parent assessment</button>')+'</form>','clipboard-check')
  if(s.page==='intakeFailed')return stage('Your assessment did not sync','The answers are saved in this tab. Discovery is still closed.',actions(button('intakeReview','Review answers'),main('pa-retry','Retry example submission')),'cloud-off')
  if(s.page==='intakeSubmitted')return stage(d.status==='sync_pending'?'Submitted · Still syncing':'Parent assessment submitted',
   d.status==='sync_pending'?'The service accepted your answers. Discovery will wait for the readiness check.':'Your answers are recorded in this preview. '+name+' has not taken the baseline yet.',
   facts([['Respondent','Maya Chen · Parent'],['Learner',name],['Education context',v('EDU-CONFIRM')==='unsure'?'Unconfirmed':'Confirmed'],['Next','Choose whether to invite other adults to contribute.']])+
   actions(button('home','Leave setup'),main('contributors','Continue to contributors')),'circle-check')
 }
 function change(el){
  if(s.page!=='intake'||!el.name)return
  const id=el.name,val=el.value
  if(id.startsWith('ctx-')){
   const parts=id.slice(4).split('-'),key=parts.pop()
   ;(d.extra[parts.join('-')]??={})[key]=val
   return
  }
  if(subjects.includes(id)){d.a[id]=val;d.error='';delete d.a['EDU-CONFIRM'];lab.querySelectorAll('input[name="EDU-CONFIRM"]').forEach(el=>el.checked=false);return}
  if(!questions(d.step).some(q=>q.id===id))return
  d.error=''
  const was=v(id)
  d.a[id]=el.type==='checkbox'?(el.checked?[...new Set([...(Array.isArray(was)?was:[]),val])]:(Array.isArray(was)?was:[]).filter(x=>x!==val)):val
  if(unknown(id))delete d.extra[id]
  if(id==='EDU-MODE'&&val!==was){delete d.a['EDU-SCHOOL'];subjects.forEach(k=>delete d.a[k])}
  if(id.startsWith('EDU-')&&id!=='EDU-CONFIRM')delete d.a['EDU-CONFIRM']
  d.open=Array.from(lab.querySelectorAll('details[open][data-extra]'),n=>n.dataset.extra)
  const top=window.scrollY;render(false)
  const target=Array.from(lab.querySelectorAll('input[name="'+id+'"]')).find(n=>n.value===val)
  target?.focus({preventScroll:true});window.scrollTo(0,top)
 }
 const edit=(i,review=false)=>{d.step=i;d.editing=review;d.error='';d.open=[];nav('intake')}
 function click(cmd){
  if(cmd==='pa-save'){if(j1){s.returnPage=s.page;nav('intakeSaved')}else goHome();return true}
  if(cmd==='pa-resume'){nav(s.returnPage||'intake');return true}
  if(cmd==='pa-begin'){edit(0);return true}
  if(cmd==='pa-example'){
   d.example=true;d.math='four'
   d.a={'EDU-MODE':s.familyOnly?'homeschool':'in_school','EDU-YEAR':'2026-2027','EDU-RHYTHM':'traditional_year','EDU-CONFIRM':'confirm_accurate',
    'STR-01':['Noticing patterns'],'INT-01':[teen?'Music':'Building & LEGO'],'COM-01':[teen?'Typing or writing':'Pictures or symbols'],'ACC-01':[teen?'Mouse & keyboard':'Touchscreen'],
    'EF-01':'sometimes','REG-01':['Quiet space'],'REG-04':['Being rushed'],'ADL-01':'often','REG-02':['Doing it together first'],'PRI-01':['Reading confidence'],
    communicationMode:teen?'verbal':'aac_device',deviceInteraction:'independent',responseMethod:teen?'typing':'touch_select'}
   if(!s.familyOnly)d.a['EDU-SCHOOL']='Lakeview School · Example district'
   nav('intakeReview');return true
  }
  if(cmd==='pa-prev'){if(d.editing)nav('intakeReview');else if(d.step)edit(d.step-1);else nav('intakeIntro');return true}
  if(cmd.startsWith('pa-edit-')){edit(+cmd.slice(8),true);return true}
  if(cmd==='pa-retry'&&s.page==='intakeFailed'){finish('synced');return true}
  return false
 }
 function finish(status){
  d.status=status;s.assessed=['synced','sync_pending'].includes(status)
  if(!s.assessed){nav('intakeFailed');return}
  s.familyOnly=!has('EDU-MODE','in_school','hybrid')||!!unknown('EDU-SCHOOL')
  if(!j1){if(s.familyOnly!==ctx.familyOnly)ctx.changeFamily(s.familyOnly);ctx.state.selectedPlan=s.plan}
  s.include={teacher:!s.familyOnly&&s.plan==='Aivo Premium',therapist:s.plan==='Aivo Premium'}
  s.method=({typing:'keyboard',switch_scan:'scan',eye_gaze:'gaze'})[v('responseMethod')]||'tap'
  s.symbols=has('communicationMode','aac_device')||has('COM-01','Pictures or symbols','AAC device or app')?'on':'off'
  s.amount=has('REG-04','Too many choices')||has('SEN-01','Uncluttered screen (fewer items at once)')?'2':teen?'all':'2'
  s.interest=has('INT-01','Music')?'music':has('INT-01','Building & LEGO')?'building':has('INT-01','Space')?'space':teen?'music':'trains'
  s.report='Family priorities · '+summary(questions(4).find(q=>q.id==='PRI-01'))+'. How to respond · '+summary(questions(7)[0])+'.'
  s.support=summary(questions(7)[0])+'. '+(s.symbols==='on'?'Include words and symbols.':'Use words.')+' '+(s.amount==='2'?'Show two choices at once.':'Show all choices.')
  nav('intakeSubmitted')
 }
 function submit(id,data){
  if(!['pa-section','pa-attest'].includes(id))return false
  const i=id==='pa-section'?d.step:sections.findIndex((_,j)=>missing(j))
  if(i>=0&&missing(i)){d.step=i;d.error=missing(i).id;nav('intake');lab.querySelector('#q-'+d.error+' :is(input,select)')?.focus();return true}
  if(id==='pa-section'){if(d.step===7||d.editing)nav('intakeReview');else edit(d.step+1);return true}
  if(data.attested&&s.page==='intakeReview'){d.math=data.mathReport||d.math||'unknown';finish(data.sync||'synced')}
  return true
 }
 return {view,click,change,submit}
}
