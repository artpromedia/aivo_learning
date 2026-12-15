/* Gate B design prototype. Only the approved, local Discovery frame can submit a scene report. */
(() => {
  'use strict';
  const asset = name => new URL('../' + name, document.currentScript.src).href;
  const adventure = asset('gate3/app.html'), settings = asset('gate1/supports.json');
  const mounts = new WeakMap();
  const esc = v => String(v ?? '').replace(/[&<>"']/g, a => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[a]));
  const icon = (name,n=20) => window.ico(name,n);
  const button = (id,label,cls='',ico='') => `<button type="button" data-start="${id}" class="${cls}">${ico?icon(ico):''}${label}</button>`;
  const main = (id,label,ico) => button(id,label,'primary',ico);
  const actions = (...items) => '<div class="onActions">' + items.join('') + '</div>';
  const facts = rows => '<dl class="onFacts">' + rows.map(([l,v])=>`<div><dt>${l}</dt><dd>${v}</dd></div>`).join('') + '</dl>';
  const box = (title,body,ico='info') => `<div class="onInfo">${icon(ico,21)}<div><strong>${title}</strong><p>${body}</p></div></div>`;
  const stage = (title,description,body,ico='') => `<section class="sheet onStage"><div class="onTitle">${ico?'<span class="onBadge">'+icon(ico,24)+'</span>':''}<div><h2 tabindex="-1">${title}</h2>${description?'<p>'+description+'</p>':''}</div></div>${body}</section>`;
  const text = (id,label,value,placeholder='') => `<label class="onField">${label}<textarea name="${id}" dir="auto" rows="3" maxlength="360" required placeholder="${esc(placeholder)}">${esc(value)}</textarea></label>`;
  const pick = (id,title,value,choices) => `<label class="onField">${title}<select name="${id}">${Object.entries(choices).map(([k,v])=>`<option value="${esc(k)}" ${k===value?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;
  const options = (id,title,value,rows) => `<fieldset class="onChoices"><legend>${title}</legend><div>${rows.map(([v,label,info])=>`<label><input type="radio" name="${id}" value="${esc(v)}" ${value===v?'checked':''} required><span><b>${label}</b>${info?'<small>'+info+'</small>':''}</span></label>`).join('')}</div></fieldset>`;
  const submit = label => `<button type="submit" class="primary">${label}</button>`;
  const form = (id,body,label,back,backLabel='Back') => `<form data-submit="${id}" autocomplete="off">${body}${actions(back?button(back,backLabel):'',submit(label))}</form>`;
  const manual = (id,label) => `<div class="onDemo"><span>${icon('eye',17)} Preview only</span>${button(id,label)}</div>`;
  const choices = {method:{tap:'Pick, then place',drag:'Drag',keyboard:'Keyboard',scan:'One switch',gaze:'Eye gaze'},symbols:{on:'Words and symbols',off:'Words'},amount:{'1':'One','2':'Two','3':'Three','4':'Four',all:'All'}};
  const steps = [
    ['Account','mail',['email','verify']],['Add learner','user-round',['learner']],['Choose plan','layers-3',['plan','checkPlan']],
    ['Parent assessment','clipboard-list',['intakeIntro','intake','intakeReview','intakeFailed','intakeSubmitted','intakeSaved']],
    ['Contributors','users',['contributors','contributorReview']],['Official record','file-text',['record','claims']],
    ['Guardian consent','shield-check',['consent','consentReview','hold']],['Readiness','circle-check',['readiness','invite']],
    ['Discovery Adventure','compass',['waiting','processing','finalizeFailed','insufficient']],['Learning profile','clipboard-check',['profile','correct','editDraft','request','reviewDecision','requested','declined','approved','activation','activated']],
    ['Learning setup','layers-3',['pin','done']],['Team access','users',['manageInvites']]
  ];
  const consentCopy = {
   en:{title:'Permission for Discovery and tutoring',intro:'Maya Chen decides for this learner. This is a fictional consent review.',
   body:'Aivo uses your assessment, the learner’s responses, the learning profile and curriculum to create the baseline activities and lessons. An outside AI provider processes the information for these activities. The provider is listed in Aivo’s subprocessor list.',
   ask:'Do you agree to data processing, AI tutoring and use of the outside AI provider?',yes:'I agree',no:'Not now',review:'Review my choice',check:'Confirm your decision',who:'Parent',for:'Learner',confirm:'Confirm in this preview',edit:'Change my choice',stop:'Discovery will stay closed. You can come back later.',next:'Aivo will check readiness. The learner can still say no.'},
   es:{title:'Permiso para la exploración y la tutoría',intro:'Maya Chen decide por este estudiante. Este es un ejemplo ficticio.',
   body:'Aivo usa tu evaluación, las respuestas, el perfil de aprendizaje y el currículo para crear la evaluación inicial y las lecciones. Un proveedor externo de inteligencia artificial procesa los datos para estas actividades. Aivo lo identifica en su lista de subencargados del tratamiento.',
   ask:'¿Autorizas el tratamiento de datos, la tutoría con IA y el uso del proveedor externo de IA?',yes:'Acepto',no:'Ahora no',review:'Revisar mi decisión',check:'Confirma tu decisión',who:'Responsable',for:'Estudiante',confirm:'Confirmar en el ejemplo',edit:'Cambiar mi decisión',stop:'La exploración queda en pausa. Puedes volver después.',next:'Aivo comprobará si se puede empezar. El estudiante puede decir que no.'}
  };
  function story(name,familyOnly,existing=false) {
    const teen = name==='Jordan';
    return {name,age:teen?15:10,role:'parent',page:existing?'profile':'email',language:'en',familyOnly,
      email:'maya.chen@example.test',plan:'',assessed:false,permission:false,readAloud:'on',assent:'ask',relationship:'parent',method:'tap',amount:teen?'all':'2',symbols:teen?'off':'on',
      interest:teen?'music':'building',service:existing?'yes':'',ai:existing?'yes':'',version:1,approved:false,
      report:teen?'Jordan usually reads familiar song titles without help.':'Alex usually finds the main idea alone when we read together.',
      reading:teen?'Read words with ai and ay.':'Connect the main idea to details in a short report.',
      support:teen?'Use plain text and keyboard controls.':'Show two choices with words and symbols.',
      review:'',revision:'',activity:[],activityState:existing?'sample':'none',team:{teacher:'none',therapist:'none'},include:{teacher:!familyOnly,therapist:true}};
  }
  window.startSummary = ctx => {
    const s = ctx.state.start?.[ctx.state.latestDiscovery||'setup'];
    if(!s?.begun&&!s?.result) return {pending:false,approved:true,title:'Current learning profile',note:'The current learner’s approved profile stays in place.'};
    const page = s.page;
    let copy = ['Finish setup','Your draft is here. No new lessons have started.'];
    if(page.startsWith('intake'))copy=[s.assessed?'Parent assessment submitted':'Finish your parent assessment',s.assessed?'Choose who else can contribute.':'Your answers are saved in this tab. Discovery waits for submission.'];
    if(page==='readiness')copy=['Discovery readiness','Review the requirements for this learner.'];
    if(page==='waiting') copy = ['Waiting for Discovery',s.name+' can open the invitation when ready.'];
    if(page==='processing') copy = ['Preparing the profile','The results are not ready yet.'];
    if(page==='hold') copy = ['Setup is paused','Review your permissions when you are ready.'];
    if(page==='requested') copy = ['Waiting for a revision','Maya Chen must approve the revised profile before learning begins.'];
    if(page==='declined') copy = ['Profile declined','Nothing has started. You can request changes.'];
    if(['profile','reviewDecision','correct','request'].includes(page)) copy = ['Review the learning profile','Maya Chen needs to decide before lessons can start.'];
    if(page==='insufficient')copy=['More evidence needed','The saved observations are available. No approval is needed yet.'];
    if(page==='finalizeFailed')copy=['Retry the profile','The Discovery answers are saved in this tab.'];
    if(s.approved)copy=!s.activated?['Review the learning setup','Confirm the starting plan before opening lessons.']:s.pinSet?['Setup complete','Maya approved version '+s.version+'.']:['Finish learning setup','Maya approved version '+s.version+'. Set the learner PIN.'];
    return {pending:!s.pinSet,approved:s.approved,route:s.result?'profile':s.recordExample?'iep':ctx.state.latestDiscovery==='j1'?'j1':'start',title:copy[0],note:copy[1]};
  };
  window.startMount = (root,ctx) => {
    mounts.get(root)?.();
    const lab = document.createElement('div');
    lab.className = 'onLab';
    root.replaceChildren(lab);
    const all = ctx.state.start ||= {};
    const activeRecord=['j1','setup'].find(k=>all[k]?.page==='record'&&all[k].name===ctx.person&&all[k].familyOnly===ctx.familyOnly)
    const key=ctx.screen==='iep'?(activeRecord||'recordExample'):ctx.screen==='j1'?'j1':ctx.screen==='profile'?(ctx.state.latestDiscovery||(all.setup?.begun?'setup':'example')):'setup';
    const j1=key==='j1',direct=key==='example',name=j1?'Alex':ctx.person==='Jordan'?'Jordan':'Alex';
    const s=all[key] ||= story(name,Boolean(ctx.familyOnly),direct);
    if(key==='recordExample'&&!s.recordExample){
      Object.assign(s,{recordExample:true,begun:true,page:'record',plan:'Aivo Premium',assessed:true,intake:{a:{'STR-01':['Noticing patterns'],'INT-01':['Building'],'REG-01':['Quiet space'],'PRI-01':['Reading confidence'],responseMethod:'touch_select'},math:'four',status:'synced'},preparation:{people:{},submitted:true,record:'',check:null}})
    }
    if(ctx.screen==='iep'&&ctx.state.openStaffRecord&&!ctx.familyOnly){
      delete ctx.state.openStaffRecord
      if(s.page!=='record'||s.preparation.doc){
        ctx.isolate(true);lab.innerHTML='<div class="onSingle">'+stage('This example assessment is already in progress','No private review details are shared with the school.',actions(button('district','Back to school team')),'school')+'</div>'
        lab.querySelector('button').addEventListener('click',()=>ctx.go('district'));return
      }
      s.preparation.openStaff=true
    }
    const teen=name==='Jordan',learner=name+' Chen';
    if(ctx.screen==='profile'&&s.result&&s.approved)s.page='profile';
    if(s.role!=='parent'&&!s.playing)s.role='parent';
    let stopInvite;
    const stop = new AbortController();
    let frameStop = null;
    const teardown = () => {stop.abort();frameStop?.abort();if(typeof stopInvite==='function')stopInvite()};
    mounts.set(root,teardown);
    const goHome = () => {teardown();ctx.isolate(false);s.role='parent';ctx.go('home');};
    const nav = page => {
      if(page==='readiness'&&!s.permission)page='consent';
      if(['invite','waiting'].includes(page)&&!canDiscover())return;
      s.page=page;render();
    };
    const shared={s,name,key,button,main,actions,stage,icon,box,facts,form,text,pick,esc,manual,nav,render,lab,teen,ctx,j1,goHome,direct};
    const intake=window.parentIntake(shared), readiness=window.familyReadiness(shared),report=window.discoveryReport(shared);
    const canDiscover=()=>Boolean(s.assessed&&s.permission&&readiness.ready());

    const selectRole = role => {if(s.playing && role!=='learner'){s.playing=false;s.activityState='paused';}s.role=role;s.confirmInvite='';render();};
    function context() {
      const index = steps.findIndex(t=>t[2].includes(s.page));
      const progress = steps.map(([label,ico],i)=>`<li ${i===index?'aria-current="step"':''} class="${i<index?'onPast':''}"><span>${icon(i<index?'check':ico,18)}</span>${label}${i<index?'<span class="sr"> complete</span>':''}</li>`).join('');
      return `<aside class="sheet onRail"><h3>Family setup</h3><ol>${progress}</ol><p>${s.familyOnly?'Family only. No school account is needed.':'A school connection is optional. No one has access through setup alone.'}</p></aside>`;
    }
    function roleBar() {
      if(!j1) return '';
      return `<div class="onRoles" role="group" aria-label="Review this event as"><span>${icon('eye',18)}Review as</span>${Object.entries({parent:'Parent',learner:'Learner'}).map(([key,label])=>`<button type="button" data-start="role-${key}" aria-pressed="${s.role===key}">${label}</button>`).join('')}</div>`;
    }
    function consent() {
      const t=consentCopy[s.language], language=pick('language','Language / Idioma',s.language,{en:'English',es:'Español'});
      const review=s.page==='consentReview';
      return '<div lang="'+s.language+'">'+stage(review?t.check:t.title,t.intro,
        '<div class="onLanguage">'+language+'</div><p>'+t.body+'</p>'+(review?
          facts([[t.who,'Maya Chen'],[t.for,learner],[t.ask,s.ai==='yes'?t.yes:t.no]])+
          '<p class="onCallout">'+(s.ai==='yes'?t.next:t.stop)+'</p>'+actions(button('consent',t.edit),main('saveConsent',t.confirm)):
          form('consentReview',options('ai',t.ask,s.ai,[['yes',t.yes],['no',t.no]]),t.review)),'shield-check')+'</div>';
    }
    function parent() {
      if(s.page.startsWith('intake'))return intake.view();
      if(s.result){const panel=report.view();if(panel)return panel;}
      const rd=readiness.view();if(rd)return rd;
      switch(s.page) {
        case 'email':return stage('Start with your email','Use the example address to see how Maya Chen sets up a family account.',
          form('verify','<label class="onField">Email address<input type="email" inputmode="email" name="email" autocomplete="off" maxlength="120" value="'+esc(s.email)+'" required></label><p class="subtle">This preview does not send email or create an account. Use fictional details.</p>','Continue'),'mail');
        case 'verify':return stage('Check your email','In the real sign-up, open the sign-in link on this device to verify your email.',
          box('Example email for Maya Chen','<bdi>'+esc(s.email)+'</bdi><br>No message was sent.','mail')+actions(button('email','Change email'),main('learner','Open example sign-in link')),'key-round');
        case 'learner':return stage('Add a learner','Check the example details before choosing a plan. Schooling arrangements come later in your assessment.',
          form('saveLearner','<div class="onIdentity"><span aria-hidden="true">'+name[0]+'C</span><div><h3>'+learner+'</h3><p>Age '+s.age+'</p></div></div>'+
          facts([['Date of birth',teen?'May 10, 2011':'May 10, 2016'],['Enrolled grade',teen?'Grade 10':'Grade 5'],['Location','Minnesota, United States · 55449'],['District','Example district · Fictional record']])+
          '<label class="onCheck"><input type="checkbox" name="details" required><span>I confirm the grade and location for this example.</span></label><p class="subtle">Age sets the presentation. The starting skill can differ by subject.</p>','Continue to plans','verify'),'user-round');
        case 'plan':return stage('Choose a plan for '+name,'Prices are in US dollars per learner. Choose a plan to preview.',
          form('checkPlan',options('plan','Family plan',s.plan,Object.entries(window.AIVO_PLANS).map(([title,p])=>[title,title+' <em>'+p.rate+'</em>',p.summary])).replace('class="onChoices"','class="onChoices planRows"')+
          '<p class="subtle">You will review the plan before continuing. This preview never charges you.</p>','Review plan','learner'),'layers-3');
        case 'checkPlan':return stage('Review your plan','The parent assessment comes next.',facts([['Learner',learner],['Plan',s.plan],['Price per learner',window.AIVO_PLANS[s.plan].rate],['Included',window.AIVO_PLANS[s.plan].summary],['Payment','No purchase or charge in this preview.']])+actions(button('plan','Change plan'),main('savePlan','Continue to parent assessment')),'clipboard-check');
        case 'consent':case 'consentReview':return consent();
        case 'hold':return stage('Discovery is paused','No permission was given. '+name+' cannot start the baseline.',
          box('Your parent assessment is submitted','Your answers stay in this preview. You can review permission later.','shield-check')+
          actions(button('home','Leave setup'),button('consent','Review my choice')),'pause');
        case 'invite':return stage('Invite '+name+' to Discovery','Discovery Adventure lets '+name+' try short activities. It is fine to stop or ask for help.',
          facts([['Recipient',learner+' · Learner Studio'],['Parent assessment','Submitted by Maya Chen'],['Guardian consent','Confirmed in this preview'],['Learner sees','The activity and support tools. Your answers stay private.'],['After Discovery','Results wait for Maya’s review. No lessons start automatically.']])+
          actions(button('readiness','Back to readiness'),main('sendDiscovery','Invite '+name+' in this preview','send')),'compass');
        case 'waiting':return stage(s.activityState==='paused'?'Discovery is paused':'Waiting for '+name,
          s.activityState==='paused'?'The preview was closed before completion. No result was recorded.':name+' has an invitation in the example Studio. There is no result yet.',
          box('No action needed now','You can leave and check again. The profile will need your approval before lessons start.','clock-3')+
          actions(main('role-learner','Open learner view','eye'),button('home','Leave setup'))+
          '<details><summary>Preview report conditions</summary>'+pick('profileOutcome','Result after completion',s.profileOutcome||'review',{review:'Generate a profile',preparing:'Still preparing',failed:'Preparation failed',insufficient:'More evidence needed'})+'</details>'+manual('finishExample','Use a completed example'),'compass');
      }
    }
    function child(){
      const back = button('role-parent',s.result?'Hand back to your adult':'Back to parent preview');
      if(s.playing&&canDiscover()&&s.assent==='yes') return '<div class="onFrame"><div class="onFrameTop"><h2 tabindex="-1">Discovery Adventure</h2>'+back+'</div><p role="status" class="onFrameStatus">Opening Discovery…</p><iframe title="Discovery Adventure" allow="autoplay"></iframe></div>';
      let title='You can wait here.',message='Your adult is getting things ready.',choice='';
      if(s.approved&&s.activated&&s.pinSet){title='Your Studio is ready.';message='You can learn with your tutors.';}
      else if(s.page==='waiting'&&canDiscover()){
        title='Discovery Adventure';message='Would you like to try a few activities?';
        if(s.assent==='later'){title='You can rest.';message='You can come back later.';choice=button('askAgain','Try another time');}
        else if(s.assent==='yes'){title='How would you like to answer?';message='Choose what helps you.';
          choice=form('access',pick('response','Answer with',s.response||({typing:'keyboard',aac_device:'aac',partner_response:'partner',voice:'voice',switch_scan:'scan',eye_gaze:'gaze'})[s.intake.a.responseMethod]||(s.intake.a.communicationMode==='aac_device'?'aac':s.method),{tap:'Tap or click',keyboard:'Keyboard',voice:'Voice',partner:'With a helper',aac:'AAC device',scan:'Switch',gaze:'Eye gaze'})+
          pick('read','Read aloud',s.readAloud,{on:'On',off:'Off'})+pick('theme','My world',s.interest,{building:'Building',trains:'Trains',music:'Music',space:'Space',ocean:'Ocean'})+
          (s.voiceUnavailable?box('Voice input is unavailable here.','Choose another way to answer. Your work is safe.'):''),
          'Start Discovery','askAgain');
        }else{
          if(s.assent==='more')message='Share objects. Cut a strip into equal parts. You can stop or ask for help.';
          choice=main('assentYes','Yes')+(s.assent==='more'?'':button('assentMore','Tell me more'))+button('assentLater','Not now');
        }
      }
      else if(s.page==='processing'||s.activityState==='complete'||s.activityState==='sample'){title='You finished Discovery.';message='You can rest now.';}
      return '<section class="sheet onChild">'+(teen?'':'<img src="../bot0.webp" width="108" height="108" alt="">')+'<div><h2 tabindex="-1">'+title+'</h2><p>'+message+'</p></div>'+choice+back+'</section>';
    }
    function mountAdventure() {
      const frame=lab.querySelector('iframe'), hint=lab.querySelector('.onFrameStatus');
      frameStop=new AbortController();
      const signal=frameStop.signal;
      function failed(){if(signal.aborted||!lab.isConnected)return;frame.hidden=true;hint.hidden=false;hint.innerHTML='Discovery could not open. '+button('play','Try again');}
      let handshake=false;
      window.addEventListener('message',async event=>{
        if(signal.aborted||!frame.isConnected||event.origin!==location.origin||event.source!==frame.contentWindow)return;
        const d=event.data;
        if(d?.kind==='ready'&&!handshake){
          handshake=true;
          try{
            const response=await fetch(settings,{signal});
            if(!response.ok)throw Error();
            const config=await response.json();
            if(signal.aborted||!frame.isConnected)return;
            const profile={...Object.fromEntries(config.profile.map(([k,,v])=>[k,v])),method:s.method,symbols:s.symbols,amount:s.amount,confirm:'off',lang:'en',key:'Space',hold:'550'};
            frame.contentWindow.postMessage({kind:'scenario',page:'discovery',openingSet:s.opening.start,state:'first',age:teen?'teen':'middle',profile,world:s.interest,quietComparison:s.readAloud==='off'},location.origin);
          }catch{failed();}
          return;
        }
        if(!handshake||d?.kind!=='report')return;
        hint.hidden=true;
        if(d.page==='completion'&&d.current==='discovery'&&Array.isArray(d.log)&&['s2','s4','s5','s6'].every(id=>d.log.some(item=>item?.id===id))){
          if(!report.finish(d.log)&&!s.result)failed();
        }else if(!['discovery','calmroom','checkin','settings','supports'].includes(d.page)){
          s.playing=false;s.activityState='paused';render();
        }
      },{signal});
      frame.onerror=failed;frame.src=adventure;
    }
    function render(focus=true){
      frameStop?.abort();
      if(typeof stopInvite==='function'){const end=stopInvite;stopInvite=null;end()}
      if(s.page==='manageInvites'&&s.pinSet){
        lab.className='';lab.innerHTML='<div class="dpManage"></div>';
        stopInvite=window.invitationMount(lab.querySelector('.dpManage'),{...ctx,person:name,state:s,plan:s.plan||ctx.state.selectedPlan||'Aivo Premium',familyOnly:s.familyOnly,exitLabel:'Back to setup',exit:()=>{ctx.isolate(false);nav('done')}});
        return
      }
      if(s.page==='record'&&s.preparation?.staffView){
        ctx.isolate(true);lab.className='onLab onIsolated';lab.innerHTML='<div class="onSingle">'+readiness.view()+'</div>'
        if(focus){lab.querySelector('h2')?.focus();window.scrollTo(0,0)}return
      }
      const parentView=s.role==='parent';
      if(j1&&lab.closest){const tag=lab.closest('main')?.querySelector('.relTag');if(tag)tag.innerHTML=s.assessed?(icon(s.familyOnly?'house':'school',17)+(s.familyOnly?'Family only':'School linked')):icon('eye',17)+'Setup example'}
      ctx.isolate(!parentView);
      const isolated = !parentView ? '<h1 class="sr">'+'Learner view'+'</h1>' : '';
      const content = parentView?parent():child();
      const rail = parentView&&!direct&&!['profile','editDraft','request','correct','reviewDecision','requested','declined','approved','done'].includes(s.page);
      lab.className = 'onLab'+(parentView?'':' onIsolated');
      lab.innerHTML = isolated+roleBar()+'<div class="'+(rail?'onGrid':'onSingle')+'">'+content+(rail?context():'')+'</div>';
      if(s.playing&&s.role==='learner'&&s.assent==='yes'&&canDiscover())mountAdventure();
      if(focus){lab.querySelector('h2')?.focus({preventScroll:true});window.scrollTo(0,0);}
    }
    lab.addEventListener('input',event=>{
      const el=event.target;
      if(s.page==='manageInvites')return;
      if(el.name?.startsWith('ctx-')&&el.tagName==='TEXTAREA')intake.change(el);
      if(['service','ai','plan','connection','method','symbols','amount','interest','report','email'].includes(el.name)){
        if(el.name!=='connection')s[el.name]=el.value;
      }
    },{signal:stop.signal});
    lab.addEventListener('change',e=>{
      if(e.target.name==='mathReport')s.intake.math=e.target.value;
      if(e.target.name==='profileOutcome')s.profileOutcome=e.target.value;
      if(s.page==='intake')return intake.change(e.target);
      if(e.target.name==='language'){
        s.language=e.target.value;render(false);lab.querySelector('[name=language]').focus();
      }
    },{signal:stop.signal});
    lab.addEventListener('submit',event=>{
      if(s.page==='manageInvites')return;
      event.preventDefault();
      const el=event.target;
      const data=Object.fromEntries(new FormData(el).entries());
      for(const field of el.querySelectorAll('textarea[required]')){
        field.setCustomValidity(field.value.trim()?'':'Enter a short note.');
        if(!field.checkValidity()){field.reportValidity();field.oninput=()=>field.setCustomValidity('');return;}
      }
      if(report.submit(el.dataset.submit,data)||intake.submit(el.dataset.submit,data)||readiness.submit(el.dataset.submit,data,el))return;
      switch(el.dataset.submit){
        case 'verify':s.email=data.email;s.begun=true;return nav('verify');
        case 'checkPlan':if(!Object.hasOwn(window.AIVO_PLANS,data.plan))return;s.plan=data.plan;return nav('checkPlan');
        case 'saveLearner':if(data.details)return nav('plan');return;
        case 'consentReview':if(!s.assessed||!['yes','no'].includes(data.ai))return;s.ai=data.ai;return nav('consentReview');
        case 'access':
          if(!canDiscover()||s.assent!=='yes'||s.page!=='waiting'||s.role!=='learner')return;
          s.readAloud=data.read;s.interest=data.theme;s.response=data.response;
          if(data.response==='voice'){s.voiceUnavailable=true;return render()}
          s.method=['partner','aac'].includes(data.response)?'tap':data.response;
          if(data.response==='aac')s.symbols='on';
          s.playing=true;s.activityState='playing';return render();
      }
    },{signal:stop.signal});
    lab.addEventListener('click',event=>{
      const el=event.target.closest('button[data-start]');
      if(!el||!lab.contains(el))return;
      const cmd=el.dataset.start;
      if(report.click(cmd)||intake.click(cmd)||readiness.click(cmd))return;
      if(['role-parent','role-learner'].includes(cmd))return selectRole(cmd.substring(5));
      switch(cmd){
        case 'home':return goHome();
        case 'savePlan':return nav('intakeIntro');
        case 'saveConsent':
          if(!s.assessed||s.page!=='consentReview')return;
          s.permission=s.ai==='yes';if(!j1)ctx.state.aiConsent=s.permission;
          return nav(s.permission?'readiness':'hold');
        case 'sendDiscovery':if(canDiscover()&&s.page==='invite'){s.opening=window.DiscoveryPreview.seed(s);s.activityState='invited';ctx.state.latestDiscovery=key;return nav('waiting')}return;
        case 'askAgain':case 'assentYes':case 'assentMore':case 'assentLater':
          if(!canDiscover()||s.role!=='learner'||s.page!=='waiting')return;
          s.assent=({askAgain:'ask',assentYes:'yes',assentMore:'more',assentLater:'later'})[cmd];return render();
        case 'play':if(canDiscover()&&s.assent==='yes'&&s.page==='waiting'){s.playing=true;s.activityState='playing';return render()}return;
        case 'finishExample':if(canDiscover()&&s.page==='waiting')report.finish([],true);return;
        default:return nav(cmd);
      }
    },{signal:stop.signal});
    if(s.preparation?.openStaff){delete s.preparation.openStaff;readiness.click('doc-teacher')}
    else render(false);
    return teardown;
  };
})();
