function revise(){
 for(const a of document.querySelectorAll('[data-preview]')){
  const u=new URL(a.href)
  u.searchParams.set('frame',$('#framePick').value)
  u.searchParams.set('access',$('#inputPick').value)
  if($('#quietPick').checked)u.searchParams.set('calm','on');else u.searchParams.delete('calm')
  a.href=u.href
 }
}
for(const s of document.querySelectorAll('.demoTools select,.demoTools input'))s.onchange=revise
revise()
$('#reviewAge').onchange=()=>{if(data)draw()}
fetch('adult-examples.json').then(r=>r.json()).then(cases=>{
 const group=[...document.querySelectorAll('[data-adult]')]
 const profile=k=>{group.forEach(n=>n.setAttribute('aria-pressed',n.dataset.adult===k));$('#subjectPanel').innerHTML=adultDetails(cases[k])}
 group.forEach(el=>el.onclick=()=>profile(el.dataset.adult))
 profile('workshop')
}).catch(()=>$('#subjectPanel').innerHTML='<p>This example could not open. <a href="./">Try again</a></p>')
