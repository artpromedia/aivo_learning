(()=>{
const load=async file=>{const r=await fetch('../'+file);if(!r.ok)throw Error();return r.json()}
window.mountStudio=(container,{person='Alex',subject='sage',board=false,index=1,interactive=false}={})=>{
 const frame=document.createElement('iframe')
 const abort=new AbortController()
 frame.title='Learner Studio · '+person
 if(!interactive){frame.tabIndex=-1;frame.inert=true}
 container.replaceChildren(frame)
 const src=person==='Jordan'?'concert':'workshop'
 const request=Promise.all([load('gate1/supports.json'),load('gate3b/'+src+'.json')])
 async function start(e){
  if(e.source!==frame.contentWindow||e.origin!==location.origin||e.data?.kind!=='ready')return
  try{
   const [config,sample]=await request
   const profile={...Object.fromEntries(config.profile.map(([k,,v])=>[k,v])),...sample.supports,lang:'en',key:'Space',hold:'550',confirm:'off'}
   if(!Object.hasOwn(sample.batch,subject)){
    const [ls,hs]=await Promise.all([load('gate3b/lessons.json'),load('gate3b/help.json')]),k=subject+'-'+(person==='Jordan'?10:5)
    if(ls[k]){sample.batch[subject]=ls[k];sample.hints[subject]=hs[k];sample.plan=[subject,...sample.plan]}
    else subject='sage'
   }
   if(subject==='echo'){
    // The same ordering primitive and wording as the saved communication example.
    const teen=person==='Jordan', lesson=sample.batch.echo, step=lesson.steps[6]
    index=6
    lesson.title=teen?'Request a change of pace':'Ask for another turn'
    lesson.goal=lesson.title
    lesson.product=teen?'Please slow down':'My turn please'
    const parts=teen?['slow down','Please']:['turn','please','My']
    step.scene={items:parts.map((label,n)=>({id:'abc'[n],label,assetId:'kit.language.word'}))}
    step.prompt=teen?'Ask someone to slow down.':'Ask for another turn.'
    step.tutorLines=['Put the words in order. You can use the tiles without speaking.']
    delete step.registers
    sample.hints.echo.s7=['Take your time.','Look at the word with a capital letter.',teen?'Start with “Please”.':'Start with “My”.',lesson.product+'.']
   }
   if(abort.signal.aborted)return
   frame.contentWindow.postMessage({kind:'jump',index,profile,firstName:person,page:subject,world:sample.world,age:sample.age,plan:sample.plan,batch:sample.batch,hints:sample.hints,gradeKey:src+'-'+subject+'-compare',quietComparison:true,openBoard:board},location.origin)
  }catch{if(!abort.signal.aborted){container.innerHTML='<p role="alert">The learner view could not open. Close the preview and try again.</p>'}}
 }
 window.addEventListener('message',start,{signal:abort.signal})
 frame.src='../gate3b/app.html'
 return ()=>{abort.abort();frame.remove()}
}
})()
