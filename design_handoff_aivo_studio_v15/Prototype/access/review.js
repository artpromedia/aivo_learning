(()=>{
const $=s=>document.querySelector(s),i=window.ico,A=$('#app'),D=$('#docs'),modal=$('#popup'),idx=window.AccessIndex
const pages={journeys:'Six journeys',compare:'Current and redesign',flow:'Flow map',coverage:'Coverage matrix',wording:'Account privacy wording',handoff:'Design handoff',notes:'Source audit'}
const f={web:'Web · email first',social:'Web · certified providers',native:'Native · device example',legacy:'Phone-enabled setup'}
const sizes={full:'Fit window',390:'Phone · 390 px',820:'Tablet portrait · 820 px',1024:'Tablet landscape · 1024 px',1280:'Desktop · 1280 px'}
const options={mode:f,width:sizes,lang:window.accessLanguages,age:{early:'Early · 5–7',middle:'Middle · 8–11',teen:'Teen · 12+'},domain:{family:'Standard email',school:'School organization'},result:{usual:'Normal response',wrong:'Wrong code or password',failed:'Channel unavailable',offline:'Offline',expired:'Expired code',factor:'Additional verification'},plan:{none:'No carried plan',free:'Aivo Free'}}
const defaults=Object.fromEntries(Object.entries(options).map(([k,v])=>[k,Object.keys(v)[0]]))
let ready=false,view='journeys',origin='email',screen='email',p={},fields=false
const docs=()=>Object.hasOwn(pages,view),send=m=>A.contentWindow.postMessage(m,location.origin)
for(let [id,k] of Object.entries({journeys:'route',map:'layout-grid',layout:'sliders-horizontal',compare:'columns-2',evidence:'notebook-text',sample:'wand-sparkles',reset:'rotate-ccw'}))$('#'+id).insertAdjacentHTML('afterbegin',i(k,17))
function refresh(){
 const u=new URL(location.href);u.search=''
 for(let [k,v] of Object.entries(p))if(v&&v!==defaults[k])u.searchParams.set(k,v)
 if(view==='compare')u.searchParams.set('screen',screen)
 u.hash=view;history.replaceState(null,'',u)
 document.title=(pages[view]||idx[view].title)+' · Aivo Learning'
 $('#journeys').setAttribute('aria-pressed',view==='journeys')
 $('#compare').setAttribute('aria-pressed',view==='compare')
 $('#evidence').setAttribute('aria-pressed',docs()&&!['journeys','compare'].includes(view))
 $('#testing').hidden=docs()
 $('#notice').innerHTML=i('info',16)+'<span>'+(view==='kid'?'Alex · 2468 &nbsp; Jordan · '+(p.mode==='legacy'?'6543':'654321'):window.accessCopy[p.lang].demo)+'</span>'
 $('#sample').hidden=!fields||view==='consent'||view==='invitesignin'
}
function show(id,clear=true){
 if(modal.open)modal.close()
 if(!docs())screen=view
 view=Object.hasOwn(idx,id)||Object.hasOwn(pages,id)?id:'journeys'
 if(clear&&!docs())origin=view
 if(['sms','phone'].includes(view))p.mode='legacy'
 if(clear&&idx[view]?.src.includes('apps/mobile'))p.mode='native'
 if(['hosted','passkey','inviteexpiredcode','inviteresent','invitemobile'].includes(view))p.mode='native'
 if(['provider','failed'].includes(view)&&p.mode==='web')p.mode='social'
 if(view==='register'&&p.mode==='native')p.mode='web'
 A.hidden=docs();D.hidden=!docs()
 A.style.maxWidth=p.width==='full'?'100%':p.width+'px'
 if(docs())D.src=(view==='notes'?'review-source':view)+'.html?'+new URLSearchParams({...p,screen})
 else if(ready)send({...p,kind:'access-config',view,clear})
 refresh()
}
function init(){
 const q=new URLSearchParams(location.search);p={...defaults}
 for(const k in options)if(Object.hasOwn(options[k],q.get(k)))p[k]=q.get(k)
 for(const k of ['calm','board','scan'])p[k]=q.get(k)==='true'
 if(Object.hasOwn(idx,q.get('screen')))screen=q.get('screen')
 show(location.hash.slice(1)||'journeys')
}
function pop(title,html){
 modal.innerHTML='<div class="titleline"><h2 id="popTitle">'+title+'</h2><button class="square quiet" aria-label="Close" id="close">'+i('x')+'</button></div>'+html
 $('#close').onclick=()=>modal.close();modal.showModal();modal.scrollTop=0
}
$('#journeys').onclick=()=>show('journeys')
$('#compare').onclick=()=>show('compare')
$('#evidence').onclick=()=>pop('Review the design','<div class="links">'+Object.entries(pages).slice(1).map(([id,label])=>'<button data-view="'+id+'">'+label+i('chevron-right')+'</button>').join('')+'<a class="asbtn primary" href="Aivo-account-access.zip" download>'+i('download')+' Download handoff</a></div>')
$('#map').onclick=()=>{
 pop('Screens and states','<p class="subtle">Choose an example. Device capabilities are simulated.</p><input id="find" type="search" aria-label="Search screens" placeholder="Search '+Object.keys(idx).length+' screens and states"><div class="stackset" id="list"></div>')
 const update=()=>{
 const entries=Object.entries(idx).filter(([id,m])=>(id+' '+m.group+' '+m.title+' '+m.sec).toLowerCase().includes($('#find').value.toLowerCase().trim()))
 $('#list').innerHTML=Array.from(new Set(entries.map(([,m])=>m.group))).map(g=>'<section><h3>'+g+'</h3>'+entries.filter(([,m])=>g===m.group).map(([key,m])=>'<button class="'+(view===key?'isHere':'')+'" data-view="'+key+'">'+m.title+'</button>').join('')+'</section>').join('')||'<p>No matching screens.</p>'
 };update();$('#find').oninput=update;$('#find').focus()
}
const select=(k,title)=>'<label>'+title+'<select name="'+k+'">'+Object.entries(options[k]).map(([a,b])=>'<option value="'+a+'" '+(a===p[k]?'selected':'')+'>'+b+'</option>').join('')+'</select></label>'
$('#layout').onclick=()=>{
 pop('Preview settings','<form id="pref"><div class="preferences">'+select('mode','Example configuration')+select('width','Frame width')+select('lang','Language')+select('age','Learner register')+select('domain','Email discovery')+select('result','Entry response')+select('plan','Plan at entry')+'</div><div class="toggles">'+Object.entries({calm:'Calm mode',board:'Talk board',scan:'Switch scanning'}).map(([k,v])=>'<label><input type="checkbox" name="'+k+'" '+(p[k]?'checked':'')+'>'+v+'</label>').join('')+'</div><p class="subtle">Supports apply to learner screens. Entry responses change the email-first example. The frame fits the available window.</p><div class="actions"><button type="button" id="defaults">Reset settings</button><button class="primary">Apply preview</button></div></form>')
 $('#defaults').onclick=()=>{p={...defaults};show('email')}
 $('#pref').onsubmit=e=>{e.preventDefault();let o=Object.fromEntries(new FormData(e.target));for(const k of ['calm','board','scan'])o[k]=!!o[k];p=o;show(view==='journeys'?'email':view,false)}
}
$('#sample').onclick=()=>send({kind:'sample'})
$('#reset').onclick=()=>{p.result='usual';show(origin)}
modal.onclick=e=>{let b=e.target.closest('[data-view]');if(b)show(b.dataset.view)}
window.addEventListener('message',e=>{
 if(e.origin!==location.origin)return
 let m=e.data||{}
 if(e.source===D.contentWindow&&m.kind==='open'&&Object.hasOwn(idx,m.id)){
   p={...defaults,...m.prefs};show(m.id);return
 }
 if(e.source!==A.contentWindow)return
 if(m.kind==='access-ready'){ready=true;if(!docs())show(view);return}
 if(A.hidden)return
 if(m.kind==='access-nav'&&Object.hasOwn(idx,m.view)){view=m.view;p.lang=m.lang;p.result=m.result;fields=m.fields;refresh()}
 if(m.kind==='access-exit')show('journeys')
 if(m.kind==='access-finish')pop('End of the access preview','<p class="rule">'+(m.view==='setup'?'The parent continues into onboarding. No account or consent was recorded.':'The verified person returns to the permitted destination.')+'</p><div class="actions rule"><button data-view="journeys" class="primary">Return to journeys</button></div>')
})
window.addEventListener('hashchange',init);init();A.src='preview.html'
})()
