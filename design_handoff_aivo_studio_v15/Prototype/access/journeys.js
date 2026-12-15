const journeys=[
 ['family','New parent','Create a family account','Verify the email and review both consent statements.','house','user-round-plus','#eae2ff','#6130c3'],
 ['school','Teacher','Sign in through school','Use the school email. Return from the school provider.','school','badge-check','#daf4f0','#07695c'],
 ['invite','Therapist','Switch to the invited email','Change accounts and return to the same invitation.','mail-open','arrow-left-right','#ffeacb','#8c4c07'],
 ['kid','Learner · Age 6','Choose a picture and sign in','Choose Alex. Enter 2468 and select Done.','key-round','star','#e3ebff','#284ea2'],
 ['recover','Parent','Recover account access','Request a code and choose a new password.','lock-keyhole-open','check','#f9e2f0','#8b346c'],
 ['inviteexpiredcode','Caregiver · Mobile','Replace an expired code','Request a fresh code and finish the invitation.','smartphone','refresh-cw','#e2f2df','#306331']]
document.querySelector('#cards').innerHTML=journeys.map(([id,role,title,note,glyph,mark,tint,ink])=>'<a target="_top" class="journey" style="--t:'+tint+';--c:'+ink+'" href="./'+(id==='inviteexpiredcode'?'?mode=native&width=390':'')+'#'+id+'"><div class="identity"><span class="art">'+(id==='kid'?'<img src="../bot0.webp" alt="">':ico(glyph,34))+'<span>'+ico(mark,15)+'</span></span><b>'+role+'</b><span class="next">'+ico('arrow-right',21)+'</span></div><h2>'+title+'</h2><p>'+note+'</p></a>').join('')
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=ico(el.dataset.icon,el.classList.contains('well')?26:18))
