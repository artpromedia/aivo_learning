// Every pair of identifier outcomes resolves to a single message key.
// Event names and review notes are for the design review only.
(() => {
  'use strict'
  const copy=window.accessCopy
  const moduleOrder=['en','ar','es','fr','de','pt','zh','ja','ko','hi']
  function lookup(locale,key){
    if(!key.includes('.'))return copy[locale]?.[key]
    const [area,id]=key.split('.')
    const values=window.AccessModules?.[area]?.copy?.[id]
    return (Array.isArray(values)?values[moduleOrder.indexOf(locale)]:values?.[locale])??window.accessExtra?.[area]?.[id]?.[locale]
  }
  const byId=id=>document.getElementById(id)
  const language=byId('wLang'),group=byId('wGroup'),body=byId('wBody'),count=byId('wCount')
  const url=new URL(location.href)
  const rows=[
   ['Email entry','Sign-in request','codeInfo','For an email code request, repeat only the address the person typed. Keep the response identical if the address has no account.'],
   ['Email entry','Family sign-up','codeInfo','Use the same check-email message when the address is new or already in use. Do not suggest switching flows because of a lookup result.'],
   ['Email entry','Password reset request','codeInfo','Use the same conditional wording for a reset code. Only the person with access to the mailbox can continue verification.','Password-screen entry'],
   ['Email entry','Email link','linkInfo','This wording is reserved for a link flow. It does not establish that links are enabled or verified in this environment.','Dormant design'],
   ['Email entry','Invalid email format','invalid','Validate the format of the typed value. A valid but unfamiliar address must pass the same format check.'],
   ['Email entry','Email did not arrive','supportInfo','Offer the same troubleshooting steps to everyone who cannot find a message.'],
   ['Codes','New email code requested','resent','Use after a resend request. Avoid promising that the message arrived.'],
   ['Codes','Resend suppressed','resent','Use the same response if the service silently suppresses the request. A confirmed provider limit has its own retry rule.'],
   ['Codes','Resend waiting period','wait','Use only when the active flow already specifies this wait. Never derive a delay from account status.'],
   ['Codes','Incomplete code','short','Check the number of digits locally. Keep the entered digits available for correction.'],
   ['Codes','Wrong or unconfirmed code','wrong','Apply to email, reset and text codes. Use this if the service cannot distinguish a wrong code from an expired one.'],
   ['Codes','Confirmed code expiry','expired','Use only if the challenge itself independently establishes expiry. If expiry would disclose account status, use the unconfirmed-code message.'],
   ['Credentials','Email and password mismatch','mismatch','Use the same error for an unknown address, an incorrect password or a combination that cannot be verified.'],
   ['Credentials','Password rule failed','rejected','Show only when password rules are available for this step. Avoid disclosing whether a previous password or profile exists.'],
   ['Phone','Text code request','smsInfo','For a phone sign-in or verification code, use the same message whether the number is recognized or unfamiliar. Show only an available method.','Where enabled'],
   ['Phone','Text code resend','smsInfo','Keep the phone-specific wording if delivery is suppressed. The general wrong-code and expiry rules still apply.','Where enabled'],
   ['Phone','Number format guidance','phoneInfo','Use the entered country and number format. Never reveal whether a number is registered.','Where enabled'],
   ['Service conditions','Email delivery issue','codeService','Use only for an independently confirmed channel problem. A rejected recipient or suppressed email uses the ordinary request response.'],
   ['Service conditions','Text delivery issue','smsService','Describe a confirmed text service problem. Offer another available method without disclosing details about a number.','Where enabled'],
   ['Service conditions','Provider or passkey unavailable','unavailable','Show after an offered method fails. Omit unavailable choices from the initial menu. Do not disclose whether a specific credential is registered.'],
   ['Service conditions','Too many tries · HTTP 429','limited','Use the retry time returned by the service. Never invent a time or derive one from an account lookup.'],
   ['Service conditions','No confirmed retry time','errorInfo','When the service provides no safe time to display, keep the existing retry restrictions and omit any estimated time.'],
   ['Service conditions','Offline','offline offlineInfo','Use only when the device is offline and entries remain available. Never blame the person or their account.'],
   ['Service conditions','Sign-in callback could not finish','errorInfo','Keep internal provider codes, addresses, membership and redirect details out of the user message.'],
   ['Organization and session','Organization sign-in','schoolInfo','Show only when public organization routing or an explicit choice establishes the sign-in path independently of membership.'],
   ['Organization and session','Unrecognized domain or unavailable route','school.scNone','When an attempted school method cannot continue, keep the message about the method. Do not identify an individual, school affiliation or account from the address.'],
   ['Organization and session','Expired session','session again','Use the device’s own session state. Do not name a learner or an account. A session ending is separate from a code expiring.'],
   ['Organization and session','Session moved','elsewhere again','Only show this for a confirmed change to the current session. Never show it as an email or phone lookup result.','Verified session only'],
   ['Organization and session','Paused access','paused helpInfo','Only show this after identity and access status are established. Before verification, use the neutral method or credential message.','Verified session only'],
   ['Organization and session','Access denied','denied helpInfo','Show only after verification. Withhold learner names, roles and protected resources.','Verified session only'],
   ['Organization and session','Workspace did not open','restore','After verification, offer a way to retry. Keep organization data and internal routing details out of the error.','Verified session only'],
   ['Recovery and security','Reset through recovery help','recover.rcaresetInbox','At the recovery menu, show the same prompt after discovery whether the email is known, unknown or the send is suppressed. The separate password-screen entry uses the shared email-code prompt.'],
   ['Recovery and security','Replacement code requested','recover.rcaresent','Use the same notice for a normal resend and a silently suppressed one.'],
   ['Recovery and security','No matching challenge','recover.rcabadCode','Use the same result for a failed V2 code, a suppressed send, and a missing or superseded attempt. Do not name the cause.'],
   ['Recovery and security','Backup code without a challenge','recover.rccrestartTitle recover.rccrestartBody','The current browser has no pending factor challenge. Restart sign-in without checking or describing the person’s enrollment.'],
   ['Recovery and security','New password rejected','recover.rcapasswordError','Show only after the reset proof. Keep the new password available for correction.','After proof'],
   ['Recovery and security','Review requested without a session','recover.rcsession recover.rcagain','Request sign-in before sending a review. Keep the contact option available and show no request receipt.'],
   ['Recovery and security','Review submission failed','recover.rcvrequestFailed','A provider or network failure is independent of whether anyone has an account. Do not invent a support reference.'],
   ['Recovery and security','Recovery phone confirmation','recover.rcsverifySent','Only use a number the signed-in adult submitted, masked to its ending, after a challenge is issued. This number cannot be used to sign in.','Verified session only'],
   ['Recovery and security','Additional check failed','recover.rcmincorrect','Give the same retry instruction for a failed authenticator or backup code within the verified adult session.','Verified session only'],
   ['Recovery and security','Saved contact unchanged','recover.rcsactionFailed','Report that the action failed. Do not infer that someone else owns the number. Keep the previous contact until replacement succeeds.','Verified session only'],
   ['Recovery and security','Support handoff','recover.rcrsupportBody','Make support available independently of the address or any sign-in method. Never request a secret as part of the handoff.'],
   ['School and legacy entry','School provider cancelled','school.scCancel','Cancellation describes the provider interaction. It says nothing about the person or their role.'],
   ['School and legacy entry','School provider unavailable','school.scFailed','Show only for a known channel failure. Do not suggest that the school rejected an individual.'],
   ['School and legacy entry','Legacy credential mismatch','school.scMismatch','Use one message for unknown email, incorrect password and an unverified combination. Do not suggest a role or ask someone to register instead.'],
   ['School and legacy entry','Legacy password reset link','school.scResetSent','Keep the same conditional response regardless of whether a reset link can be sent.'],
   ['School and legacy entry','Registration and verification','school.scLink','Show this instruction on the verification screen without claiming delivery. Legacy duplicate registration still has a distinct server response.','Service gap'],
   ['School and legacy entry','Verification email resent','school.scRequested','Use the same words after resend for unknown, already verified and pending email addresses.'],
   ['School and legacy entry','Verification link invalid or missing','school.scBadLink','Describe the link. Do not infer whether the email was verified elsewhere or a profile exists.'],
   ['School and legacy entry','Verification on another device','school.scVerified school.scAnother','Only a confirmed token result can show this state. The other device must still sign in.','Verified link only'],
   ['School and legacy entry','Access review','school.scReview school.scReviewInfo','Use one review message for every collision type. No list of possible accounts, matching profiles, or organizations.','After proof'],
   ['School and legacy entry','Workspace pending','school.scPending school.scPendingInfo','The verified identity has no authorized destination yet. Do not expose the administrative reason or any unrelated memberships.','Verified session only'],
   ['Invitations and codes','Private invitation','invite.ivVerify invite.ivPrivate','Before proof, ask the adult to use the invited email. Do not show the learner or private team details.'],
   ['Invitations and codes','Signed in with a different address','invite.ivMismatch invite.ivPrivate','Compare the current verified session with a validated invitation. Do not confirm whether the invited address has registered.','Invitation context only'],
   ['Invitations and codes','Team recipient mismatch','invite.ivOther invite.ivPrivate','The invitation and current identity do not match. Keep learner details hidden and allow switching accounts.','Invitation context only'],
   ['Invitations and codes','Invitation email challenge','codeInfo','Use the entered or invitation-bound email only. The same check-email prompt applies to recipient setup and returning recipients.'],
   ['Invitations and codes','Wrong invitation code','wrong','Keep the same failure message even when no valid challenge exists.'],
   ['Invitations and codes','Expired caregiver code','expired','Only show confirmed expiry for the native challenge. Never infer expiry from an unknown identifier.'],
   ['Invitations and codes','Resent caregiver code','resent','Avoid confirming that the invitation email has an account or that the message was delivered.'],
   ['Invitations and codes','Unknown invitation status','invite.ivUnavailable invite.ivContact','When no reliable token-specific reason is available, keep the message general. Do not identify the recipient.'],
   ['Invitations and codes','Expired link','invite.ivGone','The invitation itself must have a confirmed expiry. This state says nothing about the recipient’s account.','Token status only'],
   ['Invitations and codes','Used link','invite.ivUsed','Use only for a confirmed consumed invitation. Never identify who used the link.','Token status only'],
   ['Invitations and codes','Withdrawn link','invite.ivWithdrawn','Use only for a confirmed withdrawal. Do not expose who withdrew it or why.','Token status only'],
   ['Invitations and codes','Invalid link','invite.ivInvalid','Describe the invitation token without revealing any organization or learner information.'],
   ['Invitations and codes','Request for another invitation','invite.ivRequest','Acknowledge only a received request. Do not claim an invitation was sent or identify its destination.'],
   ['Invitations and codes','Invalid, expired or used voucher','invite.ivBad','Use the same refusal when the redemption service does not expose separate reasons. Do not disclose another person’s use of the code.'],
   ['Learner access','Learner ID or PIN mismatch','kid.kAgain','Keep the wording identical whether the ID, PIN or combination failed. Do not expose which part matched.'],
   ['Learner access','School badge not accepted','kid.kBadgeFail','Give one next step for an unknown or rejected badge. Show no learner or school identity.'],
   ['Learner access','Repeated PIN attempts','kid.kWait kid.kRetryAt','Use a retry time only for an existing device profile with a confirmed wait. The learner can still get an adult.','Recognized device only'],
   ['Learner access','PIN service unavailable','kid.kTryLater','Describe only the service interruption. An unknown learner ID uses the ordinary mismatch message.'],
   ['Learner access','Adult cannot reset a PIN','kid.kNoAccount','Only after adult verification, explain that a different adult is needed. Do not name a guardian.','Verified adult only']
  ]
  const escape=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const langs=['en','es','fr','de','pt','zh','ja','ko','ar','hi'].filter(k=>copy&&Object.hasOwn(copy,k))
  if(!langs.length){count.textContent='The message catalog could not load. Reload this page.';return}
  const nativeName=code=>{try{return new Intl.DisplayNames([code],{type:'language'}).of(code)}catch{return code}}
  const option=(select,key,title)=>{
   const node=document.createElement('option')
   node.value=key;node.textContent=title
   if(select===language){node.lang=key;node.dir=key==='ar'?'rtl':'ltr'}
   select.append(node)
  }
  langs.forEach(code=>option(language,code,nativeName(code)))
  const requested=url.searchParams.get('lang')
  language.value=langs.includes(requested)?requested:'en'
  const groups=new Set(rows.map(r=>r[0]))
  groups.forEach(g=>option(group,g,g))
  if(groups.has(url.searchParams.get('group')))group.value=url.searchParams.get('group')
  function render(){
   const lang=language.value
   const records=rows.filter(r=>!group.value||r[0]===group.value)
   const missing=new Set()
   body.innerHTML=records.map(([category,event,source,rule,tag])=>{
    const keys=source.split(' ')
    const wording=keys.map(k=>{
     const localized=lookup(lang,k)
     if(!localized)missing.add(k)
     const title=localized||lookup('en',k)
     const loc=localized?lang:'en'
     const content=title?escape(title).replace(/\{[A-Za-z0-9_]+\}/g,key=>'<bdi dir="ltr">'+key+'</bdi>'):''
     return (content?'<p lang="'+loc+'" dir="'+(loc==='ar'?'rtl':'ltr')+'">'+content+'</p>':'')+
       (!localized?'<div class="wMissing">'+(title?'English fallback for this translation.':'Message missing from the catalog.')+'</div>':'')
    }).join('')
    return '<tr role="row"><th role="rowheader" scope="row"><small>'+escape(category)+'</small>'+escape(event)+(tag?'<br><span class="wTag">'+escape(tag)+'</span>':'')+'</th><td role="cell">'+wording+keys.map(k=>'<code>'+escape(k)+'</code>').join('')+'</td><td role="cell">'+escape(rule)+'</td></tr>'
   }).join('')
   count.textContent=records.length+' of '+rows.length+' events · '+nativeName(lang)+(missing.size?' · Missing translations for '+missing.size+' keys':'')
   byId('wHome').href='./?lang='+encodeURIComponent(lang)
  }
  const change=()=>{
   url.searchParams.set('lang',language.value)
   if(group.value)url.searchParams.set('group',group.value)
   else url.searchParams.delete('group')
   history.replaceState(null,'',url)
   render()
  }
  language.addEventListener('change',change)
  group.addEventListener('change',change)
  render()
})()
