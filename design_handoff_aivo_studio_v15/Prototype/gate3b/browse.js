const $=s=>document.querySelector(s),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let data,grade=+(new URLSearchParams(location.search).get('grade')??3)
if(!Number.isInteger(grade)||grade<0||grade>12)grade=3
const grades=Array.from({length:13},(_,i)=>i)
const linkTo=l=>'studio.html?tutor='+l.tutor+'&grade='+l.grade+'&age='+($('#reviewAge')?.value||10)+(l.skillAlt?'&course=statistics':'')
function draw(){
 const q=$('#filter').value.trim().toLowerCase()
 let ls=Object.values(data).filter(d=>d.grade===grade&&!d.skillAlt&&[d.title,d.tutor,d.identity.subject,d.goal].join(' ').toLowerCase().includes(q))
 $('#selection').textContent=(grade?'Grade '+grade:'Kindergarten')+' · '+ls.length+(ls.length===1?' lesson':' lessons')
 $('#examples').innerHTML=ls.map(l=>{
 const t=roster[l.tutor]
 return '<a href="'+linkTo(l)+'" class="fixture"><div class="portrait" style="background:'+t.tint+'"><img alt="" src="../bot'+t.art+'.webp" style="filter:hue-rotate('+(t.hue||0)+'deg)"></div><div><span style="color:'+t.ink+'">'+esc(l.identity.name)+' · '+esc(l.identity.subject)+'</span><h3>'+esc(l.title)+'</h3><p>'+esc(l.goal)+'</p></div><span class="goarr" aria-hidden="true">→</span></a>'}).join('')||'<p>No lessons match. Try another word or grade.</p>'
 for(const b of document.querySelectorAll('[data-grade]'))b.setAttribute('aria-pressed',+b.dataset.grade===grade)
}
Promise.all(['catalog.json','../gate3/roster.json'].map(u=>fetch(u).then(r=>r.json()))).then(([d,r])=>{
 data=d;Object.assign(roster,r)
 if(data['nova-12-statistics'])data['nova-12-statistics'].skillAlt=true
 $('#grades').innerHTML=grades.map(i=>'<button data-grade="'+i+'" aria-label="'+(i?'Grade '+i:'Kindergarten')+'">'+(i||'K')+'</button>').join('')
 $('#grades').onclick=e=>{if(e.target.hasAttribute('data-grade')){grade=+e.target.dataset.grade;history.replaceState(null,'','?grade='+grade+'#matrix');draw()}}
 $('#filter').oninput=draw;draw()
}).catch(e=>{$('#examples').innerHTML='<p>Lessons could not load. <a href="./">Try again</a></p>';console.error(e)})
