(()=>{
'use strict'
const web='apps/web/src/components/',mobile='apps/mobile/src/screens/',v2=web+'auth/clerk/AccessInvitation.tsx',team=web+'invite/AcceptInviteClient.tsx',gate=web+'invite/InviteUnavailable.tsx',entry=web+'auth/clerk/AccessEntry.tsx',app=mobile+'AccountEntry.tsx',link=mobile+'LinkRecovery.tsx',voucher=web+'parent/SponsorVoucher.tsx',billing='apps/web/src/lib/api/useSponsorVoucher.ts'
const pages={}
function add(id,title,section,path,flow,change){pages['invite'+id]=[title,section,path,flow,change]}
const identity='Use labelled address rows and a single account switch action.'
const task='Show the invitation scope in a compact summary above the existing actions.'
const proof='Use a single pasteable code field with the address and recovery action in reading order.'
const ends='Pair the reason with a next step. Do not show private invitation details.'
const billingRow='Keep the selected learner, sponsor privacy notice and editable code together.'
const linkRow='Explain the link outcome before the next available action.'
add('','Therapist · wrong email','4b',v2,'After the service rejects the current address, switch accounts, sign in with the invited address and return to review.',identity)
add('other','Signed in as another person','4b',team,'Switch to the intended recipient. No new access is granted.',identity)
add('open','Invitation · signed out','4a',v2,'Sign in or set up invited access with the bound address. Return to the same invitation.',task)
add('signin','Invited address','4c',entry,'The address is read-only. Continue to email proof or return.',identity)
add('setup','Set up invited access','4c',entry,'Send a setup code to the invited address. Go back to choose existing access.',identity)
add('code','Verify the invited email','4c',entry,'Submit six digits. Wrong codes keep the input. Request another code when eligible.',proof)
add('wrongcode','Code did not work','4c',entry,'Retry the current code or request a replacement when eligible.',proof)
add('expiredcode','Caregiver · verification code expired','4c',app,'An existing recipient’s sign-in code expired. The resend interval has passed. Resend, verify and continue through native acceptance.',proof)
add('resent','Caregiver · new code requested','4c',app,'Enter the newest code. A new request restarts the 30-second interval.',proof)
add('proof','Verified sign-in required','4c','apps/web/src/app/accept-invite/page.tsx','Keep private details hidden. After verified sign-in return to the team review.',identity)
add('email','Recipient sign-in','4c',entry,'Enter the invited address and continue to the usual sign-in method.',identity)
add('password','Recipient password','4c',entry,'Sign in with a password or request an email code. Return to the held invitation.',identity)
add('review','Invitation · verified recipient','4a',team,'Accept or decline. Decline opens confirmation. Go back to keep the offer pending.', 'Give both actions identical treatment and make the role and approved scope visible.')
add('decline','Confirm decline','4a',team,'Decline or go back to review. Only a successful response ends the invitation.',task)
add('declined','Invitation declined','4a',team,'Return to the existing workspace with no additional access.',ends)
add('accept','Invitation · signed in','4a',v2,'Accept or switch account. A required extra check resumes acceptance. No decline operation on this route.',task)
add('mfa','Invitation · extra check','4c',v2,'Complete the requested factor to retry acceptance. Cancel to return.',proof)
add('accepted','Invitation accepted','4a',v2,'After exchange, open only the workspace authorized by the receipt.',task)
add('legacy','Guardian · school invitation','4a',web+'invite/WelcomeAcceptForm.tsx','Choose and confirm a password. Hand off to parent assessment after success.',task)
add('assessment','Guardian · handoff','4a',web+'invite/WelcomeAcceptForm.tsx','Parent assessment begins here. Stop the access preview at the handoff.',task)
for(const [id,name] of Object.entries({expired:'Expired invitation',used:'Already used invitation',withdrawn:'Withdrawn invitation',invalid:'Invalid invitation',unknown:'Unavailable invitation',request:'Request received',failed:'Request failed',offline:'Invitation offline',busy:'Checking invitation',limit:'Too many attempts',error:'Invitation service unavailable'}))add(id,name,'4d',id==='busy'?v2:gate,({expired:'Request a replacement when a token remains. This is separate from a verification code.',unknown:'Without a requestable token, return to sign-in.',request:'Return to sign-in. This confirms the request only.',failed:'Retry the request or return to sign-in.',busy:'Wait for context or go back.',offline:'Reconnect and retry the lookup.',limit:'Retry after the service-provided delay.',error:'Retry the lookup or return to sign-in.'})[id]||'Request a replacement when a token remains or return to sign-in.',ends)
for(const [id,name,flow,path] of [
 ['pick','Voucher · choose a learner','A redemption link routes to parent billing. Choose the learner before applying the code.',web+'parent/VoucherLearnerPicker.tsx'],
 ['redeem','Redeem a code','Apply the code to this learner. A failed attempt keeps the entry.',voucher],
 ['invalidvoucher','Invalid code','Retry with a different code. Current billing uses the same message for all unclassified errors.',billing],
 ['oldvoucher','Expired code','Enter another code. The existing response is generic.',billing],
 ['usedvoucher','Already used code','Enter a different code. The existing response is generic.',billing],
 ['attest','Eligibility confirmation','Confirm the supplied eligibility statement or edit the code to reset the prompt.',billing],
 ['valid','Code redeemed','A matching receipt confirms coverage. Return to billing.',billing],
 ['waitlist','Sponsor waitlist','A waitlist receipt shows the position. Return to billing without claiming coverage.',billing]
])add(id,name,'4e',path,flow,billingRow)
for(const [id,name,flow,path] of [
 ['mobile','App · invitation link','The held invitation loads the read-only address. Acceptance starts email proof. Setup is separate.',mobile+'AccountInvitation.tsx'],
 ['mobilecode','App · invitation verification','Verification resumes acceptance automatically. A wrong code can be retried.',app],
 ['mobilewrong','App · wrong account','The app signs out after a refused acceptance. Retry the invitation with the intended account.',app],
 ['browser','App · invitation in browser','Continue in the browser if setup requires it, or go back.',app],
 ['ended','App · invitation ended','No action can accept this link. Go back.',mobile+'AccountInvitation.tsx'],
 ['role','Link · switch role','Switch to an already held role and resolve the same link again, or go home.',link],
 ['account','Link · role not held','Return home without switching roles.',link],
 ['stale','Link · no saved destination','Return home.',link],
 ['web','Link · browser handoff','Open the same web-only path in the browser or go home.',link],
 ['destination','Link · return destination','Preview ends at the authorized target.',link]
])add(id,name,'6',path,flow,linkRow)
const copy={
 ivTitle:['Your invitation','دعوتك'],
 ivSwitch:['Switch account','تبديل الحساب'],
 ivMismatch:['Use the invited email','استخدم البريد الإلكتروني الذي تلقّى الدعوة'],
 ivOther:['This invitation is for someone else','هذه الدعوة مخصّصة لشخص آخر'],
 ivNow:['Signed in as','الحساب الحالي'],
 ivTo:['Invited email','البريد الإلكتروني المدعو'],
 ivFrom:['Invited by','صاحب الدعوة'],
 ivOrg:['Organization','المؤسسة'],
 ivRole:['Your role','دورك'],
 ivPerson:['Learner','المتعلّم'],
 ivTherapy:['Therapist','معالج'],
 ivCare:['Caregiver','مقدّم رعاية'],
 ivReview:['Review your invitation','راجِع دعوتك'],
 ivVerify:['Sign in to see this invitation','سجّل الدخول لعرض هذه الدعوة'],
 ivPrivate:['Use the email that received the invitation. You’ll return here after verification.','استخدم البريد الإلكتروني الذي تلقّى الدعوة. ستعود إلى هنا بعد التحقّق.'],
 ivSetup:['Set up invited access','إعداد حساب للدعوة'],
 ivAccept:['Accept','قبول'],
 ivDecline:['Decline','رفض'],
 ivCheck:['Decline this invitation?','هل تريد رفض هذه الدعوة؟'],
 ivCheckBody:['You will need a new invitation to join later.','ستحتاج إلى دعوة جديدة للانضمام لاحقًا.'],
 ivNo:['Invitation declined','تم رفض الدعوة'],
 ivYes:['Invitation accepted','تم قبول الدعوة'],
 ivContinue:['Accept by email code','القبول باستخدام رمز البريد الإلكتروني'],
 ivVerifyAccept:['Verifying your email will accept this invitation.','سيؤدي التحقّق من بريدك الإلكتروني إلى قبول هذه الدعوة.'],
 ivAgain:['Confirm your password','أكّد كلمة المرور'],
 ivSame:['Use at least eight characters. Enter the same password twice.','استخدم ثمانية أحرف على الأقل. أدخل كلمة المرور نفسها مرتين.'],
 ivGuardian:['Create account and start','إنشاء حساب والبدء'],
 ivAssessment:['Parent assessment','تقييم ولي الأمر'],
 ivGone:['Invitation expired','انتهت صلاحية الدعوة'],
 ivUsed:['Invitation already used','استُخدمت هذه الدعوة من قبل'],
 ivWithdrawn:['Invitation withdrawn','سُحبت الدعوة'],
 ivInvalid:['Invalid invitation','الدعوة غير صالحة'],
 ivUnavailable:['Invitation unavailable','الدعوة غير متاحة'],
 ivNew:['Request a new invitation','طلب دعوة جديدة'],
 ivRequest:['Request received','تم استلام الطلب'],
 ivFailed:['The request did not go through. Try again.','تعذّر إرسال الطلب. حاول مجددًا.'],
 ivWait:['Checking the invitation…','جارٍ التحقّق من الدعوة…'],
 ivContact:['Ask the person who invited you for a new link.','اطلب رابطًا جديدًا من الشخص الذي دعاك.'],
 ivRedeem:['Redeem a code','استخدام رمز'],
 ivVoucher:['Voucher code','رمز القسيمة'],
 ivApply:['Apply code','تطبيق الرمز'],
 ivPrivacy:['Check what the sponsor can see before you use a code.','تحقّق ممّا يمكن للجهة الراعية رؤيته قبل استخدام الرمز.'],
 ivBad:['We could not apply this code. Check it or use another code.','تعذّر تطبيق هذا الرمز. تحقّق منه أو استخدم رمزًا آخر.'],
 ivAttest:['I confirm that my family meets the sponsor’s requirements.','أؤكّد أن أسرتي تستوفي شروط الجهة الراعية.'],
 ivValid:['Code redeemed','تم استخدام الرمز'],
 ivTier:['{name} covers the {other} plan.','تغطّي {name} تكلفة خطة {other}.'],
 ivList:['You’re on the waiting list','أُضيف اسمك إلى قائمة الانتظار'],
 ivPosition:['Your place on the {name} list is {other}.','ترتيبك في قائمة {name} هو {other}.'],
 ivBill:['Back to billing','العودة إلى الفوترة'],
 ivWeb:['Open this link in your browser','افتح هذا الرابط في المتصفح'],
 ivRoleLink:['This link opens in your teacher account.','يفتح هذا الرابط في حسابك كمعلّم.'],
 ivRoleChange:['Switch to teacher','التبديل إلى حساب المعلّم'],
 ivNotHeld:['This account does not have the role needed for this link.','لا يملك هذا الحساب الدور المطلوب لفتح الرابط.'],
 ivStale:['This link is no longer available.','لم يعد هذا الرابط متاحًا.'],
 ivBack:['Go home','العودة إلى الصفحة الرئيسية']
}
function mount(root,ctx){
 const {t,icon,esc,state:s,go}=ctx,id=ctx.page.slice(6),at=(...ids)=>ids.includes(id)
 const nav=dest=>dest==='exit'?ctx.exit():dest==='signinhome'?go('email'):go('invite'+dest)
 const native=at('expiredcode','mobile','mobilecode','mobilewrong','browser')||(id==='resent'&&s.flow!=='v2'&&s.flow!=='team')||s.flow==='native'
 const recipient=native?'jo@example.com':'lee@clinic.example'
 const name=native?'ivCare':'ivTherapy'
 const h=(title,sub='',art='mail-open',ok=false)=>'<div class="cardhead"><div class="seal'+(ok?' done':'')+'">'+icon(art,30)+'</div><h1 tabindex="-1">'+t(title)+'</h1>'+(sub?'<p>'+t(sub)+'</p>':'')+'</div>'
 const b=(to,key,cls='primary',ic='',test='')=>'<button type="button" data-iv="'+to+'" class="'+cls+'"'+(test?' data-testid="'+test+'"':'')+'>'+(ic?'<span class="flip">'+icon(ic,19)+'</span>':'')+t(key)+'</button>'
 const back=(to='exit')=>'<div class="topline">'+b(to,'back','linklike','arrow-left')+'</div>'
 const opt=(to,key)=>'<div class="options">'+b(to,key,'linklike')+'</div>'
 const row=(key,v)=>'<div><dt>'+t(key)+'</dt><dd><bdi>'+v+'</bdi></dd></div>'
 const rows=html=>'<dl class="ivSummary">'+html+'</dl>'
 const detail=(privateReview=false)=>rows(row('ivFrom','Sam Rivera')+row(privateReview?'ivPerson':'ivOrg',privateReview?'Kai':'Cedar School')+row('ivRole',t(name))+row('ivTo',esc(s.flow==='team'&&s.email?s.email:recipient)))
 const notice=(k,ok=false)=>'<div class="notice'+(ok?' status':'')+'" role="'+(ok?'status':'alert')+'" tabindex="-1" id="'+(ok?'ivStatus':'problem')+'">'+icon(ok?'check':'circle-alert')+'<span>'+t(k)+'</span></div>'
 const field=(k,key,type,ac,val,extra='')=>'<div><label class="field" for="iv-'+k+'">'+t(key)+'</label><div class="control"><input dir="ltr" id="iv-'+k+'" name="'+k+'" autocomplete="'+ac+'" type="'+type+'" value="'+esc(val||'')+'" '+extra+' required>'+(type==='password'?'<button type="button" class="quiet reveal" data-iv="show" aria-controls="iv-'+k+'">'+icon('eye')+'<span class="sr">'+t('show')+'</span></button>':'')+'</div></div>'
 const form=(html,key,error='',ok=false)=>'<form novalidate><div class="ivError" aria-live="polite">'+(error?notice(error,ok):'')+'</div>'+html+'<button type="submit" class="primary">'+t(key)+'</button></form>'
 const codeField=()=>field('otp','code','text','one-time-code',s.otp,'inputmode="numeric" class="code" maxlength="12"')
 const resend=()=>'<div class="bar" id="ivResend" aria-live="polite">'+(s.wait>Date.now()?'<p class="small">'+t('wait')+'</p>':b('resend','resend','linklike','refresh-cw'))+'</div>'
 const done=(heading,cta='home')=>h(heading,'','circle-check',true)+b('exit',cta)
 let html='',timer
 if(at('','other')){
  html=back()+h(id?'ivOther':'ivMismatch','ivPrivate','user-round-check')+rows(row('ivNow',id?'alex@example.com':'lee@home.example')+row('ivTo',recipient)+(id?'':row('ivRole',t('ivTherapy'))))+b(id?'teamstart':'switch','ivSwitch','primary','log-out')
 }else if(id==='open'){
  html=back()+h('ivTitle')+detail()+b('signin','signin')+b('setup','ivSetup','method secondary')
 }else if(at('signin','setup')){
  html=back('open')+h(id==='setup'?'ivSetup':'signin','','mail')+field('email','email','email','username',recipient,'readonly')+b('send','next')
 }else if(id==='proof'){
  html=back()+h('ivVerify','ivPrivate','shield-check')+b('teamstart','signin')
 }else if(id==='email'){
  html=back('proof')+h('signin','emailPrompt','mail')+form(field('email','email','email','username',s.email,'inputmode="email" autocapitalize="none" spellcheck="false"'),'next')
 }else if(id==='password'){
  html=back('email')+h('passwordTitle','','lock-keyhole')+rows(row('email',esc(s.email||recipient)))+form('<input type="hidden" autocomplete="username" name="username" value="'+esc(s.email||recipient)+'">'+field('password','password','password','current-password',s.password,'class="password"'),'signin')+b('teamcode','useCode','method secondary','mail')
 }else if(at('code','mobilecode','expiredcode','resent','wrongcode','mfa')){
  const mfa=id==='mfa',from=native?'mobile':s.flow==='team'?'password':s.setup?'setup':'signin'
  html=back(mfa?'accept':from)+h(mfa?'confirm':'codeTitle',mfa?'confirmInfo':native?'ivVerifyAccept':'',mfa?'shield-check':'mail-open')+
   (mfa?'':'<p class="small">'+t('codeInfo',{email:'\u2066'+(s.flow==='team'&&s.email?s.email:recipient)+'\u2069'})+'</p>')+
   form(codeField(),'verify',id==='expiredcode'?'expired':id==='wrongcode'?'wrong':id==='resent'?'resent':'',id==='resent')+(mfa?'':resend())
 }else if(id==='review'){
  html=back()+h('ivReview','','users-round')+detail(true)+'<div class="ivPair">'+b('accepted','ivAccept','primary','','invite-accept-cta')+b('decline','ivDecline','primary','','invite-decline')+'</div>'
 }else if(id==='decline'){
  html=back('review')+h('ivCheck','ivCheckBody','mail-warning')+b('declined','ivDecline','primary','','invite-decline')+opt('review','back')
 }else if(id==='accept'){
  html=back()+h('ivReview','','users-round')+detail()+b('accepted','ivAccept')+opt('switch','ivSwitch')
 }else if(at('declined','accepted')){
  html=done(id==='accepted'?'ivYes':'ivNo')
 }else if(id==='legacy'){
  html=back()+h('ivTitle','ivSame','school')+rows(row('ivOrg','Cedar School')+row('ivRole',t('parent'))+row('ivTo','sam@example.com'))+form(field('newPass','newPass','password','new-password',s.newPass,'class="password" minlength="8"')+field('repeat','ivAgain','password','new-password',s.repeat,'class="password" minlength="8"'),'ivGuardian')
 }else if(id==='assessment'){
  html=h('ivAssessment','here','school')+b('exit','next')
 }else if(at('expired','used','withdrawn','invalid','unknown','ended','failed','request')){
  const reason=({expired:'ivGone',used:'ivUsed',withdrawn:'ivWithdrawn',invalid:'ivInvalid',unknown:'ivUnavailable',ended:'ivUnavailable',failed:'ivUnavailable',request:'ivRequest'})[id]
  html=back()+h(reason,at('unknown','ended')?'ivContact':'',id==='request'?'circle-check':'mail-warning',id==='request')+(id==='failed'?notice('ivFailed'):'')+(at('unknown','ended','request')?b('signinhome','signBack'):b('request','ivNew')+opt('signinhome','signBack'))
 }else if(at('offline','error','busy','limit')){
  html=back()+h(({offline:'offline',error:'error',busy:'ivWait',limit:'error'})[id],id==='offline'?'offlineInfo':id==='error'?'errorInfo':'',id==='offline'?'wifi-off':id==='busy'?'mail':'clock')+
   (id==='limit'?'<p class="small" role="alert">'+t('limited',{time:'10:30'})+'</p>':'')+(id==='busy'?'<p class="small" role="status">'+t('slow')+'</p>':b('open','retry'))+opt('signinhome','signBack')
 }else if(id==='pick'){
  html=back()+h('pin','','users-round')+'<div class="choices">'+['Kai','Noor'].map(k=>'<button type="button" data-iv="pick'+k+'">'+icon('user-round-check')+'<span>'+k+'</span><span class="flip">'+icon('chevron-right')+'</span></button>').join('')+'</div>'
 }else if(at('redeem','invalidvoucher','oldvoucher','usedvoucher','attest')){
  const preset=({oldvoucher:'PAST',usedvoucher:'USED',invalidvoucher:'INVALID',attest:'ELIGIBLE'})[id]
  html=back('pick')+h('ivRedeem','','badge-check')+rows(row('ivPerson',esc(s.child||'Kai')))+
   '<div class="info">'+icon('shield-check')+'<span>'+t('ivPrivacy')+'</span></div>'+form(field('voucher','ivVoucher','text','off',s.voucher??preset,'spellcheck="false" autocapitalize="characters"')+
   (id==='attest'?'<label class="check"><input type="checkbox" name="attested" '+(s.attested?'checked':'')+'><span>'+t('ivAttest')+'</span></label>':''),'ivApply',preset&&id!=='attest'?'ivBad':'')
 }else if(at('valid','waitlist')){
  html=h(id==='valid'?'ivValid':'ivList','','circle-check',true)+'<p class="small" role="status">'+t(id==='valid'?'ivTier':'ivPosition',{name:'Cedar',other:id==='valid'?'Aivo Plus':'3'})+'</p>'+b('exit','ivBill')
 }else if(at('mobile','mobilewrong')){
  html=back()+h('ivTitle','','mail-open')+(id==='mobilewrong'?notice('ivMismatch'):'')+detail()+b('sendmobile','ivContinue')+b('setupmobile','ivSetup','method secondary')
 }else if(id==='browser'){
  html=back('mobile')+h('ivWeb','','external-link')+b('openweb','browser')
 }else if(id==='role'){
  html=h('teacher','ivRoleLink','user-round-check')+b('destination','ivRoleChange')+opt('exit','ivBack')
 }else if(at('account','stale')){
  html=h(id==='account'?'denied':'ivStale',id==='account'?'ivNotHeld':'','link')+b('exit','ivBack')
 }else if(id==='web'){
  html=h('ivWeb','','external-link')+b('destination','browser')+opt('exit','ivBack')
 }else html=h('here','','link')+b('exit','ivBack')
 root.innerHTML=html
 const qs=v=>root.querySelector(v)
 if(s.wait>Date.now()&&qs('#ivResend'))timer=setTimeout(()=>{if(qs('#ivResend'))qs('#ivResend').outerHTML=resend()},s.wait-Date.now()+25)
 const fail=(k,el)=>{
   qs('.ivError').innerHTML=notice(k)
   el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby','problem')
   el.focus()
 }
 const onInput=e=>{
  const el=e.target
  if(!el.name)return
  if(el.name==='otp')el.value=el.value.replace(/[\s-]/g,'').replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)&15)).slice(0,6)
  s[el.name]=el.type==='checkbox'?el.checked:el.value
  if(el.name==='voucher'&&qs('.check')){s.attested=false;qs('.check').remove()}
  if(qs('.ivError'))qs('.ivError').innerHTML=''
  el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby')
 }
 const submit=e=>{
  e.preventDefault();e.stopPropagation()
  const f=e.target.elements
  if(id==='email'){
   if(!f.email.validity.valid)return fail('invalid',f.email)
   s.email=f.email.value.trim()
   return nav('password')
  }
  if(id==='password'){
   if(!f.password.value)return fail('mismatch',f.password)
   s.password=''
   return nav(s.email&&s.email.toLowerCase()!==recipient?'other':'review')
  }
  if(id==='legacy'){
   if(f.newPass.value.length<8||f.newPass.value!==f.repeat.value)return fail('ivSame',f.newPass.value.length<8?f.newPass:f.repeat)
   s.newPass=s.repeat='';return nav('assessment')
  }
  if(f.voucher){
   const v=f.voucher.value.trim().toUpperCase()
   if(!v)return fail('ivBad',f.voucher)
   s.voucher=f.voucher.value
   if(v==='ELIGIBLE'&&!f.attested)return nav('attest')
   if(f.attested&&!f.attested.checked)return fail('ivAttest',f.attested)
   return nav(({PAST:'oldvoucher',USED:'usedvoucher',WAIT:'waitlist',ELIGIBLE:'valid','AIVO-DEMO':'valid'})[v]||'invalidvoucher')
  }
  if(f.otp){
   if(id==='expiredcode')return fail('expired',f.otp)
   if(!/^\d{6}$/.test(f.otp.value))return fail('short',f.otp)
   if(f.otp.value!=='246810')return fail('wrong',f.otp)
   s.otp='';s.wait=0
   return nav(id==='mfa'||native?'accepted':s.flow==='team'?(s.email&&s.email.toLowerCase()!==recipient?'other':'review'):'accept')
  }
 }
 const onClick=e=>{
  const button=e.target.closest('[data-iv]');if(!button)return
  const dest=button.dataset.iv
  if(dest==='show'){
   const input=button.previousElementSibling,hide=input.type==='text'
   input.type=hide?'password':'text';button.innerHTML=icon(hide?'eye':'eye-off')+'<span class="sr">'+t(hide?'show':'hide')+'</span>';return
  }
  if(dest==='switch'){s.flow='v2';s.email='';s.otp='';return nav('signin')}
  if(dest==='teamstart'){s.flow='team';s.email='';s.password='';return nav('email')}
  if(dest==='openweb'){s.flow='v2';return nav('open')}
  if(dest.startsWith('pick')){s.child=dest.slice(4);s.voucher='AIVO-DEMO';s.attested=false;return nav('redeem')}
  if(['send','teamcode','sendmobile','setupmobile','resend'].includes(dest)){
   if(dest==='resend'&&s.wait>Date.now())return
   s.flow=dest==='teamcode'?'team':dest==='send'?'v2':dest==='resend'?(native?'native':s.flow||'v2'):'native'
   if(dest!=='resend')s.setup=dest==='setupmobile'||id==='setup'
   s.otp='';s.wait=Date.now()+30000
   return nav(dest==='resend'?'resent':s.flow==='native'?'mobilecode':'code')
  }
  nav(dest)
 }
 const sample=()=>{
  const inputs=[...root.querySelectorAll('input:not([readonly]):not([type=hidden])')]
  for(const el of inputs){
   if(el.type==='checkbox')el.checked=true
   else el.value=({otp:'246810',voucher:id==='attest'?'ELIGIBLE':'AIVO-DEMO',email:recipient})[el.name]||'Fictional demo 46!'
   if(el.name==='voucher'&&id==='attest'){s.voucher=el.value;continue}
   onInput({target:el})
  }
  inputs[0]?.focus()
 }
 const events={sample,input:onInput,click:onClick,submit}
 for(const [event,fn] of Object.entries(events))root.addEventListener(event,fn)
 return ()=>{clearTimeout(timer);for(const [event,fn] of Object.entries(events))root.removeEventListener(event,fn)}
}
window.AccessModules.invite={pages,copy,mount}
})()
