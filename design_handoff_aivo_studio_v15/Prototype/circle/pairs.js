(()=>{
 'use strict'
 const $=q=>document.querySelector(q)
 const roles={
  parent:['Parent','heart','sessions','Compare the saved reading activity with the learner’s original task. Only the parent sees the support history here.'],
  teacher:['Teacher','graduation-cap','student','The teacher can review the skill, current goal and classroom supports. The learner works on the corresponding reading activity.'],
  caregiver:['Caregiver','hand-heart','session','The caregiver sees the instructions for reading together. The learner opens the same activity and chooses how to respond.'],
  therapist:['Therapist','message-circle','client','The therapist sees the assigned communication goal and supports. Echo offers a way to practise a message without speaking.']
 }
 const query=new URLSearchParams(location.search)
 let role=Object.hasOwn(roles,query.get('role'))?query.get('role'):'parent',person=query.get('learner')==='Jordan'?'Jordan':'Alex',dispose,adult
 const buttons=(field,id,label,icon)=>'<button type="button" data-'+field+'="'+id+'" aria-pressed="false">'+(icon?window.ico(icon,18):'')+label+'</button>'
 $('#roles').innerHTML=Object.entries(roles).map(([k,[label,icon]])=>buttons('role',k,label,icon)).join('')
 $('#people').innerHTML=['Alex','Jordan'].map(p=>buttons('learner',p,p)).join('')
 $('#reset').insertAdjacentHTML('afterbegin',window.ico('rotate-ccw',18))
 function enlarge(key){
  const grid=$('.pairGrid')
  if(grid.dataset.large===key||!key)delete grid.dataset.large
  else grid.dataset.large=key
  for(const [who,button,label] of [['adult',$('#largeAdult'),'adult'],['child',$('#largeChild'),'learner']]){
   const active=grid.dataset.large===who
   button.setAttribute('aria-pressed',String(active));button.textContent=active?'Show both':'Expand '+label
  }
 }
 function render(){
  dispose?.();enlarge('')
  for(const b of document.querySelectorAll('[data-role],[data-learner]'))b.setAttribute('aria-pressed',String(b.dataset.role===role||b.dataset.learner===person))
  const [title,icon,page,explain]=roles[role],teen=person==='Jordan',speech=role==='therapist'
  const activity=speech?(teen?'Request a change of pace':'Ask for another turn'):(teen?'On the way to a show':'Our robot at the school fair')
  $('#story').innerHTML=window.ico(icon,25)+'<div><strong>'+activity+'</strong><p>'+explain+'</p></div>'
  $('#adultTitle').textContent=title+' · '+({sessions:'Saved work',student:'Student',session:'Read together',client:'Communication'})[page]
  $('#childTitle').textContent=person+' · '+(speech?'Echo':'Sage')
  adult=document.createElement('iframe')
  adult.title=title+' view for '+person
  $('#adult').replaceChildren(adult)
  adult.src=role==='parent'?'../family/preview.html':'app.html'
  dispose=window.mountStudio($('#child'),{person,subject:speech?'echo':'sage',index:speech?6:role==='caregiver'?0:1,interactive:true})
 }
 window.addEventListener('message',ev=>{
  if(!adult||ev.source!==adult.contentWindow||ev.origin!==location.origin)return
  const kind=ev.data?.kind,page=roles[role][2]
  if(kind==='family-ready'&&role==='parent')ev.source.postMessage({kind:'family-config',page,who:person,family:false,dir:'ltr',status:'normal'},location.origin)
  if(kind==='circle-ready'&&role!=='parent')ev.source.postMessage({kind:'circle-config',role,page,person,actor:'',dir:'ltr',status:'normal',pro:false},location.origin)
  if(kind==='circle-open'&&ev.data.role==='parent'){role='parent';render()}
 })
 document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return
  if(b.id==='largeAdult'||b.id==='largeChild'){enlarge(b.id==='largeAdult'?'adult':'child');return}
  if(b.dataset.role)role=b.dataset.role
  if(b.dataset.learner)person=b.dataset.learner
  render()
 })
 render()
})()
