(()=>{
'use strict'
const $=s=>document.querySelector(s),dialog=$('#shellModal'),banner=$('#banner'),main=$('#content'),C=window.Catalog,M=window.CircleModules,i=window.ico
const send=m=>{if(parent!==window)parent.postMessage(m,location.origin)}
const names=['Alex','Jordan'],all={},shared={},expired={},settings={}
let role='teacher',page='home',person='Alex',status='normal',actor='',pro=false,cleanup,epoch=0,isolated=false,dispose
const states={
 first:['Welcome to Aivo','Your workspace is ready to explore. Start by checking your access.','Review access','user-round-check'],
 empty:['Nothing here yet','There is no shared work to show. You can return to your overview.','Open overview','folder-open'],
 unmeasured:['Not measured yet','A direct observation is still needed. A shared note stays separate from measured work.','Open overview','target'],
 denied:['You do not have access to this','Check your account or ask the person who invited you to review your access.','Check account','shield-check'],
 loading:['Opening your view','You can return to your overview while this view loads.','Go back','loader-circle'],
 error:['This view did not open','Your saved work has not changed. Open this view again.','Try again','refresh-cw'],
 offline:['You are offline','A connection is needed to check access. No changes were sent.','Check connection','cloud-off'],
 waiting:['Waiting for a response','The person reviewing this request has not replied. The current settings stay in place.','Open overview','clock-3'],
 expired:['Access has ended','This account no longer has access. Previous links and saved previews are unavailable.','Check account','shield-check']
}
const isJourney=()=>role==='journeys'
const push=()=>send({kind:'circle-nav',page,role,actor,person,status:status==='expired'?'denied':status,pro})
function hide(v){isolated=!!v;for(let el of [banner,$('#bypass'),$('#smallprint'),$('#ccTop')])if(el)el.hidden=isolated||isJourney()&&el!==$('#bypass');main.classList.toggle('ccIsolated',isolated);document.title=isolated?'Aivo Learning':(C.roles[role]?.[0]||'Journey')+' · Aivo';send({kind:'circle-isolation',isolated})}
const action=(key,text,icon='',cls='')=>'<button type="button" data-cc="'+key+'" class="'+cls+'">'+(icon?i(icon,19):'')+text+'</button>'
function pop(title,body,wide=false){
 dialog.className=wide?'ccPreview':''
 dialog.innerHTML='<div class="titleline"><h2 id="modalTitle" tabindex="-1">'+title+'</h2>'+action('dismiss','<span class="sr">Close</span>','x','square quiet')+'</div>'+body
 if(!dialog.open)dialog.showModal()
 $('#modalTitle').focus();dialog.scrollTop=0
}
function dismiss(){dispose?.();dispose=null;if(dialog.open)dialog.close();dialog.replaceChildren()}
dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
function preview(subject){
 pop('Learner screen · Read only','<div class="ccViewport" tabindex="0" aria-label="Read-only lesson preview"></div>',true)
 dispose=window.mountStudio(dialog.querySelector('.ccViewport'),{person,subject})
}
function exitTo(r,p='home',a=''){
 if(isolated)hide(false)
 if(r==='parent'){send({kind:'circle-open',role:r,page:p,actor:a});return}
 if(r==='review'){send({kind:'circle-open',role:'review'});return}
 role=r;page=p;actor=a;status='normal';render()
}
function go(id){page=id;status='normal';render()}
function header(mod){
 if(isJourney()){banner.replaceChildren();return}
 const [title,adult,initials]=C.roles[role],blocked=status!=='normal'
 const active=({setup:'home',supports:'student',input:role==='teacher'?'student':'notes',reports:role==='teacher'?'assign':'notes',goals:'client',proposals:'client',access:role==='caregiver'?'access':'home',invite:'access',session:role==='caregiver'?'home':'session'})[page]||page
 banner.innerHTML='<div class="across"><div class="brandbox"><img class="logo" src="../aivo.png" alt="Aivo Learning"><span class="role">'+title+'</span></div>'+
 (blocked?'':'<nav class="dest" id="ccNav" aria-label="Main">'+mod.nav.map(([k,t,icon])=>'<button data-cc="go:'+k+'" '+(active===k?'aria-current="page"':'')+'>'+i(icon,20)+'<span>'+t+'</span></button>').join('')+'</nav>')+
 '<div class="utilities">'+(blocked?'':['alerts','messages','help'].map(key=>'<button type="button" aria-label="'+C.common[key][0]+'" title="'+C.common[key][0]+'" data-cc="go:'+key+'">'+i(C.common[key][1],20)+'</button>').join(''))+'<button type="button" class="account" aria-label="Account for '+adult+', '+title+'" data-cc="account"><span class="avatar">'+initials+'</span></button></div></div>'
}
function render(){
 epoch++;const at=epoch
 if(typeof cleanup==='function')cleanup();cleanup=null;dismiss()
 if(isolated)hide(false)
 const mod=M[role]
 if(!mod){main.innerHTML='<p role="alert">This view could not open.</p>';return}
 if(!Object.hasOwn(mod.pages,page)&&!Object.hasOwn(C.common,page))page=isJourney()?'j1':'home'
 if(expired[role])status='expired'
 const blocked=!!states[status]
 const showPerson=role!=='caregiver'&&!['setup','access','home','invite','settings','help','resources'].includes(page)
 header(mod)
 main.innerHTML=(isJourney()?'':'<div id="ccTop" class="ccHeading"><h1>'+(blocked?'My workspace':(mod.pages[page]||C.common[page])[0])+'</h1>'+(blocked?'':'<div>'+(showPerson?action('people',person+i('chevron-down',16),'user-round'):page==='home'?'<span class="ccWhen">'+i('calendar-days',18)+'Wednesday, Dec 9</span>':'')+action('menu','<span>More</span>','layout-grid','ccRouteMap')+'</div>')+'</div>')+'<div id="place"></div>'
 hide(false);const root=$('#place');let state=all[role]??={}
 const guard=f=>(...args)=>{if(at===epoch)return f(...args)}
 const ctx={role,page,actor,person,state,shared,professional:pro,prefs:settings[role]??={},go:guard(go),pick:guard((n,p='home')=>{if(names.includes(n))person=n;go(p)}),isolate:guard(hide),journey:guard((id,a='')=>exitTo('journeys',id,a)),workspace:guard(exitTo),family:guard(id=>exitTo('parent',id)),preview:guard(preview),viewAs:guard(a=>{actor=a;render()}),exit:guard(()=>{if(isJourney()){if(isolated)hide(false);exitTo('review')}else go('home')}),endAccess:guard(()=>{expired[role]=true;delete all[role];status='expired';render()}),setPro:guard(v=>{pro=v;render()})}
 if(blocked){
  let [t,body,label,icon]=states[status]
  if(isJourney()&&status==='first'){label='Open example';body='Review this event from each role.'}
  root.innerHTML='<section class="sheet ccState" role="status">'+i(icon,42)+'<h2>'+t+'</h2><p>'+body+'</p>'+action('resolve',label,'','primary')+'</section>'
 }else{
  cleanup=(Object.hasOwn(C.common,page)?window.circleUtility:mod.mount)(root,ctx)
 }
 push();window.scrollTo(0,0)
 if(!isolated)main.focus({preventScroll:true})
}
function menu(){
 const m=M[role]
 pop('More in '+C.roles[role][0].toLowerCase()+' view','<div class="ccMenu">'+Object.entries({...m.pages,...C.common}).filter(([k])=>!m.nav.some(([x])=>x===k)).map(([k,[t,ic]])=>action('go:'+k,t,ic)).join('')+'</div>')
}
function account(){
 if(status!=='normal'){
  pop('My account','<div class="ccMenu"><p>'+((C.roles[role]||['Review','Example account'])[1])+'</p><p>This example has no permission to open the requested information.</p>'+action('reset','Return to a fresh example','rotate-ccw')+'</div>');return
 }
 const [r,adult]=C.roles[role]
 pop('My account','<div class="ccMenu"><h3>'+adult+'</h3><p>'+r+' · Example account</p>'+action('go:settings','My settings','settings')+action('go:calendar','Calendar','calendar-days')+action('go:resources','Resources','library-big')+(role!=='caregiver'?action('people','Choose a learner','users')+action('density',pro?'Use plain language':'Use professional detail','panel-top'):'')+action('leave','Leave this example','log-out')+'</div>')
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-cc]');if(!b)return
 const [cmd,k]=b.dataset.cc.split(':')
 if(cmd==='dismiss')return dismiss()
 if(cmd==='resolve'){
  if(['denied','expired'].includes(status))return account()
  if(status==='first'&&!isJourney())return go(({teacher:'setup',caregiver:'invite',therapist:'access'})[role])
  return go(['offline','error'].includes(status)||isJourney()?page:'home')
 }
 if(cmd==='account')return account()
 if(cmd==='leave'){delete all[role];status='denied';return render()}
 if(cmd==='reset'){delete expired[role];delete all[role];return go(isJourney()?page:'home')}
 if(cmd==='menu')return menu()
 if(cmd==='go')return go(k)
 if(cmd==='people')return pop('Choose a learner','<div class="ccMenu">'+names.map(n=>action('select:'+n,n+(n===person?'<span class="subtle">Current</span>':''),'user-round')).join('')+'</div>')
 if(cmd==='select'){person=k;return go(page==='home'?(role==='teacher'?'student':'client'):page)}
 if(cmd==='density'){pro=!pro;render()}
})
window.addEventListener('message',e=>{
 const d=e.data||{};if(e.origin!==location.origin||e.source!==parent||d.kind!=='circle-config'||isolated||!Object.hasOwn(M,d.role)||d.role==='iepcycle')return
 role=d.role;page=d.page;person=d.person==='Jordan'?'Jordan':'Alex';status=Object.hasOwn(C.states,d.status)?d.status:'normal'
 actor=d.actor||'';pro=!!d.pro;document.documentElement.dir=d.dir==='rtl'?'rtl':'ltr';render()
})
send({kind:'circle-ready',pages:Object.fromEntries(Object.entries(M).filter(([k])=>Object.hasOwn(C.roles,k)).map(([k,m])=>[k,m.pages]))})
})()
