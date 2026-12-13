(()=>{
'use strict'
const $=s=>document.querySelector(s),ico=window.ico,content=$('#stage'),dialog=$('#helpbox')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
let view='email',mode='web',lang='en',domain='family',plan='none',result='usual',data={},stack=[],intent='signin',last='email',timer,remaining=0,problem='',message='',provider='Google',who='parent',frozen=false
let dictionary,legal,age='early',calm=false,scan=false,board=false,unmount,states={},epoch=0,proof=false
const modules=window.AccessModules
const which=page=>Object.keys(modules).find(key=>Object.hasOwn(modules[key].pages,page))
function renderModule(key){
 const m=modules[key],root=$('#panel'),state=states[key]??={},v=epoch
 const loc=['en','ar','es','fr','de','pt','zh','ja','ko','hi'].indexOf(lang)
 const raw=(id,values={})=>{
   const items=m.copy[id],extra=window.accessExtra?.[key]?.[id]
   const val=(Array.isArray(items)?items[loc]:items?.[lang])??extra?.[lang]??dictionary[id]??(Array.isArray(items)?items[0]:items?.en)??id
   return Object.entries(values).reduce((s,[name,x])=>s.replaceAll('{'+name+'}',()=>String(x)),String(val))
 }
 const ctx={page:view,state,lang,age,calm,scan,board,mode,proof,raw,t:(k,x)=>esc(raw(k,x)),esc,icon:ico,sample:false,
   exit:()=>{if(v===epoch)parent.postMessage({kind:'access-exit'},location.origin)},
   go:dest=>{if(v!==epoch)return;if(dest==='email')states={};go(dest,false)},
   setLang:k=>{if(v===epoch&&Object.hasOwn(window.accessLanguages,k)){lang=k;draw()}}}
 const dispose=m.mount(root,ctx)
 if(v===epoch&&typeof dispose==='function')unmount=dispose
}
const copy=(key,args={})=>Object.entries(args).reduce((s,[k,v])=>s.replaceAll('{'+k+'}',()=>String(v)),dictionary[key]||'')
const t=(key,args)=>esc(copy(key,args))
const send=()=>parent.postMessage({kind:'access-nav',view,lang,result,fields:!!content.querySelector('input:not([type=checkbox],[type=hidden],[type=radio],[readonly]),textarea')},location.origin)
const arrow=k=>'<span class="flip">'+ico(k,19)+'</span>'
const btn=(cmd,label,icon='',style='linklike')=>'<button type="button" data-go="'+cmd+'" class="'+style+'">'+(icon?ico(icon,19):'')+label+'</button>'
const primary=(text,go='')=>'<button '+(go?'type="button" data-go="'+go+'"':'type="submit"')+' class="primary">'+text+arrow('arrow-right')+'</button>'
const goBack=()=>'<div class="topline">'+btn('back',arrow('arrow-left')+t('back'))+'</div>'
const emailArt='<svg viewBox="0 0 104 78" aria-hidden="true" width="96" height="72"><ellipse cx="52" cy="40" rx="43" ry="35" fill="#f2edff"/><path d="M9 24v8M5 28h8m79 16v7m-3.5-3.5h7" stroke="#8d63dc" stroke-width="2.8" stroke-linecap="round"/><circle cx="86" cy="14" r="3.2" fill="#29babb"/><path fill="#5d2eb6" d="M21 33 48 12a6 6 0 0 1 8 0l27 21v26a7 7 0 0 1-7 7H28a7 7 0 0 1-7-7z"/><rect x="30" y="13" width="44" height="43" rx="6" fill="white" stroke="#d2c0fe" stroke-width="1.8"/><path d="M40 25h23m-23 8h16" stroke="#9a75e6" stroke-width="3.6" stroke-linecap="round"/><path d="m21 33 31 18 31-18v26a7 7 0 0 1-7 7H28a7 7 0 0 1-7-7z" fill="#a184ee"/><path d="m22 62 26-18a8 8 0 0 1 8 0l26 18q-2 4-6 4H28q-4 0-6-4" fill="#7640d4"/><circle cx="78" cy="56" r="12" fill="#087c76" stroke="white" stroke-width="3"/><path d="m73 56 3 3 6-6" fill="none" stroke="white" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
const head=(icon,title,sub='',done=false)=>'<div class="cardhead"><div class="seal '+(done?'done':icon==='envelope'?'plain':'')+'">'+(icon==='envelope'?emailArt:ico(icon,31))+'</div><h1 tabindex="-1">'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div>'
const split=(html)=>'<div class="options">'+html+'</div>'
const note=(body,icon='info')=>'<div class="info">'+ico(icon,21)+'<span>'+body+'</span></div>'
const anchor=(label,path)=>'<a target="_blank" rel="noopener noreferrer" href="https://www.aivolearning.com/legal/'+path+'">'+label+'</a>'
const emailRow=()=>'<div class="emailLine"><bdi dir="ltr">'+esc(data.email||'maya@example.com')+'</bdi>'+btn('edit',t('editEmail'))+'</div>'
const feedback=()=>problem?'<div class="notice" tabindex="-1" role="alert" id="problem">'+ico('circle-alert')+'<span>'+problem+'</span></div>':message?'<div class="notice status" role="status">'+ico('check')+message+'</div>':''
function field(key,label,type,ac,icon='',options=''){
 const id='aivo-entry-'+key
 return '<div><label for="'+id+'" class="field">'+label+'</label><div class="control"><input type="'+type+'" id="'+id+'" data-field="'+key+'" name="'+(key==='email'?'username':key)+'" autocomplete="'+ac+'" dir="ltr" class="'+(icon?'leading ':'')+key+'" value="'+esc(data[key]||'')+'" '+options+' required '+(problem?'aria-invalid="true" aria-describedby="problem"':'')+'>'+(icon?ico(icon,21):'')+(type==='password'?btn('reveal',ico('eye',22)+'<span class="sr">'+t('show')+'</span>','','quiet reveal'):'')+'</div></div>'
}
function methodRow(){
 const social=['social','native'].includes(mode),native=mode==='native'&&view==='email'
 if(!social&&!native&&mode!=='legacy')return ''
 return '<div class="steps"><div class="divider">'+t('other')+'</div>'+(social?'<div class="providers">'+['Google','Apple','Microsoft'].map(x=>'<button type="button" data-go="provider-'+x+'" aria-label="'+t('with',{name:x})+'">'+x+'</button>').join('')+'</div>':'')+(native?btn('passkey',t('passkey'),'fingerprint','method'):'')+(mode==='legacy'?btn('phone',t('phone'),'smartphone','method'):'')+'</div>'
}
const form=(s,cta)=>'<form novalidate>'+feedback()+s+primary(cta)+'</form>'
const waitMessage=()=>'<div class="bar" id="resend">'+(remaining>Date.now()?'<span class="small" role="status">'+t('wait')+'</span>':btn('resend',t('resend'),'refresh-cw'))+'</div>'
const isCode=()=>['code','register','resetcode','sms','factor','ready','wrong','expired','resent'].includes(view)
function card(){
 let html=''
 if(['email','family'].includes(view)){
   const family=view==='family',external=family&&mode==='native'
   return (family?goBack():'')+head(family?'users-round':'envelope',family?t('family'):t('signin'),family?t('familyIntro'):t('emailPrompt'))+
   (external?note(t('browserInfo'),'external-link')+primary(t('family'),'hosted'):form(field('email',t('email'),'email',!family&&mode!=='legacy'?'username webauthn':'username','mail','inputmode="email" autocapitalize="none" spellcheck="false"'),t('next'))+methodRow())+
   (family?split(btn('email',t('have'))):'<div class="compact">'+btn('family',t('family'),'user-round-plus','method secondary')+btn('learner',t('learner'),'graduation-cap')+'</div>')
 }
 if(['password','badpassword','reset'].includes(view)){
   const reset=view==='reset'
   return goBack()+head('lock-keyhole',t(reset?'reset':'passwordTitle'))+emailRow()+form('<input type="email" name="username" autocomplete="username" value="'+esc(data.email)+'" hidden readonly>'+field('password',t(reset?'newPass':'password'),'password',reset?'new-password':'current-password')+(reset?'<p class="small">'+t('passwordRule')+'</p>':''),t(reset?'save':'signin'))+(reset?'':'<div class="compact">'+btn(mode==='native'?'recoveremail':'resetcode',t('forgot'))+btn('code',t('useCode'),'mail','method')+'</div>')
 }
 if(isCode()){
  const sms=view==='sms',mfa=view==='factor'
  return goBack()+head(mfa?'shield-check':sms?'smartphone':'mail-open',t(mfa?'confirm':sms?'smsTitle':'codeTitle'),mfa?t('confirmInfo'):sms?t('smsInfo'):t('codeInfo',{email:'\u2066'+(data.email||'maya@example.com')+'\u2069'}))+
   form(field('code',t('code'),'text','one-time-code','','inputmode="numeric" pattern="[0-9]{6}" maxlength="6"'),t('verify'))+
   (mfa?'':waitMessage())+split((!sms&&!mfa?btn('edit',t('editEmail')):'')+btn('other',t('different')))
 }
 if(view==='phone')return goBack()+head('smartphone',t('phone'),t('phoneInfo'))+form('<label class="field">'+t('country')+'<select data-field="country" name="country" class="country" autocomplete="tel-country-code">'+['US +1','CA +1','GB +44','NG +234','AE +971','QA +974','IN +91','DE +49','FR +33','ES +34','BR +55','CN +86','JP +81','KR +82'].map(x=>'<option '+(data.country===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+field('phone',t('phone'),'tel','tel-national','phone','inputmode="tel"'),t('textCode'))
 if(view==='consent'){
  const addr=(data.email||'maya@example.com').split('@'),masked=esc((addr[0][0]||'m')+'•••@'+(addr[1]||'example.com'))
  let terms=legal.terms.replace(/<termsLink>(.*?)<\/termsLink>/g,(_,v)=>anchor(esc(v),'terms')).replace(/<privacyLink>(.*?)<\/privacyLink>/g,(_,v)=>anchor(esc(v),'privacy'))
  const check=(k,text)=>'<label class="check"><input type="checkbox" name="'+k+'" data-field="'+k+'" '+(data[k]?'checked':'')+' required><span>'+text+'</span></label>'
  return goBack()+head('shield-check',esc(legal.title),esc(legal.subtitle))+(plan==='free'?note(esc(legal.planPreservedFree)):'')+note(legal.verified.replace('{identifier}','<bdi dir="ltr">'+masked+'</bdi>'),'circle-check')+form(check('terms',terms)+check('guardian',esc(legal.guardianAttest))+'<p class="small">'+esc(legal.childDataNote)+'</p>',esc(legal.cta))
 }
 if(view==='chooser')return goBack()+head('users-round',t('chooser'),t('chooseInfo'))+'<div class="choices">'+['parent','teacher'].map(k=>btn('role-'+k,'<span>'+t(k)+'<small>'+(k==='teacher'?'Cedar School':'Chen')+'</small></span>'+arrow('chevron-right'),k==='teacher'?'school':'house','')).join('')+'</div>'
 if(view==='role')return goBack()+head('user-round-check',t('role'))+note(t(who)+' · '+(who==='teacher'?'Cedar School':'Chen'),'badge-check')+primary(t('next'),'success')
 if(view==='methods')return goBack()+head('key-round',t('checkMethod'))+primary(t('email'),'email')+methodRow()
 if(view==='help')return goBack()+head('circle-help',t('support'),t('supportInfo'))+primary(t('signBack'),'email')
 if(view==='success'||view==='setup'||view==='saved'){
  const setup=view==='setup'
  return head('circle-check',t(setup?'handoff':view==='saved'?'saved':'success'),setup?t(plan==='free'?'addLearner':'here'):t('here'),true)+primary(t(setup&&plan==='free'?'onboarding':'home'),'workspace')
 }
 const states={
 hosted:['external-link','browser','browserInfo','returnApp','callback'],provider:['external-link','provider','providerInfo','return','callback'],
 passkey:['fingerprint','passkey','waiting','return','callback'],schoolhandoff:['school','school','schoolInfo','sso','callback'],link:['mail-open','link','linkInfo','openLink','callback'],
 limit:['clock','limited','','back','back'],outage:['mail-warning',mode==='legacy'?'smsService':'codeService','','different','other'],failed:['wifi-off','unavailable','','different','other'],
 offline:['wifi-off','offline','offlineInfo','retry','retry'],session:['log-out','session','again','signin','email'],elsewhere:['monitor-smartphone','elsewhere','again','signin','email'],
 paused:['circle-pause','paused','helpInfo','support','help'],denied:['shield','denied','helpInfo','support','help'],error:['refresh-cw','error','errorInfo','retry','retry'],
 callback:['badge-check','finish'],loading:['loader-circle','checking']}
 const [icon,h,b,cta,next]=states[view]||states.error
 return (view==='limit'?'':goBack())+head(icon,t(h,{time:'10:30 AM',name:provider}),b?t(b,{name:provider}):'')+(cta?primary(t(cta),next):'<p role="status" class="small">'+t('slow')+'</p>')
}
function draw(focus=true){
 epoch++;if(typeof unmount==='function')unmount();unmount=null
 const area=which(view);document.body.classList.toggle('kidMode',area==='kid')
 clearTimeout(timer)
 if(dictionary&&dictionary!==window.accessCopy[lang]){
  const localize=v=>{if(!v)return v;let key=Object.keys(dictionary).find(k=>esc(dictionary[k])===v);if(key)return esc(window.accessCopy[lang][key]);key=Object.keys(legal||{}).find(k=>esc(legal[k])===v);return key?esc(window.accessConsent[lang][key]):v}
  problem=localize(problem);message=localize(message)
 }
 dictionary=window.accessCopy[lang];legal=window.accessConsent[lang]
 document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr'
 const launch=['splash','slow','restore'].includes(view)
 document.body.classList.toggle('launch',launch)
 $('#top').hidden=$('#legal').hidden=launch||area==='kid'
 $('#top').innerHTML='<img src="../aivo.png" alt="Aivo Learning"><div id="tools"><label class="locale">'+ico('globe',19)+'<span class="sr">'+t('lang')+'</span><select aria-label="'+t('lang')+'" id="language">'+Object.entries(window.accessLanguages).map(([k,l])=>'<option value="'+k+'" '+(k===lang?'selected':'')+'>'+l+'</option>').join('')+'</select></label>'+btn('help','<span>'+t('help')+'</span>','circle-question-mark','quiet')+'</div>'
 $('#legal').innerHTML=anchor(t('terms'),'terms')+anchor(t('privacy'),'privacy')+anchor(t('child'),'coppa')
 if(area){content.innerHTML='<section id="panel" class="'+(area==='kid'?'kidPanel':'sheet '+area+'Panel')+'"></section>';renderModule(area)}
 else content.innerHTML=launch?'<div class="splash"><img src="emblem.png" alt="Aivo Learning"><h1 tabindex="-1" role="status">'+(view==='restore'?t('restore'):view==='slow'?t('slow'):'')+'</h1>'+(view==='restore'?primary(t('retry'),'email'):'')+'</div>':'<section class="sheet '+(view==='consent'?'wide':'')+'" id="panel" data-testid="'+(view==='consent'?'auth-welcome':'auth-entry-v2')+'">'+card()+'</section>'
 if(focus){(content.querySelector('#problem')||content.querySelector('h1'))?.focus({preventScroll:true});window.scrollTo(0,0)}
 if(isCode()&&remaining>Date.now())timer=setTimeout(()=>{if($('#resend'))$('#resend').outerHTML=waitMessage()},remaining-Date.now()+10)
 if(!proof&&!frozen&&['splash','callback','loading','slow'].includes(view))timer=setTimeout(()=>go(view==='callback'?(intent==='family'?'consent':'success'):'email',false),view==='slow'?1750:820)
 send()
}
function reset(){data={};stack=[];intent='signin';last='email';remaining=0;provider='Google';who='parent';problem=message=''}
function go(next,save=true){
 if(save)stack.push(view)
 if(next==='email'){const keep=['success','setup','saved','elsewhere','paused','session','denied'].includes(view)?'':data.email;reset();data.email=keep}
 if(next==='family')intent='family'
 if(next==='register'||next==='hosted')intent='family'
 if(next==='resetcode')intent='reset'
 if(['code','register','resetcode','sms','factor'].includes(next)){data.code='';remaining=Date.now()+30000}
 if(['offline','error','outage','failed'].includes(next))last=view
 frozen=false;view=next;problem=message='';draw()
}
function fail(v){problem=v;message='';draw()}
function submit(){
 if(which(view))return
 const r=result
 if(['email','family'].includes(view)&&!/^\S+@[^\s@]+\.[^\s@]+$/.test(data.email?.trim()||''))return fail(t('invalid'))
 if(view==='phone'&&(data.phone||'').replace(/\D/g,'').length<5)return fail(t('phoneInfo'))
 if(isCode()&&!/^\d{6}$/.test(data.code||''))return fail(t('short'))
 if(['password','badpassword','reset'].includes(view)&&!data.password)return fail(t(view==='reset'?'newPass':'password'))
 if(view==='consent'&&(!data.terms||!data.guardian))return fail(esc(legal.consentMissing))
 if(r==='offline'){result='usual';return go('offline')}
 if(view==='consent'){if(r==='failed'){result='usual';return fail(esc(legal.confirmSaveError))}return go('setup')}
 if(r==='failed'){result='usual';return go(isCode()?'outage':'failed')}
 if(['email','family'].includes(view)){if(domain==='school'){states.school={email:data.email};return go('schoolprovider')}return go(view==='family'?'register':'password')}
 if(view==='phone')return go('sms')
 if(r==='wrong'||r==='expired'){
  result='usual'
  return fail(t(isCode()?r==='expired'&&mode!=='web'&&mode!=='social'?'expired':'wrong':view==='reset'?'rejected':'mismatch'))
 }
 if(['resetcode','reset'].includes(view))return go(view==='resetcode'?'reset':'recoverfinish')
 if(r==='factor'){result='usual';return go('factor')}
 go('callback')
}
function sample(){
 if(which(view))return $('#panel')?.dispatchEvent(new CustomEvent('sample'))
 if(['email','family'].includes(view))data.email=domain==='school'?'sam@school.example':'maya@example.com'
 else if(view==='consent')return
 else if(view==='phone')data.phone='2025550147'
 else if(isCode())data.code='246810'
 else data.password='Fictional demo 46!'
 problem='';draw(false);content.querySelector('input:not([hidden])')?.focus()
}
document.addEventListener('input',e=>{const el=e.target,k=el.dataset.field;if(k)data[k]=el.type==='checkbox'?el.checked:el.value})
document.addEventListener('change',e=>{if(e.target.id==='language'){lang=e.target.value;draw(false);$('#language').focus()}})
document.addEventListener('paste',e=>{if(e.target.dataset.field==='code'){const v=e.clipboardData.getData('text').replace(/[\s-]/g,'');if(/^\d{6}$/.test(v)){e.preventDefault();e.target.value=data.code=v}}})
document.addEventListener('submit',e=>{e.preventDefault();submit()})
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-go]');if(!b||which(view)&&b.closest('#panel'))return
 const [cmd,x]=b.dataset.go.split('-')
 if(cmd==='back'){if(view==='consent'){data.terms=data.guardian=false}let prev=stack.pop();if(!prev)prev=isCode()&&!['register','sms'].includes(view)?'password':'email';return go(prev,false)}
 if(cmd==='learner')return go('kid')
 if(cmd==='help'&&!which(view))return go('recover')
 if(cmd==='workspace'){parent.postMessage({kind:'access-finish',view,plan},location.origin);return}
 if(cmd==='help'){
   let k=cmd==='help'?'support':cmd==='learner'?'pin':view==='setup'&&plan==='free'?'onboarding':'home'
   dialog.innerHTML='<div class="titleline"><h2 id="helpHead">'+t(k)+'</h2>'+btn('close','<span class="sr">'+t('close')+'</span>','x','square quiet')+'</div><p>'+t(cmd==='help'?'supportInfo':'here')+'</p>'+(cmd==='workspace'?primary(t('signBack'),'email'):primary(t('close'),'close'))
   dialog.showModal();return
 }
 if(cmd==='close')return dialog.close()
 if(dialog.open)dialog.close()
 if(cmd==='reveal'){const el=$('#aivo-entry-password'),vis=el.type==='password';el.type=vis?'text':'password';b.innerHTML=ico(vis?'eye-off':'eye',22)+'<span class="sr">'+t(vis?'hide':'show')+'</span>';return}
 if(cmd==='edit'||cmd==='other'){
  let addr=data.email
  if(cmd==='other'&&['code','wrong','ready','expired','resent'].includes(view))return go('password',false)
  const dest=cmd==='edit'&&intent==='family'?'family':'email'
  reset();data.email=addr;view=dest;intent=dest==='email'?'signin':'family';draw();return
 }
 if(cmd==='retry')return go(last,false)
 if(cmd==='resend'){remaining=Date.now()+30000;data.code='';message=t(view==='sms'?'smsInfo':'resent');problem='';draw();return}
 if(cmd==='role')who=x
 if(cmd==='provider')provider=x
 if(['provider','passkey'].includes(cmd)&&result==='failed'){result='usual';return go('failed')}
 go(cmd)
})
window.addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin)return
 const m=e.data||{}
 if(m.kind==='sample')return sample()
 if(m.kind!=='access-config')return
 if(!window.accessLanguages[m.lang]||(!Object.hasOwn(window.AccessIndex,m.view)))return
 if(m.clear){reset();states={}}
 age=m.age||'early';calm=!!m.calm;scan=!!m.scan;board=!!m.board;proof=!!m.proof
 ;({view,mode,lang,domain,plan,result}=m)
 if(m.clear){
  dictionary=window.accessCopy[lang];legal=window.accessConsent[lang]
  if(!['email','family'].includes(view))data.email='maya@example.com'
  intent=['family','hosted','register','consent','setup'].includes(view)?'family':view==='resetcode'?'reset':'signin'
  if(['code','sms','resetcode','register','resent'].includes(view))remaining=Date.now()+30000
  if(['expired','wrong'].includes(view)){data.code='135790';problem=t(view)}
  if(view==='resent')message=t('resent')
  if(view==='badpassword'){data.password='Sample only';problem=t('mismatch')}
  if(view==='limit')last='email'
 }
 frozen=['loading','callback'].includes(view)&&m.clear
 draw()
})
parent.postMessage({kind:'access-ready'},location.origin)
})()
