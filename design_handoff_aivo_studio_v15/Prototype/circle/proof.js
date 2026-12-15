(()=>{
for(let el of document.querySelectorAll('[data-icon]'))el.innerHTML=window.ico(el.dataset.icon,22)
const field=document.querySelector('#term'),scope=document.querySelector('#scope'),label=document.querySelector('#total')
if(!field)return
const rows=[...document.querySelectorAll('[data-key]')]
function go(){
 const t=field.value.trim().toLowerCase()
 let n=0
 for(const tr of rows){
   tr.hidden=!!((scope.value&&scope.value!==tr.dataset.key)||!tr.textContent.toLowerCase().includes(t))
   if(!tr.hidden)n++
 }
 label.textContent=n?('Showing '+n+' of '+rows.length):'No match. Try another word or group.'
}
field.addEventListener('input',go);scope.addEventListener('change',go);go()
})()
