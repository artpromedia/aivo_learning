// Isolated, local-only walkthrough. File content never leaves the file input.
// All extraction outputs are labelled sample data, never derived from the selected document.
window.officialRecordReview=({s,name,button,main,actions,stage,box,facts,form,pick,esc,manual,nav,render,text},data,advance)=>{
 const draft=()=>data.doc
 const role=()=>draft()?.teacher?'Sam Rivera · Assigned teacher':'Maya Chen · Parent'
 const claims=[
  ['Present level','Shares materials in small groups with an adult nearby.','Page 2'],
  ['Accommodation','Offer two choices at a time.','Page 4'],
  ['Goal','Compare equal parts in everyday activities.','Page 5']
 ]
 const onboard=()=>!!s.assessed&&data.submitted
 const staff=()=>!s.familyOnly
 const show=step=>{data.recordStep=step;render()}
 const clear=()=>{delete data.doc;data.recordStep='';data.staffView=false;render()}
 function begin(teacher){
  if(!onboard()||teacher&&!staff())return
  data.doc={teacher,kind:'IEP',status:'draft',rows:claims.map(([title,value,page])=>({title,value,page,choice:'',edit:''}))}
  data.staffView=teacher;show('upload')
 }
 const reviewed=()=>data.documents||[]
 const count=d=>d.rows.filter(r=>['include','amend'].includes(r.choice)).length
 function entry(){
  const list=reviewed().map(doc=>box(doc.kind+' · Reviewed by Maya Chen',doc.source+' · '+doc.rows.length+(doc.rows.length===1?' statement included.':' statements included.'),'file-check-2')).join('')
  return stage(reviewed().length?'Reviewed records':'Add an existing IEP or 504 plan',name+' · Optional · Before Discovery',
   (s.recordExample?box('Example in progress','The parent assessment and contributor step are complete. No real records are connected.','eye'):'')+
   list+(Object.keys(data.people).length?box('Assessment requests recorded','No email was sent. Required responses are checked before Discovery.','mail'):'')+
   '<section class="dpDraft"><h3>Parent upload</h3><p>Use a plan you already have. Review each statement before it can inform Discovery.</p>'+main('doc-parent',reviewed().length?'Add another record':'Upload an existing plan','upload')+'</section>'+
   (staff()?'<section class="dpDraft"><h3>School upload</h3><p>An assigned teacher can submit a plan for your review. Only the statements you confirm can be included.</p>'+button('doc-teacher','Preview teacher upload','','school')+'</section>':box('Family only','There is no assigned school teacher for this learner. You can add a plan yourself.','house'))+
   '<p class="subtle">A reviewed plan can inform access supports. Learner responses determine placement. Private drafts stay separate.</p>'+
   actions(button('home','Save and leave'),button('doc-continue',reviewed().length?'Continue with reviewed records':'Skip for now')),'files')
 }
 function view(){
  const d=draft(),step=data.recordStep
  if(!d||!step)return entry()
  if(step==='upload')return stage(d.teacher?'Upload a plan for family review':'Upload an existing plan',role()+' · '+name,
   (d.teacher?box('School assignment confirmed','Lakeview School · Your example assignment covers this learner. Family answers and private drafts are hidden.','school'):'')+
   box('Use fictional material only','This preview checks the file name and size on this device. It sends nothing. All extracted statements come from an example plan.','shield-check')+
   (d.error?'<p class="paError" role="alert">'+esc(d.error)+'</p>':'')+
   form('doc-input',pick('kind','Document type',d.kind,{IEP:'Individualized Education Program (IEP)','504':'504 plan'})+
    '<label class="onField">Choose a sample file<input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"></label><p class="subtle">PDF, JPG, PNG, WebP or TXT. Up to 10 MiB.</p>'+
    '<details><summary>Or paste fictional text</summary><label class="onField">Example plan text<textarea name="pasted" maxlength="200000" rows="4"></textarea></label></details>'+
    '<details><summary>Preview processing conditions</summary>'+pick('condition','Example service response','ready',{ready:'Ready for review',ocr:'Cannot read the scan',scan:'File check failed',pending:'Still processing'})+'</details>',
    'Review selected input','doc-cancel','Cancel')+
   manual('doc-example','Use a fictional IEP'),'upload')
  if(step==='check')return stage('Review the upload',role()+' · '+name,
    facts([['Document',esc(d.kind)],['Example source',esc(d.origin)],['Purpose','Evidence for Discovery'],['Reviewer','Maya Chen · Parent']])+
    box('This is a simulation','The preview will show example statements. Your file and pasted text are not read into the report.','eye')+
    actions(button('doc-back','Choose again'),main('doc-process',d.teacher?'Submit for parent review':'Prepare example statements')),'file-check-2')
  if(step==='error')return stage(d.condition==='ocr'?'The scan could not be read':'The file could not be checked','Nothing was added. Choose a different sample or use fictional text.',actions(button('doc-cancel','Leave upload'),main('doc-back','Try another file')),'file-text')
  if(step==='pending')return stage('Preparing the example plan','The statements are not ready. No information has been added to Discovery.',actions(button('doc-cancel','Cancel upload'),main('doc-check','Check example status')),'clock')
  if(step==='sent')return stage('Waiting for the parent',role()+' · '+name,box('Submitted for review','Maya must decide which statements to include. You cannot approve for the family. No message was sent.','shield-check')+actions(main('doc-handback','Return to parent review')),'school')
  if(step==='handoff')return stage('A plan is ready to review',name+' · '+d.kind,box('Submitted by '+role(),'The example school document is waiting for your review. Nothing is included yet.','school')+actions(button('doc-cancel','Leave this plan out'),main('doc-review','Review statements')),'file-text')
  if(step==='review'){
   return stage('Review each statement',d.kind+' · '+name+' · Submitted by '+role(),
    box('Fictional extraction','Compare each statement with its source. Decide what to include. A change here will not edit the original plan.','file-text')+
    (d.error?'<p role="alert" class="paError">'+esc(d.error)+'</p>':'')+
    form('doc-claims',d.rows.map((r,i)=>'<section class="dpDraft"><h3>'+r.title+' · '+r.page+'</h3><p>“'+r.value+'”</p>'+
      pick('choice'+i,'Decision for '+r.title.toLowerCase(),r.choice,{'':'Choose a decision',include:'Include',amend:'Correct and include',reject:'Leave out'})+
      '<label class="onField">Correction if needed<textarea name="edit'+i+'" rows="2" maxlength="300">'+esc(r.edit)+'</textarea></label></section>').join(''),'Review decisions','doc-cancel','Leave this plan out'),'clipboard-check')
  }
  if(step==='confirm')return stage('Confirm the reviewed record','Maya Chen · '+name+' · '+d.kind,
   facts(d.rows.map(r=>[r.title,r.choice==='reject'?'Left out':(r.choice==='amend'?'Corrected · ':'Included · ')+esc(r.edit&&r.choice==='amend'?r.edit:r.value)]))+
   box('How this will be used',count(d)?'Only the included statements will be recorded for this example. They do not set a grade or change the signed plan.':'Nothing will be added to the assessment.')+
   actions(button('doc-review','Edit decisions'),main('doc-commit',count(d)?'Confirm reviewed evidence':'Continue without this plan')),'file-check-2')
 }
 function click(cmd){
  if(!cmd.startsWith('doc-'))return false
  if(!onboard()||s.page!=='record')return true
  const d=draft(),step=data.recordStep
  if(!step){
   if(cmd==='doc-parent'||cmd==='doc-teacher')begin(cmd==='doc-teacher')
   if(cmd==='doc-continue'){data.record=reviewed().length?'included':'skipped';advance()}
   return true
  }
  if(cmd==='doc-cancel'){clear();return true}
  if(cmd==='doc-example'&&step==='upload'){Object.assign(d,{kind:'IEP',origin:'Fictional IEP · Example PDF',condition:'ready',error:''});show('check')}
  if(cmd==='doc-back'&&['check','error'].includes(step)){d.error='';show('upload')}
  if(cmd==='doc-process'&&step==='check'||cmd==='doc-check'&&step==='pending'){
   if(step==='check'&&d.condition!=='ready'){show(d.condition==='pending'?'pending':'error');return true}
   d.status='extracted';show(d.teacher?'sent':'review')
  }
  if(cmd==='doc-handback'&&step==='sent'){data.staffView=false;show('handoff')}
  if(cmd==='doc-review'&&!data.staffView&&['handoff','confirm'].includes(step))show('review')
  if(cmd==='doc-commit'&&step==='confirm'&&!data.staffView&&d.status==='extracted'&&d.rows.every(r=>r.choice)){
   if(count(d)){
    const rows=d.rows.filter(r=>r.choice!=='reject').map(r=>({title:r.title,value:r.choice==='amend'?r.edit:r.value,source:r.page,amended:r.choice==='amend'}))
    ;(data.documents??=[]).push({kind:d.kind,source:role(),rows})
    if(rows.some(r=>r.title==='Accommodation'&&r.value===claims[1][1])){s.amount=['1','2'].includes(s.amount)?s.amount:'2';s.recordChoices=true}
   }
   clear()
  }
  return true
 }
 function submit(id,f){
  if(!id.startsWith('doc-'))return false
  const d=draft()
  if(!d||s.page!=='record'||!onboard())return true
  if(id==='doc-input'&&data.recordStep==='upload'){
   const file=f.file?.name?f.file:null,txt=String(f.pasted||'').trim()
   d.kind=f.kind==='504'?'504':'IEP'
   d.error=(!file&&!txt)?'Choose a fictional file or paste example text.':file&&txt?'Choose just one input.':file&&(!/\.(pdf|jpe?g|png|webp|txt)$/i.test(file.name)||!file.size||file.size>10485760)?'Choose a supported, nonempty file up to 10 MiB.':txt.length>200000?'Use up to 200,000 characters.':''
   if(d.error){render();return true}
   d.origin=file?'Local sample · '+file.name.split('.').pop().toUpperCase()+' · '+Math.ceil(file.size/1024)+' KiB':'Fictional pasted text'
   d.condition=f.condition||'ready';show('check')
  }
  if(id==='doc-claims'&&data.recordStep==='review'&&!data.staffView){
   d.rows.forEach((r,i)=>{r.choice=['include','amend','reject'].includes(f['choice'+i])?f['choice'+i]:'';r.edit=String(f['edit'+i]||'').trim().slice(0,300)})
   d.error=d.rows.some(r=>!r.choice)?'Choose a decision for every statement.':d.rows.some(r=>r.choice==='amend'&&!r.edit)?'Enter the corrected statement or change your decision.':''
   if(d.error){render();return true}
   show('confirm')
  }
  return true
 }
 return {view,click,submit}
}
