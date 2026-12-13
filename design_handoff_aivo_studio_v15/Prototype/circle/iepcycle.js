/* J3 · A single fictional review, with projections for each participant.
   No consent, document, signature or performance record is sent to a service. */
(() => {
 'use strict'
 const names={parent:['Parent','user-round'],teacher:['Teacher','graduation-cap'],therapist:['Therapist','message-circle'],caregiver:['Caregiver','heart-handshake'],learner:['Learner','book-open']}
 const icon=(k,n=19)=>window.ico(k,n)
 const button=(act,label,key='',cls='',extra='')=>'<button type="button" data-j3="'+act+'" class="'+cls+'" '+extra+'>'+(key?icon(key):'')+label+'</button>'
 const next=(act,label,key='')=>button(act,label,key,'primary')
 const group=(...items)=>'<div class="icBtns">'+items.join('')+'</div>'
 const tag=(label,key='')=>'<span class="pale">'+(key?icon(key,16):'')+label+'</span>'
 const para=x=>'<p>'+x+'</p>'
 const note=x=>'<p class="subtle">'+x+'</p>'
 const tip=(title,body,cls='')=>'<div class="icNote '+cls+'"><strong>'+title+'</strong>'+para(body)+'</div>'
 const card=(title,key,body)=>'<section class="sheet icCard"><div class="icTitle">'+icon(key,23)+'<h2 tabindex="-1">'+title+'</h2></div>'+body+'</section>'
 const fresh=()=>({lang:'en',stage:'inputs',version:3,teacher:null,therapist:null,interpreter:false,proposal:0,feedback:0,decision:'',signed:false,active:false,provided:false,reported:false,history:[],back:'parent'})
 const roleName=(id,es)=>es?({teacher:'Docente',therapist:'Terapeuta',caregiver:'Persona de apoyo',parent:'Familia',learner:'Estudiante'})[id]:names[id][0]
 const docs={parent:'Maya Chen',teacher:'Sam Rivera',therapist:'Casey Lee'}
 const stepIndex={inputs:0,draft:1,meeting:2,notice:3,signed:3,school:4,scheduled:4,live:5,done:6,declined:3}
 function mount(root,ctx) {
  const name=ctx.person==='Jordan'?'Jordan':'Alex',alex=name==='Alex'
  const bank=ctx.state.iepcycle??={}
  let d=bank[name]??=fresh()
  const actor=Object.hasOwn(names,ctx.actor)?ctx.actor:'parent',parent=actor==='parent',provider=['teacher','therapist'].includes(actor)
  const shared=ctx.shared??{}, active=shared.iepActive??={}
  const host=document.createElement('div')
  const stop=new AbortController()
  let temp='',chosen=actor==='learner'?d.practice||'':'',draft=0,outline=false,spoken='',played=false,holding=false
  const spanish=()=>parent&&d.lang==='es',t=(a,b)=>spanish()?b:a
  const version=(v=d.version)=>t('Version ','Versión ')+v
  const situation=()=>d.stage==='declined'?t('Current plan unchanged','El plan actual sigue igual'):d.active?t('In use','En uso'):t('Under review','En revisión')
  const event=(en,es)=>d.history.unshift({en,es,v:d.version})
  const go=(stage,en,es)=>{d.stage=stage;if(en)event(en,es);temp='';render()}
  const roleButton=(k,primary=false)=>button('as-'+k,t('View as ','Ver como ')+roleName(k,spanish()).toLowerCase(),names[k][1],primary?'primary':'')
  const demo=()=>note(t('Fictional example. Nothing is sent or signed legally.','Ejemplo ficticio. No se envía nada ni se firma ningún documento legal.'))
  const back=()=>button('back',t('Go back','Volver'),'arrow-left')
  const goal=()=>alex?t('Find the main idea of a short report without a hint in five of six tries.','Encontrar la idea principal de un informe breve sin pistas en cinco de seis intentos.'):t('Read words with “ai” and “ay” independently in five of six tries.','Leer palabras con «ai» y «ay» sin ayuda en cinco de seis intentos.')
  const current=()=>alex?t('Show one short section at a time. Let Alex listen to the instructions and point to a sentence.','Mostrar una sección breve a la vez. Alex puede escuchar las instrucciones y señalar una oración.'):t('Offer concert notes and sound tiles. Jordan can use a keyboard.','Ofrecer apuntes de conciertos y fichas de sonidos. Jordan puede usar un teclado.')
  const proposal=(n=d.proposal)=>alex?(n?t('Offer a picture outline on request during reading.','Ofrecer un esquema visual durante la lectura cuando Alex lo pida.'):t('Offer a picture outline before Alex reads each new report.','Ofrecer un esquema visual antes de que Alex lea cada informe nuevo.')):(n?t('Offer a replay of the sound on request during word building.','Ofrecer la repetición del sonido cuando Jordan la pida al formar palabras.'):t('Offer a replay of the sound before Jordan builds each word.','Ofrecer la repetición del sonido antes de que Jordan forme cada palabra.'))
  const observations=who=>who==='teacher'?[
   alex?t('Alex used the report heading to explain the topic.','Alex usó el título del informe para explicar el tema.'):t('Jordan read “train” independently in a concert schedule.','Jordan leyó «train» sin ayuda en un horario de conciertos.'),
   alex?t('Alex asked me to show the instructions again.','Alex me pidió que volviera a mostrar las instrucciones.'):t('Jordan asked to hear the word again.','Jordan pidió volver a escuchar la palabra.'),
   t('I have not observed the skill in class yet.','Aún no he observado esta habilidad en clase.')
  ]:[
   alex?t('Alex chose a picture to explain the topic.','Alex eligió una imagen para explicar el tema.'):t('Jordan used sound tiles after listening to a word.','Jordan usó fichas de sonidos después de escuchar una palabra.'),
   t(name+' asked for a pause before trying again.',name+' pidió una pausa antes de intentarlo de nuevo.'),
   t('I have not observed the skill in a session yet.','Aún no he observado esta habilidad en una sesión.')
  ]
  const observed=role=>d[role]===null?t('Waiting for input','Esperando información'):observations(role)[d[role]]
  const both=()=>d.teacher!==null&&d.therapist!==null
  const supportLabel=()=>t('Current support','Apoyo actual')
  function metrics(later=false){
   const n=(alex?3:4)+(later?1:0)
   const rows=[[t('Did it alone','Sin ayuda'),n],[t('With a prompt','Con una pista'),5-n],[t('Was shown how','Con una demostración'),1]]
   return '<div class="icMetrics">'+para(t(name+' worked independently in '+n+' of 6 tries.',name+' trabajó sin ayuda en '+n+' de 6 intentos.'))+
    '<table><caption>'+t('Measured in Studio · ','Medición de Studio · ')+(later?t('Jan 4–8, 2027','4–8 ene 2027'):t('Dec 3–9, 2026','3–9 dic 2026'))+'</caption><thead><tr><th scope="col">'+t('Help used','Ayuda recibida')+'</th><th scope="col">'+t('Tries','Intentos')+'</th></tr></thead><tbody>'+rows.map(([l,c])=>'<tr><th scope="row">'+l+'</th><td>'+c+'</td></tr>').join('')+'</tbody></table></div>'
  }
  const after=()=>metrics(true)+note(t('One more independent attempt than in December. These examples cannot tell us what caused the change.','Hubo un intento más sin ayuda que en diciembre. Estos ejemplos no explican la causa del cambio.'))
  const now=()=>tip(supportLabel(),current()+(d.active?' '+proposal():''))
  const familyGoal=()=>tip(t('Reading goal','Meta de lectura'),goal())
  const reviewCopy=()=>tag(version()+' · '+t('Reading','Lectura'),'file-text')+tip(t('Proposed support','Apoyo propuesto'),proposal(),'accent')+note(t('The reading goal and existing supports stay the same.','La meta de lectura y los apoyos actuales se mantienen.'))
  const cycle=()=>card(t('Plan history','Historial del plan'),'history',
    '<ol class="icHistory">'+d.history.map(e=>'<li><strong>'+version(e.v)+'</strong> · '+e[spanish()?'es':'en']+'</li>').join('')+
    '<li><strong>'+version(2)+'</strong> · '+t('In use since Nov 2, 2026','En uso desde el 2 nov 2026')+'</li></ol>')
  function trail(){
   const items=[t('Team input','Aportes del equipo'),t('Family review','Revisión familiar'),t('Meeting','Reunión'),t('Family decision','Decisión familiar'),t('School confirmation','Confirmación escolar'),t('In use','En uso'),t('Progress report','Informe de progreso')]
   const index=stepIndex[d.stage]
   return '<ol class="icTrack" aria-label="'+t('Plan progress','Avance del plan')+'">'+items.map((label,i)=>{
    const done=i<index||i===index&&['done','declined'].includes(d.stage)
    const status=done?t('Complete','Completado'):i===index?t('Current','Actual'):t('Later','Después')
    return '<li '+(i===index?'aria-current="step"':'')+' class="'+(done?'isDone':i===index?'isNow':'')+'">'+icon(done?'circle-check':i===index?'circle-dot':'circle',17)+'<span class="sr">'+status+'. </span>'+label+'</li>'
   }).slice(0,d.stage==='declined'?4:7).join('')+'</ol>'
  }
  function side(){
   return '<aside class="icAside">'+card(t('Reading goal','Meta de lectura'),'book-open',para(goal())+metrics()+(d.reported||d.followup?'':note(t('January follow-up · Not measured yet.','Seguimiento de enero · Aún sin medir.')))+now())+
    (parent?cycle():'')+'</aside>'
  }
  const option=(i,label)=>button('pick-'+i,label,i===draft?'circle-check':'circle','icOption','aria-pressed="'+(i===draft)+'"')
  function professional(){
   const teacher=actor==='teacher'
   if(d[actor]===null){
    if(temp==='confirmInput')return card('Review your input','clipboard-check',tag(docs[actor]+' · Adult report')+para(observations(actor)[draft])+note('For the school review team and the family. Your submission stays separate from measured results.')+group(back(),next('saveInput','Confirm example input','check')))
    return card('What have you observed?','clipboard-list',tag(docs[actor]+' · '+(teacher?'Classroom':'Assigned session'))+
      para('The school team requested input on '+name+'’s reading goal. Choose the observation that fits this example.')+
      '<div class="icList" role="group" aria-label="Example observation">'+observations(actor).map((o,i)=>option(i,o)).join('')+'</div>'+note('Only this contribution will be shared with the team and family. Leave private notes out.')+group(next('reviewInput','Review input','arrow-right')))
   }
   const mine=tip('Your submitted observation',observed(actor))+note('Adult report · '+docs[actor]+' · Dec 9, 2026')
   if(!d.active){
    return card(d.stage==='declined'?'Keep the current support':'Your input is recorded','file-check-2',
     mine+tip('Classroom status',d.stage==='declined'?'No change will take effect. Continue the current approach.':'Continue the current support. No change is in effect.')+
     (['draft','meeting','notice','signed','school','scheduled'].includes(d.stage)?tip('Shared draft · Reading only',proposal())+note('The next review is with the family and the school team.'):'')+
     group(roleButton('parent',true)))
   }
   if(teacher&&temp==='delivery'){
    return card('Review the classroom record','clipboard-check',tag('Sam Rivera · Dec 16, 2026')+para(proposal())+note('Confirm that you offered this support in the example lesson. The learner can choose whether to use it.')+group(back(),next('provided','Confirm support provided','check')))
   }
   if(teacher&&temp==='reviewReport'){
    return card('Review the progress report','file-text',familyGoal()+after()+tip('Classroom record · Sam Rivera','The support was offered on Dec 16. This is an adult report.')+note('Shared with Maya Chen and the assigned reading team in this example.')+group(back(),next('release','Confirm report sharing','check')))
   }
   return card('Reading support in use','book-open-check',tag('Effective Dec 16, 2026','circle-check')+para(proposal())+
    (teacher?(d.provided?tip('Recorded by Sam Rivera','Support offered on Dec 16, 2026. This is an adult report.'):group(next('delivery','Record support provided','clipboard-check'))):note('Use the shared support in the assigned reading session.'))+
    (d.reported?after():d.followup&&teacher?after()+group(next('reviewReport','Review progress report','file-text')):note('Follow-up practice · Not measured yet.')+(teacher&&d.provided?group(button('followup','Show January practice example','calendar-days')):''))+
    group(roleButton('learner'),roleButton('parent'))+'<details><summary>Your submission</summary>'+mine+'</details>')
  }
  function decisionPanel(){
   const yes=chosen==='agree'
   return card(t('Review your decision','Revisa tu decisión'),'clipboard-check',reviewCopy()+tip(yes?t('I agree','Acepto'):t('I decline','No acepto'),yes?t('You give permission for this version. The example signature and school confirmation are separate steps.','Das permiso para esta versión. La firma de práctica y la confirmación escolar son pasos separados.'):t('The change will not take effect. The current supports remain available. You can request a revision.','El cambio no entrará en vigor. Se mantienen los apoyos actuales. Puedes solicitar una revisión.'))+demo()+group(back(),next('decide',yes?t('Confirm agreement','Confirmar aceptación'):t('Confirm decline','Confirmar rechazo'),'check')))
  }
  function family(){
   if(temp==='decision')return decisionPanel()
   if(temp==='signature')return card(t('Review your practice signature','Revisa tu firma de práctica'),'pen-line',reviewCopy()+tip('Maya Chen · '+t('I agree','Acepto'),t('Your signature applies to this version only. A revision requires a new review.','Tu firma se aplica solo a esta versión. Los cambios requieren otra revisión.'))+demo()+group(back(),next('sign',t('Confirm practice signature','Confirmar firma de práctica'),'pen-line')))
   if(temp==='revision')return card(t('Request another version','Solicitar otra versión'),'file-pen-line',tip(t('Ask the team to consider','Pedir al equipo que considere'),proposal(1-d.proposal))+note(t('The example team will return a new draft. All previous responses stay with the earlier version.','El equipo de ejemplo devolverá otro borrador. Las respuestas previas se quedan con la versión anterior.'))+group(back(),next('revise',t('Confirm example request','Confirmar solicitud de ejemplo'))))
   switch(d.stage){
    case 'inputs':return card(t('Gather input for the plan','Reunir aportes para el plan'),'users',para(t('On December 9, the school team requested observations for '+name+'’s Individualized Education Program (IEP). It describes the goal and how the school will help.','El 9 de diciembre, el equipo escolar pidió observaciones para el Programa de Educación Individualizada (IEP) de '+name+'. El plan describe la meta y los apoyos de la escuela.'))+
      ['teacher','therapist'].map(k=>'<div class="icPerson"><div class="icIcon">'+icon(names[k][1],24)+'</div><div><strong>'+docs[k]+' · '+roleName(k,spanish())+'</strong>'+para(observed(k))+'</div>'+roleButton(k)+'</div>').join('')+
      (both()?tip(t('Both reports are ready','Ya están los dos informes'),t('The school team can prepare the draft. These observations stay separate from Studio results.','El equipo escolar puede preparar el borrador. Las observaciones se separan de los resultados de Studio.'))+group(next('draft',t('Show the team’s draft','Ver el borrador del equipo'),'file-text')):note(t('Open each contributor’s view to respond. Your current plan stays in place.','Abre la vista de cada colaborador para responder. Se mantiene el plan actual.'))))
    case 'draft':return card(t('Review the school draft','Revisar el borrador escolar'),'file-text',reviewCopy()+
      para(t('An accommodation is a change in how a learner takes part. The team wants to check whether this helps '+name+' work independently.','Una adaptación cambia la forma de participar. El equipo quiere saber si este apoyo ayuda a '+name+' a trabajar sin ayuda.'))+
      tip(t('Teacher report','Informe docente'),observed('teacher'))+tip(t('Therapist report','Informe del terapeuta'),observed('therapist'))+
      group(button('revision',t('Ask for changes','Solicitar cambios')),next('meeting',t('Prepare for the meeting','Preparar la reunión'),'calendar-days')))
    case 'meeting':return card(t('Meet with the team','Reunión con el equipo'),'calendar-days',tag(t('Dec 11, 2026 · School review','11 dic 2026 · Revisión escolar'))+para('Maya Chen · Sam Rivera · Casey Lee')+reviewCopy()+
      button('interpreter',d.interpreter?t('Interpreter requested','Intérprete solicitado'):t('Request an interpreter','Solicitar intérprete'),d.interpreter?'circle-check':'languages','icOption','aria-pressed="'+d.interpreter+'"')+
      tip(t('Meeting agenda','Temas de la reunión'),t('Compare the two reports. Discuss when to offer help and how to check progress.','Comparar los dos informes. Acordar cuándo ofrecer ayuda y cómo revisar el progreso.'))+note(t('Preview a meeting where the team keeps the goal and recommends the support shown above.','Simula una reunión en la que el equipo mantiene la meta y propone el apoyo indicado.'))+
      group(button('revision',t('Request a revision','Pedir otra versión')),next('notice',t('Show meeting outcome','Ver resultado de la reunión'))))
    case 'notice':return card(t('Family notice and consent','Aviso y consentimiento familiar'),'mail',reviewCopy()+
      para(t('The team met on December 11. It recommends this support to help '+name+' read more independently. The next check would be in January.','El equipo se reunió el 11 de diciembre. Recomienda este apoyo para que '+name+' lea con mayor independencia. La siguiente revisión sería en enero.'))+
      tip(t('Your options','Tus opciones'),t('Consent means giving permission. You may agree, decline, keep the current plan or ask for a change. You can return later.','Dar tu consentimiento significa dar permiso. Puedes aceptar, no aceptar, mantener el plan actual o pedir un cambio. Puedes volver más tarde.'))+
      '<div class="icEqual">'+button('agree',t('I agree','Acepto'))+button('decline',t('I decline','No acepto'))+'</div>'+group(button('revision',t('Ask for a change','Pedir un cambio')),button('later',t('Decide later','Decidir más tarde')))+demo())
    case 'declined':return card(t('The current plan stays in place','Se mantiene el plan actual'),'circle-check',tag(version()+' · '+t('Declined','No aceptada'))+para(t('No new support will take effect. The school team sees only the implementation status.','No se aplicará un apoyo nuevo. El equipo escolar solo ve el estado de aplicación.'))+group(button('revision',t('Request another version','Solicitar otra versión')),roleButton('learner')))
    case 'signed':return card(t('Permission recorded','Permiso registrado'),'clipboard-check',reviewCopy()+para(t('The current plan stays in place while you review the practice signature.','Se mantiene el plan actual mientras revisas la firma de práctica.'))+group(button('revision',t('Ask for changes','Pedir cambios')),next('signature',t('Review signature','Revisar firma'),'pen-line')))
    case 'school':return card(t('Waiting for the school','Esperando a la escuela'),'clock',tag(version()+' · '+t('Signed by Maya Chen','Firma de Maya Chen'))+para(t('The school must confirm the same version. No classroom support has changed.','La escuela debe confirmar la misma versión. No se ha cambiado ningún apoyo en clase.'))+demo()+group(button('revision',t('Ask for changes','Pedir cambios')),next('school',t('Show school confirmation','Ver confirmación escolar'))))
    case 'scheduled':return card(t('Ready for December 16','Todo listo para el 16 de diciembre'),'calendar-days',tip(version()+' · '+t('Confirmed by the school','Confirmada por la escuela'),proposal())+para(t('The school’s example signer, Dana Park, confirmed this version on December 14. The current supports continue until the effective date.','Dana Park, representante de la escuela en este ejemplo, confirmó esta versión el 14 de diciembre. Los apoyos actuales continúan hasta la fecha de inicio.'))+note(t('The next action simulates the school marking the plan as effective. It does not change a real plan.','El siguiente paso simula la entrada en vigor del plan en la escuela. No modifica ningún plan real.'))+group(next('effective',t('Preview the effective date','Simular la fecha de inicio'),'calendar-check')))
    case 'live':return card(t('The new support is in use','El nuevo apoyo está en uso'),'circle-check',tag(version()+' · '+t('Dec 16, 2026','16 dic 2026'))+para(proposal())+
       tip(t('Classroom record','Registro de clase'),d.provided?t('Sam Rivera recorded that the support was offered on December 16.','Sam Rivera registró que se ofreció el apoyo el 16 de diciembre.'):t('The teacher has not recorded delivery yet.','El docente aún no ha registrado que se ofreció el apoyo.'))+
       note(t('The next report is due in January. The teacher can share it after the follow-up activity.','El próximo informe es en enero. El docente puede compartirlo después de la actividad de seguimiento.'))+group(roleButton('learner'),roleButton('teacher',true)))
    case 'done':return card(t('January progress report','Informe de progreso de enero'),'chart-column',tag(t('Shared by Sam Rivera · Jan 8, 2027','Compartido por Sam Rivera · 8 ene 2027'))+after()+tip(t('Classroom observation','Observación en clase'),t('Sam offered the agreed support on December 16. This record is separate from the learner’s results.','Sam ofreció el apoyo acordado el 16 de diciembre. Este registro se guarda separado de los resultados del estudiante.'))+group(roleButton('learner'),button('exit',t('All journeys','Todos los recorridos'),'arrow-left')))
   }
  }
  const sentence=()=>alex?'Read one section. You can point to a sentence.':'Move the sounds to build the word “train”.'
  function learner(){
   const top='<div class="icTutor"><div><img src="../aivo.png" width="100" alt="Aivo Learning"><strong>Sage · Reading</strong></div>'+button('leaveLearner','Back to review','arrow-left')+'</div>'
   const pictures=[['bot','Our robot'],['wrench','A repair'],['flag','The show']]
   const outlineArt='<div class="icOutline">'+pictures.map(([key,title])=>'<span>'+icon(key,39)+title+'</span>').join('')+'</div>'
   const added=!d.active?'':(alex?group(button('outline',outline?'Hide pictures':'Show pictures','images','','aria-expanded="'+outline+'"'))+(outline?outlineArt:''):group(button('sound','Replay the sound','volume-2'))+note('“ai” sounds like the “a” in “day”.'))
   const passage=['Our team fixed the robot before the show.','A wheel came loose.','We put the wheel back.']
   const action=alex?'<div class="icList">'+passage.map((l,i)=>button('mark-'+i,l,chosen===String(i)?'highlighter':'','icOption','aria-pressed="'+(chosen===String(i))+'"')).join('')+'</div>':'<div class="icList"><div class="icWord" aria-label="Your word">'+(chosen||'Choose a sound')+'</div>'+group(...['ai','n','tr'].map(k=>button('soundtile-'+k,k,'','','aria-pressed="'+chosen.includes(k)+'"')),button('clear','Start over','rotate-ccw'))+'</div>'
   return '<div class="icLearner">'+top+'<section class="sheet icCard">'+
    (holding?'<h2 tabindex="-1">Take a break.</h2>'+para('Come back when you are ready.')+group(next('resume','I’m ready')):played?'<h2 tabindex="-1">I saved your choice.</h2>'+para('You can stop here.')+group(next('again','Try again'),button('leaveLearner','Go back')):'<div class="icBubble">'+(alex?'<img width="85" src="../bot1.webp" alt="">':'')+'<div><h2 tabindex="-1">'+(alex?'Our robot team':'On the way to a show')+'</h2>'+para(sentence())+'</div>'+button('speak','Listen','volume-2')+'</div>'+added+action+'<div class="icLive" role="status">'+spoken+'</div>'+group(button('break','I need a break','pause'),button('help','I’m stuck','hand-helping'),next('keep','Keep my work')))+
    '</section></div>'
  }
  function render(focus=true){
   const who=actor==='caregiver'?'Jo Park':docs[actor]
   host.lang=spanish()?'es':'en'
   if(actor==='learner'){host.innerHTML=learner()}
   else{
    const heading='<div class="row jrHeading"><div><div class="jrKicker">'+t('Journey 3 of 8','Recorrido 3 de 8')+'</div><h1>'+t('One education plan','Un plan educativo')+'</h1></div><div class="jrButtons">'+button('restart',t('Restart example','Reiniciar ejemplo'),'rotate-ccw')+button('exit',t('All journeys','Todos los recorridos'),'arrow-left')+'</div></div>'
    const tabs='<nav class="jrRoles" aria-label="'+t('Review as','Revisar como')+'"><span>'+t('Review as','Revisar como')+'</span>'+Object.entries(names).map(([id,[,key]])=>button('as-'+id,roleName(id,spanish()),key,'','aria-pressed="'+(actor===id)+'"')).join('')+'</nav>'
    const identity='<div class="row icRole"><strong>'+icon(names[actor][1])+' '+who+' · '+roleName(actor,spanish())+'</strong>'+(parent?group(button('lang-en','English','','','lang="en" aria-pressed="'+!spanish()+'"'),button('lang-es','Español','','','lang="es" aria-pressed="'+spanish()+'"')):'')+'</div>'
    let body
    if(temp==='restart')body=card(t('Restart this example?','¿Reiniciar este ejemplo?'),'rotate-ccw',para(t('Your choices in this walkthrough will be cleared. No live account will change.','Se borrarán las elecciones de este recorrido. Ninguna cuenta real cambiará.'))+group(back(),next('reset',t('Confirm restart','Confirmar reinicio'))))
    else if(actor==='caregiver')body=card('This view is unavailable','shield-check',para('Your invitation covers assigned activities only. Ask the parent if you need help with a task.')+group(button('care','Open Today','calendar-days'),button('exit','All journeys','arrow-left')))
    else{
     const panel=temp==='later'?card(t('You can decide later','Puedes decidir más tarde'),'clock',para(t('Your response is still open. The current support stays in place.','La decisión sigue pendiente. Se mantiene el apoyo actual.'))+group(button('back',t('Return to notice','Volver al aviso')),button('exit',t('All journeys','Todos los recorridos')))):parent?family():professional()
     body=(parent?trail():'')+'<div class="icPair"><div class="icMain"><div class="row"><strong>'+name+' · '+t('Reading','Lectura')+'</strong>'+tag(situation(),d.active?'circle-check':'file-text')+'</div>'+panel+'</div>'+side()+'</div>'
    }
    host.innerHTML=heading+tabs+identity+body
   }
   if(focus)host.querySelector('h2')?.focus()
  }
  function speak(txt){
   const status=host.querySelector('.icLive')
   if(!status)return
   status.textContent=txt
   try{
    if(!window.speechSynthesis||!window.SpeechSynthesisUtterance)throw new Error()
    window.speechSynthesis.cancel()
    const u=new window.SpeechSynthesisUtterance(txt);u.lang='en-US'
    u.onerror=()=>{if(status.isConnected)status.textContent='You can read the words here. '+txt}
    window.speechSynthesis.speak(u)
   }catch{status.textContent='You can read the words here. '+txt}
  }
  function learnerAction(k){
   if(k==='leaveLearner')return ctx.viewAs(d.back)
   if(k==='speak'||k==='sound'&&d.active&&!alex)return speak(k==='sound'?'Ay. Train. Day.':sentence())
   if(k==='outline'&&d.active)outline=!outline
   if(k==='break')holding=true
   if(k==='resume')holding=false
   if(k==='clear')chosen=''
   if(k==='help')spoken=alex?'Look for the sentence about the whole report.':'Start with the sound “tr”.'
   if(/^mark-[012]$/.test(k))chosen=k.slice(5)
   if(/^soundtile-(ai|tr|n)$/.test(k)&&!chosen.includes(k.slice(10)))chosen+=k.slice(10)
   if(k==='keep'){played=alex?!!chosen:chosen.length===5;if(played)d.practice=chosen;else spoken=alex?'Point to a sentence first.':'Use all three sounds.'}
   if(k==='again'){played=false;chosen='';spoken='';delete d.practice}
   render(!k.startsWith('mark-')&&!k.startsWith('soundtile-'))
   if(k.startsWith('mark-')||k.startsWith('soundtile-'))host.querySelector('[data-j3="'+k+'"]')?.focus()
  }
  function click(ev){
   const b=ev.target.closest('button[data-j3]')
   if(!b||!host.contains(b))return
   const k=b.dataset.j3
   if(actor==='learner')return learnerAction(k)
   if(k==='exit')return ctx.exit()
   if(k==='care'&&actor==='caregiver')return ctx.workspace('caregiver','home')
   if(k.startsWith('as-')&&Object.hasOwn(names,k.slice(3))){
    if(k==='as-learner')d.back=actor
    return ctx.viewAs(k.slice(3))
   }
   if(k==='restart'){temp='restart';return render()}
   if(k==='reset'&&temp==='restart'){
    delete active[name];d=bank[name]=fresh();temp='';chosen='';draft=0
    if(!parent)return ctx.viewAs('parent')
    return render()
   }
   if(k==='back'){temp='';chosen='';return render()}
   if(provider){
    if(d[actor]===null&&d.stage==='inputs'){
     if(/^pick-[012]$/.test(k)){draft=+k.slice(-1);render(false);host.querySelector('[data-j3="'+k+'"]')?.focus();return}
     if(k==='reviewInput')temp='confirmInput'
     if(k==='saveInput'&&temp==='confirmInput'){
      d[actor]=draft;temp=''
      event(docs[actor]+' submitted input',docs[actor]+' envió su aporte')
     }
    }
    if(actor==='teacher'&&d.stage==='live'&&d.active){
     if(k==='delivery'&&!d.provided)temp='delivery'
     if(k==='provided'&&temp==='delivery'){d.provided=active[name].provided=true;temp='';event('Classroom support recorded','Apoyo en clase registrado')}
     if(k==='followup'&&d.provided)d.followup=true
     if(k==='reviewReport'&&d.followup)temp='reviewReport'
     if(k==='release'&&temp==='reviewReport'&&d.followup&&d.provided){
      d.reported=active[name].reported=true
      return go('done','Progress report released on Jan 8','Informe de progreso compartido el 8 ene')
     }
    }
    return render()
   }
   if(!parent)return
   if(k==='lang-en'||k==='lang-es'){d.lang=k.slice(5);return render()}
   if(k==='draft'&&both()&&d.stage==='inputs')return go('draft','Draft shared by the school team','Borrador compartido por el equipo escolar')
   if(k==='revision'&&['draft','meeting','notice','signed','school','declined'].includes(d.stage)){temp='revision';return render()}
   if(k==='revise'&&temp==='revision'){
    event('Maya requested a revision','Maya solicitó una revisión')
    d.version++;d.proposal=1-d.proposal;d.signed=false;d.decision='';d.signedVersion=null;d.schoolVersion=null;chosen=''
    return go('draft','Revised draft returned for review','Borrador revisado devuelto para su revisión')
   }
   if(k==='meeting'&&d.stage==='draft')return go('meeting','Family reviewed the draft','La familia revisó el borrador')
   if(k==='interpreter'&&d.stage==='meeting'){d.interpreter=!d.interpreter;render(false);host.querySelector('[data-j3="interpreter"]')?.focus();return}
   if(k==='notice'&&d.stage==='meeting')return go('notice',d.interpreter?'Meeting held with an interpreter':'Meeting held on Dec 11',d.interpreter?'Reunión con intérprete':'Reunión del 11 dic')
   if(d.stage==='notice'){
    if(k==='later'){temp='later';return render()}
    if(['agree','decline'].includes(k)){temp='decision';chosen=k;return render()}
    if(k==='decide'&&temp==='decision'&&chosen){
     d.decision=chosen;chosen=''
     return d.decision==='agree'?go('signed','Maya gave permission','Maya dio permiso'):go('declined','Maya declined the change','Maya no aceptó el cambio')
    }
   }
   if(d.stage==='signed'&&d.decision==='agree'){
    if(k==='signature'){temp='signature';return render()}
    if(k==='sign'&&temp==='signature'){d.signed=true;d.signedVersion=d.version;return go('school','Maya signed this example','Maya firmó este ejemplo')}
   }
   if(k==='school'&&d.stage==='school'&&d.signed&&d.signedVersion===d.version){
    d.schoolVersion=d.version
    return go('scheduled','Dana Park confirmed the school signature','Dana Park confirmó la firma de la escuela')
   }
   if(k==='effective'&&d.stage==='scheduled'&&d.signedVersion===d.version&&d.schoolVersion===d.version&&d.decision==='agree'){
    d.active=true
    const english=d.lang;d.lang='en';const help=proposal();d.lang=english
    active[name]={version:d.version,kind:alex?'outline':'replay',help,provided:false,reported:false}
    return go('live','The school put the plan into effect on Dec 16','La escuela aplicó el plan el 16 dic')
   }
  }
  host.className=actor==='learner'?'icRoot':'jr icRoot'
  root.replaceChildren(host)
  ctx.isolate(actor==='learner')
  host.addEventListener('click',click,{signal:stop.signal})
  render(false)
  return ()=>{stop.abort();if(actor==='learner'){window.speechSynthesis?.cancel();ctx.isolate(false)}}
 }
 window.CircleModules.iepcycle={mount}
})()
