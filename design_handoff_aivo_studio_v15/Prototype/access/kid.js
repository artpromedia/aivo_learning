(() => {
'use strict'
const copy={
 kCancel:['Cancel','إلغاء'],
 kCancelled:['The PIN was not changed.','لم يتغيّر الرمز السري.'],
 kNoPermit:['Use an example account without permission','استخدم حسابًا تجريبيًا بلا إذن'],
 kWho:['Who is learning?','من سيتعلم؟'],
 kPick:['Choose your picture.','اختر صورتك.'],
 kPin:['Enter your PIN','أدخل رمزك السري'],
 kHi:['Hi, {name}!','مرحبًا يا {name}!'],
 kHint:['Enter 4 to 6 numbers. Then choose Done.','أدخل من 4 إلى 6 أرقام. ثم اختر «تم».'],
 kFixed:['Enter 4 numbers.','أدخل أربعة أرقام.'],
 kDone:['Done','تم'],
 kErase:['Erase one number','امسح رقمًا واحدًا'],
 kClear:['Clear','مسح الكل'],
 kCount:['Numbers entered: {count}','عدد الأرقام المُدخلة: {count}'],
 kChange:['Choose another picture','اختر صورة أخرى'],
 kAgain:['That PIN did not work. Try again.','لم ينجح هذا الرمز. حاول مرة أخرى.'],
 kHelp:['Ask your adult','اطلب مساعدة شخص بالغ'],
 kForgot:['I forgot my PIN','نسيت رمزي السري'],
 kGive:['Give the device to your adult.','أعطِ الجهاز لشخص بالغ.'],
 kNoSend:['Show this screen to your adult. No message was sent.','أرِ هذه الشاشة لشخص بالغ. لم تُرسل أي رسالة.'],
 kWait:['Please wait. Your adult can help.','انتظر قليلًا. يمكنك طلب المساعدة من شخص بالغ.'],
 kNoPin:['Ask your adult to set up your PIN.','اطلب من شخص بالغ إعداد رمزك السري.'],
 kTryLater:['We cannot check your PIN right now. Try again later.','لا يمكننا التحقق من رمزك الآن. حاول لاحقًا.'],
 kAdult:['Adult sign-in','تسجيل دخول البالغين'],
 kAdultCheck:['An adult must sign in before continuing.','يجب أن يسجّل شخص بالغ الدخول قبل المتابعة.'],
 kVerify:['Use a verified example account','استخدم حسابًا تجريبيًا تم التحقق منه'],
 kCreate:['Choose a four-digit PIN','اختر رمزًا سريًا من أربعة أرقام'],
 kRepeat:['Enter the same PIN again','أعد إدخال الرمز نفسه'],
 kNoMatch:['Those PINs were different. Start again.','الرمزان مختلفان. ابدأ من جديد.'],
 kReset:['Reset the learner’s PIN','إعادة تعيين الرمز السري للمتعلم'],
 kSet:['Choose a new PIN for {name}.','اختر رمزًا سريًا جديدًا للمتعلم {name}.'],
 kSaved:['The new PIN is ready.','الرمز الجديد جاهز.'],
 kReturn:['Return to learning','العودة إلى التعلم'],
 kStudio:['My Studio','الاستوديو الخاص بي'],
 kReady:['You can start learning now.','يمكنك بدء التعلم الآن.'],
 kExit:['Finish for now','إنهاء التعلم الآن'],
 kExitTitle:['Finished for now?','هل انتهيت الآن؟'],
 kExitGo:['End learning and sign in as an adult','إنهاء التعلم وتسجيل الدخول كبالغ'],
 kEnded:['Your session ended.','انتهت جلستك.'],
 kWork:['Your work is saved.','تم حفظ عملك.'],
 kUnknown:['We cannot confirm that your work was saved.','لا يمكننا تأكيد حفظ عملك.'],
 kBadge:['Use a school badge','استخدم بطاقة المدرسة'],
 kBadgeCode:['School badge code','رمز بطاقة المدرسة'],
 kPhoto:['Read a badge photo','قراءة صورة البطاقة'],
 kBadgeFail:['Check the badge code or ask your teacher.','تحقق من رمز البطاقة أو اسأل معلمك.'],
 kPhotoFail:['We could not read this photo. Enter the badge code.','تعذّرت قراءة الصورة. أدخل رمز البطاقة.'],
 kId:['Learner ID','معرّف المتعلم'],
 kExisting:['Use my learner ID and PIN','استخدم معرّف المتعلم ورمزي السري'],
 kRead:['Read aloud','قراءة بصوت عالٍ'],
 kBoard:['Talk board','لوحة التواصل'],
 kCalm:['Calm','هدوء'],
 kNeed:['I need help','أحتاج إلى مساعدة'],
 kBreak:['I need a break','أحتاج إلى استراحة'],
 kYes:['Yes','نعم'],
 kNo:['No','لا'],
 kScan:['One switch','مفتاح واحد'],
 kScanHow:['Tap Space to move. Hold Space to choose.','اضغط على مفتاح المسافة للتنقل. اضغط مطولًا للاختيار.'],
 kFirst:['Choose a name.','اختر اسمًا.'],
 kRetryAt:['You can try again at {time}.','يمكنك المحاولة مرة أخرى في {time}.'],
 kExitInfo:['This ends your learning session on this device.','سينهي هذا جلسة التعلم على هذا الجهاز.'],
 kNoAccount:['You need a different adult account to do this.','تحتاج إلى حساب آخر لشخص بالغ لإجراء ذلك.'],
 kMenu:['More options','خيارات أخرى'],
 kPass:['Hand back to my adult','إعادة الجهاز إلى شخص بالغ'],
 kDestination:['You are back in your activity.','لقد عدت إلى نشاطك.']
}
const W='apps/web/src/',M='apps/mobile/src/',pick=W+'components/auth/LearnerProfileForm.tsx',gate=W+'app/onboarding/pin-gate/PinGate.tsx',make=W+'app/onboarding/create-pin/page.tsx',reset=M+'screens/GuardianPinReset.tsx',leave=W+'app/learner/exit/page.tsx',mobile=M+'screens/Login.tsx',pad=M+'components/PinPad.tsx',errors=M+'lib/learnerPinErrorCopy.ts'
const pages={}
const shared='Keep the learner controls in the same place. Use large targets, private feedback and a caption with replay.'
function add(id,title,sec,path,flow,change=shared){pages['kid'+id]=[title,'5'+sec,path,flow,change]}
add('','Who is learning?','a',pick,'Choose Alex or Jordan on the paired device. The web picker also has a learner ID and school badge. Adult entry leaves the picker.','Use the Studio picture cards. Teen and native variants use initials. No grade, surname or adult details.')
add('pin','Learner PIN','a',pick,'Enter 2468 for Alex or 654321 for Jordan and choose Done. Return to change learners.','Use one pasteable private field, an optional reveal and a large keypad.')
add('wrong','Try the PIN again','b',pick,'Retry with a fresh PIN. After five recent failed attempts, show the adult handoff.')
add('paused','Adult help after repeated tries','b','packages/security/src/learner-pin-policy.ts','Ask an adult or change learners. Preserve the delay for the affected account.','Offer a handoff with the next available time. Do not show a countdown.')
add('missing','No PIN set','b',errors,'An adult must set up the PIN. Return to the picker to change learners.')
add('service','PIN check unavailable','b',errors,'Retry the check or get adult help.')
add('offline','PIN check offline','b',errors,'Reconnect to retry. Preserve the entry in memory only.')
add('help','Forgotten PIN · handoff','c',pick,'Hand the device to an adult. Retain the paired learner during adult sign-in. Reset only after checking permission.','Approved web change. Hold the reset destination instead of losing it at parent home. No message is sent.')
add('guardian','Adult sign-in boundary','c',pick,'Use the verified example for the protected handoff. Real sign-in uses the adult access flow. Back reveals no adult data.')
add('reset','Guardian PIN reset','c',pick,'Verify the adult, then check the selected learner’s roster link. Enter four to six digits. Native saves once. Web confirms the new PIN.','Approved web change. Carry the learner through verification using an opaque, single-use return intent.')
add('verify','Verify guardian · email code','c',W+'components/auth/clerk/AccessEntry.tsx','Enter the sample code 135790. Check the verified adult’s permission for this learner before displaying reset. A wrong code stays here.','The example proof is local. Production must retain the existing provider and any additional checks.')
add('repeat','Confirm the reset PIN · web','c',pick,'Re-enter the new PIN. Only matching entries with valid permission can update this learner.','Approved web confirmation before the reset request. No PIN enters navigation history.')
add('different','Reset PIN mismatch · web','c',pick,'Discard both entries and let the authorized adult start again. No change has been saved.','Approved web reset. Reuse the setup mismatch message and the variable-length keypad.')
add('cancelled','Reset cancelled','c',pick,'Clear the proposed PIN and verification. Return to the same learner. The old PIN still works.','Approved web reset. Give a neutral receipt without disclosing the name or PIN.')
add('refused','Guardian · learner not in roster','c',reset,'Do not reveal the learner or allow a reset. Sign in with a different adult account.')
add('adult','Verified adult home · boundary','c',pick,'After a regular exit the preview stops at adult home. A forgotten PIN has a separate protected return. Return to learning through the PIN gate.')
add('create','Create a PIN','d',make,'Enter four digits. This step follows verified setup. Re-enter the same digits on the next screen.')
add('confirm','Confirm the new PIN','d',make,'Matching four-digit entries finish setup. A mismatch clears both entries and starts again.')
add('mismatch','Choose a PIN again','d',make,'Start again with four digits, then confirm.')
add('saved','PIN saved','d',make,'Return through the PIN gate with the new sample PIN.')
add('gate','From adult area to learner','d',gate,'Enter the selected learner’s PIN. Ask for adult help if needed. Legacy mode submits at four digits.')
add('id','Existing learner ID · web','e',pick,'Enter the sample learner ID ALEX with 2468. Invalid entries have one generic response. Return to the picker.')
add('badge','School badge · web','e',pick,'Enter SCHOOL42 or open the supported-device photo preview. No class-code login is added.')
add('invalid','Badge not accepted','e',pick,'Edit the badge code or ask a teacher. No learner details are disclosed.')
add('qr','Badge photo · cannot read','e',pick,'Use manual entry after a photo cannot be read. The design preview never opens the camera or a file.','Expose photo reading only on supported browsers. Keep manual entry available.')
add('study','Learner home · boundary','f',pick,'The learner session has started. Finish for now to open exit confirmation.')
add('exit','End learning','f',leave,'Return to the learner area or end the session. Adult access requires sign-in.')
add('ended','Session ended · save confirmed','g',leave,'Return to the PIN check. A verified session resumes the activity. Show saved copy only with a save receipt.','Separate the save receipt from the authentication state. No adult controls appear.')
add('unsynced','Session ended · save not confirmed','g',leave,'Reauthenticate before resuming. This branch makes no saved-work promise.')
add('resume','Return to the activity','g',gate,'The selected learner has passed the PIN check. Return to the safe activity or finish for now.')
add('nativereset','App · guardian PIN reset','c',reset,'Sign in as a guardian. Check the roster, set a four to six digit PIN once and return to the selected learner.','Keep the app’s existing learner-bound reset and single-entry save.')
add('native','App · paired learners','h',mobile,'Choose initials and first name. Enter a PIN or hand the device to an adult.','Keep initials from the existing app. The age register changes presentation only.')
add('nativepin','App · PIN and spoken prompt','i',pad,'Use the four to six digit keypad, replay the instruction or get adult help.','Keep the PIN private during speech and talk-board use. Enable manual scanning without a timer.')
const digits=value=>String(value).normalize('NFKC').replace(/[٠-٩۰-۹०-९]/g,c=>String(c.charCodeAt(0)-(c>='०'?2406:c>='۰'?1776:1632))).replace(/[^0-9]/g,'')
function mount(root,ctx){
 const {t,raw,icon:I,esc,lang,age,state:s}=ctx
 const p=ctx.page.slice(3),$=q=>root.querySelector(q),$$=q=>Array.from(root.querySelectorAll(q))
 const ctrl=new AbortController(),on=(el,type,fn)=>el.addEventListener(type,fn,{signal:ctrl.signal})
 if(p==='native'||p==='nativepin'||p==='nativereset')s.native=true
 if(p==='')s.native=false
 const native=ctx.mode==='native'||s.native,teen=age==='teen'
 for(const key of ['calm','scan','board'])if(s['last'+key]!==ctx[key]){s[key]=ctx[key];s['last'+key]=ctx[key]}
 s.who??=0;s.pins??=['2468',ctx.mode==='legacy'?'6543':'654321'];s.tries??=[[],[]];s.until??=[0,0]
 const name=['Alex','Jordan'][s.who],now=Date.now(),setup=['create','confirm','mismatch'].includes(p),fixed=setup||ctx.mode==='legacy'&&p==='gate',max=fixed?4:6
 if(['guardian','help','refused','verify'].includes(p)&&!s.aim)s.aim='reset'
 const resetting=['reset','nativereset','repeat','different'].includes(p)
 const pinPage=resetting||['pin','wrong','id','nativepin','gate','create','confirm','mismatch'].includes(p)
 const badge=['badge','qr','invalid'].includes(p)
 if(ctx.proof&&resetting){s.adult=true;s.authorized=s.who}
 const isGuardian=p==='guardian'||p==='adult'&&!s.adult||resetting&&(!s.adult||s.authorized!==s.who)
 const protectedReturn=resetting||s.aim==='reset'||p==='verify'&&s.aim!=='home'
 if(p==='cancelled'||p==='refused'){s.first='';s.authorized=null;s.adult=false;s.deny=false;s.value=''}
 if(p==='paused'&&!s.until[s.who])s.until[s.who]=now+900000
 if(['','native','exit','ended','unsynced','help','refused','gate','study','resume'].includes(p))s.adult=false
 if(['ended','unsynced'].includes(p))s.resume=true
 if(p==='gate')s.gate=true
 if(['','native'].includes(p)){s.gate=false;s.resume=false;s.first='';s.value='';s.id='';s.badge='';s.aim='';s.unpaired=false;s.byId=false}
 const go=id=>ctx.go('kid'+id),picker=native?'native':'',login=native?'nativepin':'pin'
 const btn=(id,key,icon='',cls='',other='')=>'<button type="button" data-k="'+id+'" class="'+cls+'" '+other+'>'+(icon?I(icon,24):'')+(key?'<span>'+t(key)+'</span>':'')+'</button>'
 const next=(id,key,ico='arrow-right')=>btn(id,key,ico,'primary')
 const back=(id='picker',key='back')=>btn(id,key,'arrow-left','quiet')
 const art=i=>native||teen?'<b class="kInitial" aria-hidden="true">'+['A','J'][i]+'</b>':'<img src="../prop'+i+'.webp" alt="">'
 const intro=(key,sub='',pic='',params={})=>'<div class="kWelcome">'+(pic?'<div class="kArt">'+pic+'</div>':'')+'<div class="kCaption"><h1 tabindex="-1">'+t(key,params)+'</h1>'+(sub?'<p>'+t(sub,params)+'</p>':'')+'</div>'+btn('read','','volume-2','kRead','aria-label="'+t('kRead')+'"')+'</div>'
 const info=(key,params={})=>'<div role="alert" class="kAlert">'+I('info',23)+'<span>'+t(key,params)+'</span></div>'
 const myHelp=()=>btn('help','kHelp','hand-heart','secondary')
 const entry=(id,key,val)=>'<label class="kField">'+t(key)+'<input id="k'+id+'" value="'+esc(val||'')+'" dir="ltr" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="80"></label>'
 const single=(key,body,icon,actions)=>intro(key,body,I(icon,32))+actions
 let html=''
 if(isGuardian){
  html=single('kAdult','kAdultCheck','shield-check',next('verified','kVerify','shield-check')+(protectedReturn?btn('deny','kNoPermit','lock-keyhole','secondary'):btn('email','signin','mail','secondary'))+back('cancel','kCancel'))
 }else if(p==='verify'){
  html=single('confirm','demo','shield-check','<p>'+t('notSent')+'</p><label class="kField">'+t('code')+'<input id="kVerify" dir="ltr" autocomplete="one-time-code" inputmode="numeric" maxlength="6"></label><div class="kFeedback" role="alert"></div>'+next('proof','verify','shield-check')+back('cancel','kCancel'))
 }else if(p==='cancelled'){
  html=single('kCancelled','','lock-keyhole',next('retry','kReturn'))
 }else if(p===''||p==='native'){
  html=intro('kWho',native||age!=='early'?'kFirst':'kPick',teen?'':'<img src="../bot0.webp" alt="">')+
  '<div class="kProfiles">'+['Alex','Jordan'].map((n,i)=>'<button type="button" data-k="choose'+i+'">'+art(i)+'<bdi>'+n+'</bdi>'+I('chevron-right',23)+'</button>').join('')+'</div>'+
  (!native?'<div class="kSecond">'+btn('id','kExisting','keyboard')+btn('badge','kBadge','qr-code')+'</div>':'')+btn('email','kAdult','lock-keyhole','quiet')
 }else if(pinPage){
  const title=age==='early'&&['pin','nativepin'].includes(p)?'kHi':{create:'kCreate',confirm:'kRepeat',mismatch:'kCreate',reset:'kReset',nativereset:'kReset',repeat:'kRepeat',different:'kReset'}[p]||'kPin'
  const inside=setup||resetting,id=p==='id'
  html=intro(title,resetting&&p!=='repeat'?'kSet':fixed?'kFixed':'kHint',inside||id?I('lock-keyhole',31):'<span class="kIdentity">'+art(s.who)+'<bdi>'+name+'</bdi></span>',{name})+
   (resetting&&p!=='repeat'?'<p>'+t('kHint')+'</p>':'')+(id?entry('ID','kId',s.id):'')+
   (p==='wrong'?info('kAgain'):['mismatch','different'].includes(p)?info('kNoMatch'):'')+
   '<div class="kFeedback" role="alert"></div><div class="kCode"><input id="kPIN" autocomplete="off" inputmode="numeric" dir="ltr" type="password" aria-label="'+t('kPin')+'" aria-describedby="kCount">'+btn('show','show','eye')+'</div>'+
   '<span id="kCount" class="sr" role="status"></span><div class="kPad" dir="ltr">'+[1,2,3,4,5,6,7,8,9,'erase',0,'done'].map(k=>k==='erase'?btn('erase','','delete','','aria-label="'+t('kErase')+'"'):k==='done'?fixed?btn('clear','kClear','','kSmall'):btn('done','kDone','','primary kSmall'):'<button type="button" data-k="'+k+'">'+k+'</button>').join('')+'</div>'+
   '<div class="kActions">'+(inside?back(setup?'cancelsetup':'cancel','kCancel'):s.gate?myHelp():back('picker',id?'back':'kChange'))+(!inside&&!s.gate?btn('help','kForgot','hand-heart','quiet'):'')+(!fixed?btn('clear','kClear','','quiet'):'')+'</div>'
 }else if(badge){
  html=intro('kBadge','',I('qr-code',34))+(p==='invalid'?info('kBadgeFail'):p==='qr'?info('kPhotoFail'):'')+entry('Badge','kBadgeCode',s.badge)+next('usebadge','signin')+(window.BarcodeDetector&&window.createImageBitmap?btn('qr','kPhoto','qr-code'):'')+back()
 }else if(p==='paused'){
  html=single('kWait','','hand-heart',info('kRetryAt',{time:new Date(s.until[s.who]).toLocaleTimeString(lang,{hour:'numeric',minute:'2-digit'})})+next('help','kHelp','hand-heart')+back('picker','kChange'))
 }else if(['missing','service','offline'].includes(p)){
  html=single(p==='missing'?'kNoPin':p==='offline'?'offline':'kTryLater',p==='offline'?'offlineInfo':'','info',(p==='missing'?'':next('retry','retry','rotate-ccw'))+myHelp()+back())
 }else if(p==='help'){
  html=single('kGive','kNoSend','hand-heart',next('guardian','kAdult','shield-check')+back('retry'))
 }else if(p==='refused'){
  html=single('denied','kNoAccount','shield-check',next('guardian','kAdult','lock-keyhole')+back())
 }else if(p==='adult'){
  html=single('success','', 'shield-check',next('gate','kReturn')+btn('email','signBack'))
 }else if(p==='saved'){
  html=single('kSaved','','circle-check',next('gate','kReturn'))
 }else if(p==='ended'||p==='unsynced'){
  html=single('kEnded',p==='ended'?'kWork':'kUnknown','lock-keyhole',next('retry','kReturn')+myHelp())
 }else if(p==='exit'){
  html=single('kExitTitle','kExitInfo','log-out',next('end','kExitGo','lock-keyhole')+back('study','kReturn'))
 }else{
  html=intro('kStudio',p==='resume'?'kDestination':'kReady',teen?I('house',30):'<img src="../bot0.webp" alt="">')+btn('exit','kExit','log-out','secondary')
 }
 const locale='<select id="kLang" aria-label="'+t('lang')+'">'+Object.entries(window.accessLanguages).map(([id,n])=>'<option value="'+id+'" '+(lang===id?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select>'
 root.innerHTML='<div class="kShell k'+age+'"><div class="kBrand"><img src="../aivo.png" alt="Aivo Learning">'+locale+'</div><div class="kMain">'+html+'</div><div class="kTools">'+[['board','kBoard','messages-square'],['calm','kCalm','leaf'],['scan','kScan','grip']].map(([a,b,i])=>btn(a,b,i,'','aria-pressed="'+!!s[a]+'"')).join('')+'</div><div class="kBoard" '+(s.board?'':'hidden')+'>'+[['kNeed','hand-heart'],['kBreak','leaf'],['kYes','check'],['kNo','hand']].map(([k,i])=>btn('say'+k,k,i)).join('')+'<output role="status"></output></div><p class="kScan" '+(s.scan?'':'hidden')+'>'+t('kScanHow')+'</p></div>'
 const field=$('#kPIN'),idField=$('#kID'),badgeField=$('#kBadge'),proofField=$('#kVerify')
 const inputTarget=proofField||idField||badgeField
 let keys
 if(inputTarget){
  keys=document.createElement('div');keys.className='kKeys';keys.dir='ltr'
  keys.innerHTML=(proofField?['01234','56789']:['ABCDE','FGHIJ','KLMNO','PQRST','UVWXYZ','01234','56789']).map(g=>'<button type="button" data-k="keys'+g+'">'+g[0]+'–'+g.at(-1)+'</button>').join('')+btn('remove','','delete','','aria-label="'+t('kErase')+'"')+'<div class="kChars" hidden></div>'
  inputTarget.closest('label').after(keys)
 }
 const update=()=>{
   $('.kShell').classList.toggle('kCalm',s.calm)
   for(const k of ['board','calm','scan'])$('[data-k="'+k+'"]').setAttribute('aria-pressed',String(s[k]))
   $('.kBoard').hidden=!s.board;$('.kScan').hidden=!s.scan;if(keys)keys.hidden=!s.scan
 }
 update()
 let currentSpeech
 function speak(el){
  if(ctx.proof||!window.speechSynthesis||!window.SpeechSynthesisUtterance)return
  const voice=window.speechSynthesis
  voice.cancel()
  const els=el.matches('.kCaption')?Array.from(el.children):[el]
  let msg=''
  const pieces=[]
  for(const part of els){
   const words=window.Intl?.Segmenter?Array.from(new Intl.Segmenter(lang,{granularity:'word'}).segment(part.textContent),p=>p.segment):part.textContent.split(/(\s+)/u)
   part.replaceChildren()
   for(const w of words){
    const span=document.createElement('span')
    span.textContent=w;part.append(span);pieces.push([msg.length,span]);msg+=w
   }
   msg+=' '
  }
  const u=new SpeechSynthesisUtterance(msg.trim())
  currentSpeech=u;u.lang=lang;u.rate=teen?1:.87
  const clear=()=>pieces.forEach(([,n])=>n.classList.remove('kSpeaking'))
  u.onboundary=e=>{if(currentSpeech!==u)return;clear();pieces.filter(([i])=>i<=e.charIndex).pop()?.[1].classList.add('kSpeaking')}
  u.onend=u.onerror=clear
  voice.speak(u)
 }
 const clean=()=>{s.value='';s.id='';s.badge='';s.first='';s.adult=false;s.authorized=null;s.deny=false}
 function feedback(key){$('.kFeedback').innerHTML=t(key);field.setAttribute('aria-invalid','true');field.focus()}
 function progress(){
  field.value=digits(field.value).slice(0,max)
  $('#kCount').textContent=raw('kCount',{count:field.value.length})
  $('.kFeedback').textContent='';field.removeAttribute('aria-invalid')
 }
 function tryPin(){
  const value=field.value
  if(value.length<4)return feedback(fixed?'kFixed':'kHint')
  if(resetting&&s.adult&&s.authorized===s.who||setup){
   if(resetting&&!native&&p!=='repeat'){s.first=value;return go('repeat')}
   if(p==='repeat'&&s.first!==value){s.first='';return go('different')}
   if(setup&&p!=='confirm'){s.first=value;return go('confirm')}
   if(p==='confirm'&&s.first!==value){s.first='';return go('mismatch')}
   s.pins[s.who]=value;s.until[s.who]=0;s.tries[s.who]=[];clean();return go('saved')
  }
  const id=idField?.value.trim().toUpperCase()
  const i=idField?(id==='ALEX'?0:id==='JORDAN'?1:-1):s.who
  if(i>=0&&s.until[i]>Date.now()&&!idField)return go('paused')
  if(i<0||s.pins[i]!==value||s.until[i]>Date.now()){
   field.value='';progress()
   if(i>=0){
    const now=Date.now(),arr=s.tries[i]=s.tries[i].filter(x=>x>now-600000)
    if(s.until[i]<=now)arr.push(now)
    if(arr.length>=5&&s.until[i]<=now)s.until[i]=now+900000
    if(!idField&&s.until[i]>now)return go('paused')
   }
   if(idField||s.gate)return feedback('kAgain')
   return go('wrong')
  }
  s.who=i;s.tries[i]=[];s.until[i]=0;s.gate=false;clean()
  const dest=s.resume?'resume':'study';s.resume=false;go(dest)
 }
 function input(value){field.value=value;progress();if(fixed&&field.value.length===4)tryPin()}
 if(field){
  field.value=s.value||'';s.value='';progress()
  on(field,'input',()=>input(field.value))
  on(field,'blur',e=>{if(e.relatedTarget?.closest('[data-k="show"]'))return;if(field.type==='text')reveal(false)})
 }
 function reveal(yes){field.type=yes?'text':'password';const b=$('[data-k="show"]');b.innerHTML=I(yes?'eye-off':'eye',22)+'<span>'+t(yes?'hide':'show')+'</span>'}
 function example(){
  if(proofField){proofField.value='135790';proofField.focus()}
  if(badgeField){badgeField.value='SCHOOL42';badgeField.focus()}
  if(idField)idField.value='ALEX'
  if(field){field.focus();input(resetting?'8642':setup?'2468':idField?'2468':s.pins[s.who].slice(0,max))}
 }
 if(proofField)on(proofField,'paste',e=>{
  const code=digits(e.clipboardData?.getData('text')||'')
  if(code.length===6){e.preventDefault();proofField.value=code}
 })
 on(root,'sample',example)
 function language(value){
  if(field)s.value=field.value
  if(idField)s.id=idField.value
  if(badgeField)s.badge=badgeField.value
  ctx.setLang(value)
 }
 on($('#kLang'),'change',e=>language(e.target.value))
 on(root,'click',e=>{
  const b=e.target.closest('button[data-k]');if(!b)return
  const k=b.dataset.k
  if(field&&field.type==='text'&&['board','read','calm','scan'].includes(k))reveal(false)
  if(/^[0-9]$/.test(k))return input(field.value+k)
  if(['calm','board','scan'].includes(k)){
   s[k]=!s[k];update()
   if(k==='calm'&&s.calm&&currentSpeech)window.speechSynthesis?.cancel()
   if(k==='board'&&s.board)$('.kBoard button').focus()
   return
  }
  if(k.startsWith('keys')){
   const chars=$('.kChars');chars.hidden=false
   chars.innerHTML=Array.from(k.slice(4)).map(n=>'<button type="button" data-k="char'+n+'">'+n+'</button>').join('')
   chars.querySelector('button').focus();return
  }
  if(k.startsWith('char')||k==='remove'){
   const value=k==='remove'?inputTarget.value.slice(0,-1):inputTarget.value+k.slice(4)
   inputTarget.value=value.slice(0,inputTarget.maxLength);$('.kChars').hidden=true
   if(proofField&&inputTarget.value.length===6)$('[data-k="proof"]').focus()
   else keys.querySelector('button').focus()
   return
  }
  if(k==='read')return speak($('.kCaption'))
  if(k.startsWith('say')){
   const out=$('.kBoard output');out.textContent=raw(k.slice(3));speak(out);return
  }
  if(k==='show')return reveal(field.type==='password')
  if(k==='done')return tryPin()
  if(k==='clear'||k==='erase')return input(k==='clear'?'':field.value.slice(0,-1))
  if(k==='choose0'||k==='choose1'){s.who=+k.at(-1);return go(s.until[s.who]>Date.now()?'paused':login)}
  if(k==='qr')s.badge=badgeField.value
  if(k==='usebadge'){
   s.badge=badgeField.value
   if(s.badge.trim().toUpperCase()!=='SCHOOL42')return go('invalid')
   clean();s.who=0;return go('study')
  }
  if(k==='picker'||k==='cancelsetup'){clean();return go(picker)}
  if(k==='email'){clean();return ctx.go('email')}
  if(k==='end'){clean();s.aim='home';return go('guardian')}
  if(k==='help'){
   s.byId=p==='id'
   if(p==='id'){
    const typed=idField.value.trim().toUpperCase()
    s.who=typed==='JORDAN'?1:0
    s.unpaired=!['ALEX','JORDAN'].includes(typed)
   }else s.unpaired=false
   s.aim='reset';return go('help')
  }
  if(k==='verified'||k==='deny'){s.aim=protectedReturn?'reset':'home';s.deny=k==='deny';s.authorized=null;s.adult=false;s.first='';return go('verify')}
  if(k==='proof'){
   if(digits(proofField.value)!=='135790'){$('.kFeedback').textContent=raw('wrong');proofField.setAttribute('aria-invalid','true');proofField.focus();return}
   if(s.deny||s.unpaired)return go('refused')
   s.byId=false;s.adult=true;s.authorized=s.who;return go(protectedReturn?(native?'nativereset':'reset'):'adult')
  }
  if(k==='cancel'){clean();return go(protectedReturn?'cancelled':picker)}
  if(k==='retry'&&s.byId)return go('id')
  if(k==='retry')return go(s.until[s.who]>Date.now()?'paused':s.gate?'gate':login)
  go(k)
 })
 let down=null
 on(document,'keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  if(s.scan&&e.code==='Space'){e.preventDefault();if(!e.repeat)down=performance.now();return}
  if(e.target.matches('select,textarea')||e.target.matches('input')&&e.target!==field){
   if(e.key==='Enter'&&e.target===proofField){e.preventDefault();$('[data-k="proof"]').click()}
   else if(e.key==='Enter'&&e.target===badgeField){e.preventDefault();$('[data-k="usebadge"]').click()}
   else if(e.key==='Enter'&&e.target===idField)field.focus()
   return
  }
  if(!field)return
  if(e.target!==field&&digits(e.key).length===1&&e.key.length===1){e.preventDefault();input(field.value+digits(e.key))}
  if(e.target!==field&&e.key==='Backspace'){e.preventDefault();input(field.value.slice(0,-1))}
  if(e.key==='Enter'&&!e.target.closest('button')){e.preventDefault();tryPin()}
 })
 on(document,'keyup',e=>{
  if(!s.scan||e.code!=='Space'||down===null)return
  e.preventDefault();const choose=performance.now()-down>=550;down=null
  const targets=$$('button:enabled,select,input:not(#kPIN)').filter(el=>!el.closest('[hidden]'))
  const i=targets.indexOf(document.activeElement)
  if(choose&&i>=0){
   if(targets[i].tagName==='SELECT'){const n=targets[i];n.selectedIndex=(n.selectedIndex+1)%n.options.length;language(n.value)}
   else targets[i].click()
  }else targets[(i+1)%targets.length]?.focus()
 })
 on(window,'blur',()=>{down=null;if(field)reveal(false)})
 if(!ctx.proof&&!s.calm&&!isGuardian&&!resetting&&!['reset','adult','refused'].includes(p))speak($('.kCaption'))
 return ()=>{ctrl.abort();if(currentSpeech)window.speechSynthesis?.cancel();if(field)field.value=''}
}
window.AccessModules.kid={pages,copy,mount}
})()
