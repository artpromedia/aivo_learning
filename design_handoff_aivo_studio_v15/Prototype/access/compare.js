(()=>{
const $=s=>document.querySelector(s),opts=$('#choose'),lang=$('#lang'),width=$('#size'),frame=$('#target'),q=new URLSearchParams(location.search),index=window.AccessIndex,keys=Object.keys(index)
const repo='https://github.com/artpromedia/aivo_learning/blob/968c65146efb15f83afe0ce67d05d1ebb1875392/'
keys.forEach(k=>opts.add(new Option(index[k].sec+' · '+index[k].title,k)))
Object.entries(window.accessLanguages).forEach(([k,v])=>lang.add(new Option(v,k)))
opts.value=keys.includes(q.get('screen'))?q.get('screen'):'email'
if(Object.hasOwn(window.accessLanguages,q.get('lang')))lang.value=q.get('lang')
if(['390','820','1024','1280'].includes(q.get('width')))width.value=q.get('width')
let ready=false
function size(){
 const w=+width.value,scale=Math.min(1,$('#holder').clientWidth/w)
 frame.style.cssText='width:'+w+'px;height:'+Math.max(545/scale,({390:844,820:1080,1024:768,1280:900})[w])+'px;transform-origin:top left;transform:scale('+scale+');margin:0 auto'
}
function refresh(){
 const id=opts.value,m=index[id],rtl=lang.value==='ar',phone=width.value==='390',isPin=m.sec==='5c'&&id!=='kidnativereset'
 let shot=''
 if(id==='email')shot='customer-'+(rtl?'rtl':phone?'phone':'desktop')
 if(id==='badpassword')shot='customer-'+(phone?'phone':'desktop')+'-mismatch'
 if(id==='schoolfind')shot='staff-'+(rtl?'ar':'en')
 const source=repo+m.src.split('/').map(encodeURIComponent).join('/')
 $('#name').textContent=m.title
 $('#change').textContent=m.change
 $('#parity').textContent=isPin?'Approved web change. The old return stopped at parent home. After guardian verification and permission checks, the new flow resets the selected learner’s PIN and returns to their sign-in.':id==='link'?'Reference only. This method is absent from email-first sign-in.':id.includes('voucher')?'The service distinguishes voucher results. The current client combines failures. See the handoff before implementing separate labels.':'Design intent is to keep the same steps and destination. '+m.next
 $('#priorHead').textContent=shot?'Current · Repository capture':'Current · Source diagram'
 $('#old').innerHTML=shot?'<a target="_blank" rel="noopener" href="before/'+shot+'.png"><img class="original '+(/phone|rtl|staff-ar/.test(shot)?'phone':'')+'" alt="Open full-size '+shot+' screenshot" src="before/'+shot+'.png"></a>':window.prior(id,m)
 $('#caption').innerHTML=(shot?'Isolated Chromium fixture · '+(/phone|rtl|staff-ar/.test(shot)?'phone':'desktop')+' · '+(/rtl|staff-ar/.test(shot)?'Arabic':'English')+'. Open the image for full size. ':'Read-only English reference. ')+'<a target="_blank" rel="noopener" href="'+source+'">Inspect source ↗</a>'
 const mode=m.src.includes('apps/mobile')?'native':['phone','sms'].includes(id)?'legacy':['email','failed','provider'].includes(id)?'social':'web'
 const config={mode,lang:lang.value,age:['middle','teen'].includes(q.get('age'))?q.get('age'):'early',calm:q.get('calm')==='true',board:q.get('board')==='true',scan:q.get('scan')==='true'}
 $('#live').href='./?'+new URLSearchParams({...config,width:width.value})+'#'+id
 $('#current').textContent=width.value+' px · '+window.accessLanguages[lang.value]+'. This scaled preview is read-only. Open the interactive screen to use controls. Protected routes start with verification.'
 size()
 if(ready)frame.contentWindow.postMessage({kind:'access-config',view:id,...config,domain:'family',plan:'none',result:'usual',clear:true,proof:true},location.origin)
}
for(const el of [opts,lang,width])el.onchange=refresh
for(const [id,delta] of [['#next',1],['#prev',-1]])$(id).onclick=()=>{opts.selectedIndex=(opts.selectedIndex+delta+keys.length)%keys.length;refresh()}
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data.kind==='access-ready'){ready=true;refresh()}})
window.addEventListener('resize',size)
refresh();frame.src='preview.html'
})()
