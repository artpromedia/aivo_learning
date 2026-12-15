/* Gate A. The review frame reuses the existing Studio, isolated from account state. */
(() => {
  'use strict'
  const me=document.currentScript
  if(me.hasAttribute('data-board-preview')){
    window.addEventListener('message', event=>{
      if(event.source!==parent||event.origin!==location.origin||event.data?.kind!=='board-draft')return
      const board=event.data.board
      if(!board||!Array.isArray(board.en)||!Array.isArray(board.es)||board.en.length!==board.es.length||board.en.length<12||board.en.length>16)return
      if(Object.values(board).some(list=>!Array.isArray(list)||list.some(s=>typeof s!=='string'||s.length>85)))return
      cfg.board={en:[...board.en],es:[...board.es]}
    })
    return
  }
  const appURL=new URL('../adult/support-frame.html',me.src).href
  const local=path=>fetch(new URL('../'+path,me.src)).then(r=>{if(!r.ok)throw Error();return r.json()})
  const safe=x=>String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
  const bt=(k,title,attrs='')=>'<button type="button" data-sl="'+k+'" '+attrs+'>'+safe(title)+'</button>'
  const opts=(values,key)=>Object.entries(values).map(([k,v])=>'<option value="'+safe(k)+'" '+(key===k?'selected':'')+'>'+safe(v)+'</option>').join('')
  const extras=[['Please wait','Espera, por favor'],['I want water','Quiero agua'],['Say it again','Dilo otra vez'],['I need quiet','Necesito silencio']]
  const groups=[['Controls',['method','amount','symbols','confirm']],['Reading and sound',['size','font','speed','output']],['Home and appearance',['home','world','calm']]]
  const mounts=new WeakMap()
  window.supportMount=async (root,role,learnerName='Alex',session={})=>{
    mounts.get(root)?.()
    const lab=document.createElement('div')
    lab.className='supLab'
    root.replaceChildren(lab)
    if(!['parent','caregiver','teacher','therapist'].includes(role)){lab.textContent='You do not have access to this view.';return}
    const parentRole=role==='parent',viewer=role==='caregiver',teacher=role==='teacher',professional=!parentRole&&!viewer
    const sample=learnerName==='Jordan'?'concert':'workshop'
    const controller=new AbortController()
    const stop=()=>{controller.abort();lab.remove()}
    mounts.set(root,stop)
    lab.innerHTML='<p role="status">Opening the learner preview…</p>'
    let cfg,example,packs
    try{[cfg,example,packs]=await Promise.all([local('gate1/supports.json'),local('gate3b/'+sample+'.json'),local('gate3b/packs.json')])}
    catch{lab.innerHTML='<p role="alert">The preview could not open.</p>'+bt('retry','Try again')
      lab.querySelector('button').onclick=()=>window.supportMount(root,role,learnerName);return}
    if(controller.signal.aborted||!lab.isConnected)return
    const name=safe(example.name),allFields=[...cfg.profile,['world','Interest world',example.world,packs,'Use a familiar setting. Keep the skill the same.'],['lang','Communication language','en',{en:'English',es:'Español'},'The lesson language stays the same.']]
    const fields=Object.fromEntries(allFields.map(([key,label,value,options,tip])=>[key,{label,value,options,tip}]))
    const values=Object.fromEntries(allFields.map(([k,l,v])=>[k,v]))
    const baseline={...values,...example.supports,confirm:'off',key:'Space',hold:'550'}
    const core=cfg.board.en.map((_,i)=>i)
    const labels={en:[...cfg.board.en,...extras.map(x=>x[0])],es:[...cfg.board.es,...extras.map(x=>x[1])]}
    const privateTopics=['Thunderstorms','Fireworks','Spiders','Surprise parties','Crowded places']
    const tabs={access:'Learning supports',board:'Talk board',...(parentRole?{topics:'Topics to avoid'}:{})}
    let tab='access',scene='nova',ready=false,settings={...baseline},order=[...core],topics=[],review=false,restore=null
    if(session.supports){settings={...session.supports.settings};order=[...session.supports.order];topics=[...session.supports.topics]}
    const who=parentRole?'You can edit all the settings shown here.':viewer?'A parent shared these settings with you. Only a parent can change them.':role==='teacher'?'These supports and the Talk board were shared for class. A parent reviews any proposed change.':'You can try the supports and board shared for sessions. A parent reviews any proposed change.'
    fields.method.tip='Choose how to move a piece. The skill stays the same.'
    fields.amount.tip='Show fewer places at a time. Keep all places available.'
    fields.output.tip='Read Talk board messages aloud or show the words.'
    fields.symbols.tip='Add pictures next to words. The Talk board stays available.'
    fields.confirm.tip='Let the learner check their work before sending it.'
    fields.calm.tip='Start with quieter colors and no motion.'
    const description=parentRole?'Parent · Edit preview':viewer?'Caregiver · View only':role==='teacher'?'Teacher · Draft only':'Therapist · Draft only'
    const chips=(map,selected,group)=>'<div class="slOptions" role="group" aria-label="'+group+'">'+Object.entries(map).map(([k,title])=>bt(k,title,'aria-pressed="'+(selected===k)+'"')).join('')+'</div>'
    lab.innerHTML='<div class="slRow slIntro"><div><h3>'+name+'’s supports</h3><p>'+who+'</p></div><span class="slTag">'+description+'</span></div>'+
      '<div class="slTabs"></div><div class="slGrid"><section class="slFields" aria-label="Support details"><div class="slBody"></div><div class="slActions"></div><p class="slStatus" role="status" aria-live="polite"></p></section>'+
      '<section class="slPreview" aria-label="Learner preview"><div class="slRow"><h4>What '+name+' sees</h4>'+bt('jump','Go to preview','class="slSmall"')+'</div><div class="slRoutes"></div>'+
      '<p class="slGuide"></p><iframe title="Interactive learner preview for '+name+'" tabindex="0"></iframe><div class="slRow">'+bt('backTop','Back to controls')+bt('restart','Restart preview')+'</div></section></div>'
    const find=sel=>lab.querySelector(sel),mirror=find('iframe'),body=find('.slBody'),actions=find('.slActions'),guide=find('.slGuide'),status=find('.slStatus')
    const field=(k)=>{
      if(teacher&&k==='home')return ''
      const {label,options,tip}=fields[k]
      const value=viewer?'<strong>'+safe(options[settings[k]])+'</strong>':'<select data-field="'+k+'" aria-label="'+safe(label)+'">'+opts(options,settings[k])+'</select>'
      return '<div class="slField"><div><span>'+safe(label)+'</span><small>'+safe(tip)+'</small></div>'+value+'</div>'
    }
    const guideFor={
      amount:'Try a place on the number line. All positions remain available.',
      method:'Try a response. The task stays the same.',
      speed:'Select Read again in the speech bubble to hear this speed.',
      symbols:'Look for symbol frames next to the words on activity controls.',
      confirm:'Place a marker. Select Continue to try the submission step.',
      calm:'See the quieter colors. The activity stays the same.',
      home:'Compare the next activity and the sections below it.',
      world:teacher?'The theme can change. The skill stays the same.':'Look at the picture behind the next activity.',
      output:'Try a message. The lesson and the board have separate voices.',
      lang:'Try a message. The lesson language stays the same.'
    }
    function setRoute(k){
      const map={nova:'Lesson',...(!teacher?{home:'Home'}:{}),talk:'Talk board'}
      find('.slRoutes').innerHTML=chips(map,scene,'Preview screen')
      guide.textContent=scene==='talk'?(settings.output==='on'?'Choose a message to hear it if a voice is available.':'Choose a message to display it without sound.'):k==='method'&&settings.method==='scan'?'In the preview, press Space to move. Hold Space to choose.':guideFor[k]||'Try the learner controls. This preview does not save progress.'
    }
    function preview(k='',remember=true){
      setRoute(k)
      if(!ready)return
      const {world,...profile}=settings
      const board={en:order.map(i=>labels.en[i]),es:order.map(i=>labels.es[i])}
      const send=d=>mirror.contentWindow?.postMessage(d,location.origin)
      if(remember&&document.activeElement!==mirror)restore=document.activeElement
      mirror.inert=true
      send({kind:'board-draft',board})
      send({kind:'scenario',page:scene==='home'?'home':'nova',world,profile,age:example.age,firstName:example.name,plan:example.plan,batch:example.batch,hints:example.hints,gradeKey:'adultDesignPreview',restart:true,quietComparison:true,startAt:scene==='home'?null:(sample==='concert'?1:3),openBoard:scene==='talk'})
    }
    window.addEventListener('message',event=>{
      if(!lab.isConnected){controller.abort();return}
      if(event.source!==mirror.contentWindow||event.origin!==location.origin)return
      if(event.data?.kind==='ready'){ready=true;preview()}
      if(event.data?.kind==='report')mirror.inert=false
      if(event.data?.kind==='report'&&restore){
        if(restore.isConnected&&document.activeElement===mirror)restore.focus({preventScroll:true})
        restore=null
      }
    },{signal:controller.signal})
    function changes(){
      const out=allFields.filter(([k])=>baseline[k]!==settings[k]).map(([k,label,value,options])=>[label,options[baseline[k]]+' → '+options[settings[k]]])
      if(order.join()!==core.join())out.push(['Message order',order.map(i=>labels[settings.lang][i]).join(' · ')])
      if(parentRole&&topics.length)out.push(['Leave out of future lessons',topics.join(', ')])
      return out
    }
    function buttons(){
      const changed=changes().length
      actions.innerHTML=viewer?'<p>These settings are shared for this learner only.</p>':review?bt('edit','Keep editing')+bt('confirm',professional?'Finish draft preview':'Confirm preview','class="slPrimary"'):
      (changed?bt('reset','Reset preview')+bt('review',professional?'Review proposal':'Review changes','class="slPrimary"'):'')+
      '<small>This is a design preview. It cannot change a learner’s account or formal plan.</small>'
    }
    function boardControls(){
      const lang=settings.lang
      const extra=extras.map((_,j)=>j+core.length).filter(i=>!order.includes(i))
      return '<h4>Talk board setup</h4>'+field('lang')+field('output')+'<div class="slBlock"><h4>Message order</h4><p>All 12 core messages stay available. '+(viewer?'':'Choose a position to move a message.')+'</p></div>'+
      '<ol class="slList">'+order.map((i,j)=>'<li><i aria-hidden="true">'+(j+1)+'</i><bdi lang="'+lang+'">'+safe(labels[lang][i])+'</bdi>'+
        (viewer?'':'<select data-position="'+i+'" aria-label="Position of '+safe(labels[lang][i])+'">'+order.map((id,n)=>'<option value="'+n+'" '+(n===j?'selected':'')+'>'+(n+1)+'</option>').join('')+'</select>'+(i>=core.length?bt('remove-'+i,'Remove','aria-label="Remove '+safe(labels[lang][i])+'"'):''))+'</li>').join('')+'</ol>'+
        (viewer||!extra.length?'':'<div class="slBlock"><h4>Add a message</h4><div class="slExtras">'+extra.map(i=>bt('add-'+i,'+ '+labels[lang][i],'lang="'+lang+'"')).join('')+'</div></div>')
    }
    function draw(){
      find('.slTabs').innerHTML=chips(tabs,tab,'Support areas')+bt('jump','Go to learner preview','class="slMobileJump"')
      if(review){
        body.innerHTML='<h4 tabindex="-1">'+(professional?'Review the proposal':'Review changes for '+name)+'</h4><p>'+(professional?'A parent would need to decide. This draft is not sent.':'Only this example will change. A formal accommodation requires a separate review.')+'</p><dl>'+changes().map(([label,v])=>'<dt>'+safe(label)+'</dt><dd>'+safe(v)+'</dd>').join('')+'</dl>'
      }else if(tab==='access'){
        body.innerHTML=groups.map(([title,keys])=>'<div class="slBlock"><h4>'+(teacher&&title==='Home and appearance'?'Appearance':title)+'</h4>'+keys.map(field).join('')+'</div>').join('')
      }else if(tab==='board')body.innerHTML=boardControls()
      else if(parentRole)body.innerHTML='<h4>Leave these topics out</h4><p>Choose a sample topic for future lesson examples. Only the parent sees this list. Do not enter private details.</p><div class="slTopics">'+
        privateTopics.map((x,i)=>'<label><input type="checkbox" data-topic="'+i+'" '+(topics.includes(x)?'checked':'')+'>'+safe(x)+'</label>').join('')+
        '</div><p>This request would apply to new examples. It would not change the skill, hide safety information or remove a message from the Talk board.</p><p>The learner preview never displays the list.</p>'
      buttons()
    }
    lab.addEventListener('change',event=>{
      if(viewer||review)return
      const el=event.target,k=el.dataset.field,pos=el.dataset.position,t=el.dataset.topic
      if(k&&fields[k]&&Object.hasOwn(fields[k].options,el.value)){
        settings[k]=el.value
        scene=['world','home'].includes(k)&&!teacher?'home':['lang','output'].includes(k)?'talk':'nova'
        if(tab==='board'&&k==='lang'){draw();find('[data-field="lang"]').focus({preventScroll:true})}
        status.textContent=fields[k].label+' · '+fields[k].options[el.value]+'. Preview only.'
        buttons();preview(k);restore=find('[data-field="'+k+'"]')
      }else if(pos!==undefined&&order.includes(+pos)){
        const i=+pos,n=+el.value
        order.splice(order.indexOf(i),1);order.splice(n,0,i)
        draw();find('[data-position="'+i+'"]').focus()
        scene='talk';status.textContent=labels[settings.lang][i]+' · '+(n+1)+' of '+order.length+'.';preview()
      }else if(parentRole&&t!==undefined){
        const item=privateTopics[+t];topics=topics.filter(x=>x!==item)
        if(el.checked)topics.push(item)
        buttons();status.textContent=topics.length+' selected. Nothing has been submitted.'
      }
    })
    lab.addEventListener('click',event=>{
      const trigger=event.target.closest('[data-sl]');if(!trigger)return
      const k=trigger.dataset.sl
      const focus=v=>find('[data-sl="'+v+'"]')?.focus({preventScroll:true})
      if(Object.hasOwn(tabs,k)){review=false;tab=k;scene=k==='board'?'talk':k==='topics'?'home':'nova';status.textContent='';draw();focus(k);preview();return}
      if(['home','nova','talk'].includes(k)){scene=k;preview();focus(k);restore=find('[data-sl="'+k+'"]');return}
      if(k==='jump'){mirror.scrollIntoView({block:'nearest'});mirror.focus({preventScroll:true});return}
      if(k==='backTop'){focus(tab);find('.slTabs').scrollIntoView({block:'nearest'});return}
      if(k==='restart'){preview();return}
      if(viewer)return
      if(k==='reset'){settings={...baseline};order=[...core];topics=[];review=false;draw();focus(tab);preview();status.textContent='The original preview is back.';return}
      if(k==='review'){review=true;draw();body.querySelector('h4').focus();return}
      if(k==='edit'||k==='confirm'){
        review=false;draw();focus(tab)
        status.textContent=k==='edit'?'':professional?'Draft preview finished. No proposal was sent.':'Saved in this preview only. No real account was changed.'
        if(k==='confirm'){session.supports={settings:{...settings},order:[...order],topics:[...topics]};status.tabIndex=-1;status.focus()}
        return
      }
      if(tab==='board'&&!review&&/^(add|remove)-\d+$/.test(k)){
        const i=Number(k.split('-')[1])
        if(i<core.length||i>=labels.en.length)return
        if(k.startsWith('add-')){if(!order.includes(i))order.push(i)}
        else order=order.filter(x=>x!==i)
        draw()
        if(order.includes(i))find('[data-position="'+i+'"]').focus()
        else find('[data-sl="add-'+i+'"]').focus()
        scene='talk';status.textContent=order.length+' messages in this preview.';preview()
      }
    })
    draw();setRoute();mirror.inert=true;mirror.src=appURL
    return stop
  }
})()
