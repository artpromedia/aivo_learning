(()=>{
const $=s=>document.querySelector(s),idx=window.AccessIndex,scenes=Object.keys(idx)
let count=0,issues=[]
const run=async(w,h,lang,age='early',support='')=>{
 const f=document.createElement('iframe')
 $('#yard').append(f);f.width=w;f.height=h
 const listen=(kind,v)=>new Promise(resolve=>{let clock=setTimeout(()=>{window.removeEventListener('message',done);resolve(false)},4200)
 function done(e){if(e.origin===location.origin&&e.source===f.contentWindow&&e.data?.kind===kind&&(!v||e.data.view===v)){window.removeEventListener('message',done);clearTimeout(clock);resolve(true)}}window.addEventListener('message',done)})
 const r=listen('access-ready');f.src='preview.html';if(!await r){issues.push('Frame startup failed');return}
 for(const view of scenes){
  if((age!=='early'||support)&&idx[view].area!=='kid')continue
  let sent=listen('access-nav',view)
  f.contentWindow.postMessage({kind:'access-config',view,mode:['phone','sms'].includes(view)?'legacy':['hosted','passkey'].includes(view)||idx[view].src.includes('apps/mobile')?'native':'social',lang,domain:'family',plan:'none',result:'usual',clear:true,proof:true,age,calm:support==='calm',scan:support==='switch',board:support==='board'},location.origin)
  let ok=await sent;await f.contentDocument.fonts.ready
  const doc=f.contentDocument.documentElement,b=f.contentDocument.body
  const over=doc.scrollWidth-doc.clientWidth
  if(!ok||over>1||doc.dir!==(lang==='ar'?'rtl':'ltr')||doc.lang!==lang||!b.querySelector('#stage .splash img,#panel h1')||b.innerText.includes('undefined')||/\{\w+\}/.test(b.innerText))issues.push([w,lang,view,age,support,ok?'':'no response',over].join(' '))
  $('#res').textContent=++count+' checked · '+issues.length+' to review'
  $('#issues').textContent=issues.slice(0,18).join('\n')
 }
 f.remove()
}
$('#run').onclick=async()=>{
 $('#run').disabled=true;count=0;issues=[]
 await Promise.all([[390,844],[820,1080],[1024,768],[1280,900]].flatMap(([w,h])=>['en','ar'].map(l=>run(w,h,l))))
 await Promise.all(['middle','teen','switch','board','calm'].map(k=>['middle','teen'].includes(k)?run(390,844,'en',k):run(390,844,'en','early',k)))
 if(new URLSearchParams(location.search).has('full'))await Promise.all(['es','fr','de','pt','zh','ja','ko','hi'].map(l=>run(390,844,l)))
 $('#res').textContent='Finished · '+count+' checked · '+issues.length+' to review';$('#run').disabled=false
}
})()
