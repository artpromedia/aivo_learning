(()=>{
const $=s=>document.querySelector(s),bar=$('#review'),app=$('#workspace'),family=$('#family'),docs=$('#docs'),dialog=$('#popup'),i=window.ico,C=window.Catalog
let awaitingPicker=false
let role='teacher',page='home',actor='',person='Alex',width='full',dir='ltr',status='normal',personal=false,ready=false,frReady=false,locked=false,active,staff=false,pro=false,pages={}
const clean=x=>String(x||'').replace(/[^a-z0-9-]/gi,'')
const size=()=>{document.documentElement.style.setProperty('--bar',bar.offsetHeight+'px');for(const e of [family,app])e.style.maxWidth=width==='full'?'100%':width+'px'}
function refresh(){
 size()
 if(locked)return
 const u=new URL(location.href);u.search=''
 for(const [k,v] of Object.entries({learner:person==='Jordan'?person:'',width:width==='full'?'':width,dir:dir==='rtl'?dir:'',state:status==='normal'?'':status,mode:personal?'family':'',density:pro?'professional':''}))if(v)u.searchParams.set(k,v)
 u.hash=role==='docs'?page:role==='journeys'?page:role+(page==='home'?'':'/'+page)
 history.replaceState(null,'',u)
 for(let b of document.querySelectorAll('[data-role],#events,#proof')){if((b.dataset.role|| (b.id==='events'?'journeys':'docs'))===role)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
 $('#device').classList.toggle('chosen',!!u.search)
 let label=role==='docs'?C.docs[page]?.[0]:role==='journeys'?C.journeys[+page.slice(1)-1]?.[0]:C.roles[role]?.[0]
 document.title=(label||'Adult review')+' · Aivo Learning'
}
function openFrame(){
 if(dialog.open)dialog.close()
 const next=role==='parent'?family:role==='docs'?docs:app
 active=next;for(const el of [app,family,docs]){el.hidden=el!==next;el.inert=el.hidden}
 if(next===docs){
  docs.src=({system:'../adult/#system',permissions:'../adult/#permissions',services:'services.html',pairs:'pairs.html',coverage:'coverage.html',redlines:'redlines.html',handoff:'handoff.html'})[page]
 }else if(next===family){
  if(!frReady){if(!family.getAttribute('src'))family.src='../family/preview.html'}
  else{family.contentWindow.postMessage({kind:'family-config',page,who:person,family:personal,dir,status,staff},location.origin);staff=false}
 }else if(ready)app.contentWindow.postMessage({kind:'circle-config',role,page,actor,person,dir,status,pro},location.origin)
 refresh()
}
function go(r,p='home',a=''){
 if(locked)return
 role=r;page=p;actor=a;status='normal'
 if(r==='parent'&&p==='transition')person='Jordan'
 if(r==='parent'&&p==='j1')person='Alex'
 if(r==='parent'&&p==='teacher-iep'){page='iep';staff=true;personal=false}
 openFrame()
}
function init(){
 if(locked)return
 const u=new URL(location.href),params=u.searchParams,[k,v]=u.hash.slice(1).split('/').map(clean)
 role=Object.hasOwn(C.docs,k)?'docs':/^j[1-8]$/.test(k)?'journeys':Object.hasOwn(C.roles,k)?k:'teacher'
 page=role==='docs'||role==='journeys'?k:role==='parent'&&!Object.hasOwn(FAMILY_LOOKUP,v)?'home':v||'home'
 actor='';person=params.get('learner')==='Jordan'||page==='transition'?'Jordan':'Alex'
 dir=params.get('dir')==='rtl'?'rtl':'ltr';personal=params.get('mode')==='family';pro=params.get('density')==='professional'
 width=['320','390','820','1024','1280'].includes(params.get('width'))?params.get('width'):'full';status=Object.hasOwn(C.states,params.get('state'))?params.get('state'):'normal'
 openFrame()
 awaitingPicker=k==='journeys'&&!ready
 if(k==='journeys'&&ready)showJourneys()
}
function pop(title,body,wide=true){
 dialog.className=wide?'wide':''
 dialog.innerHTML='<div class="titleline"><h2 id="heading">'+title+'</h2><button type="button" class="square quiet" aria-label="Close" data-close>'+i('x')+'</button></div>'+body
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0
}
const showJourneys=()=>pop('Cross-role journeys','<p class="subtle">Follow one example from each person’s point of view. Each journey keeps its own history in this tab.</p><div class="eventList">'+C.journeys.map(([name,desc],n)=>'<button data-route="journeys/j'+(n+1)+'"><b>J'+(n+1)+'</b><span>'+name+'<small>'+desc+'</small></span></button>').join('')+'</div>')
const links='<div class="rlinks"><a href="Aivo-adult-design.zip" download>Download handoff</a><a href="../family/assessment-review.html" target="_blank" rel="noopener">Assessment findings</a><a href="../gate3b/" target="_blank" rel="noopener">Learner Studio</a></div>'
const proof=()=>pop('Proof and handoff','<div class="assetList">'+Object.entries(C.docs).map(([key,[title,icon,desc]])=>'<button data-route="docs/'+key+'"><i>'+i(icon,22)+'</i><span>'+title+'<small>'+desc+'</small></span></button>').join('')+'</div>'+links)
function map(){
 const lists=role==='parent'?FAMILY_ROUTES.map(([g,...r])=>[g,r.map(([id,t,icon])=>[id,[t,icon]])]):Object.entries(pages).filter(([k])=>Object.hasOwn(C.roles,k)).map(([r,v])=>[C.roles[r][0],Object.entries({...v,...C.common}),r])
 pop('Screen map','<p class="subtle">Choose an example. Each workspace shows only its own information.</p><div class="navList">'+lists.map(([label,rows,r])=>'<section><h3>'+label+'</h3>'+rows.map(([key,[title,icon]])=>'<button data-route="'+(r||'parent')+'/'+key+'" '+(page===key&&role===(r||'parent')?'aria-current="page"':'')+'>'+i(icon||'circle',18)+title+'</button>').join('')+'</section>').join('')+'</div>'+links)
}
const select=(name,label,current,items)=>'<label>'+label+'<select name="'+name+'">'+Object.entries(items).map(([key,v])=>'<option value="'+key+'" '+(key===current?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
function preview(){
 if(role==='docs'){proof();return}
 pop('Preview settings','<form id="preferences"><div class="reviewSelect">'+select('width','Frame width',width,{full:'Full window',1280:'Desktop · 1280 px',1024:'Tablet · 1024 px',820:'Tablet · 820 px',390:'Phone · 390 px',320:'Narrow · 320 px'})+select('dir','Direction',dir,{ltr:'Left to right',rtl:'Right to left'})+select('status','Shared state',status,C.states)+(role==='parent'?select('mode','Connection',personal?'family':'school',{school:'School linked',family:'Family only'}):'')+(role!=='journeys'&&role!=='caregiver'&&page!=='j1'?select('person','Example learner',person,{Alex:'Alex',Jordan:'Jordan'}):'')+(['teacher','therapist'].includes(role)?select('pro','Detail',pro?'pro':'plain',{plain:'Plain language',pro:'Professional'}):'')+'</div><p class="fitnotice">The frame fits the available window. Direction changes layout. English remains the example language.</p><div class="row"><button type="button" id="defaults">Reset preview</button><button class="primary">Apply preview</button></div></form>',false)
 $('#defaults').onclick=()=>{width='full';dir='ltr';personal=pro=false;status='normal';person='Alex';openFrame()}
 $('#preferences').onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.target));width=d.width;dir=d.dir;status=d.status;person=d.person||person;if(d.mode)personal=d.mode==='family';if(d.pro)pro=d.pro==='pro';openFrame()}
}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin||![app.contentWindow,family.contentWindow,docs.contentWindow].includes(e.source))return
 const m=e.data||{}
 if(m.kind==='circle-ready'&&e.source===app.contentWindow){ready=true;pages=m.pages;if(active===app)openFrame();if(awaitingPicker){awaitingPicker=false;showJourneys()}return}
 if(m.kind==='family-ready'&&e.source===family.contentWindow){frReady=true;if(active===family)openFrame();return}
 if(e.source!==active?.contentWindow)return
 if(['circle-isolation','family-isolation'].includes(m.kind)){locked=!!m.isolated;bar.hidden=locked;$('#skip').hidden=locked;if(locked){document.title='Aivo Learning';dialog.close()}refresh();return}
 if(locked)return
 if(m.kind==='circle-nav'&&active===app){role=m.role;page=m.page;actor=m.actor||'';person=m.person;status=m.status;pro=!!m.pro;refresh()}
 if(m.kind==='family-nav'&&active===family){page=m.page;personal=m.family;person=m.who;status=m.status;refresh()}
 if(m.kind==='circle-open'){if(m.role==='review')return showJourneys();go(m.role,m.page,m.actor)}
})
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||locked)return
 if(b.hasAttribute('data-close'))return dialog.close()
 if(b.dataset.role)return go(b.dataset.role)
 if(b.dataset.route)return go(...b.dataset.route.split('/'))
})
for(const [k,n,fn] of [['map','layout-grid',map],['proof','folder-check',proof],['device','sliders-horizontal',preview]]){let b=$('#'+k);b.insertAdjacentHTML('afterbegin',i(n,18));b.onclick=fn}
$('#events').insertAdjacentHTML('beforeend',i('chevron-down',15));$('#events').onclick=showJourneys
$('#skip').onclick=e=>{e.preventDefault();active?.focus()}
window.addEventListener('hashchange',init);new ResizeObserver(size).observe(bar);app.src='app.html';init()
})()
