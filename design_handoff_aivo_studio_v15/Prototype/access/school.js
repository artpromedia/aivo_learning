(()=>{
'use strict'
const auth='apps/web/src/components/auth/', clerk=auth+'clerk/', lti='apps/web/src/app/lti/', roles='apps/web/src/lib/auth/roles.ts', verify=auth+'VerifyEmailView.tsx', legacy=auth+'SigninForm.tsx', ctxFile=clerk+'ContextChooser.tsx', review=clerk+'IdentityReview.tsx', launch=lti+'launch/page.tsx', activity=lti+'activities/[assignmentId]/LtiActivityClient.tsx', deep=lti+'deep-link/DeepLinkPickerClient.tsx', mfa=auth+'MfaChallenge.tsx'
const pages={}
const register=(section,file,change,list)=>{for(const [id,title,flow] of list) pages['school'+id]=[title,section,file,flow,change]}
register('3e',clerk+'AccessEntry.tsx','The common email field gets a short school cue. The domain still determines the next step.',[
 ['','Teacher sign-in','Enter a school email. Configured enterprise sign-in opens the provider. A non-school result follows the password path.'],
 ['provider','School provider handoff','Complete proof with the provider. Cancel to return to entry. The example button stands in for the external return.'],
 ['return','School callback','The successful callback exchanges proof for a session and opens the teacher workspace. Failed exchange returns to entry.'],
 ['failed','School sign-in unavailable','Return to entry and retry. No alternate school access is granted.'],
 ['cancel','School sign-in cancelled','Return to the same entry without starting a session.']])
register('3e',clerk+'SsoScreen.tsx','One work email and a neutral status replace dense discovery instructions.',[
 ['find','Find your organization','The older organization entry sends the work domain to discovery. Back returns to sign-in.'],
 ['unknown','Organization not configured','Correct the work address or return to sign-in. Unknown domains and configuration failures share one message.']])
register('3f',auth+'DistrictSigninForm.tsx','The district caption separates the password and organization routes from family access.',[
 ['district','District staff sign-in','Submit credentials and complete the supplied challenge, or use organization sign-in. Back returns to ordinary entry.'],
 ['districtmiss','District without single sign-on','The work email remains editable. Use the password route or correct the domain.']])
register('3g',roles,'One destination card labels the verified workspace. The last button closes the preview.',[
 ['teacher','Teacher workspace','The verified teacher goes to /teacher. End the preview.'],
 ['admin','District workspace','Eligible school and district staff go to /admin. End the preview.'],
 ['home','Adult workspace','Parent goes to /parent/home, caregiver to /caregiver and therapist to /therapist. End the preview.']])
register('3g',ctxFile,'Role and organization share a large labelled row. Only returned memberships are offered.',[
 ['choose','Choose a workspace','Choose a confirmed organization and role. The server switches context before opening that destination. A learner choice continues to the picker.'],
 ['switch','Workspace change failed','Keep the original session and retry from the verified list.'],
 ['pending','No workspace yet','An exchange with no available workspaces offers access support in V2.']])
register('3g',review,'A neutral review card keeps all identity collisions indistinguishable. No new registration is implied.',[
 ['review','Review sign-in details','Request review, contact support, use organization sign-in or try another method.'],
 ['adopt','First sign-in needs review','Request review or use a different method. No workspace is created.'],
 ['sent','Review requested','Read the reference. Return to entry or contact support.'],
 ['retry','Review request failed','Retry the request or use another method.'],
 ['support','Access support handoff','The contact page opens outside entry. Return to sign-in.']])
register('3i',legacy,'The original four role labels, password and organization sign-in remain in their original order.',[
 ['legacy','Legacy adult sign-in','Choose a role label and submit credentials. Only the server response controls the destination.'],
 ['mismatch','Legacy sign-in failed','A single message covers an unknown address and wrong password. Correct the fields or use recovery.']])
register('3i',auth+'SignupForm.tsx','The registration fields stack above the existing role selector.',[['signup','Legacy account creation','Enter name, email, a new password and an eligible role. Continue to the verification inbox.']])
register('3i',auth+'ForgotForm.tsx','One email field or one neutral acknowledgment replaces duplicate instructions.',[['forgot','Legacy recovery','Request a reset link or return to sign-in.'],['reset','Legacy reset requested','The response is identical for any address. Return to sign-in.']])
register('3i',mfa,'The factor supplied for this challenge stays separate from the recovery field.',[
 ['mfa','Authenticator challenge','Verify the authenticator code or use a backup code. Back discards the challenge.'],
 ['mail','Email challenge','Use the emailed code, request another, or use recovery.'],
 ['key','Security key challenge','Complete the device prompt or use the recovery code when supported.'],
 ['backup','Recovery code','Enter the complete recovery code, including letters, or return to the original challenge.']])
register('3j',verify,'Email verification shows a single result. A link on another device cannot start a session by itself.',[
 ['verify','Verification inbox','Open the emailed link in the browser. Resend is offered only with email context.'],
 ['resent','Verification requested','Check the inbox and open the newest example link. The request action no longer repeats.'],
 ['resendfail','Verification request failed','Retry sending or return to sign-in. Do not claim delivery.'],
 ['verified','Email verified','Sign in again with the validated return destination.'],
 ['otherdevice','Link opened on another device','Verification completes in this browser. Continue to sign-in on the preferred device.'],
 ['expired','Invalid verification link','With email context, request another link or return to entry.'],
 ['noaddress','Verification without an address','Return to sign-in. Resend is unavailable without an address.']])
register('3f',launch,'A single course card distinguishes a verified launch from a missing session or disabled connection.',[
 ['course','Open from a class tool','An active course launch continues to the role workspace. Assignment launches open the bound activity instead.'],
 ['session','Course session required','Relaunch from the course. No direct access is available here.'],
 ['disabled','Course tool disabled','Check with the school and return to the course.']])
register('3f',deep,'The selected lesson, title and grading controls share one compact card with a separate signed return.',[
 ['picker','Course activity selection','Choose an activity and return the signed selection. Cancel goes back to the course.'],
 ['signed','Return activity link','The learning system normally receives an automatic signed return. Use the existing manual fallback if blocked.'],
 ['unmapped','Course not connected','Ask the school to link the class and reopen the activity selector.'],
 ['restricted','Instructor access required','Return to the course. No selection is available.']])
register('3f',activity,'A labelled class activity distinguishes learner launch, instructor preview and access limits.',[
 ['assignment','Open a class assignment','Launch the bound lesson with the assignment and topic preserved. Homework uses its own destination.'],
 ['preview','Instructor preview','View the assignment without a learner launch. Return to the class tool.'],
 ['closed','Assignment archived','Return to the course. New submissions are closed.'],
 ['conflict','Assignment mismatch','Relaunch the correct link in the course. Never replace the existing assignment binding.'],
 ['lesson','Assigned activity handoff','Continue at the assigned learner stage. End the preview.']])
register('6','apps/mobile/App.tsx','The same school callback restores the held destination without exposing course details before proof.',[
 ['mobile','Native school return','Model the aivo://sso-callback exchange. Verified access returns to the teacher workspace.'],
 ['deeplink','Held teacher link','Sign in first. Replay the protected native destination under the verified role.'],
 ['assignments','Teacher assignments handoff','The held /teacher/assignments route opens instead of the default home.'],
 ['browser','Verification in a browser','Use the web verification result. A dedicated native email-token receiver was not established.']])
const copy={
 scWork:['Use your school or district email.','استخدم بريد المدرسة أو المنطقة التعليمية.'],
 scFind:['Find your organization','ابحث عن مؤسستك'],
 scNone:['School sign-in is not set up for this domain. Check the address or use your password.','لم يتم إعداد تسجيل الدخول المدرسي لهذا النطاق. تأكد من العنوان أو استخدم كلمة المرور.'],
 scProvider:['Sign in on your school’s page. Then return to Aivo.','سجّل الدخول من صفحة مدرستك. ثم عُد إلى Aivo.'],
 scCancel:['School sign-in was cancelled.','أُلغي تسجيل الدخول المدرسي.'],
 scFailed:['School sign-in is unavailable. Try again or contact your school.','تسجيل الدخول المدرسي غير متاح. حاول مجددًا أو تواصل مع مدرستك.'],
 scDistrict:['District sign-in','تسجيل الدخول للمنطقة التعليمية'],
 scAdmin:['District administrator','مسؤول المنطقة التعليمية'],
 scLeader:['School administrator','مسؤول المدرسة'],
 scCare:['Caregiver','مقدّم الرعاية'],
 scTherapy:['Therapist','المعالج'],
 scFinish:['End preview','إنهاء المعاينة'],
 scSwitch:['We could not switch accounts. Choose again.','تعذر تبديل الحسابات. اختر مرة أخرى.'],
 scPending:['Your access is pending','الوصول قيد الانتظار'],
 scPendingInfo:['Use the invitation you received or contact support.','استخدم الدعوة التي وصلتك أو تواصل مع الدعم.'],
 scReview:['We need to review your sign-in','نحتاج إلى مراجعة تسجيل دخولك'],
 scReviewInfo:['You can ask for a review. No new account will be created.','يمكنك طلب مراجعة. لن يتم إنشاء حساب جديد.'],
 scRequest:['Request a review','طلب مراجعة'],
 scSent:['Review requested','تم طلب المراجعة'],
 scRef:['Keep this reference for support.','احتفظ بهذا الرقم للرجوع إليه عند طلب الدعم.'],
 scWho:['Sign in as','تسجيل الدخول بصفة'],
 scName:['Full name','الاسم الكامل'],
 scCreate:['Create an account','إنشاء حساب'],
 scAs:['Sign in as {role}','تسجيل الدخول بصفة {role}'],
 scMismatch:['That email and password didn’t match.','لم يتطابق البريد الإلكتروني وكلمة المرور.'],
 scReset:['Send a reset link','إرسال رابط إعادة التعيين'],
 scResetSent:['If an account matches this email, check your inbox for a reset link.','إذا كان البريد يطابق حسابًا، فتحقق من صندوق الوارد بحثًا عن رابط إعادة التعيين.'],
 scBackup:['Use a recovery code','استخدم رمز استرداد'],
 scBackupLabel:['Recovery code','رمز الاسترداد'],
 scLink:['Open the link in your email to verify your address.','افتح الرابط في بريدك الإلكتروني لتأكيد عنوانك.'],
 scResend:['Request a new link','طلب رابط جديد'],
 scRequested:['If a link can be sent, check your inbox for the newest one.','إذا أمكن إرسال رابط، فتحقق من صندوق الوارد بحثًا عن أحدث رابط.'],
 scBadLink:['This link is invalid or expired.','هذا الرابط غير صالح أو منتهي الصلاحية.'],
 scVerified:['Email verified','تم تأكيد البريد الإلكتروني'],
 scAnother:['You can sign in on this device or return to your other device and sign in there.','يمكنك تسجيل الدخول على هذا الجهاز أو العودة إلى جهازك الآخر وتسجيل الدخول هناك.'],
 scCourse:['Your class is connected','تم ربط صفك'],
 scRelaunch:['Open Aivo from your course or assignment link.','افتح Aivo من مقررك أو رابط الواجب.'],
 scDisabled:['Your district has turned off this class tool. Contact your school.','أوقفت منطقتك التعليمية هذه الأداة. تواصل مع مدرستك.'],
 scBackCourse:['Return to your course','العودة إلى مقررك'],
 scPick:['Choose an activity','اختر نشاطًا'],
 scTitle:['Assignment title','عنوان الواجب'],
 scGrade:['Grading','التقييم'],
 scGraded:['Graded','بدرجات'],
 scCompletion:['Completion','الإكمال'],
 scUngraded:['Ungraded','بلا درجات'],
 scPoints:['Maximum points','الحد الأقصى للدرجات'],
 scFraction:['Equal parts','أجزاء متساوية'],
 scReading:['Find the main idea','حدّد الفكرة الرئيسية'],
 scAdd:['Add to your course','إضافة إلى المقرر'],
 scSigned:['Returning your selection','جارٍ إرجاع اختيارك'],
 scPost:['If your course does not open, use the button below.','إذا لم يفتح المقرر، استخدم الزر أدناه.'],
 scMap:['Ask your school to connect this course to a class.','اطلب من مدرستك ربط هذا المقرر بصف.'],
 scInstructor:['Only instructors on this course can add activities.','يمكن لمدرّسي هذا المقرر فقط إضافة أنشطة.'],
 scClass:['Class assignment','واجب الصف'],
 scOpen:['Open activity','افتح النشاط'],
 scPreview:['Instructor preview','معاينة المعلّم'],
 scClosed:['This assignment is closed.','تم إغلاق هذا الواجب.'],
 scConflict:['This link is for a different assignment. Open the right link from your course.','هذا الرابط لواجب مختلف. افتح الرابط الصحيح من مقررك.'],
 scAssignments:['Assignments','الواجبات'],
 scChoose:['Choose at least one activity.','اختر نشاطًا واحدًا على الأقل.'],
 scPassword:['Enter your password.','أدخل كلمة المرور.'],
 scCheck:['Check the highlighted field.','راجع الحقل المحدد.']
}
function mount(root,ctx){
 const {icon:i,t,raw,esc,state:s}=ctx, page=ctx.page.slice(6), native=ctx.mode==='native'
 const control=new AbortController(),listen=(event,fn)=>root.addEventListener(event,fn,{signal:control.signal})
 const roleKeys={parent:'parent',caregiver:'scCare',teacher:'teacher',therapist:'scTherapy',admin:'scAdmin',leader:'scLeader'}
 const route=r=>r==='teacher'?'teacher':['leader','admin'].includes(r)?'admin':'home'
 const go=id=>id==='exit'?ctx.exit():ctx.go(['email','kid','password','help'].includes(id)?id:'school'+id)
 const arrow=name=>'<span class="flip">'+i(name,19)+'</span>'
 const button=(id,label,css='linklike',icon='')=>'<button type="button" data-sch="'+id+'" class="'+css+'">'+(icon?i(icon,20):'')+label+(css==='primary'?arrow('arrow-right'):'')+'</button>'
 const action=(id,key)=>button(id,t(key),'primary')
 const back=id=>'<div class="topline">'+button(id,arrow('arrow-left')+t('back'))+'</div>'
 const header=(key,body='',icon='school',ok=false)=>'<div class="cardhead"><div class="seal '+(ok?'done':'')+'">'+i(icon,31)+'</div><h1 tabindex="-1">'+t(key)+'</h1>'+(body?'<p>'+t(body)+'</p>':'')+'</div>'
 const note=(x,icon='info')=>'<div class="info">'+i(icon,20)+'<span>'+x+'</span></div>'
 const banner=key=>'<div role="alert" class="notice" tabindex="-1">'+i('circle-alert')+'<span>'+t(key)+'</span></div>'
 const links=html=>'<div class="options">'+html+'</div>'
 const form=(body,label)=>'<form novalidate><div data-sch-error hidden></div>'+body+'<button type="submit" class="primary">'+label+arrow('arrow-right')+'</button></form>'
 const field=(k,label,type='text',ac='off',attr='')=>'<div><label class="field" for="sc-'+k+'">'+t(label)+'</label><div class="control"><input id="sc-'+k+'" type="'+type+'" name="'+k+'" data-sch-field="'+k+'" autocomplete="'+ac+'" class="'+(k==='email'?'leading':k)+'" value="'+esc(s[k]||'')+'" dir="'+(k==='name'||k.startsWith('title')?'auto':'ltr')+'" '+attr+' required>'+(k==='email'?i('mail',20):type==='password'?button('reveal',i('eye')+'<span class="sr">'+t('show')+'</span>','quiet reveal'):'')+'</div></div>'
 const email=()=>field('email','email','email',page===''&&!native?'username webauthn':'email','inputmode="email" autocapitalize="none" spellcheck="false"')
 const pass=(signUp=false)=>field('password',signUp?'newPass':'password','password',signUp?'new-password':'current-password')
 const roles=signup=>'<fieldset class="scRoles"><legend>'+t('scWho')+'</legend><div>'+(signup?['parent','teacher','leader','admin']:['parent','caregiver','teacher','therapist']).map(r=>'<label class="check"><input type="radio" name="role" value="'+r+'" '+((s.role||'parent')===r?'checked':'')+'>'+t(roleKeys[r])+'</label>').join('')+'</div></fieldset>'
 const option=(target,key,org,icon)=>button(target,'<span>'+t(key)+'<small><bdi>'+org+'</bdi></small></span>'+arrow('chevron-right'),'scOption',icon)
 const org='<bdi>Cedar School</bdi>', mail='<bdi dir="ltr">'+esc(s.email||'alex@cedar.example')+'</bdi>'
 const destination=()=>s.target||'teacher'
 const end=()=>action('exit','scFinish')
 const isDist=['district','districtmiss'].includes(page), isLegacy=['legacy','mismatch'].includes(page)
 const chooser=()=>'<div class="choices">'+option('teacher','teacher','Cedar School','school')+option('chooseparent','parent','Chen','house')+(!native?option('kid','learner','Sam','graduation-cap'):'')+'</div>'
 const checkFields=()=>['scFraction','scReading'].map((k,n)=>'<div class="steps"><label class="check"><input type="checkbox" name="act'+n+'" '+(s['act'+n]?'checked':'')+'>'+t(k)+'</label><div class="steps" data-detail="'+n+'" '+(s['act'+n]?'':'hidden')+'>'+field('title'+n,'scTitle','text','off','maxlength="500"')+'<label class="field">'+t('scGrade')+'<select class="country" name="grading'+n+'">'+['scGraded','scCompletion','scUngraded'].map(v=>'<option value="'+v+'" '+(s['grading'+n]===v?'selected':'')+'>'+t(v)+'</option>').join('')+'</select></label>'+field('points'+n,'scPoints','number','off','min="1" max="1000"')+'</div></div>').join('')
 function render(){
  if(['','find','unknown','deeplink'].includes(page)){
   const old=['find','unknown'].includes(page)
   return header(old?'scFind':'signin','scWork')+(page==='unknown'?banner('scNone'):'')+form(email(),t('next'))+links(button('email',t('signBack')))
  }
  if(page==='provider')return header('school','scProvider','external-link')+note(org+'<br>'+mail,'school')+action('providerok',native?'returnApp':'return')+links(button('cancel',t('back')))
  if(['return','mobile'].includes(page))return header('finish','','badge-check')+'<p role="status" class="small">'+t('checking')+'</p>'+(!s.auto?action('delivered','next'):'')
  if(['failed','cancel'].includes(page))return header('school','','school')+banner(page==='cancel'?'scCancel':'scFailed')+action(s.origin||'',page==='cancel'?'signBack':'retry')+links(button('email',t('different')))
  if(['teacher','home','admin','assignments'].includes(page)){
   const role=page==='admin'?'scAdmin':page==='home'?roleKeys[s.homeRole]||'parent':'teacher'
   return header('success','','circle-check',true)+note('<strong>'+t(role)+'</strong><br>'+(page==='assignments'?t('scAssignments'):page==='home'?'<bdi>Chen</bdi>':page==='admin'?'<bdi>Cedar District</bdi>':org),'badge-check')+end()
  }
  if(isDist||isLegacy){
   const role=roleKeys[s.role]||'parent'
   return (isDist?'':back('email'))+header(isDist?'scDistrict':'signin',isDist?'scWork':'',isDist?'school':'users-round')+(page==='districtmiss'?banner('scNone'):page==='mismatch'?banner('scMismatch'):'')+
   form((isDist?'':roles(false))+email()+pass()+button('forgot',t('forgot')),isDist?t('signin'):t('scAs',{role:raw(role)}))+
   button('sso',t('sso'),'method secondary','school')+links(isDist?button('email',t('signBack')):button('signup',t('scCreate'))+(native?button('kid',t('learner')):button('district',t('scDistrict'))))
  }
  if(page==='signup')return back('legacy')+header('scCreate','','user-round-plus')+form(field('name','scName','text','name')+email()+pass(true)+(native?'':roles(true)),t('scCreate'))
  if(page==='forgot')return back(s.origin||'legacy')+header('forgot','','key-round')+form(email(),t('scReset'))
  if(page==='reset')return header('codeTitle','scResetSent','mail-open')+action(s.origin||'legacy','signBack')
  if(['mfa','backup','mail','key'].includes(page)){
   const recovery=page==='backup', key=page==='key'
   return back(s.origin||'legacy')+header('confirm',page==='mfa'?'confirmInfo':key?'waiting':'',key?'fingerprint':'shield-check')+(key?action('delivered','passkey'):form(recovery?field('backup','scBackupLabel','text','one-time-code'):field('code','code','text','one-time-code','inputmode="numeric" maxlength="6"'),t('verify')))+links((page==='mail'?button('resend',t('resend')):'')+button(recovery?s.challenge||'mfa':'backup',t(recovery?'back':'scBackup')))
  }
  if(page==='choose'||page==='switch')return header('chooser','chooseInfo','users-round')+(page==='switch'?banner('scSwitch'):'')+chooser()
  if(page==='pending')return header('scPending','scPendingInfo','clock')+action('support','support')
  if(['adopt','review','retry','sent'].includes(page)){
   const done=page==='sent',generic=page!=='adopt'&&!s.adopt
   return header(done?'scSent':'scReview',done?'scRef':'scReviewInfo',done?'circle-check':'shield-check',done)+(page==='retry'?banner('errorInfo'):'')+(done?note('<bdi>AV-7402</bdi>','badge-check'):action('request','scRequest'))+links((generic?button('support',t('support'))+button(ctx.mode==='legacy'?'find':'',t('sso')):'')+button('email',t('different')))
  }
  if(page==='support')return header('support','helpInfo','circle-help')+action('email','signBack')
  if(['verify','expired','resendfail','resent','noaddress'].includes(page)){
   const bad=['expired','noaddress'].includes(page)
   return header('verifyEmail',bad?'':page==='resent'?'scRequested':'scLink','mail-open')+(bad?banner('scBadLink'):page==='resendfail'?banner('codeService'):'')+(!bad?button('verified',t('openLink'),'method secondary','external-link'):'')+(!native&&!['resent','noaddress'].includes(page)?action('resent','scResend'):'')+links(button('legacy',t('signBack')))
  }
  if(page==='browser')return header('verifyEmail','scLink','external-link')+action('otherdevice','openLink')+links(button('legacy',t('signBack')))
  if(['verified','otherdevice'].includes(page))return header('scVerified',page==='otherdevice'?'scAnother':'again','circle-check',true)+action('legacy','signin')
  if(page==='course')return header('scCourse','','circle-check',true)+note(org+' · '+t('teacher'),'school')+action('teacher','home')
  if(page==='picker'){
   s.title0??=raw('scFraction');s.title1??=raw('scReading');s.points0??=100;s.points1??=100
   return back('exit')+header('scPick','','notebook-text')+form(checkFields(),t('scAdd'))
  }
  if(page==='signed')return header('scSigned','scPost','external-link')+action('exit','scBackCourse')
  const error={session:'scRelaunch',disabled:'scDisabled',conflict:'scConflict',closed:'scClosed',unmapped:'scMap',restricted:'scInstructor'}[page]
  if(error)return header('school','','school')+banner(error)+action('exit','scBackCourse')
  if(page==='preview'||page==='assignment')return header('scFraction',page==='preview'?'scPreview':'scClass','notebook-text')+note(org+' · '+t('scUngraded'),'school')+(page==='preview'?action('exit','scBackCourse'):'<div class="scLearner">'+action('lesson','scOpen')+'</div>')
  return header('scFraction','scClass','graduation-cap',true)+'<div class="scLearner">'+end()+'</div>'
 }
 root.innerHTML=render()
 function fail(key,input){
  const box=root.querySelector('[data-sch-error]')
  if(!box)return
  box.hidden=false;box.id='sc-error';box.innerHTML=banner(key)
  if(input){input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby','sc-error');input.focus()}
  else box.firstElementChild.focus()
 }
 function update(el){
  if(!el.name)return
  const msg=root.querySelector('[data-sch-error]');if(msg)msg.hidden=true
  s[el.name]=el.type==='checkbox'?el.checked:el.value
  el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby')
  if(el.name==='role'&&isLegacy)root.querySelector('[type=submit]').innerHTML=t('scAs',{role:raw(roleKeys[s.role])})+arrow('arrow-right')
  if(el.type==='checkbox')root.querySelector('[data-detail="'+el.name.slice(-1)+'"]').hidden=!el.checked
 }
 const emailValid=()=>{const el=root.querySelector('[name=email]');if(!el)return true
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim())){fail('invalid',el);return false}
  s.email=el.value.trim();return true
 }
 const handoff=()=>{
  if(!emailValid())return
  s.origin=page;s.target=isDist?'admin':page==='deeplink'?'assignments':'teacher'
  if(s.email.toLowerCase().endsWith('@nosso.example')){
   if(isLegacy)return fail('scNone',root.querySelector('[name=email]'))
   return go(isDist?'districtmiss':page==='find'||page==='unknown'?'unknown':'password')
  }
  go('provider')
 }
 listen('input',e=>update(e.target))
 listen('change',e=>update(e.target))
 listen('submit',e=>{
  e.preventDefault();e.stopPropagation()
  const form=e.target
  if(!emailValid())return
  const invalid=[...form.querySelectorAll('input,select')].find(el=>!el.closest('[hidden]')&&!el.validity.valid)
  if(invalid)return fail(invalid.name==='password'?'scPassword':'scCheck',invalid)
  if(page==='picker')return (s.act0||s.act1)?go('signed'):fail('scChoose')
  if(page==='forgot')return go('reset')
  if((isDist||isLegacy)&&s.password==='wrong')return fail('scMismatch',root.querySelector('[name=password]'))
  if(page==='signup'){s.password='';return go('verify')}
  if(isDist||isLegacy){
   s.origin=page;s.target=isDist?'admin':route(s.role||'parent');s.homeRole=s.role||'parent'
   s.password='';s.code='';s.backup='';return go(isDist?'mfa':s.target)
  }
  if(['mfa','mail','backup'].includes(page)){
   if(page!=='backup'&&!/^\d{6}$/.test(form.elements.code.value))return fail('short',form.elements.code)
   if(page!=='backup'&&form.elements.code.value==='000000')return fail('wrong',form.elements.code)
   s.code=s.backup='';return go(s.target||'admin')
  }
  handoff()
 })
 listen('click',e=>{
  const b=e.target.closest('button[data-sch]');if(!b)return
  const a=b.dataset.sch
  if(a==='reveal'){
   const field=root.querySelector('[name=password]'),show=field.type==='password'
   field.type=show?'text':'password';b.innerHTML=i(show?'eye-off':'eye')+'<span class="sr">'+t(show?'hide':'show')+'</span>';return
  }
  if(a==='sso')return handoff()
  if(a==='providerok'){s.auto=true;return go(native?'mobile':'return')}
  if(a==='delivered')return go(destination())
  if(a==='chooseparent'){s.homeRole='parent';return go('home')}
  if(a==='request'){s.adopt=page==='adopt';return go('sent')}
  if(a==='backup')s.challenge=page
  if(a==='forgot')s.origin=page
  if(a==='legacy'||a==='signup')s.homeRole='parent'
  if(a==='signup'||a==='legacy'){s.role='parent';s.password=''}
  if(a==='resend'){b.outerHTML='<span class="small" role="status">'+t('resent')+'</span>';return}
  go(a)
 })
 const fill=()=>{
  const examples={name:'Alex Chen',email:'alex@cedar.example',password:'Example!River2047',code:'123456',backup:'ABCD-EFGH-IJKL'}
  root.querySelectorAll('[data-sch-field]').forEach(el=>{if(examples[el.name]){el.value=examples[el.name];update(el)}})
  root.querySelector('[type=submit]')?.focus()
 }
 listen('sample',fill)
 let timer
 if(['return','mobile'].includes(page)&&s.auto){timer=setTimeout(()=>{s.auto=false;go(destination())},750)}
 return ()=>{clearTimeout(timer);control.abort()}
}
window.AccessModules=window.AccessModules||{}
window.AccessModules.school={pages,copy,mount}
})()
