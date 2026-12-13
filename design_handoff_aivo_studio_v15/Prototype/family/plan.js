(() => {
'use strict';
const escape = value => String(value ?? '').replace(/[&<>"']/g, k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
window.planMount = function planMount(root,ctx) {
  const i=window.ico, alex=ctx.person==='Alex', name=alex?'Alex':'Jordan', home=!!ctx.familyOnly, transition=ctx.screen==='transition';
  const master=ctx.state.plan ||= {};
  const data=master[home?'outside':'school'] ||= {lang:'en',events:[],notes:'',requested:'',checks:[false,false,false],choice:'',signed:false,records:[],quotes:[],draft:{}};
  const view=document.createElement('div');
  view.className='fp-plan';
  root.replaceChildren(view);
  let page=transition?'transition':'overview', picked='', flash='';
  const t=(en,es)=>data.lang==='es'?es:en;
  const button=(key,title,icon='',cls='')=>'<button type="button" data-fp="'+key+'" class="'+cls+'">'+(icon?i(icon,19):'')+title+'</button>';
  const primary=(key,title,icon='')=>button(key,title,icon,'primary');
  const sub=(title,icon)=>'<div class="fp-subhead">'+i(icon,22)+'<h2 tabindex="-1">'+title+'</h2></div>';
  const panel=(title,icon,body,tag='section')=>'<'+tag+' class="sheet fp-panel">'+sub(title,icon)+body+'</'+tag+'>';
  const p=msg=>'<p>'+msg+'</p>';
  const detail=msg=>'<p class="fp-muted">'+msg+'</p>';
  const tip=(title,body)=>'<div class="fp-tip"><strong>'+title+'</strong>'+p(body)+'</div>';
  const section=(title,body)=>'<div class="fp-section"><h3>'+title+'</h3>'+body+'</div>';
  const pair=(main,aside)=>'<div class="fp-cols"><div class="fp-stack">'+main+'</div><div class="fp-stack">'+aside+'</div></div>';
  const text=value=>'<p dir="auto" class="fp-entry">'+escape(value)+'</p>';
  const field=(key,title,value='',multiline=true,required=true)=>'<label>'+title+(multiline?'<textarea dir="auto" rows="3" maxlength="600"':'<input dir="auto" type="text" maxlength="100"')+' name="'+key+'" '+(required?'required':'')+(multiline?'>'+escape(value)+'</textarea>':' value="'+escape(value)+'">')+'</label>';
  const check=(key,label,on)=>'<label class="fp-check"><input type="checkbox" name="'+key+'" '+(on?'checked':'')+'><span>'+label+'</span></label>';
  const form=(kind,title,icon,body,submit,back='')=>'<form class="sheet fp-panel" data-form="'+kind+'">'+sub(title,icon)+body+'<div class="fp-actions"><button type="submit" class="primary">'+submit+'</button>'+(back?button(back,t('Back','Volver')):'')+'</div></form>';
  const v=(n)=>t('Version ','Versión ')+n;
  const current=()=>v(2)+' · '+t('In use','En uso');
  const proposed=()=>v(3)+' · '+t('Proposed','Propuesta');
  const actionLabel=choice=>choice==='yes'?t('I agree','Acepto'):t('I decline','No acepto');
  const nextPerson=()=>home?'Casey Lee':'Sam Rivera';
  const noChange=()=>t('Version 2 stays in use. This preview cannot change a plan.','La versión 2 sigue en uso. Esta vista no cambia ningún plan.');
  const demo=()=>t('Practice only. Use fictional details. Nothing is sent or signed legally.','Solo es una práctica. Usa datos ficticios. No se envía nada ni se firma un documento legal.');
  const tabs=()=>[['overview',t('Current plan','Plan actual')],['meeting',t('Meeting & requests','Reunión y solicitudes')],['notice',t('Notice & consent','Aviso y consentimiento')],['history',t('History','Historial')]];
  const goal=()=>alex?t('Find the main idea of a short report without a hint in five of six tries.','Encontrar la idea principal de un informe breve sin pistas en cinco de seis intentos.'):t('Read words with “ai” and “ay” independently in five of six tries.','Leer palabras con «ai» y «ay» sin ayuda en cinco de seis intentos.');
  const skill=()=>alex?t('Find the main idea','Encontrar la idea principal'):t('Read words with “ai” and “ay”','Leer palabras con «ai» y «ay»');
  const support=()=>alex?t('Show one short section at a time. Let Alex listen to the instructions and point to the key sentence.','Mostrar una sección breve a la vez. Alex puede escuchar las instrucciones y señalar la oración clave.'):t('Use concert notes and sound tiles. Jordan can move the tiles or use a keyboard.','Usar notas de conciertos y fichas de sonidos. Jordan puede mover las fichas o usar el teclado.');
  const change=()=>alex?t('Offer a picture outline before Alex reads a new report. Keep the same reading goal.','Ofrecer un esquema visual antes de que Alex lea un nuevo informe. Mantener la misma meta de lectura.'):t('Offer a replay of the sound before Jordan builds a word. Keep the same reading goal.','Ofrecer la repetición del sonido antes de que Jordan forme una palabra. Mantener la misma meta de lectura.');
  const intro=()=>home?t('An outside provider’s plan records what helps at home. This family record does not create a school plan.','El plan de un profesional externo describe los apoyos en casa. Este registro familiar no crea un plan escolar.'):t('An Individualized Education Program (IEP) describes what a student will learn and how the school will help.','Un Programa de Educación Individualizada (IEP, por sus siglas en inglés) describe qué aprenderá el estudiante y cómo lo apoyará la escuela.');
  const summary=()=>alex?t('Alex found the main idea alone in 3 of 6 tries.','Alex encontró la idea principal sin ayuda en 3 de 6 intentos.'):t('Jordan read the words alone in 4 of 6 tries.','Jordan leyó las palabras sin ayuda en 4 de 6 intentos.');
  const metrics=()=>'<div class="fp-metric">'+p(summary())+'<table class="dataTable"><caption>'+t('Reading practice · Dec 3–9, 2026','Práctica de lectura · 3–9 dic 2026')+'</caption><thead><tr><th scope="col">'+t('Help used','Ayuda recibida')+'</th><th scope="col">'+t('Tries','Intentos')+'</th></tr></thead><tbody>'+[[t('Did it alone','Sin ayuda'),alex?3:4],[t('Had a prompt','Con una pista'),alex?2:1],[t('Was shown how','Con una demostración'),1]].map(([label,n])=>'<tr><th scope="row">'+label+'</th><td>'+n+'</td></tr>').join('')+'</tbody></table></div>';
  const stamp=label=>'<span class="pale fp-stamp">'+label+'</span>';
  const historyLink=()=>button('history',t('View document history','Ver el historial'),'history');
  const savedDecision=()=>data.signed?t('Practice signature recorded','Firma de práctica registrada'):data.choice?t('Response recorded in preview','Respuesta registrada en la vista previa'):t('Your review is needed','Requiere tu revisión');
  function overview(){
    const title=home?t('Outside provider plan','Plan de un profesional externo'):t('School plan in plain language','Plan escolar en lenguaje sencillo');
    const plan=panel(title,'book-open',stamp(current())+p(intro())+detail(nextPerson()+' · '+t('Effective Nov 2, 2026','Vigente desde el 2 nov 2026'))+
      section(t('Reading goal','Meta de lectura'),p(goal()))+
      section(t('How adults will help','Cómo ayudarán los adultos'),p(support())+detail(t('An accommodation changes how a learner takes part. It keeps the learning goal.','Una adaptación cambia la forma de participar. Se mantiene la misma meta.')))+
      section(t('Measured progress','Progreso medido'),metrics())+
      section(t('What happens next','Próximo paso'),p(nextPerson()+t(' will check this skill again on Dec 16.',' volverá a evaluar esta habilidad el 16 de diciembre.'))+detail(t('The next check has not been measured yet.','La próxima evaluación aún no se ha realizado.'))));
    const decision=panel(savedDecision(),'file-check-2',detail(proposed())+p(change())+(data.choice?tip(t('Maya Chen chose','Maya Chen eligió'),actionLabel(data.choice)):'')+primary('notice',data.choice?t('View response','Ver respuesta'):t('Read the notice','Leer el aviso'),'file-text'));
    const links=panel(t('For your family','Para tu familia'),'folder-heart','<div class="fp-links">'+button('meeting',t('Prepare for the meeting','Preparar la reunión'),'calendar-days')+button('request',t('Make a request','Hacer una solicitud'),'message-square')+button('outside',t('Record an outside plan','Registrar un plan externo'),'file-text')+historyLink()+button('transition',alex?t('Planning for later','Planificar el futuro'):t('Jordan’s transition plan','Plan de transición de Jordan'),'compass')+'</div>');
    const records=data.records.length?panel(t('Family records','Registros familiares'),'files',data.records.slice().reverse().map((record,n)=>section(escape(record.provider),detail(t('Family entry','Registro familiar')+' '+(data.records.length-n)+' · Maya Chen')+text(record.goal)+detail(t('Accommodations','Adaptaciones'))+text(record.support))).join('')+detail(t('These entries have not been applied to lessons.','Estos registros no se han aplicado a las lecciones.'))):'';
    return pair(plan+records,decision+links);
  }
  function meeting(){
    const list=[t('Review the six reading attempts.','Revisar los seis intentos de lectura.'),t('Ask which support helped most.','Preguntar qué apoyo fue más útil.'),t('Ask when the team will check progress again.','Preguntar cuándo se revisará el progreso de nuevo.')];
    return pair(form('prep',t('Prepare for a meeting','Preparar la reunión'),'calendar-days',
      stamp(t('Dec 16, 2026 · 3 pm Central','16 dic 2026 · 15:00 hora central'))+
      p(home?t('Maya Chen and Casey Lee · Family consultation','Maya Chen y Casey Lee · Consulta familiar'):t('Maya Chen, Sam Rivera and Casey Lee · School review','Maya Chen, Sam Rivera y Casey Lee · Revisión escolar'))+
      section(t('Things to discuss','Temas para tratar'),list.map((line,n)=>check('c'+n,line,data.checks[n])).join(''))+
      field('notes',t('Private notes for Maya','Notas privadas de Maya'),data.notes,true,false)+detail(t('These notes stay in this preview. No one else receives them.','Estas notas se guardan solo en esta vista. Nadie más las recibe.')),t('Save private notes','Guardar notas privadas')),
      panel(t('Ask for a change','Pedir un cambio'),'message-square',p(t('You can ask for a new meeting, a correction or a language interpreter.','Puedes pedir otra reunión, una corrección o un intérprete.'))+button('request',t('Make a request','Hacer una solicitud'),'pen-line')+historyLink())+
      panel(t('Bring to the meeting','Para la reunión'),'clipboard-list',p(summary())+detail(t('Measured in Studio. Keep family observations separate.','Medición de Studio. Las observaciones familiares se registran por separado.'))+button('overview',t('Read the plan','Leer el plan'),'book-open')));
  }
  function request(){
    const reasons=[t('Arrange a meeting','Concertar una reunión'),t('Correct the plan','Corregir el plan'),t('Request an interpreter','Pedir un intérprete'),t('Review a support','Revisar un apoyo')];
    const d=data.draft;
    return pair(form('request',t('Make a request','Hacer una solicitud'),'message-square',detail(t('For ','Para ')+nextPerson()+' · '+name)+
      '<label>'+t('What do you need?','¿Qué necesitas?')+'<select name="reason">'+reasons.map((r,n)=>'<option value="'+n+'" '+(d.reason===n?'selected':'')+'>'+r+'</option>').join('')+'</select></label>'+
      field('request',t('What would you like to ask?','¿Qué te gustaría pedir?'),d.request||'')+detail(demo()),t('Review request','Revisar la solicitud'),'meeting'),
      panel(t('What is shared','Qué se comparte'),'eye',p(t('Only this request and the learner’s name would go to the recipient. Your meeting notes stay private.','El destinatario solo recibiría la solicitud y el nombre del estudiante. Tus notas son privadas.'))));
  }
  function external(){
    const d=data.draft;
    return pair(form('outside',t('Record an outside plan','Registrar un plan externo'),'file-text',p(t('Add a family record from a professional who works with ','Añade un registro familiar de un profesional que trabaja con ')+name+'.')+
      field('provider',t('Provider or organization','Profesional u organización'),d.provider,false)+field('goal',t('Goal from the plan','Meta del plan'),d.goal)+field('support',t('Accommodations to record','Adaptaciones que deseas registrar'),d.support)+detail(demo()),t('Review record','Revisar el registro'),'overview'),
      panel(t('Who can see this?','¿Quién puede verlo?'),'lock',p(t('Only Maya in this example. Recording a plan does not share it or change any lesson.','Solo Maya en este ejemplo. Registrar un plan no lo comparte ni modifica las lecciones.'))));
  }
  const reason=n=>[t('Arrange a meeting','Concertar una reunión'),t('Correct the plan','Corregir el plan'),t('Request an interpreter','Pedir un intérprete'),t('Review a support','Revisar un apoyo')][n];
  function reviewDraft(externalPlan){
    const d=data.draft;
    return panel(externalPlan?t('Review the family record','Revisar el registro familiar'):t('Review the request','Revisar la solicitud'),'clipboard-check',
      detail('Maya Chen · '+name+' · '+(externalPlan?t('Family only','Solo la familia'):t('For ','Para ')+nextPerson()))+
      (externalPlan?section(t('Provider','Profesional'),text(d.provider))+section(t('Goal','Meta'),text(d.goal))+section(t('Accommodations','Adaptaciones'),text(d.support)):section(reason(d.reason),text(d.request)))+
      tip(t('After confirmation','Después de confirmar'),externalPlan?t('A family entry appears in this preview. No support is activated.','Aparece un registro familiar en esta vista. No se activa ningún apoyo.'):t('This records the request in the preview history. No message will be sent.','La solicitud queda en el historial de esta vista. No se enviará ningún mensaje.'))+
      '<div class="fp-actions">'+primary(externalPlan?'record':'saveRequest',externalPlan?t('Confirm family record','Confirmar el registro familiar'):t('Confirm practice request','Confirmar la solicitud de práctica'))+button(externalPlan?'outside':'request',t('Edit','Editar'))+button('discard',t('Cancel','Cancelar'))+'</div>');
  }
  function notice(){
    const doc=panel(t('Notice of a proposed change','Aviso de un cambio propuesto'),'file-text',stamp(proposed())+detail(nextPerson()+' · '+t('Dec 9, 2026','9 dic 2026')+' · '+name)+
      section(t('What would change','Qué cambiaría'),p(change()))+
      section(t('Why this is being considered','Por qué se propone'),p(summary())+p(t('The team wants to check whether this support helps with independent work.','El equipo quiere saber si este apoyo favorece el trabajo independiente.')))+
      section(t('What stays the same','Qué se mantiene'),p(goal())+p(support()))+
      section(t('Other options','Otras opciones'),p(t('Keep the current support or ask the team to consider a different approach. You can ask questions before deciding.','Puedes mantener el apoyo actual o pedir otra opción. Puedes hacer preguntas antes de decidir.'))+button('request',t('Ask a question','Hacer una pregunta'),'message-square'))+
      detail(t('This sample notice is for design review. It is not an official document.','Este ejemplo sirve para revisar el diseño. No es un documento oficial.')));
    const response=panel(t('Your response','Tu respuesta'),'pen-line',detail(t('Decision maker · Maya Chen','Responsable de la decisión · Maya Chen'))+
      (data.choice?tip(actionLabel(data.choice),data.signed?t('Practice signature recorded for version 3.','Firma de práctica registrada para la versión 3.'):t('Confirmed in this preview. No signature recorded.','Confirmación de práctica. Aún no se ha registrado la firma.'))+p(noChange())+
        (!data.signed?primary('signature',t('Review signature','Revisar la firma')):'')+historyLink()+button('respond',t('Try another response','Probar otra respuesta')):
        p(t('Consent means giving permission for this proposed support. You may agree, decline or decide later.','Dar tu consentimiento significa autorizar este apoyo. Puedes aceptar, no aceptar o decidir más tarde.'))+
        '<div class="fp-choice">'+button('yes',actionLabel('yes'))+button('no',actionLabel('no'))+'</div>'+button('overview',t('Decide later','Decidir más tarde'))+detail(t('Each choice has a separate confirmation. Neither changes the current plan.','Cada opción requiere confirmación. Ninguna cambia el plan actual.')))+detail(demo()));
    return pair(doc,response);
  }
  function response(){
    return panel(t('Review your response','Revisa tu respuesta'),'clipboard-check',
      detail(name+' · '+proposed()+' · Maya Chen')+p(change())+tip(actionLabel(picked),picked==='yes'?t('This records permission for the proposed support. The team still needs to review it.','Se registra tu permiso para el apoyo propuesto. El equipo aún debe revisarlo.'):t('You are not giving permission for this change. The team can discuss another option with you.','No das permiso para este cambio. El equipo puede hablar contigo sobre otra opción.'))+p(noChange())+detail(demo())+
      '<div class="fp-actions">'+primary('confirmChoice',t('Confirm my response','Confirmar mi respuesta'))+button('notice',t('Go back','Volver'))+'</div>');
  }
  function signature(){
    return panel(t('Review practice signature','Revisar la firma de práctica'),'pen-line',stamp(v(3)+' · '+name)+p(change())+
      tip('Maya Chen · '+actionLabel(data.choice),t('The signature identifies this response to this version only. A changed document needs a new review.','La firma identifica esta respuesta solo para esta versión. Un documento modificado requiere otra revisión.'))+
      p(t('This demonstration has no legal effect. Nothing will be sent.','Esta demostración no tiene efectos legales. No se enviará nada.'))+
      '<div class="fp-actions">'+primary('sign',t('Confirm practice signature','Confirmar la firma de práctica'))+button('notice',t('Do not sign','No firmar'))+'</div>');
  }
  function history(){
    const entries=data.events.slice().reverse().map(e=>{
      let title='',body='';
      if(e.type==='request'){title=t('Practice request','Solicitud de práctica')+' · '+reason(e.reason);body=detail(t('For ','Para ')+nextPerson()+t(' · Not sent',' · Sin enviar'))+text(e.request);}
      if(e.type==='outside'){title=t('Family entry','Registro familiar')+' · '+escape(e.provider);body=text(e.goal)+text(e.support)+detail(t('No changes to lessons.','Sin cambios en las lecciones.'));}
      if(e.type==='choice'||e.type==='sign'){title=v(3)+' · '+(e.type==='choice'?t('Practice decision','Decisión de práctica'):t('Practice signature','Firma de práctica'));body=p(actionLabel(e.choice))+detail(noChange());}
      return '<li><strong>'+title+'</strong>'+detail(t('Dec 9, 2026 · Maya Chen','9 dic 2026 · Maya Chen'))+body+'</li>';
    }).join('');
    const previous=t('Read short texts with an example before each activity.','Leer textos breves con un ejemplo antes de cada actividad.');
    return pair(panel(t('Document history','Historial de documentos'),'history',
      p(t('Changes appear here in the order they were recorded, newest first.','Los cambios más recientes aparecen primero.'))+
      '<ol class="fp-log">'+entries+'<li><strong>'+proposed()+'</strong>'+detail(t('Dec 9, 2026','9 dic 2026')+' · '+nextPerson())+p(change())+button('notice',t('Read notice and response','Leer el aviso y la respuesta'))+'</li><li><strong>'+current()+'</strong>'+detail(t('Nov 2, 2026','2 nov 2026')+' · '+nextPerson())+p(support())+button('overview',t('Open current plan','Abrir el plan actual'))+'</li><li><strong>'+v(1)+' · '+t('Replaced','Sustituida')+'</strong>'+detail(t('Sep 8, 2026','8 sept 2026')+' · '+nextPerson())+'<details><summary>'+t('Read the earlier plan','Leer el plan anterior')+'</summary>'+p(previous)+detail(t('Replaced by version 2 on Nov 2.','Sustituida por la versión 2 el 2 de noviembre.'))+'</details></li></ol>'),
      panel(t('About this history','Sobre este historial'),'lock',p(t('The original document and your responses stay separate. A later revision cannot reuse an earlier signature.','El documento original y tus respuestas se mantienen separados. Una nueva versión no puede usar una firma anterior.'))+detail(demo())));
  }
  function future(){
    if(alex)return panel(t('Planning for life after school','Planificar la vida después de la escuela'),'compass',
      p(t('Alex has no transition plan recorded. A transition plan captures a learner’s own goals for study, work and daily life.','Alex no tiene un plan de transición registrado. Este plan recoge las metas de estudio, trabajo y vida diaria del estudiante.'))+
      button('jordan',t('See Jordan’s example, age 15','Ver el ejemplo de Jordan, de 15 años'),'arrow-right')+button('plan',t('Back to Alex’s plan','Volver al plan de Alex')));
    const q=t('I want to work with sound at live shows. I want to learn how to set up a microphone.','Quiero trabajar con el sonido en conciertos. Quiero aprender a preparar un micrófono.');
    return pair(panel(t('In Jordan’s words','En palabras de Jordan'),'message-circle',
      detail(t('Jordan · Typed on Dec 4, 2026','Jordan · Escrito el 4 dic 2026'))+'<blockquote class="fp-quote">“'+q+'”</blockquote>'+
      (data.lang==='es'?'<details><summary>Ver el texto original en inglés</summary><p lang="en">I want to work with sound at live shows. I want to learn how to set up a microphone.</p></details>':'')+
      p(t('A transition plan connects Jordan’s goals with life after school. Jordan chooses which ideas to share.','Un plan de transición relaciona las metas de Jordan con la vida después de la escuela. Jordan decide qué ideas compartir.'))+
      section(t('Study and training','Estudio y formación'),p(t('Try an introductory sound workshop. Ask for written steps and a demonstration.','Probar un taller de sonido. Pedir instrucciones escritas y una demostración.')))+
      section(t('Work','Trabajo'),p(t('Ask a local theater about observing a sound check. Jordan will choose whether to visit.','Preguntar a un teatro local si se puede observar una prueba de sonido. Jordan decidirá si quiere ir.')))+
      section(t('Daily life','Vida diaria'),p(t('Plan the trip and choose a quiet place to take a break.','Planificar el viaje y elegir un lugar tranquilo para descansar.')))+
      section(t('Next conversation','Próxima conversación'),p(t('Jordan and Maya will review these ideas on Dec 16. Progress has not been measured yet.','Jordan y Maya revisarán estas ideas el 16 de diciembre. Aún no se ha medido el progreso.')))+button('plan',t('View Jordan’s plan','Ver el plan de Jordan'),'book-open')),
      form('quote',t('Record what Jordan shared','Registrar lo que dijo Jordan'),'notebook-pen',p(t('Keep Jordan’s own words or symbol sequence. A note by Maya stays separate from Jordan’s original entry.','Conserva las palabras o la secuencia de símbolos de Jordan. La nota de Maya se mantiene separada del texto original.'))+
      '<label>'+t('How Jordan communicated','Cómo se comunicó Jordan')+'<select name="mode">'+[t('Typed','Por escrito'),t('Talk board','Tablero de comunicación'),t('Spoken words','De forma oral')].map((m,n)=>'<option value="'+n+'" '+(data.draft.mode===n?'selected':'')+'>'+m+'</option>').join('')+'</select></label>'+field('quote',t('Exact words or symbols','Palabras o símbolos exactos'),data.draft.quote)+detail(demo()),t('Review private note','Revisar nota privada'))+
      (data.quotes.length?panel(t('Maya’s private notes','Notas privadas de Maya'),'lock',data.quotes.slice().reverse().map(q=>section(method(q.mode),text(q.quote)+detail(t('Adult report · Not shared','Informe familiar · Sin compartir')))).join('')):''));
  }
  const method=n=>[t('Typed','Por escrito'),t('Talk board','Tablero de comunicación'),t('Spoken words','De forma oral')][n];
  function quoteReview(){return panel(t('Review private note','Revisar nota privada'),'notebook-pen',
      detail(t('Recorded by Maya Chen · ','Registrada por Maya Chen · ')+method(data.draft.mode))+text(data.draft.quote)+
      p(t('This stays a family report. Jordan’s original words and plan will not change.','Esto sigue siendo un informe familiar. Las palabras originales de Jordan y su plan no cambiarán.'))+
      '<div class="fp-actions">'+primary('saveQuote',t('Save private note','Guardar nota privada'))+button('transitionEdit',t('Edit','Editar'))+button('discard',t('Cancel','Cancelar'))+'</div>');}
  function draw(focus=''){
    const selected=({response:'notice',signature:'notice',request:'meeting',reviewRequest:'meeting',outside:'overview',reviewOutside:'overview'})[page]||page;
    const lang='<label class="fp-lang">'+i('languages',20)+t('Plan language','Idioma del plan')+'<select data-pick-lang><option lang="en" value="en" '+(data.lang==='en'?'selected':'')+'>English</option><option lang="es" value="es" '+(data.lang==='es'?'selected':'')+'>Español</option></select></label>';
    const heading=transition?t('Life after school','La vida después de la escuela'):home?t('Family plan','Plan familiar'):t('Individualized education program','Programa de educación individualizada');
    const render={overview,meeting,request,outside:external,notice,response,signature,history,transition:future,reviewQuote:quoteReview,reviewRequest:()=>reviewDraft(false),reviewOutside:()=>reviewDraft(true)};
    view.lang=data.lang;
    view.innerHTML='<div class="fp-head"><strong>'+name+' · '+heading+'</strong>'+lang+'</div>'+
      (transition?'':'<div class="fp-tabs switches" role="group" aria-label="'+t('Plan sections','Secciones del plan')+'">'+tabs().map(([id,l])=>'<button type="button" aria-pressed="'+(selected===id)+'" data-fp="'+id+'">'+l+'</button>').join('')+'</div>')+
      (flash?'<div role="status" class="fp-banner" tabindex="-1">'+i('circle-check')+'<span>'+flash+'</span></div>':'')+render[page]()+
      '<p class="fp-rights">'+t('Fictional example. All entries stay in this review tab.','Ejemplo ficticio. Los datos se guardan solo en esta pestaña de revisión.')+'</p>';
    if(focus){let el=view.querySelector(focus==='lang'?'[data-pick-lang]':'.fp-banner')||view.querySelector('h2');el?.focus();}
    flash='';
  }
  view.addEventListener('input',ev=>{
    const el=ev.target, k=el.name;
    if(el.matches('input,textarea'))el.setCustomValidity('');
    if(k==='notes')data.notes=el.value;
    if(/^c[0-2]$/.test(k))data.checks[Number(k[1])]=el.checked;
    if(['quote','goal','support','provider','request','reason','mode'].includes(k))data.draft[k]=['reason','mode'].includes(k)?Number(el.value):el.value;
  });
  view.addEventListener('change',e=>{
    if(e.target.matches('[data-pick-lang]')){data.lang=e.target.value;draw('lang');}
  });
  view.addEventListener('submit',e=>{
    e.preventDefault();
    const f=e.target;
    for(const el of f.querySelectorAll('[required]'))if(!el.value.trim()){el.setCustomValidity(t('Enter a short note.','Escribe una nota breve.'));el.reportValidity();return;}
    const fields=Object.fromEntries(new FormData(f));
    if(f.dataset.form==='prep'){
      data.notes=fields.notes;
      data.checks=data.checks.map((_,n)=>!!fields['c'+n]);
      flash=t('Private notes saved for Maya in this preview.','Se han guardado las notas privadas de Maya en esta vista.');
    }else{
      for(const [k,x] of Object.entries(fields))data.draft[k]=['reason','mode'].includes(k)?Number(x):x.trim();
      page=({request:'reviewRequest',outside:'reviewOutside',quote:'reviewQuote'})[f.dataset.form];
    }
    draw('page');
  });
  view.addEventListener('click',e=>{
    const b=e.target.closest('button[data-fp]');if(!b)return;
    const id=b.dataset.fp;
    if(id==='plan'||id==='transition'){ctx.go(id);return;}
    if(id==='jordan'){ctx.pick('Jordan','transition');return;}
    if(['overview','meeting','notice','history','request','outside'].includes(id)){page=id;}
    else if(id==='yes'||id==='no'){picked=id;page='response';}
    else if(id==='confirmChoice'&&picked&&page==='response'){
      data.choice=picked;data.signed=false;
      data.events.push({type:'choice',choice:picked});page='notice';
      flash=t('Response saved in this preview. The plan is unchanged.','Respuesta guardada en esta vista. El plan no ha cambiado.');
    }else if(id==='respond'){data.choice='';data.signed=false;picked='';page='notice';}
    else if(id==='signature'&&data.choice){page='signature';}
    else if(id==='sign'&&data.choice&&page==='signature'&&!data.signed){
      data.signed=true;data.events.push({type:'sign',choice:data.choice});page='history';
      flash=t('Practice signature recorded for version 3. No legal action was taken.','Firma de práctica registrada para la versión 3. No se realizó ningún trámite legal.');
    }else if(id==='record'&&page==='reviewOutside'){
      const {provider,goal,support}=data.draft;data.records.push({provider,goal,support});data.events.push({type:'outside',provider,goal,support});
      Object.assign(data.draft,{provider:'',goal:'',support:''});page='history';flash=t('Family record added. No accommodations have changed.','Registro familiar añadido. No se han cambiado las adaptaciones.');
    }else if(id==='saveRequest'&&page==='reviewRequest'){
      const {request,reason}=data.draft;data.events.push({type:'request',reason,request});Object.assign(data.draft,{request:'',reason:0});page='history';
      flash=t('Practice request recorded. No message was sent.','Solicitud de práctica registrada. No se ha enviado ningún mensaje.');
    }else if(id==='transitionEdit')page='transition';
    else if(id==='saveQuote'&&page==='reviewQuote'){
      const {mode,quote}=data.draft;data.quotes.push({mode,quote});data.draft.quote='';page='transition';flash=t('Maya’s private report was saved in this preview.','El informe privado de Maya se ha guardado en esta vista.');
    }else if(id==='discard'){
      if(page==='reviewOutside')Object.assign(data.draft,{provider:'',goal:'',support:''});
      if(page==='reviewRequest')data.draft.request='';
      if(page==='reviewQuote')data.draft.quote='';
      page=transition?'transition':page==='reviewRequest'?'meeting':'overview';
    }else return;
    draw('page');
  });
  draw();
};
})();
