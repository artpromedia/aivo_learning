(()=>{
'use strict'
const Q=s=>document.querySelector(s), c=Q('#content'), modal=Q('#modal'), h=Q('#head'), params=new URLSearchParams(location.search);
const roles={parent:['Parent','Maya Chen','MC'],caregiver:['Caregiver','Jo Park','JP'],teacher:['Teacher','Sam Rivera','SR'],therapist:['Therapist','Casey Lee','CL']};
const role='parent', [title,adult,initials]=roles[role],parentView=role==='parent',limited=['caregiver','therapist'].includes(role),pro=['teacher','therapist'].includes(role),rtl=params.get('direction')==='rtl';
const esc=x=>String(x).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k])),i=window.ico;
const act=(id,label,icon='',cl='')=>'<button type="button" data-do="'+id+'" class="'+cl+'">'+(icon?i(icon,19):'')+label+'</button>';
const feature=(label,icon)=>'<div class="feature">'+i(icon,22)+'<h2>'+label+'</h2></div>';
const tools=[['alerts','Notifications','bell'],['messages','Messages','mail'],['help','Help','circle-question-mark']];
const nav=[['home',role==='caregiver'?'Today':'Home','house'],['learning','Learning','book-open'],['supports','Supports','sliders-horizontal'],['team','Team','users'],...(!limited?[['reports','Reports','file-text']]:[])];
let person='Alex',screen='home',state=params.get('state')||'normal',filter=0,professional=false,reportType=0,reportLang='en',reviewChoice='',proposalText='',draft='',section='skills',reportShare=false;
let choices={},notes={};
const bits=()=>person==='Alex'?['Find the main idea','Compare decimals']:['Read words with ai and ay','Graph a quadratic'];
const detailed=()=>!limited, hasReplay=()=>detailed()&&person==='Alex';
const close=()=>modal.close();
function ask(label,content){modal.innerHTML='<div class="titleline"><h2 id="modalTitle" tabindex="-1">'+label+'</h2><button class="square quiet" data-do="close" aria-label="Close dialog">'+i('x')+'</button></div><div class="modalBody">'+content+'</div>';if(!modal.open)modal.showModal();Q('#modalTitle').focus();modal.scrollTop=0}
const status=(t)=>{Q('#announce').textContent=t};
function header(){
 const active=group()||screen;
 h.innerHTML='<div class="across"><div class="brandbox"><img src="../aivo.png" alt="Aivo Learning" class="logo"><span class="role">'+title+'</span></div><nav class="dest" aria-label="Main">'+nav.map(([key,name,icon])=>'<button data-do="'+key+'" '+(key===active?'aria-current="page"':'')+'>'+i(icon,20)+name+'</button>').join('')+'</nav><div class="utilities">'+tools.map(([key,name,icon])=>'<button aria-label="'+name+'" title="'+name+'" data-do="'+key+'" '+(key===active?'aria-current="page"':'')+'>'+i(icon,22)+'</button>').join('')+'<button class="account" aria-label="Account for '+adult+', '+title+'" title="'+adult+' · '+title+'" data-do="account"><span class="avatar">'+initials+'</span></button></div></div>';
 Q('#smallprint').textContent='Design preview · Fictional examples · No live changes or messages'
}
const stateInfo={
 first:['Welcome to Aivo','You can see learning and support here. Start with the people who can help.','Begin setup','start','users'],
 empty:['No work here yet','After a lesson is saved, you can see the work here.','View supports','supports','folder-open'],
 unmeasured:['Not measured yet','There is no direct check for this skill yet. An adult report stays separate.','See learning goals','levels','target'],
 denied:['You do not have access to this','Check that you are using the right account.','Check my account','account','shield-check'],
 loading:['Opening your view','Your information is still loading. You can leave this view at any time.','Go back','home','clock'],
 error:['This view did not load','We could not retrieve the latest information.','Try again','home','refresh-cw'],
 offline:['You are offline','We cannot check access or save changes without a connection. Reconnect to try again.','Check connection','reconnect','cloud-off'],
 waiting:['Waiting for a decision','A parent needs to review the proposal. Current supports stay in place.','See current supports','supports','clock-3']
};
function stateCard(key){let [a,b,d,e,f]=stateInfo[key];if(limited&&key==='unmeasured'){d='View supports';e='supports'}if(limited&&key==='waiting')b='A response is still pending. Current supports stay in place.';return '<div role="status" class="stateBox sheet">'+i(f,42)+'<h2>'+a+'</h2><p class="subtle">'+b+'</p>'+act(e,d,'','primary')+'</div>'}
const words=['This week','Remembered','After a break'];
function evidence(){
 const name=person,alex=person==='Alex',sk=bits();
 const weekly=alex?[[3,2,1],[4,1,1]]:[[4,1,1],[3,2,1]];
 return [
 {summary:alex?'Alex found the main idea in a report and compared decimal numbers.':'Jordan read words with the same vowel sound and marked where a graph crosses the axis.',pairs:weekly},
 {summary:name+(alex?' compared decimals again three days later. Reading has not been checked again yet.':' read the same vowel patterns again after four days. Math has not been checked again yet.'),pairs:alex?[null,[2,1,0]]:[[2,0,1],null]},
 {summary:name+(alex?' found the main idea again after a break. One example helped Alex get started.':' used a worked example to return to graphing after a break.'),pairs:alex?[[1,1,1],null]:[null,[1,0,1]]}
 ].map(x=>({...x,sk}))
}
function dataTable(j=filter){const d=evidence()[j];return '<table class="dataTable"><caption>'+words[j]+' · Recorded actions by support used</caption><thead><tr><th scope="col">Skill</th><th scope="col">Alone</th><th scope="col">Prompted</th><th scope="col">Shown how</th></tr></thead><tbody>'+d.pairs.map((p,k)=>'<tr><th scope="row">'+d.sk[k]+'</th>'+(p?p.map(n=>'<td>'+n+'</td>').join(''):'<td colspan="3">Not measured yet</td>')+'</tr>').join('')+'</tbody></table>'}
function chart(){
 const d=evidence()[filter], labels=['Did it alone','With a prompt','Shown how'],colors=['alone','prompt','shown'];
 return '<section class="sheet metric">'+feature('What '+person+' learned','book-open-check')+'<div class="switches" aria-label="Evidence period">'+words.map((s,j)=>'<button data-do="metric'+j+'" aria-pressed="'+(filter===j)+'">'+s+'</button>').join('')+'</div><div aria-live="polite"><p class="statement">'+d.summary+'</p></div><div class="keys">'+labels.map((l,j)=>'<span><i class="'+colors[j]+'"></i>'+l+'</span>').join('')+'</div>'+d.pairs.map((p,k)=>'<div class="skillrow"><div><span>'+d.sk[k]+'</span><span class="tutor">'+(k?'Nova · Math':'Sage · Reading')+'</span></div>'+(p?'<div class="splitbar" role="img" aria-label="'+d.sk[k]+'. '+p.map((n,m)=>labels[m]+' '+n).join('. ')+'">'+p.map((n,m)=>n?'<span class="'+colors[m]+'" style="flex:'+n+'" aria-hidden="true">'+n+'</span>':'').join('')+'</div>':'<span class="subtle">Not measured yet</span>')+'</div>').join('')+'<p class="hint">Each number counts a learning action. It shows how much help was used.</p>'+(professional?dataTable():'<details><summary>'+i('table-2',18)+'View data table'+i('chevron-down',18)+'</summary>'+dataTable()+'</details>')+'</section>'
}
function reportNote(){
 const text=notes[person]||(!limited&&!family&&person==='Alex'?'Alex used the heading to tell me what the report was about.':'');
 return '<section class="sheet obs">'+feature('Adult observations','notebook-pen')+(text?'<div class="minor"><p class="labelg">'+(notes[person]?adult+' · Dec 9':'Sam Rivera · Dec 8')+'</p><p>'+esc(text)+'</p><p class="hint minor">'+(notes[person]?'Private draft · ':'')+'Adult report · '+bits()[0]+'</p></div>':'<p class="subtle minor">No observations shared here yet.</p>')+'<div class="minor">'+act('observe','Add observation','plus','noteaction')+'</div></section>'
}
const proposed=()=>person==='Alex'?'Read directions more slowly':'Show one step at a time';
function home(root){
 root.innerHTML='<section class="snapshot"><div class="snapicon">'+i('circle-check',28)+'</div><div><h2>'+(limited?'No check-in is shared with you today':person+' has no open requests for help')+'</h2><p>'+(limited?'You can ask how '+person+' is doing before reading together.':'Last check-in today at 9:12 AM. '+person+' chose “I feel calm.”')+'</p></div>'+act(limited?'supports':'alerts',limited?'How to help':'View requests',limited?'hand-heart':'bell')+'</section><div class="homegrid">'+(detailed()?chart():'<section class="sheet">'+feature('What '+person+' practiced','book-open-check')+'<h3 class="grouph">'+bits()[0]+'</h3><p>'+person+' worked on reading. Give time to respond before you offer a prompt.</p><div class="minor">'+act('supports','See shared supports')+'</div></section>')+attention()+(hasReplay()?'<section class="sheet artifact"><div class="row">'+feature('Recent work','folder-open')+act('work','View steps','eye','linklike')+'</div><div class="artrow"><div class="paperPic">'+robot()+'</div><div><span class="tutor">Sage · Reading</span><h3>Our robot at the school fair</h3><p class="subtle">Alex’s team report · Dec 9</p></div></div></section>':'')+reportNote()+'</div>';
}
function robot(){return '<svg viewBox="0 0 138 92" role="img" aria-label="Line drawing of a robot with wheels"><rect width="138" height="92" rx="13" fill="#e2f6ef"/><g stroke="#97d7be" stroke-width=".7"><path d="M0 22H138M0 46H138M0 70H138M20 0V92M44 0V92M68 0V92M92 0V92M116 0V92"/></g><g transform="rotate(-6 69 45)" fill="white" stroke="#176951" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><rect x="42" y="21" width="55" height="35" rx="8"/><path d="M69 21V12M37 70H102M50 56V70H89V56M42 40H34V49M97 40H105V49"/><circle cx="69" cy="11" r="3.5" fill="#f3c55b"/><circle cx="58" cy="37" r="4" fill="#176951"/><circle cx="81" cy="37" r="4" fill="#176951"/><circle cx="51" cy="72" r="8"/><circle cx="87" cy="72" r="8"/><path d="M63 46H76M61 62H78"/></g></svg>'}
function levels(){
 const data=person==='Alex'?[['Reading',3,5,'Compare two viewpoints on the same event.','Sage will help Alex find the main idea in two short reports before comparing them.'],['Math',5,5,'Compare tenths and hundredths.','Nova will use number lines to compare prices.']]:[['Reading',2,10,'Analyze how a flashback changes a story.','Sage uses concert notes to practice sound patterns. Jordan can listen to age-appropriate stories.'],['Math',10,10,'Factor a quadratic and plot both zeros.','Nova will connect factors to points on a graph.']];
 return '<section class="sheet">'+feature('Working level and goal','target')+'<p class="subtle minor">The working level shows the skill being taught now. It can differ by subject. The learner sees neither grade label.</p><div class="goalgrid">'+data.map(([s,w,g,goal,next],j)=>'<article class="goal"><h3>'+s+'</h3><div class="goalin"><div class="labelg">Working at Grade '+w+'</div><p>'+bits()[j]+'</p></div><div class="goalin"><div class="labelg">Grade '+g+' goal</div><p>'+goal+'</p></div><p class="next"><b>Next step</b><br>'+next+'</p></article>').join('')+'</div><div class="minor"><strong>Science</strong><p class="subtle">Not measured yet. A direct check is needed before a working level can be shown.</p></div></section>'
}
function observe(){
 ask('Add an observation','<span class="labelg">'+adult+' · '+title+' · Dec 9</span><div class="noteBox"><strong>Goal for '+person+'</strong><p>'+bits()[0]+'</p></div><form id="obform"><label>What did you see?<textarea maxlength="400" required placeholder="Describe the action and any help." id="observ"></textarea></label><p class="subtle">This is an adult report. It stays separate from measured results. Only you see this preview. Use fictional information.</p><button type="submit" class="primary">Review observation</button></form>');
 Q('#observ').value=draft;Q('#obform').onsubmit=e=>{e.preventDefault();draft=Q('#observ').value.trim();if(!draft)return Q('#observ').focus();ask('Review observation','<p>'+adult+' · '+bits()[0]+'</p><blockquote>'+esc(draft)+'</blockquote><p>This draft is visible only in your preview. Nobody receives it.</p><div class="row">'+act('observe','Edit')+act('save-note','Keep in preview','','primary')+'</div>')}
}
function report(root){
 const spanish=reportLang==='es',a=person==='Alex',label=reportType?'Progress report':'Weekly digest',d=evidence()[0];
 const rows=d.pairs.map((p,k)=>'<tr><th scope="row">'+(spanish?(a?['Idea principal','Decimales']:['Sonidos de vocales','Gráficas'])[k]:d.sk[k])+'</th>'+p.map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('');
 const content='<div class="paper sheet" lang="'+reportLang+'" dir="ltr"><div class="eyebrow">Aivo Learning · '+person+'</div><h2>'+ (spanish?(reportType?'Informe de progreso':'Resumen semanal'):label)+'</h2><p>'+ (spanish?'7 a 13 de diciembre de 2026':'December 7 – 13, 2026')+'</p><p>'+(spanish?(a?'Alex identificó la idea principal de un informe y comparó números decimales.':'Jordan leyó palabras con el mismo sonido y marcó puntos en una gráfica.'):d.summary)+'</p><table class="dataTable"><caption>'+(spanish?'Acciones observadas por tipo de apoyo':'Recorded learning actions by support used')+'</caption><thead><tr>'+(spanish?['Habilidad','Sin ayuda','Con una pista','Con ejemplo']:['Skill','Alone','Prompted','Shown how']).map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table>'+(reportType?'<h3 class="grouph">'+(spanish?'Seguimiento':'Later checks')+'</h3><p>'+(spanish?(a?'Alex volvió a comparar números decimales tres días después. Aún no se ha vuelto a evaluar la lectura.':'Jordan volvió a leer cuatro días después. Aún no se han vuelto a evaluar las matemáticas.'):evidence()[1].summary)+'</p><p>'+(spanish?(a?'Después del descanso, Alex reconoció la idea principal con un ejemplo.':'Después del descanso, Jordan volvió a trabajar con gráficas con un ejemplo.'):evidence()[2].summary)+'</p>':'')+'<h3 class="grouph">'+(spanish?'Informe de un adulto':'Adult report')+'</h3><p>'+(a&&!family?(spanish?'Sam Rivera observó que Alex usó el título para explicar el tema del informe.':'Sam Rivera saw Alex use the heading to explain the topic of the report.'):(spanish?'Todavía no hay observaciones.':'No observations yet.'))+'</p><p class="subtle">'+(spanish?'Los comentarios de los adultos se muestran por separado.':'An adult’s observation is separate from measured actions.')+'</p></div>';
 root.innerHTML='<div class="report-head"><div class="row"><div class="switches">'+['Weekly digest','Progress report'].map((t,k)=>'<button data-do="report'+k+'" aria-pressed="'+(reportType===k)+'">'+t+'</button>').join('')+'</div><label>Report language <select id="langPick"><option value="en">English</option><option value="es">Español</option></select></label></div></div>'+content+'<div class="reportActions">'+act('print','Print or save PDF','printer')+(parentView&&!family?act('share','Review sharing','share-2'):'')+'</div>';
 Q('#langPick').value=reportLang;Q('#langPick').onchange=e=>{reportLang=e.target.value;report(root);Q('#langPick').focus()}
}
function exportDialog(sharing){
 reportShare=sharing;ask(sharing?'Review who can see this':'Review your export','<div class="noteBox"><strong>'+person+' · '+(reportType?'Progress report':'Weekly digest')+'</strong><p>December 7 – 13 · '+(reportLang==='es'?'Español':'English')+'</p></div><p>This copy includes the two skills, support used and any adult report shown. Check the contents before continuing.</p><p>'+(sharing?'Recipient in this example is Sam Rivera, the assigned teacher. Only the selected report would be shared. This preview does not send it.':'This opens the print dialog. A saved copy stays on your device, even if access changes.')+'</p><div class="row">'+act('close','Cancel')+act('export-confirm',sharing?'Confirm preview':'Continue to print','','primary')+'</div>')
}
function account(){ask('Your account','<div class="inline"><span class="avatar">'+initials+'</span><div><strong>'+adult+'</strong><p>'+title+'</p></div></div><p>'+({parent:'You manage family settings. Every decision needs the right permission.',teacher:'Access covers your current class and ends with the assignment.',therapist:'Access is limited to assigned goals and communication supports.',caregiver:'Your invitation covers today’s activities, session help and the Talk board.'})[role]+'</p><p class="hint">This is a design example. Use the role selector above the preview to compare access.</p>'+act('close','Close'))}
let family=false,db={},ctx,cleanup,epoch=0,isolated=false;
const labels=FAMILY_LOOKUP;
const sections={
 home:['home','calendar','together','decision'],
 learning:['learning','levels','sessions','assignments','gradebook','observations'],
 supports:['supports','focus','iep','profile','plan','transition'],
 team:['team','invitations','district','messages','alerts','corrections','help'],
 reports:['reports'],
 account:['account','privacy','resources','start']
};
const short={home:'This week',calendar:'Calendar',together:'Learn together',decision:'Proposals',learning:'Skills',levels:'Levels and goals',sessions:'Sessions and work',assignments:'Assignments',gradebook:'Gradebook',observations:'Observations',supports:'Learning supports',focus:'Screen time',iep:'Existing plan',profile:'Profile',plan:'Education plan',transition:'Transition',team:'People',invitations:'Family invitations',district:'District invitations',messages:'Messages',alerts:'Alerts',corrections:'Corrections',help:'Get support',reports:'Reports',account:'Account',privacy:'Privacy',resources:'Resources',start:'Add a learner'};
const group=()=>Object.keys(sections).find(k=>sections[k].includes(screen))||'';
const data=()=>db[(family?'home':'school')+person]??={};
function notify(){if(parent!==window)parent.postMessage({kind:'family-nav',page:screen,who:person,family,status:state},location.origin)}
function isolate(flag){
 isolated=!!flag;
 for(const el of [h,Q('#smallprint'),Q('.familyTop'),Q('.familyTabs'),Q('.familyNotice'),Q('.skip'),Q('.reviewOnly')])if(el)el.hidden=isolated;
 c.classList.toggle('isolated',isolated);document.title=isolated?'Aivo Learning':'Aivo Family';
 if(parent!==window)parent.postMessage({kind:'family-isolation',isolated},location.origin)
}
function makeCtx(){
 const at=epoch;
 return {person,screen,familyOnly:family,state:data(),exitLabel:'Back to team',exit:()=>{if(at===epoch){isolate(false);navigate('team')}},go:key=>{if(at===epoch)navigate(key)},pick:(name,key)=>{if(at===epoch)pick(name,key)},isolate:flag=>{if(at===epoch)isolate(flag)},refreshAlerts(){if(at===epoch&&!isolated)familyHeader()},changeFamily(flag){
 if(at!==epoch||family===!!flag)return;
 const prev=this.state;family=!!flag;this.familyOnly=family;const other=data();
 if(prev.start?.setup){(other.start??={}).setup=prev.start.setup;delete prev.start.setup}
 this.state=other;notes=other.notes??={};filter=0;draft='';
 const tag=Q('.relTag');if(tag)tag.innerHTML=i(family?'house':'school',17)+(family?'Family only':'School linked');
 notify()
 }}
}
function pick(name,key='home'){if(!['Alex','Jordan'].includes(name))return;person=name;filter=0;draft='';navigate(key)}
function navigate(key){
 if(modal.open)close();
 const alias={work:'sessions',proposal:'decision',billing:'account',notifications:'alerts',digest:'reports',progress:'learning',reconnect:'home'};
 if(key==='work')data().openReplay=true;
 screen=Object.hasOwn(labels,alias[key]||key)?alias[key]||key:'home';
 if(screen==='j1')person='Alex';
 state='normal';render()
}
window.navigateAdult=navigate;
function familyHeader(){
 header();
 const current=h.querySelector('.dest [data-do="'+group()+'"]');
 if(current)current.setAttribute('aria-current','page');
 h.querySelectorAll('button[aria-current]').forEach(el=>{if(el!==current&&current)el.removeAttribute('aria-current')});
 const notifications=h.querySelector('[data-do="alerts"]');
 if(window.helpSummary?.(ctx)?.open){notifications.innerHTML=i('bell-ring',23)+'<span class="openRequest">1</span>';notifications.setAttribute('aria-label','One open help request')}
}
const subNav=()=>{
 const s=sections[group()];if(!s||s.length<2)return '';
 return '<nav class="familyTabs" aria-label="In this section">'+s.map(k=>'<button data-do="'+k+'" '+(k===screen?'aria-current="page"':'')+'>'+short[k]+'</button>').join('')+'</nav>'
};
function render(){
 epoch++;if(typeof cleanup==='function')cleanup();cleanup=null;
 if(modal.open)modal.close();if(isolated)isolate(false);
 ctx=makeCtx();notes=ctx.state.notes??={};familyHeader();
 const blocked=Object.hasOwn(stateInfo,state);
 const special=['j1','j2','j4','start'].includes(screen);
 const name=screen==='home'?person+'’s week':labels[screen].title;
 let titleHTML=blocked?'My workspace':special?name:'<button class="as-title" data-do="person" title="Choose learner">'+name+(screen==='home'?'':' · '+person)+i('chevron-down',22)+'</button>';
 c.innerHTML='<div class="familyTop topline row"><h1>'+titleHTML+'</h1>'+(blocked?'':'<div class="familyMeta">'+(screen==='home'?'<button class="quiet dateButton" data-do="calendar">'+i('calendar-days',18)+'Dec 7 – 13, 2026</button>':'')+'<span class="relTag">'+i(family?'house':'school',17)+(family?'Family only':'School linked')+'</span></div>')+'</div>'+(blocked||special?'':subNav())+'<div id="stage"></div>';
 const root=Q('#stage');if(blocked){
 h.querySelector('.dest')?.remove();h.querySelectorAll('[data-do=messages],[data-do=alerts]').forEach(e=>e.remove());
 root.innerHTML=stateCard(state);if(state==='denied'||state==='offline')h.querySelector('[data-do=account]').dataset.do='signed';
 }else{
 if(screen==='start'){h.querySelector('.dest')?.remove();h.querySelector('.utilities').innerHTML=act('home','Back to Home','house')}
 const handlers={invitations:'invitationMount',district:'districtMount',start:'startMount',iep:'startMount',profile:'startMount',j1:'startMount',plan:'planMount',transition:'planMount',decision:'decisionMount',j2:'decisionMount',focus:'routineMount',together:'routineMount',calendar:'routineMount',help:'helpMount',corrections:'helpMount',j4:'helpMount',alerts:'helpMount',account:'accountMount',privacy:'accountMount',resources:'accountMount'};
 const addBanner=t=>{if(!t)return;root.insertAdjacentHTML('beforebegin','<div class="familyNotice">'+i('info',18)+'<span>'+esc(t)+'</span>'+act('decision','See proposals','','linklike')+'</div>')};
 const decision=window.decisionSummary?.(ctx.state,person);
 if(screen==='calendar'&&decision?.plan)addBanner('Home review added for '+decision.plan+'. This is an optional family activity.');
 if(ctx.state.aiConsent===false&&['decision','j2'].includes(screen))root.innerHTML='<section class="sheet block">'+feature('AI services are off','shield-check')+'<p>No new AI proposal can be applied for '+person+' in this example. Your existing records are still available.</p><div class="row">'+act('privacy','Review consent','','primary')+act('home','Home')+'</div></section>';
 else if(handlers[screen]){const fn=window[handlers[screen]];if(fn){const setup=ctx.state.start?.[ctx.state.latestDiscovery||'setup'];const stop=fn(root,screen==='invitations'&&setup?.pinSet?{...ctx,state:setup,person:setup.name,plan:setup.plan,familyOnly:setup.familyOnly}:ctx);if(typeof stop==='function')cleanup=stop}else root.innerHTML=stateCard('error')}
 else if(screen==='home')overview(root,decision);
 else if(screen==='learning')root.innerHTML='<div class="dash"><div class="stack">'+chart()+'</div><div class="stack">'+recordSummary()+reportNote()+'</div></div>';
 else if(screen==='levels')root.innerHTML=levels();
 else if(screen==='sessions')sessions(root);
 else if(['assignments','gradebook'].includes(screen))assignmentView(root,screen==='gradebook');
 else if(screen==='observations')root.innerHTML='<div class="dash">'+reportNote()+'<aside class="sheet block">'+feature('About adult reports','info')+'<p>Record what you saw and the goal it relates to. A report does not change a measured result.</p>'+act('learning','View recorded skills')+'</aside></div>';
 else if(screen==='supports'){if(decision?.trial)addBanner(decision.note+' Your usual preferences are shown below.');const first=epoch;window.supportMount(root,'parent',person,ctx.state).then(stop=>{if(first!==epoch)stop?.();else cleanup=stop})}
 else if(['team','messages'].includes(screen)){window.teamMount(root,'parent',person,screen,ctx)}
 else if(screen==='reports'){report(root);if(family){const share=root.querySelector('[data-do="share"]');if(share)share.remove();root.insertAdjacentHTML('beforeend','<p class="subtle minor">No report recipient is linked in this example. You can save a copy for your own records.</p>')}}
 }
 notify();c.focus({preventScroll:true});window.scrollTo(0,0)
}
function recordSummary(){
 return '<section class="sheet block">'+feature('Current work','folder-open')+'<p>'+person+' is working on '+(person==='Alex'?'finding the main idea and comparing decimals.':'recognizing vowel patterns and graphing equations.')+'</p><div class="morelist">'+act('sessions','Review the latest sessions','history')+act('levels','Compare working levels and goals','target')+act('reports','Open weekly digest','file-text')+'</div></section>'
}
function attention(){
 let d=window.decisionSummary?.(ctx.state,person),a=window.helpSummary?.(ctx),s=window.startSummary?.(ctx);
 if(a?.open)return '<section class="sheet attention">'+feature('What needs your attention','bell-ring')+'<span class="pale">Open request</span><h3>'+esc(a.title)+'</h3><p>'+esc(a.note)+'</p>'+act('j4','Open request','','primary')+'</section>';
 if(s?.pending)return '<section class="sheet attention">'+feature('What needs your attention','clipboard-check')+'<span class="pale">Profile review</span><h3>'+esc(s.title)+'</h3><p>'+esc(s.note)+'</p>'+act(s.route||'start',s.route==='profile'?'Open learning profile':'Continue setup','','primary')+'</section>';
 if(ctx.state.aiConsent===false)return '<section class="sheet attention">'+feature('What needs your attention','shield-check')+'<h3>Check your consent choices</h3><p>AI services are off for this example. Earlier records remain separate.</p>'+act('privacy','Review consent','','primary')+'</section>';
 const pending=d?.pending??2, support=['proposed','edited'].includes(d?.status);
 return '<section class="sheet attention">'+feature('What needs your attention','clipboard-check')+'<span class="pale">'+i(pending?'sparkles':'check',16)+(pending?pending+' AI proposal'+(pending===1?'':'s'):'Decisions reviewed')+'</span><h3>'+esc(pending&&!support?'Add a home review':d?.title||proposed())+'</h3><p>'+esc(support?(person==='Alex'?'Alex used two prompts and one example in reading. Review a slower voice for the next lesson.':'Jordan used two prompts in math. Review showing fewer pieces at once.'):pending?'Consider a short practice on a day that works for your family.':d?.note||'No other decisions are waiting.')+'</p><div class="reviewer"><span class="avatar">MC</span><div><strong>Maya Chen</strong><p>Parent · '+(pending?'Decision needed':'Reviewed')+'</p></div></div>'+act('decision',pending?'Review proposal'+(pending===1?'':'s'):'See decisions','','primary')+'</section>'
}
function overview(root,d){
 home(root);const a=window.helpSummary?.(ctx);
 if(a?.open||a?.closed){let box=root.querySelector('.snapshot');box.classList.toggle('needsCare',!!a.open);box.innerHTML='<div class="snapicon">'+i(a.open?'bell-ring':'circle-check',26)+'</div><div><h2>'+esc(a.title)+'</h2><p>'+esc(a.note)+'</p></div>'+act('j4','View request','bell')}
 if(person==='Jordan')root.querySelector('.homegrid').insertAdjacentHTML('beforeend','<section class="sheet artifact"><div class="row">'+feature('Recent work','folder-open')+act('sessions','View work','eye','linklike')+'</div><div class="artrow"><div class="sampleBlock">'+i('audio-lines',35)+'</div><div><span class="tutor">Sage · Reading</span><h3>On the way to a show</h3><p class="subtle">Jordan’s word groups · Dec 9</p></div></div></section>');
 if(d?.plan)root.insertAdjacentHTML('beforeend','<div class="familyNotice">'+i('calendar-days')+'Optional review · '+esc(d.plan)+act('calendar','Open calendar','','linklike')+'</div>');
 root.insertAdjacentHTML('beforeend','<section class="sheet jumpCard">'+feature('Family shortcuts','bookmark')+'<div class="familyLinks">'+['profile','plan','assignments','reports','together','corrections','invitations','district'].map(k=>act(k,labels[k].title,labels[k].icon)).join('')+'</div></section>')
}
function learningRecords(){
 const alex=person==='Alex';
 return [
 {id:'reading',date:'Dec 9',tutor:'Sage',subject:'Reading',title:alex?'Our robot at the school fair':'On the way to a show',skill:bits()[0],artifact:alex?'My robot team report':'My word groups',support:alex?[3,2,1]:[4,1,1],example:alex?'The robot drove in a straight line.':'train · rain · wait    /    play · day · stay',description:alex?'Alex marked the result of a repair and grouped details under the main idea.':'Jordan read a concert notice, grouped words with ai and ay, and used the word parts to read a travel update.',follow:alex?'Look for another detail that supports the same idea.':'Look for another word with the sound in “train.”'},
 {id:'math',date:'Dec 8',tutor:'Nova',subject:'Math',title:alex?'Compare decimals':'Zeros of a quadratic',skill:bits()[1],artifact:alex?'My number line':'My coordinate graph',support:alex?[4,1,1]:[3,2,1],example:alex?'0.4 < 0.46 < 0.5':'(x − 2)(x + 3) = 0',description:alex?'Alex placed 0.46 between 0.4 and 0.5 on a number line.':'Jordan factored a quadratic and marked its zeros on a graph.',follow:alex?'Use the same number line to compare two prices.':'Explain how the factors locate each zero.'}
 ]
}
function sessions(root){
 const records=learningRecords(),state=ctx.state;
 if(state.openReplay&&person==='Alex'){
 root.innerHTML='<div class="sessionBack">'+act('all-sessions','All sessions','history')+'</div><div id="replay"></div>';window.workMount(Q('#replay'),'parent');return
 }
 const sel=state.sessionIndex||0,v=records[sel];
 const art=v.id==='math'&&person==='Alex'?'<div class="ruler" role="img" aria-label="Number line, from 0.4 to 0.5 with 0.46 marked at six tenths of the interval."><b>0.4</b><i></i><b>0.5</b></div>':'';
 root.innerHTML='<div class="records"><section class="sheet"><h2>Saved sessions</h2><p class="subtle minor">Choose a lesson to see the work.</p><div class="sessionList">'+records.map((x,j)=>'<button data-do="session-'+j+'" aria-pressed="'+(sel===j)+'"><span class="subjectIcon '+x.id+'">'+i(j?'chart-column':'book-open',24)+'</span><span><b>'+x.title+'</b><small>'+x.tutor+' · '+x.subject+' · '+x.date+'</small></span></button>').join('')+'</div></section><article class="sheet block"><div class="row"><div><div class="eyebrow">'+v.subject+' · '+v.date+'</div><h2>'+v.artifact+'</h2></div>'+i('folder-open',28)+'</div><p>'+v.description+'</p><div class="workSample"><span>From '+person+'’s work</span><strong>'+v.example+'</strong>'+art+'</div><section><h3>Support used</h3><p class="minor">'+person+' did '+v.support[0]+' actions alone, used a prompt for '+v.support[1]+' and saw a model for '+v.support[2]+'.</p><p class="subtle minor">Support describes the help used. It is separate from a grade.</p></section><div class="noteBox"><b>Try this together</b><p>'+v.follow+'</p></div><div class="row">'+(person==='Alex'&&!sel?act('replay','View all eight steps','eye','primary'):act('together','Learn together','book-open','primary'))+act('observations','Add an observation','notebook-pen')+'</div></article></div>'
}
function assignmentView(root,gradebook){
 const alex=person==='Alex',state=ctx.state;
 const list=[
 {id:'hw',type:'Homework',date:'Dec 8',title:alex?'Compare two prices':'Match a graph to its factors',skill:bits()[1],subject:'Math',result:family?'Finished at home':'Reviewed',grade:family?'No teacher mark':'4 out of 5',author:family?'Maya Chen':'Sam Rivera',feedback:alex?'The two prices are in order. Show how you checked the hundredths.':'You found both intercepts. Show how each factor led to the graph.',work:alex?'$2.40 < $2.46':'(x + 1)(x − 4) · Zeros at −1 and 4',support:'One prompt. Nova demonstrated a different example.'},
 {id:'class',type:family?'Home practice':'Classwork',date:'Dec 9',title:alex?'Describe the robot repair':'Write a concert update',skill:bits()[0],subject:'Reading',result:family?'Practice saved':'Waiting for a teacher',grade:family?'Practice only':'Not graded yet',author:family?'Maya Chen':'Sam Rivera',feedback:family?'Use the support record to plan the next practice.':'Sam Rivera has not returned a mark or comment yet.',work:alex?'Jo fixed a wheel. The robot went straight.':'The train was late. The band could still play.',support:'A visual cue helped with the first sentence.'}
 ];
 const index=state.assignIndex||0,item=list[index];
 root.innerHTML='<div class="block">'+(family?'<div class="familyNotice">'+i('house')+'<p>There is no school connection. Home practice stays separate from teacher marks.</p></div>':'')+'<section class="sheet block">'+feature(gradebook?'Grades and feedback':'Assignments this week',gradebook?'book-open-check':'notebook-text')+'<p class="subtle">'+(gradebook?(family?'There are no school marks here. You can still review home work.':'Only returned teacher marks are shown. Pending work has no grade.'):'Open a piece of work to see the response, the help used and any comment.')+'</p><div class="fAssignments">'+list.map((a,j)=>'<button data-do="assignment-'+j+'" aria-pressed="'+(j===index)+'"><span class="subjectIcon '+(j?'reading':'math')+'">'+i(j?'book-open':'chart-column',22)+'</span><span><b>'+a.title+'</b><small>'+a.type+' · '+a.subject+' · '+a.date+'</small></span><span class="resultLabel">'+(gradebook?a.grade:a.result)+'</span></button>').join('')+'</div></section><article class="sheet block" aria-live="polite"><div class="row"><h2>'+item.title+'</h2><span class="pale">'+(gradebook?item.result:item.grade)+'</span></div><p><b>'+item.skill+'</b> · '+item.type+' from '+item.author+'</p><div class="workSample"><span>'+person+'’s response</span><strong>'+item.work+'</strong><p>'+item.support+'</p></div><div><h3>'+(family?'Family note':'Teacher feedback')+'</h3><p class="minor">'+item.feedback+'</p></div><div class="row">'+act(gradebook?'assignments':'gradebook',gradebook?'View assignments':'Open gradebook','library-big')+act(family?'observe':'messages',family?'Add observation':'Open messages',family?'notebook-pen':'mail')+'</div></article></div>'
}
function doAction(key){
 if(key==='close')return close();
 if(key==='signed'||state==='denied'&&key==='account')return account();
 if(key==='reconnect'&&!navigator.onLine)return status('You are still offline.');
 if(key==='person')return ask('Choose a learner','<div class="morelist">'+['Alex','Jordan'].map(t=>act('pick-'+t,t+' Chen',t===person?'check':'user-round')).join('')+'</div><p class="subtle">Showing '+(family?'your family-only':'your school-linked')+' example. Each learner has separate records.</p>'+act('start','Add a learner','plus'));
 if(key.startsWith('pick-'))return pick(key.slice(5));
 if(key==='observe')return observe();
 if(key==='save-note'){notes[person]=draft;draft='';close();render();Q('[data-do=observe]')?.focus();status('Observation saved only in this preview.');return}
 if(key.startsWith('metric')){filter=+key.slice(-1);Q('.metric').outerHTML=chart();Q('[data-do="'+key+'"]').focus({preventScroll:true});return}
 if(key==='report0'||key==='report1'){reportType=+key.slice(-1);report(Q('#stage'));Q('[data-do="'+key+'"]').focus();return}
 if(key==='print'||key==='share'&&!family)return exportDialog(key==='share');
 if(key==='export-confirm'){close();if(reportShare)ask('Sharing preview','<p>The named recipient would receive only the reviewed report. No message or file was sent.</p>'+act('close','Done'));else window.print();return}
 if(key==='all-sessions'||key==='replay'){data().openReplay=key==='replay';navigate('sessions');return}
 if(key.startsWith('session-')||key.startsWith('assignment-')){let isSession=key.startsWith('session-');data()[isSession?'sessionIndex':'assignIndex']=+key.split('-')[1];if(isSession)sessions(Q('#stage'));else assignmentView(Q('#stage'),screen==='gradebook');Q('[data-do="'+key+'"]').focus({preventScroll:true});return}
 if(key==='sessions')data().openReplay=false;
 if(Object.hasOwn(labels,key)||['proposal','work','reconnect'].includes(key))navigate(key);
}
document.addEventListener('click',ev=>{const el=ev.target.closest('[data-do]');if(el)doAction(el.dataset.do)});
window.addEventListener('message',ev=>{
 if(ev.source!==parent||ev.origin!==location.origin||ev.data?.kind!=='family-config'||isolated)return;
 const m=ev.data;
 const refresh=!!m.staff||m.page!==screen||m.who!==person||m.family!==family||state!==m.status;
 if(person!==m.who||family!==m.family){filter=0;draft=''}
 screen=Object.hasOwn(labels,m.page)?m.page:'home';person=m.who==='Jordan'?'Jordan':'Alex';family=!!m.family;state=Object.hasOwn(stateInfo,m.status)?m.status:'normal';
 if(m.staff&&screen==='iep'&&!family&&state==='normal')data().openStaffRecord=true;document.documentElement.dir=m.dir==='rtl'?'rtl':'ltr';if(refresh||!ctx)render()
});
if(parent!==window)parent.postMessage({kind:'family-ready'},location.origin);else render()
})();
