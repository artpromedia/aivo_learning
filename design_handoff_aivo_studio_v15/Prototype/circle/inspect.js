(()=>{
 const yard=document.querySelector('#yard'),progress=document.querySelector('#progress'),issues=document.querySelector('#issues'),out=document.querySelector('#result'),run=document.querySelector('#run')
 const wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 const records=[],bad=[]
 const cases=['phone','tablet','desktop','rtl','first','empty','unmeasured','denied','loading','error','offline','waiting']
 let count=0
 function makeFrame(family){
  const f=document.createElement('iframe')
  f.style.height='950px';f.title='Check example';yard.append(f)
  const ready=new Promise(resolve=>{
   function receive(e){if(e.origin===location.origin&&e.source===f.contentWindow&&e.data?.kind===(family?'family-ready':'circle-ready')){window.removeEventListener('message',receive);resolve()}}
   window.addEventListener('message',receive)
  })
  f.src=family?'../family/preview.html':'app.html'
  return {f,ready}
 }
 async function test(role,rows){
  const family=role==='parent'
  const {f,ready}=makeFrame(family)
  await ready
  for(const [id,r,page] of rows){
   for(const k of ['first','empty','unmeasured','denied','loading','error','offline','waiting','rtl','phone','tablet','desktop']){
    const w=({phone:390,tablet:820,desktop:1280,rtl:390})[k]||390
    const status=cases.indexOf(k)<4?'normal':k,dir=k==='rtl'?'rtl':'ltr'
    f.style.width=w+'px'
    const person=page==='transition'?'Jordan':'Alex'
    const restricted=(family&&page==='district'||role==='caregiver'&&page==='invite'||role==='therapist'&&page==='access')
    if(restricted&&['phone','tablet','desktop'].includes(k)){
     f.contentDocument.documentElement.dir='ltr'
    }else f.contentWindow.postMessage({kind:family?'family-config':'circle-config',role:r,page,person,who:person,family:false,status,dir,actor:'',pro:false},location.origin)
    await wait()
    const dom=f.contentDocument,doc=dom.documentElement,part=dom.querySelector(family?'#stage':'#place')
    const body=part?.innerText?.trim()||''
    const headings=part?.querySelectorAll('h1,h2,h3').length||0
    const width=doc.scrollWidth,client=doc.clientWidth,ok=body.length>12&&headings>0&&width<=client+1&&doc.dir===dir&&(status==='normal'||!!part?.querySelector('.stateBox,.ccState'))&&(status!=='denied'||!/(Alex|Jordan) Chen/.test(body))
    let reason=!body?'blank':!headings?'heading':width>client+1?'width '+width+'/'+client+' '+Array.from(dom.body.querySelectorAll('*')).filter(el=>{let rect=el.getBoundingClientRect();return rect.right>client+1||rect.left< -1}).slice(0,8).map(el=>el.nodeName+'.'+el.className).join(','):doc.dir!==dir?'direction':'state'
    records[id][cases.indexOf(k)]=ok?'1':'0'
    if(!ok){bad.push([id,r,page,k,reason]);issues.textContent=bad.slice(-14).map(x=>x.join(' ')).join(' | ')}
    count++;progress.textContent=count+' / '+records.length*cases.length+' checked · '+bad.length+' to review'
   }
  }
  f.remove()
 }
 run.onclick=async()=>{
  run.disabled=true;records.length=bad.length=count=0;issues.textContent='';out.value=''
  const rows=await (await fetch('surfaces.json')).json()
  rows.forEach(()=>records.push(Array(cases.length).fill('?')))
  const batches={}
  rows.forEach(([r,p],id)=>{const isolated=(r==='parent'&&p==='district'||r==='caregiver'&&p==='invite'||r==='therapist'&&p==='access')
   const key=r+(isolated?'-isolated':id%3)
   ;(batches[key]??=[]).push([id,r,p])})
  await Promise.all(Object.values(batches).map(rows=>test(rows[0][1],rows)))
  out.value=records.map(row=>row.join('')).join(' ');progress.textContent='Finished · '+count+' checks · '+bad.length+' to review';issues.textContent=bad.map(x=>x.join(' ')).join(' | ');run.disabled=false
 }
})()
