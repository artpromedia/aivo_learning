/* Gate B · fictional family decisions. One event per learner in the review tab. */
(() => {
 'use strict'
 const base = new URL('../',document.currentScript.src)
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const ic=(k,s=19)=>window.ico?.(k,s)||''
 const btn=(k,txt,icon='',attrs='')=>'<button type="button" data-dec="'+k+'" '+attrs+'>'+(icon?ic(icon):'')+esc(txt)+'</button>'
 const day={fri:'Friday, Dec 11',sat:'Saturday, Dec 12',sun:'Sunday, Dec 13'}
 const pending=p=>['proposed','edited'].includes(p.status)
 const kind=(name)=>name==='Jordan'?'amount':'speed'
 const choices=(name,key)=>key==='plan'?day:name==='Jordan'?{'1':'One piece at a time','2':'Two pieces at a time','3':'Three pieces at a time'}:{'0.8':'0.8× speed','0.75':'0.75× speed','0.9':'0.9× speed'}
 const baseline=(name,key)=>key==='plan'?'No home review scheduled':name==='Jordan'?'All pieces together':'1× speed'
 const title=(name,key)=>key==='plan'?'Add a home review':name==='Jordan'?'Show fewer pieces at a time':'Read directions more slowly'
 const names={parent:'Maya Chen',teacher:'Sam Rivera',caregiver:'Jo Park',therapist:'Casey Lee'}
 const statusLabels={proposed:'Needs a decision',edited:'Edited · Needs a decision',approved:'Approved for one lesson',declined:'Declined',applied:'In use for this lesson',ended:'Trial ended',cancelled:'Trial canceled'}
 const statusText=(p,key)=>key==='plan'&&p.status==='applied'?'Added to the family plan':statusLabels[p.status]
 function fresh(name,key){
  const value=key==='plan'?'sat':name==='Jordan'?'1':'0.8'
  return {status:'proposed',version:1,value,history:[{actor:'Aivo',action:'Proposed',version:1,value}]}
 }
 window.decisionSummary=(state,person='Alex')=>{
  const a=state?.decision?.support||fresh(person,'support'),p=state?.decision?.plan||fresh(person,'plan')
  const val=choices(person,'support')[a.value]
  const active=a.status==='applied'
  const note=pending(a)?(person==='Alex'?'Review a slower voice for one reading lesson.':'Review fewer visible pieces for one math lesson.'):active?val+' for this lesson only.':a.status==='approved'?val+' for the next '+(person==='Alex'?'reading':'math')+' lesson.':statusText(a,'support')+'. The usual settings are in place.'
  return {pending:Number(pending(a))+Number(pending(p)),title:title(person,'support'),status:a.status,note,trial:active?{[kind(person)]:a.value}:null,plan:p.status==='applied'?day[p.value]:null,planStatus:p.status}
 }
 const mounted=new WeakMap()
 window.decisionMount=(root,ctx)=>{
  mounted.get(root)?.()
  const host=document.createElement('div');host.className='decLab';root.replaceChildren(host)
  const name=ctx.person==='Jordan'?'Jordan':'Alex',alex=name==='Alex',family=!!ctx.familyOnly,j2=ctx.screen==='j2'
  const subject=alex?'reading':'math',lesson=alex?'Our robot at the school fair':'Zeros of a quadratic',skill=alex?'finding the main idea':'finding the zeros of a quadratic'
  const reviewer='Maya Chen'
  const state=ctx.state
  state.decision??={};const d=state.decision
  d.support??=fresh(name,'support');d.plan??=fresh(name,'plan')
  let key=!j2&&!pending(d.support)&&pending(d.plan)?'plan':'support',role='parent',edit=null,review=null,revision=0
  let disconnect=()=>{},voice
  function dispose(){revision++;disconnect();if(voice)window.speechSynthesis?.cancel();voice=null}
  mounted.set(root,dispose)
  const current=()=>d[key]
  const val=(v=current().value)=>choices(name,key)[v]
  const options=(family?['parent','caregiver','learner']:['parent','teacher','therapist','caregiver','learner']).filter(r=>!state.team?.relations?.[r])
  const descriptions={parent:'Parent',teacher:'Teacher',therapist:'Therapist',caregiver:'Caregiver',learner:'Learner'}
  const tabs=()=>'<div class="dcRoles" role="group" aria-label="Preview the same event by role"><strong>Preview as</strong>'+options.map(r=>btn('as-'+r,descriptions[r],'','aria-pressed="'+(r===role)+'"')).join('')+'</div>'
  const stamp=()=>'<span class="pale">'+ic('sparkles',16)+'AI proposal · Version '+current().version+'</span>'
  const note=()=>key==='support'?'One '+subject+' lesson only. The skill and difficulty stay the same.':'One optional '+subject+' review at home. School assignments and formal plans stay the same.'
  const meaning=(v=current().value)=>key==='plan'?'Add a home review on '+val(v)+'.':alex?'Read Sage’s directions at '+v+'× speed for one lesson.':'Show '+(v==='1'?'one piece':v==='2'?'two pieces':'three pieces')+' at a time in Nova’s next math lesson. Keep every piece available.'
  function compare(v=current().value){
   const p=current()
   return '<div class="dcCompare"><div><small>Usual setting</small><b>'+baseline(name,key)+'</b></div>'+ic('arrow-right',20)+'<div><small>'+(p.status==='applied'?'In this preview':p.status==='approved'?'Approved trial':'Proposal')+'</small><b>'+val(v)+'</b></div></div>'
  }
  function steps(){
   const p=current(),stop=['declined','cancelled'].includes(p.status)
   const labels=['Evidence','AI proposal',pending(p)?'Your decision':p.status==='declined'?'Declined':'Approved',stop?'No change':p.status==='ended'?'Trial ended':p.status==='cancelled'?'Canceled':p.status==='applied'?'In use':'Next lesson']
   const pos=pending(p)?2:3
   return '<ol class="dcProgress" aria-label="Change review">'+labels.map((t,i)=>'<li '+(i===pos?'aria-current="step"':'')+'><span>'+(i<pos?ic('check',16):i+1)+'</span>'+t+'</li>').join('')+'</ol>'
  }
  function evidence(){
   const homeReport=alex?'Alex asked me to repeat the directions when we read together.':'Jordan asked me to cover the other pieces while working.'
   const schoolReport=alex?'Alex used the heading to tell me what the report was about.':'Jordan read the steps aloud before arranging the pieces.'
   return '<section class="sheet dcEvidence"><div class="feature">'+ic('book-open-check',21)+'<h3>What Studio recorded</h3></div><div><strong>'+lesson+'</strong><p class="hint">'+(alex?'Sage · Reading':'Nova · Math')+' · Six learner actions</p></div>'+
   '<dl class="dcCounts"><div><dt>Did it alone</dt><dd>3</dd></div><div><dt>With a prompt</dt><dd>2</dd></div><div><dt>Was shown how</dt><dd>1</dd></div></dl>'+
   '<p>'+(alex?'Alex marked the visitors’ main idea without a hint. Sage showed an example before Alex ordered the sentences.':'Jordan plotted two zeros without a hint. Nova showed an example before Jordan arranged the factors.')+'</p>'+
   '<div class="dcReport"><div class="feature">'+ic('notebook-pen')+'<h3>What an adult reported</h3></div><blockquote>“'+(family?homeReport:schoolReport)+'”</blockquote><small>'+(family?'Maya Chen · Parent':'Sam Rivera · Teacher')+' · Dec 8</small></div>'+
   '<div class="dcCaveat"><b>'+(key==='plan'?'Remembered later':'Effect of the change')+'</b><p>Not measured yet. '+(key==='plan'?'A later review gives '+name+' another chance to try the skill.':'The actions do not tell us why help was needed.')+'</p></div>'+btn('return-evidence','Back to the proposal','arrow-right','class="dcMobileBack"')+'</section>'
  }
  function audit(){
   const p=current()
   return '<details class="sheet dcAudit"><summary>'+ic('history')+'Decision history ('+p.history.length+')</summary><ol>'+p.history.map(e=>'<li><b>'+esc(e.action)+' · Version '+e.version+'</b><span>'+esc(e.actor)+' · '+esc(val(e.value))+'</span></li>').join('')+'</ol><p class="hint">This example stays in the preview. It is not an official record.</p></details>'
  }
  function log(action,status,value=current().value,actor=reviewer){
   const p=current();if(status==='edited')p.version++
   p.value=value;p.status=status;p.history.push({actor,action,version:p.version,value})
   host.dispatchEvent(new CustomEvent('decision-change',{bubbles:true}))
  }
  function audio(v){
   return '<div class="dcVoice">'+btn('listen-base','Hear 1×','audio-lines')+btn('listen-new','Hear '+v+'×','audio-lines')+'<p role="status" class="hint"></p></div>'
  }
  function detail(){
   const p=current(),plan=key==='plan'
   const trial=p.status==='approved'||p.status==='applied'
   const who='<div class="dcWho"><span class="avatar">MC</span><div><b>'+reviewer+'</b><p class="hint">Parent · '+(pending(p)?'You decide':'Decision recorded in this preview')+'</p></div></div>'
   let body=''
   if(review){
    const v=review.value
    const approve=review.kind==='approve',decline=review.kind==='decline',editing=review.kind==='edit'
    const action={approve:plan?'Approve this plan change':'Allow this one-lesson trial',decline:'Decline this proposal',edit:'Keep this edit for review',cancel:'Cancel this trial',end:'End this trial'}[review.kind]
    const impact=approve?(plan?'The optional review will appear in the family practice plan.':'Your approval gives permission for one lesson. The trial starts only when you open the next lesson preview. The usual setting returns afterwards.'):decline?'The current plan and supports will stay as they are. You do not need to give a reason.':editing?'This creates version '+(p.version+1)+'. You will still need to approve or decline it.':'The usual setting will stay in place. The decision history will remain available.'
    body='<h2 tabindex="-1" data-dc-focus>Review your decision</h2>'+who+'<h3>'+action+'?</h3><p>'+esc(meaning(v))+'</p>'+compare(v)+'<p>'+impact+'</p><p class="hint">This is a preview. It does not change a live account or give legal consent.</p><div class="dcBtns">'+btn('back','Go back')+btn('confirm',editing?'Confirm edit':approve?'Confirm approval':decline?'Confirm decline':review.kind==='end'?'Confirm end':'Confirm cancellation','','class="primary"')+'</div>'
   }else if(edit!==null){
    body='<h2 tabindex="-1" data-dc-focus>Edit the proposal</h2><label>'+(plan?'Day for a home review':alex?'Voice speed':'Pieces shown at once')+'<select data-dec-value>'+Object.entries(choices(name,key)).map(([v,l])=>'<option value="'+v+'" '+(v===edit?'selected':'')+'>'+l+'</option>').join('')+'</select></label><p>'+note()+'</p><div class="dcBtns">'+btn('discard','Cancel')+btn('review-edit','Review edit','','class="primary" '+(edit===p.value?'disabled':''))+'</div>'
   }else{
    body='<h2 tabindex="-1" data-dc-focus>'+title(name,key)+'</h2><p>'+esc(meaning())+'</p>'+compare()+'<p>'+note()+'</p>'+
     (alex&&!plan&&pending(p)?audio(p.value):'')+who
    if(pending(p))body+='<div class="dcMobileEvidence"><p><b>Recorded in Studio</b> · 3 alone, 2 with a prompt and 1 shown how.</p><p>'+(plan?'This skill has not been checked again yet.':'We do not know whether this change will help.')+'</p>'+btn('evidence','Read the evidence','book-open')+'</div><p class="hint">'+(plan?'You can approve a day, change it or leave the family plan as it is.':'Approval allows one trial. Declining keeps the usual setting.')+'</p><div class="dcBtns dcEqual">'+btn('approve','Approve','check')+btn('edit','Edit','pen-line')+btn('decline','Decline','circle-minus')+'</div>'
    else if(!plan&&trial)body+='<div class="dcCaveat"><b>'+(p.status==='approved'?'Ready for the next lesson':'One-lesson trial in progress')+'</b><p>'+(p.status==='approved'?'The usual setting is still in place. Start the preview to try the change.':'The trial applies only to this example. Its effect has not been measured yet.')+'</p></div><div class="dcBtns">'+btn(p.status==='approved'?'launch':'open-studio',p.status==='approved'?'Start lesson preview':'View learner screen','eye','class="primary"')+btn(p.status==='approved'?'cancel':'end',p.status==='approved'?'Cancel trial':'End trial')+'</div>'
    else if(plan&&p.status==='applied')body+='<div class="dcCaveat"><b>Family practice plan · '+val()+'</b><p>'+name+' can revisit '+skill+' with '+(alex?'Sage':'Nova')+'. This is optional.</p></div>'
    else body+='<div class="dcCaveat"><b>'+statusText(p,key)+'</b><p>'+(plan?'No review was added to the family plan.':baseline(name,key)+' is in place. No other lesson changes.')+'</p></div>'
    if(!j2&&!plan)body+=btn('to-j2','See the same event by role','users')
   }
   return '<section class="sheet dcMain"><div class="row">'+stamp()+'<b class="dcStatus">'+statusText(p,key)+'</b></div>'+body+'</section>'
  }
  function parentView(){
   const cards=j2?steps():'<div class="dcCards" role="group" aria-label="Choose a proposal">'+['support','plan'].map(k=>'<button type="button" data-dec="tab-'+k+'" aria-pressed="'+(key===k)+'">'+ic(k==='plan'?'calendar-days':'sliders-horizontal',21)+'<span>'+(k==='plan'?'Family practice plan':'Learning support')+'<small>'+statusText(d[k],k)+'</small></span></button>').join('')+'</div>'
   return cards+'<div class="dcGrid"><div class="dcStack">'+detail()+audit()+'</div>'+evidence()+'</div>'
  }
  function teamView(){
   const p=d.support,active=p.status==='applied',approved=p.status==='approved',teacher=role==='teacher',care=role==='caregiver'
   const reason=teacher?'The trial explores whether '+(alex?'slower directions':'fewer pieces at once')+' help with '+skill+'.':'The family wants to see if '+(alex?'slower directions':'fewer pieces at once')+' make the task easier to follow. The learning goal stays the same.'
   const instructions=teacher?'Offer the same skill in class. Record only what you observe.':care?'Let '+name+' choose when to begin. Wait for a request before helping.':'Keep the current session plan. A lesson trial does not change therapy supports.'
   const title=active?'A trial is in use':approved?'A one-lesson trial is approved':pending(p)?'The current settings stay in place':p.status==='declined'?'No change was made':'The usual settings are in place'
   return '<section class="sheet dcOther"><span class="dcRoleName">'+ic('user-round')+names[role]+' · '+descriptions[role]+'</span><h2 tabindex="-1" data-dc-focus>'+title+'</h2><p>'+name+' · '+(alex?'Reading':'Math')+'</p>'+
    (active||approved?'<div class="dcCaveat"><strong>'+(active?'This lesson':'Next lesson')+'</strong><p>'+esc(meaning())+'</p><p>'+reason+'</p></div>':'<p>'+(pending(p)?'A parent decision is pending. Keep the current supports.':'Continue using the usual supports.')+'</p>')+
    '<div><h3>How to help</h3><p>'+instructions+'</p></div><p class="hint">Only the session update shared with you is shown.</p></section>'
  }
  async function studio(){
   const rev=revision,valid=()=>host.isConnected&&revision===rev&&role==='learner'
   const frame=host.querySelector('iframe'),status=host.querySelector('.dcLoad')
   const get=async p=>{const r=await fetch(new URL(p,base));if(!r.ok)throw Error();return r.json()}
   try{
    const [data,config]=await Promise.all([get('gate3b/'+(alex?'workshop':'concert')+'.json'),get('gate1/supports.json')])
    if(!valid())return
    const trial=window.decisionSummary(state,name).trial
    const profile={...Object.fromEntries(config.profile.map(([k,l,v])=>[k,v])),amount:'all',confirm:'off',lang:'en',key:'Space',hold:'550',...data.supports,...trial}
    const receive=e=>{
     if(!valid())return disconnect()
     if(e.source!==frame.contentWindow||e.origin!==location.origin)return
     if(e.data?.kind==='ready'){
      frame.contentWindow.postMessage({kind:'scenario',page:alex?'sage':'nova',world:data.world,profile,age:data.age,firstName:data.name,plan:data.plan,batch:data.batch,hints:data.hints,gradeKey:'oneLesson',startAt:3,restart:true},location.origin)
     }
     if(e.data?.kind==='report'){
      status.hidden=true
      if(trial&&d.support.status==='applied'&&e.data.page==='completion'&&e.data.current===(alex?'sage':'nova')){
       log('Lesson completed. Usual setting restored','ended',d.support.value,'Studio')
       frame.contentWindow.postMessage({kind:'profile',profile:{...profile,[kind(name)]:alex?'1':'all'}},location.origin)
      }else if(trial&&d.support.status==='applied'){
       const k=kind(name),v=e.data.page===(alex?'sage':'nova')?trial[k]:(alex?'1':'all')
       if(e.data.profile?.[k]!==v)frame.contentWindow.postMessage({kind:'profile',profile:{...e.data.profile,[k]:v}},location.origin)
      }
     }
    }
    window.addEventListener('message',receive)
    disconnect=()=>window.removeEventListener('message',receive)
    frame.src=new URL('gate3b/app.html',base).href
   }catch{
    if(valid()){frame.hidden=true;status.innerHTML='<p>The lesson did not open.</p>'+btn('retry','Try again')}
   }
  }
  function render(focus=true){
   dispose()
   ctx.isolate?.(role!=='parent')
   host.innerHTML=(j2||role!=='parent'?tabs():'')+(role==='parent'?parentView():role==='learner'?'<div class="dcLearner"><div class="dcLoad" role="status">Opening the lesson…</div><iframe title="Learner lesson preview"></iframe></div>':teamView())
   if(focus)(host.querySelector('[data-dc-focus]')||host.querySelector('.dcRoles [aria-pressed=true]'))?.focus()
   if(role==='learner')studio()
  }
  host.onchange=e=>{
   if(role!=='parent'||!e.target.matches('[data-dec-value]'))return
   edit=e.target.value;host.querySelector('[data-dec="review-edit"]').disabled=edit===current().value
  }
  host.onclick=e=>{
   const action=e.target.closest('button[data-dec]')?.dataset.dec
   if(!action||!host.isConnected)return
   if(action.startsWith('as-')&&options.includes(action.slice(3))){role=action.slice(3);review=null;edit=null;key='support';return render()}
   if(action==='retry'&&role==='learner')return render()
   if(role!=='parent')return
   if(action.startsWith('tab-')){key=action.slice(4);review=null;edit=null;return render()}
   const p=current()
   if(action==='evidence'||action==='return-evidence'){const el=host.querySelector(action==='evidence'?'.dcEvidence h3':'[data-dec=evidence]')||host.querySelector('[data-dc-focus]');if(action==='evidence')el.tabIndex=-1;el.focus();el.scrollIntoView({block:'center'});return}
   if(action==='to-j2')return ctx.go('j2')
   if(action==='launch'&&p.status==='approved'){log('Trial started in the next lesson','applied');role='learner';return render()}
   if(action==='open-studio'&&p.status==='applied'){role='learner';return render()}
   if(action.startsWith('listen-')){
    const target=host.querySelector('.dcVoice p'),rate=action==='listen-base'?'1':p.value
    const words='Mark the whole sentence that shows how the robot moved after the repair.'
    const fail=()=>target.textContent='Voice is unavailable. The words are “'+words+'”'
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)return fail()
    if(voice)window.speechSynthesis.cancel()
    const u=voice=new SpeechSynthesisUtterance(words);u.lang='en-US';u.rate=Number(rate)
    target.textContent='“'+words+'” · '+rate+'×';u.onerror=()=>{if(voice===u)fail()};window.speechSynthesis.speak(u);return
   }
   if(action==='edit'&&pending(p)){edit=p.value;return render()}
   if(action==='discard'){edit=null;return render()}
   if(action==='back'){review=null;return render()}
   if((['approve','decline','review-edit'].includes(action)&&pending(p))||(action==='cancel'&&p.status==='approved')||(action==='end'&&p.status==='applied')){
    review={kind:action==='review-edit'?'edit':action,value:edit??p.value,version:p.version,from:p.status};return render()
   }
   if(action==='confirm'&&review){
    if(p.version!==review.version||p.status!==review.from){review=null;edit=null;return render()}
    const op={approve:['Approved',key==='plan'?'applied':'approved'],decline:['Declined','declined'],edit:['Edited for review','edited'],cancel:['Trial canceled','cancelled'],end:['Trial ended. Usual setting restored','ended']}[review.kind]
    log(...op,review.value);edit=null;review=null;render()
   }
  }
  render(false)
  return ()=>{dispose();if(role!=='parent')ctx.isolate?.(false);host.remove()}
 }
})()
