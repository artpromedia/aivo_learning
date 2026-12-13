/* Subject tools. Public stimuli and observable manipulations only. Outcomes belong to the server. */
(() => {
'use strict'
const P='predict-first', C='read-the-results', R='run-the-steps', F='fix-the-bug', M='find-on-map', W='plan-a-route', B='echo-the-rhythm', T='test-and-improve'
const has=t=>[P,C,R,F,M,W,B,T].includes(t)
const seq=n=>Array.from({length:n},(_,i)=>i), human=s=>s.charAt(0).toUpperCase()+s.slice(1), text=s=>'<bdi>'+esc(s)+'</bdi>'
const row=content=>content?'<div class="pr-row">'+content+'</div>':''
const note=s=>'<p class="pr-note" role="status">'+text(s)+'</p>'
const svg=(size,body)=>'<svg aria-hidden="true" viewBox="0 0 80 80" width="'+size+'" height="'+size+'" fill="none" stroke="#393654" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">'+body+'</svg>'
const beam='<path fill="#f6bd7c" d="M8 23h64v12H8z"/><path d="M13 29h54" stroke="#ac683b"/><path fill="#bacddd" d="M15 35h10v30H15zm40 0h10v30H55z"/><path d="m60 35-20 20-20-20M9 65h22m18 0h22"/><path d="M4 55q6-4 12 0t12 0t12 0t12 0t12 0t12 0" stroke="#197b95" stroke-width="4"/>'
const pin='<path fill="#edac65" d="M40 70S17 44 17 30a23 23 0 0 1 46 0C63 44 40 70 40 70Z"/><circle cx="40" cy="30" r="9" fill="white"/>'
const flag='<path d="M19 69V11m-8 58h16"/><path d="M19 13q11-7 24 0t24 0v30q-12 7-24 0t-24 0Z" fill="#f5c563"/>'
const compass='<circle cx="40" cy="40" r="31" fill="#f2fbfa"/><circle cx="40" cy="40" r="26" stroke="#8dc9c0"/><path d="M40 13 28 48l12-6 12 6Z" fill="#4db7a2"/><path d="M40 66 28 48l12-6 12 6Z" fill="white"/><path d="M10 40h5m50 0h5"/>'
const school='<path fill="#fee1b0" d="M12 35h56v31H12z"/><path d="m7 35 33-21 33 21Z" fill="#cb846b"/><path fill="#a5dddd" d="M18 43h8v10h-8zm36 0h8v10h-8z"/><path fill="white" d="M33 66V46h14v20Z"/><circle cx="40" cy="28" r="4" fill="white"/>'
const lake='<path d="M9 49C-1 32 26 31 37 19c16-15 21 9 29 15 22 13-12 32-31 29Q15 62 9 49Z" fill="#a3dfec"/><path d="M21 42q5-5 12 0t12 0t12 0m-27 9q5-5 12 0t12 0" stroke="#286886"/>'
const park='<path d="M41 13C20 6 4 36 22 47q-5 17 17 11 19 9 20-9C80 41 64 9 41 13Z" fill="#a8dfb7"/><path d="M40 32v36m0-22 11-11m-11 16L29 40M28 69h24"/>'
const gate='<path fill="#f6d8b6" d="M8 19h12v49H8zm52 0h12v49H60z"/><path d="M20 35q20-19 40 0v30H20zm9-6v36m11-39v39m11-36v36M20 44h40"/><path d="M6 17h16m36 0h16"/>'
const cork='<g transform="rotate(-14 40 40)"><path d="M16 25q24-17 48 0l-3 31q-21 14-42 0Z" fill="#dfac75"/><ellipse cx="40" cy="25" rx="24" ry="10" fill="#ffda9e"/><path d="m24 41 5 2m11 8 3-2m11-10h2M28 25h2m13-3h4m-14 7h3m19 22h2" stroke="#97623f"/></g>'
const can='<path d="M10 8h60l-7 59q-23 9-46 0Z" fill="#f1fafc"/><path d="M13 30q10-5 21 0t21 0q6-3 12 0l-4 37q-23 9-46 0Z" fill="#a2dded"/><path d="M16 44h10m-9 10h7M14 19h12"/><circle cx="47" cy="46" r="3" fill="white"/><circle cx="53" cy="57" r="4" fill="white"/>'
const graph='<path d="M11 9v59h61"/><path d="M18 42h11v26H18z" fill="#f1c374"/><path d="M36 20h11v48H36z" fill="#83c1c3"/><path d="M54 31h11v37H54z" fill="#c5b2ef"/>'
const drum='<path d="M10 27h60v28c0 18-60 18-60 0Z" fill="#efb2ce"/><path d="m11 31 11 31 12-25 12 28 12-29 11 22"/><ellipse cx="40" cy="27" rx="30" ry="12" fill="#fff"/><path d="M33 27 13 7m33 17L60 3" stroke-width="4"/>'
const musical='<path d="M23 57V18l40-8v40M23 31l40-8" stroke-width="5"/><ellipse cx="15" cy="59" rx="9" ry="7" fill="#a88fdc"/><ellipse cx="55" cy="51" rx="9" ry="7" fill="#a88fdc"/>'
const rest='<rect x="11" y="11" width="58" height="58" rx="18" fill="#eeeef6"/><path d="M32 29v22m16-22v22" stroke-width="6"/>'
const blocks='<path d="M12 8h17v5h9V8h22q6 0 6 6v17H38v5h-9v-5H12Z" fill="#a6dce7"/><path d="M12 31h17v5h9v-5h28v23H38v5h-9v-5H12Z" fill="#fcda92"/><path d="M12 54h17v5h9v-5h28v15H12Z" fill="#b6dcbb"/><path d="M44 21h13M44 43h9M44 62h10"/>'
const grid='<rect x="7" y="7" width="66" height="66" rx="9" fill="#e7f6fb"/><path d="M7 29h66M7 51h66M29 7v66m22-66v66" stroke="#6e92ad"/><path d="M18 62h22V18h22" stroke-width="4"/><circle cx="18" cy="62" r="6" fill="#fae2aa"/><circle cx="62" cy="18" r="6" fill="#9dd7ba"/>'
const mover='<path d="M40 7 67 65 40 55 13 65Z" fill="#a2ddef"/><circle cx="40" cy="41" r="7" fill="white"/>'
const map='<path d="M6 18 28 9l24 9 22-9v53l-22 9-24-9-22 9Z" fill="#d1eacf"/><path d="M28 9v53l24 9V18Z" fill="#f9ebc2"/><path d="m7 35 21 11 24-7 21 14" stroke="#67acc5" stroke-width="7"/><path d="m17 56 12-22 18 15 17-22" stroke-dasharray="4 5" stroke-width="3"/><circle cx="64" cy="27" r="5" fill="#ecb371"/>'
const time='<path stroke-width="4" d="M8 40h64M17 40V16m23 24v24m23-24V16"/><rect x="6" y="9" width="22" height="16" rx="5" fill="#b4e3dc"/><rect x="29" y="56" width="22" height="16" rx="5" fill="#cfc3f8"/><rect x="52" y="9" width="22" height="16" rx="5" fill="#ffdbab"/><circle cx="17" cy="40" r="5" fill="white"/><circle cx="40" cy="40" r="5" fill="white"/><circle cx="63" cy="40" r="5" fill="white"/>'
const strut='<path d="M8 62 40 10l32 52Z" fill="#fce6c3"/><path d="M40 10v52M8 62l32-30 32 30"/><circle cx="40" cy="10" r="5" fill="white"/><circle cx="8" cy="62" r="5" fill="white"/><circle cx="72" cy="62" r="5" fill="white"/>'
const pieces={
 'investigation.sample':cork,'investigation.control':can,'investigation.table':can,'investigation.chart':graph,
 'structures.beam':beam,'structures.support':strut,'structures.joint':strut,'structures.load':'<rect x="15" y="29" width="50" height="40" rx="6" fill="#cabaca"/><path d="M30 29V17a10 10 0 0 1 20 0v12M15 44h50"/>',
 'map.tile':map,'map.pin':pin,'map.route':grid,'map.compass':compass,
 'code.grid':grid,'code.block':blocks,'code.cursor':mover,'code.trace':grid,
 'rhythm.strip':musical,'rhythm.rest':rest,'rhythm.pad':drum,'rhythm.beat':musical,
 'timeline.axis':time,'timeline.period':time,'timeline.event':flag
}
function pic(key,size=54){const art=pieces[String(key).replace(/^kit\./,'')];return typeof art==='string'?svg(size,art):''}
const btn=(op,h,v='',cl='',aria='',extra='')=>b('pr-'+op,h,'soft pr-btn '+cl,String(v),aria,extra)
const sym=ctx=>ctx.symbols?'<span class="pr-symbol" aria-hidden="true" lang="en">licensed symbol set (Mulberry)</span>':''
const pressed=on=>'aria-pressed="'+!!on+'"'
const units=n=>n+(n===1?' unit':' units')
const page=(list,k,a,ctx)=>{
 const size=Math.max(1,Number(ctx.amount)||99),n=Math.max(1,Math.ceil(list.length/size)),i=(a['page_'+k]||0)%n
 return {ids:list.slice(i*size,i*size+size),more:n>1?btn('page',icon('replay',19)+text((i===n-1?'First ':'More ')+k),k+'|'+n,'pr-more'):''}
}
const compact=ctx=>Number(ctx.amount)<99
function bank(parts,a,ctx,kind='pieces'){
 if(compact(ctx)&&a.pick!=null)return row(btn('cancel',text('Put down '+parts[a.pick].name+(parts[a.pick].info?' · '+parts[a.pick].info:'')),'','pr-selected'))
 const pg=page(seq(parts.length),kind,a,ctx)
 return row(pg.ids.map(i=>{
  const p=parts[i],on=a.pick===i
  return btn('pick',p.art+'<span>'+text(p.name)+(on?'<small>Picked up</small>':p.info?'<small>'+text(p.info)+'</small>':'')+'</span>'+sym(ctx),i,'ts-token pr-source',(on?'Put down ':'Pick up ')+p.name+(p.info?', '+p.info:''),'data-pick '+pressed(on))
 }).join('')+pg.more)
}
function place(i,body,cl,label,selected,pg,a,ctx){
 const allowed=pg.ids.includes(i),live=allowed&&(a.pick!=null||!compact(ctx))
 if(live)return btn('drop',body,i,'pr-target '+cl,label,'data-drop '+pressed(selected))
 return '<div class="'+cl+' ts-quiet" '+(allowed?'data-drop data-cmd="pr-drop" data-v="'+i+'" ':'')+'role="img" aria-label="'+esc(label)+'">'+body+'</div>'
}
const paging=(pg,a,ctx)=>pg.more&&(a.pick!=null||ctx.method==='drag'||!compact(ctx))?row(pg.more):''
function commandArrow(d,size=28){return svg(size,'<g transform="rotate('+({up:0,right:90,down:180,left:270}[d]||0)+' 40 40)"><path d="M40 68V14M14 38l26-26 26 26" stroke-width="9" stroke="currentColor"/></g>')}
function predict(c,a,ctx){
 const pg=page(seq(c.zones.length),'places',a,ctx),obj=pic(c.object,48)||ctx.pic(c.object,48),name=ctx.asset(c.object)?.name||'marker'
 const upper=bank([{name,art:obj}],a,ctx)
 const water='<div class="ts-basin">'+c.zones.map((z,i)=>{
 const on=i===a.mark
 return place(i,'<span>'+text(z.label)+'</span>'+(on?obj:'<span class="ts-ring" aria-hidden="true"></span>'),'ts-depth'+(on?' ts-chosen':''),'Put '+name+' at '+z.label+(on?', placed here':''),on,pg,a,ctx)
 }).join('')+'</div>'
 return upper+water+paging(pg,a,ctx)+row(btn('pass',a.pass?'Make a prediction':'Pass for now','','pr-skip','',pressed(a.pass)))
}
function chart(c,a,ctx){
 const pg=page(seq(c.readings.length),'readings',a,ctx)
 const hi=Math.max(0,...c.readings.map(x=>x.value)),lo=Math.min(0,...c.readings.map(x=>x.value)),span=hi-lo||1
 return bank([{name:'Pin',art:svg(36,pin)}],a,ctx)+'<div class="ts-graph" dir="ltr">'+c.readings.map((r,i)=>{
 const yes=a.mark===i, value=r.value+' '+c.unit
 const track='<span class="ts-track" style="--zero:'+(-lo/span*100)+'%"><i style="width:'+(Math.abs(r.value)/span*100)+'%;left:'+((Math.min(0,r.value)-lo)/span*100)+'%"></i></span>'
 return place(i,'<b>'+text(r.label)+'</b>'+track+'<span>'+text(value)+'</span>'+(yes?svg(32,pin):'<span class="ts-ring"></span>'),'ts-bar'+(yes?' ts-chosen':''),'Pin '+r.label+', '+value+(yes?', pinned':''),yes,pg,a,ctx)
 }).join('')+'</div>'+paging(pg,a,ctx)
}
const col=n=>String.fromCharCode(65+n)
const xy=(c,i)=>col(i%c.cols)+(1+Math.floor(i/c.cols))
const here=(c,a)=>a.route?.at(-1)??c.start
const around=(c,p)=>[p-c.cols,p+1,p+c.cols,p-1].filter(i=>i>=0&&i<c.cols*c.rows&&!c.blocked.includes(i)&&Math.abs(Math.floor(i/c.cols)-Math.floor(p/c.cols))+Math.abs(i%c.cols-p%c.cols)===1)
const where=(c,p)=>[c.landmarks.find(l=>l.id===p.anchor)?.label,[p.north?Math.abs(p.north)+(p.north>0?' north':' south'):'',p.east?Math.abs(p.east)+(p.east>0?' east':' west'):''].filter(Boolean).join(', ')].join(' · ')
function mapHead(c){
 return '<div class="ts-compass">'+svg(40,compass)+'<span>North is up. East is right.</span></div>'
}
function gridWrap(c,html,cl=''){
 return '<div class="ts-scroll"><div class="ts-grid '+cl+'" dir="ltr" role="group" aria-label="Grid" style="--cols:'+c.cols+'">'+html+'</div></div>'
}
function mapView(t,c,a,ctx,staticOnly=false){
 const move=t===W,position=here(c,a),path=[c.start,...a.route||[]],options=move?around(c,position):seq(c.rows*c.cols)
 const pg=page(options,'places',a,ctx)
 const parts=move?[{name:'Move from '+xy(c,position),art:svg(35,mover)}]:c.pins.map((p,i)=>({name:'Pin '+(i+1),art:svg(34,pin),info:where(c,p)}))
 const guide=move?'<p class="ts-help">'+text('Start '+xy(c,c.start)+'. '+(c.via.length?'Visit '+c.via.map(v=>xy(c,v)).join(', ')+'. ':'')+'Finish '+xy(c,c.finish)+'. Use up to '+c.maxMoves+' moves.')+'</p>':''
 const body=seq(c.rows*c.cols).map(i=>{
 const x=xy(c,i),herePins=move?[]:c.pins.flatMap((p,j)=>a.pins?.[j]===i?[j+1]:[]),label=c.landmarks?.find(l=>l.cell===i)?.label||'',blocked=c.blocked?.includes(i)
 const routeLabel=i===c.finish?'Finish':i===c.start?'Start':c.via?.includes(i)?'Stop '+(c.via.indexOf(i)+1):''
 const piece=label?(/pond|lake|pool|water/i.test(label)?lake:/wood|park|tree/i.test(label)?park:/gate|arch/i.test(label)?gate:school):i===c.finish?flag:''
 const isOn=move?path.includes(i):herePins.length>0
 const detail=move?(blocked?'Closed':routeLabel):label
 const status=move&&position===i?'Here':herePins.length?'Pin '+herePins.join(', '):''
 const stepNo=move&&a.route?.includes(i)?a.route.indexOf(i)+1:0
 const h='<span class="ts-code">'+x+'</span>'+(piece?svg(35,piece):'')+(detail?'<span>'+text(detail)+'</span>':'')+(stepNo?'<b class="ts-count">'+stepNo+'</b>':'')+(status?'<strong>'+text(status)+'</strong>':'')
 const cl='ts-square'+(isOn?' ts-chosen':'')+(blocked?' ts-block':'')+(position===i?' ts-loc':'')
 const name=[x,detail,status].filter(Boolean).join(', ')
 return staticOnly||!options.includes(i)?'<div class="'+cl+'" role="img" aria-label="'+esc(name)+'">'+h+'</div>':place(i,h,cl,(move?'Move to ':'Place pin on ')+name,isOn,pg,a,ctx)
 }).join('')
 const board=gridWrap(c,body,staticOnly?'ts-art':'ts-map')
 return staticOnly?board:mapHead(c)+guide+bank(parts,a,ctx,'pins')+board+paging(pg,a,ctx)
}
const curCode=(t,c,a)=>c.commands.map((x,i)=>t===R?c.commands[a.list?.[i]]:a.patch?.pos===i?c.replacements[a.patch.k]:x)
function journey(c,commands,limit){
 const path=[c.start]
 for(const dir of commands.slice(0,limit)){
 const p=path.at(-1),n=p+({right:1,left:-1,up:-c.cols,down:c.cols})[dir]
 if(!around(c,p).includes(n))return {path,stop:dir}
 path.push(n)
 }
 return {path}
}
function codeView(t,c,a,ctx,staticOnly=false){
 const moves=curCode(t,c,a),{path,stop}=journey(c,moves,a.limit||0),pos=path.at(-1)
 const board=gridWrap(c,seq(c.rows*c.cols).map(i=>{
 const label=i===c.start?'Start':c.blocked.includes(i)?'Blocked':i===c.finish?'Goal':''
 const mark=i===pos?svg(33,mover):i===c.finish?svg(31,flag):path.includes(i)?'<b>'+path.indexOf(i)+'</b>':''
 return '<div class="ts-square '+(c.blocked.includes(i)?'ts-block':i===pos?'ts-loc':path.includes(i)?'ts-chosen':'')+'" role="img" aria-label="'+esc([xy(c,i),label,i===pos?'Cursor':''].filter(Boolean).join(', '))+'"><span class="ts-code">'+xy(c,i)+'</span>'+mark+(label?'<span>'+label+'</span>':'')+'</div>'
 }).join(''),'ts-codegrid')
 const pg=page(seq(moves.length),'positions',a,ctx)
 const parts=(t===R?c.commands:c.replacements).map((dir,i)=>({art:commandArrow(dir),name:human(dir),info:t===R&&a.list?.includes(i)?'Place '+(a.list.indexOf(i)+1):''}))
 const blocks='<div class="ts-sequence" dir="ltr">'+moves.map((dir,i)=>{
 const chosen=t===R?!!dir:a.patch?.pos===i,cl='ts-slot'+(chosen?' ts-chosen':'')
 const item='<small>'+(i+1)+'</small>'+(dir?commandArrow(dir,27)+text(human(dir)):'<span class="ts-ring"></span>')
 return staticOnly?'<span class="'+cl+'">'+item+'</span>':place(i,item,cl,(t===R?'Place ':'Replace ')+(i+1)+(dir?', '+dir:''),chosen,pg,a,ctx)
 }).join('')+'</div>'
 if(staticOnly)return board+blocks
 return board+bank(parts,a,ctx,'commands')+blocks+paging(pg,a,ctx)+(moves.every(Boolean)?row(btn('run',icon('play',21)+'Run')+btn('step',a.limit===moves.length||stop?'Back to start':'One step')):'')
}
const padIndex=(c,k)=>c.pads.findIndex(p=>p.id===k)
const padArt=(p,k,n=34)=>svg(n,p.assetId==='kit.rhythm.rest'?rest:k===0?drum:k===1?musical:blocks)
let audio=null,voices=[]
function playPads(c,indexes,a){
 try{
 const Audio=window.AudioContext||window.webkitAudioContext
 if(!Audio)throw Error('audio')
 if(!audio||audio.state==='closed')audio=new Audio()
 if(audio.state==='suspended')audio.resume().catch(()=>{})
 for(const v of voices)try{v.stop()}catch{}
 voices=[]
 const time=audio.currentTime
 indexes.forEach((n,i)=>{
 const p=c.pads[n];if(!p||p.assetId==='kit.rhythm.rest')return
 const at=time+i*.52
 if(n===1){
 const noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.16),audio.sampleRate)
 const samples=noise.getChannelData(0)
 for(let j=0;j<samples.length;j++)samples[j]=(Math.random()*2-1)*Math.exp(-j/(audio.sampleRate*.038))
 const v=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain()
 v.buffer=noise;f.type='bandpass';f.frequency.value=1900;g.gain.value=.25
 v.connect(f);f.connect(g);g.connect(audio.destination);v.start(at);voices.push(v);return
 }
 const v=audio.createOscillator(),g=audio.createGain()
 v.type=n%2?'triangle':'sine';v.frequency.setValueAtTime([300,670,500,840][n],at)
 v.frequency.exponentialRampToValueAtTime([105,410,280,740][n],at+.09)
 g.gain.setValueAtTime(.001,at);g.gain.exponentialRampToValueAtTime(.12,at+.01);g.gain.exponentialRampToValueAtTime(.001,at+.21)
 v.connect(g);g.connect(audio.destination);v.start(at);v.stop(at+.23);voices.push(v)
 })
 a.last='The beat strip shows each sound and rest.'
 }catch{a.last='Audio is unavailable. Follow the pictures on the strip.'}
}
function rhythm(c,a,ctx,staticOnly=false){
 const pg=page(seq(c.beats.length),'beats',a,ctx)
 const strip=source=>'<div class="ts-sequence ts-beats" dir="ltr">'+c.beats.map((id,i)=>{
 const k=source?padIndex(c,id):a.list?.[i],p=c.pads[k],body='<small>'+(i+1)+'</small>'+(p?padArt(p,k,30)+text(p.label):'<span class="ts-ring"></span>')
 return source||staticOnly?'<span class="ts-slot">'+body+'</span>':place(i,body,'ts-slot'+(p?' ts-chosen':''),'Beat '+(i+1)+(p?', '+p.label:', empty'),!!p,pg,a,ctx)
 }).join('')+'</div>'
 if(staticOnly)return strip(false)
 return '<section class="ts-sample"><b>Pattern</b>'+strip(true)+row(btn('tune',icon('sound',22)+'Play pattern','example'))+'</section>'+
 bank(c.pads.map((p,k)=>({name:p.label,art:padArt(p,k)})),a,ctx,'sounds')+'<b>My rhythm</b>'+strip(false)+paging(pg,a,ctx)+(a.list?.some(x=>x!=null)?row(btn('tune',icon('sound',22)+'Play mine','mine')):'')
}
function build(c,a){
 return a.list??c.slots.map(slot=>{const id=c.starting.find(pair=>pair.slot===slot.id)?.piece,n=c.parts.findIndex(p=>p.id===id);return n<0?null:n})
}
const tally=(c,list)=>list.reduce((total,n)=>total+(c.parts[n]?.units||0),0)
const changed=(c,a)=>JSON.stringify(build(c,a))!==JSON.stringify(build(c,{}))
function bench(c,a,ctx,staticOnly=false){
 const list=build(c,a),pg=page(seq(c.slots.length),'mounts',a,ctx),tested=!!a.tests?.length
 const cards=c.parts.map((p,i)=>({name:p.label,art:pic(p.assetId,40)||ctx.pic(p.assetId,40),info:units(p.units)+(list.includes(i)?' · fitted':'')}))
 const layout='<div class="ts-bridge">'+c.slots.map((s,i)=>{
 const p=cards[list[i]],h='<small>'+text(s.label)+'</small>'+(p?p.art+text(p.name)+'<span>'+text(units(c.parts[list[i]].units))+'</span>':'<span class="ts-ring"></span>'),cl='ts-slot ts-mount'+(p?' ts-chosen':'')
 return !tested||staticOnly?'<div class="'+cl+'">'+h+'</div>':place(i,h,cl,'Fit to '+s.label+(p?', '+p.name:', open'),!!p,pg,a,ctx)
 }).join('')+'</div>'
 const readings=a.tests?.length?'<div class="ts-values"><span>First test <b>'+units(a.tests[0].value)+'</b></span>'+(a.tests.length>1?'<span>Last test <b>'+units(a.tests.at(-1).value)+'</b></span>':'')+'</div>':''
 if(staticOnly)return layout+readings
 return '<p class="ts-help">Model goal · '+units(c.goal)+' or more. Add the units on each fitted part.</p>'+(tested?bank(cards,a,ctx,'parts'):'')+layout+(tested?paging(pg,a,ctx):'')+readings+row(btn('test',icon('play',20)+(tested?'Test again':'Test this model')))
}
function need(step,a){
 const t=step.template,c=step.scene
 if(t===P)return a.pick!=null?'Choose where it might stop.':'Pick up the sample. Then put it in the water.'
 if(t===C)return a.pick!=null?'Put the pin on a bar.':'Pick up the pin. Then mark a bar.'
 if(t===B)return a.pick!=null?'Choose a beat on your strip.':c.pads.some(p=>p.assetId==='kit.rhythm.rest')?'Pick a sound or rest. Fill each beat.':'Pick a sound. Fill each beat.'
 if(t===M)return a.pick!=null?'Put the pin on the map.':'Pick a pin. Count from its landmark.'
 if(t===W)return (a.route||[]).length>=c.maxMoves?'You reached the move limit. Undo a move to change the path.':'Move one square at a time. End at the flag.'
 if(t===T&&a.pick!=null)return 'Choose where to fit the part.'
 if(t===T)return !a.tests?.length?'Test the model first.':changed(c,a)?'Test your new model.':'Fit a different part. Then test again.'
 if(t===F&&a.pick!=null)return 'Choose one move to replace.'
 if(t===R&&a.pick!=null)return 'Choose a place for the move.'
 if(t===F)return !a.patch?'Pick a new command. Replace one move.':'Run your changed program.'
 if(t===R)return curCode(t,c,a).every(Boolean)?'Run the program.':'Pick up each move. Put it in a place.'
 return 'Try a move.'
}
function ready(step,a){
 const t=step.template,c=step.scene
 if(t===P||t===C)return a.mark!=null||t===P&&!!a.pass
 if(t===M)return c.pins.every((_,i)=>a.pins?.[i]!=null)
 if(t===W)return !!a.route?.length&&here(c,a)===c.finish
 if(t===R||t===F)return (t!==F||!!a.patch)&&!!a.ran&&curCode(t,c,a).every(Boolean)
 if(t===B)return c.beats.every((_,i)=>a.list?.[i]!=null)
 if(t===T)return !!(a.tests?.length>1&&changed(c,a)&&JSON.stringify(a.tests.at(-1).list)===JSON.stringify(build(c,a)))
 return false
}
function describe(step,a){
 const c=step.scene,t=step.template
 if(t===P)return a.pass?'You passed this prediction.':a.mark!=null?'You predicted a position. '+c.zones[a.mark].label+'.':'You can place the sample.'
 if(t===C)return a.mark!=null?'You pinned '+c.readings[a.mark].label+' at '+c.readings[a.mark].value+' '+c.unit+'.':'No reading is pinned yet.'
 if(t===M)return a.pins?.some(x=>x!=null)?a.pins.map((v,i)=>v!=null?'You put pin '+(i+1)+' at '+xy(c,v)+'.':'').join(' '):'The pins are ready to move.'
 if(t===W)return a.route?.length?'You moved from '+xy(c,c.start)+' to '+a.route.map(v=>xy(c,v)).join(', then ')+'.':'The path starts at '+xy(c,c.start)+'.'
 if(t===T)return a.tests?.length?'Your first test measured '+units(a.tests[0].value)+'.'+(a.tests.length>1?' Your latest test measured '+units(a.tests.at(-1).value)+'.':''):'Your model is ready to test.'
 if(t===B)return a.list?.some(x=>x!=null)?'You placed these beats. '+c.beats.map((_,i)=>c.pads[a.list[i]]?.label||'empty').join(', ')+'.':'The strip is empty.'
 if(t===R||t===F){
 const moves=curCode(t,c,a),line=moves.filter(Boolean).join(', ')
 if(!a.limit)return t===F&&a.patch?'You replaced move '+(a.patch.pos+1)+' with '+moves[a.patch.pos]+'.':line?'Program moves. '+line+'.':'The program is empty.'
 const trace=journey(c,moves,a.limit)
 return (trace.path.length===1?'The cursor stayed at ':'The cursor moved to ')+xy(c,trace.path.at(-1))+'.'+(trace.stop?' It could not go '+trace.stop+'.':'')
 }
 return ''
}
const snapshotKeys=['mark','pass','list','patch','route','pins','tests','limit','ran']
function saveChange(a){
 const state=Object.fromEntries(snapshotKeys.map(k=>[k,a[k]]))
 a.history=[...(a.history||[]).slice(-18),JSON.parse(JSON.stringify(state))]
}
function placeOnce(input,k,i,len){
 const list=seq(len).map(j=>input?.[j]??null),old=list.indexOf(k)
 if(old!==-1)list[old]=list[i]
 list[i]=k
 return list
}
function act(cmd,v,step,a,ctx){
 const c=step.scene,t=step.template,i=Number(v)
 delete a.last
 if(cmd==='pr-page'){
 const [name,total]=String(v).split('|')
 a['page_'+name]=((a['page_'+name]||0)+1)%Number(total);return
 }
 if(cmd==='pr-undo'){
 if(a.history?.length){const old=a.history.pop();snapshotKeys.forEach(k=>delete a[k]);Object.assign(a,old)}
 delete a.pick;delete a.page_places;return
 }
 if(cmd==='pr-hear'){ctx.speak?.(describe(step,a));return}
 if(cmd==='pr-pass'){saveChange(a);a.pass=!a.pass;delete a.pick;delete a.mark;return}
 if(cmd==='pr-cancel'){delete a.pick;return}
 if(cmd==='pr-tune'){
 const ns=c.beats.map((id,k)=>v==='example'?padIndex(c,id):a.list?.[k])
 playPads(c,ns,a);return
 }
 if(cmd==='pr-pick'){
 if(a.pick===i)delete a.pick;else a.pick=i
 delete a.pass;return
 }
 if(cmd==='pr-run'||cmd==='pr-step'){
 const moves=curCode(t,c,a)
 if(!moves.every(Boolean)){a.last=need(step,a);return}
 saveChange(a)
 const reset=a.limit===moves.length||journey(c,moves,a.limit||0).stop
 a.limit=cmd==='pr-run'?moves.length:reset?0:(a.limit||0)+1
 a.ran=a.limit===moves.length||!!journey(c,moves,a.limit).stop
 a.last=describe(step,a)
 if(t===F&&!a.patch)a.last+=' '+need(step,a)
 return
 }
 if(cmd==='pr-test'){
 const list=build(c,a).slice()
 if(a.tests?.length&&JSON.stringify(list)===JSON.stringify(a.tests.at(-1).list)){a.last='Try changing a part before testing again.';return}
 saveChange(a)
 a.tests=[...(a.tests||[]),{list,value:tally(c,list)}]
 delete a.pick;a.last=describe(step,a);return
 }
 if(cmd!=='pr-drop')return
 if(a.pick==null&&![P,C,W].includes(t)&&!(t===M&&c.pins.length===1)){a.last=need(step,a);return}
 const k=a.pick??0
 if(t===W&&(!around(c,here(c,a)).includes(i)||(a.route||[]).length>=c.maxMoves)){a.last=need(step,a);return}
 if(t===F&&c.replacements[k]===c.commands[i]){a.last='That command is already here. Choose another place.';return}
 saveChange(a)
 delete a.pick;delete a.pass
 if(t===P||t===C)a.mark=i
 if(t===M){a.pins=a.pins||[];a.pins[k]=i}
 if(t===W){a.route=[...(a.route||[]),i];delete a.page_places}
 if(t===B){a.list=a.list||[];a.list[i]=k}
 if(t===R||t===F){
 delete a.limit;delete a.ran
 if(t===F)a.patch={pos:i,k};else a.list=placeOnce(a.list,k,i,c.commands.length)
 }
 if(t===T){
 if(!a.tests?.length){a.last='Test the first model before changing it.';return}
 a.list=placeOnce(build(c,a),k,i,c.slots.length)
 a.last='You fitted '+c.parts[k].label+' at '+c.slots[i].label+'.'
 }else a.last=describe(step,a)
}
function html(step,a,ctx){
 const t=step.template,c=step.scene
 const body=t===P?predict(c,a,ctx):t===C?chart(c,a,ctx):t===M||t===W?mapView(t,c,a,ctx):t===R||t===F?codeView(t,c,a,ctx):t===B?rhythm(c,a,ctx):bench(c,a,ctx)
 const line=a.last||(a.pick!=null?need(step,a):ready(step,a)?describe(step,a):need(step,a))
 const adjust=a.history?.length?btn('undo',icon('replay',20)+'Undo'):''
 const read=btn('hear',icon('sound',22)+'Read my work')
 return '<div class="pr ts" data-template="'+esc(t)+'"><div class="pr-body">'+body+note(line)+row(adjust+read)+'</div></div>'
}
function art(step,a,ctx,s=null){
 const t=step.template,c=step.scene,summary=describe(step,a)
 const figure=t===M||t===W?mapView(t,c,a,ctx,true):t===R||t===F?codeView(t,c,a,ctx,true):t===T?bench(c,a,ctx,true):t===B?rhythm(c,a,ctx,true):''
 let nodes=[]
 if(t===C)nodes=c.readings.map((r,i)=>({label:r.label+' · '+r.value+' '+c.unit,mark:a.mark===i,level:(r.value-Math.min(0,...c.readings.map(r=>r.value)))/(Math.max(0,...c.readings.map(r=>r.value))-Math.min(0,...c.readings.map(r=>r.value))||1)}))
 else if(t===M)nodes=c.pins.flatMap((p,i)=>a.pins?.[i]!=null?[{label:'Pin '+(i+1)+' · '+xy(c,a.pins[i])}]:[])
 else if(t===W)nodes=[c.start,...a.route||[]].map(i=>({label:xy(c,i)}))
 else if(t===B)nodes=c.beats.map((v,i)=>({label:(i+1)+' · '+(c.pads[a.list?.[i]]?.label||'empty')}))
 else if(t===R||t===F)nodes=curCode(t,c,a).map((d,i)=>({label:(i+1)+' · '+(d||'empty')}))
 else if(t===T)nodes=(a.tests||[]).map((t,i)=>({label:'Test '+(i+1)+' · '+units(t.value)}))
 if(!nodes.length)nodes=[{label:summary}]
 const pg=page(seq(nodes.length),'places',s||{},ctx)
 const cells=nodes.map((n,i)=>{
 const marked=s?.pinned&&s.anchor===i
 const cl='ts-artcell'+(n.mark?' ts-chosen':'')
 const h=(marked?icon('check',21):'')+(n.mark?svg(23,pin):'')+text(n.label)+(n.level!=null?'<span class="ts-track" style="--zero:0%"><i style="width:'+n.level*100+'%;left:0"></i></span>':'')
 return s&&pg.ids.includes(i)?btn('drop',h,i,cl,'Mark '+n.label,'data-drop '+pressed(marked)):'<span class="'+cl+'">'+h+'</span>'
 }).join('')
 return '<div class="pr ts ts-work">'+figure+(s||!figure?row(cells):'')+(s?row(pg.more):'')+(!s?'<p>'+text(summary)+'</p>':'')+'</div>'
}

if(typeof document!=='undefined'&&document.addEventListener){
 // Standard buttons remain reachable by Tab. Spatial navigation is scoped to the map.
 document.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
  const board=e.target.closest?.('.ts[data-template]')
  if(!board)return
  if(e.key==='Backspace'&&board.dataset.template===W){
    const undo=board.querySelector('[data-cmd="pr-undo"]')
    if(undo){e.preventDefault();e.stopImmediatePropagation();undo.click()}
    return
  }
  if(!e.key.startsWith('Arrow'))return
  const grid=e.target.closest?.('.ts-map')
  if(!grid)return
  const cols=Number(grid.style.getPropertyValue('--cols')),cells=Array.from(grid.children)
  const anchor=board.dataset.template===W?grid.querySelector('.ts-loc'):e.target
  const start=cells.indexOf(anchor)
  if(start<0)return
  const change={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols}[e.key]
  const dest=start+change
  if(dest<0||dest>=cells.length||Math.abs(change)===1&&Math.floor(start/cols)!==Math.floor(dest/cols))return
  if(cells[dest].matches('button[data-drop]')){e.preventDefault();e.stopImmediatePropagation();cells[dest].focus()}
 },true)
 document.addEventListener('click',e=>{
  if(!voices.length||e.target.closest?.('[data-cmd="pr-tune"]'))return
  for(const v of voices)try{v.stop()}catch{}
  voices=[]
 },true)
}
window.Tech={has,pic,html,act,ready,need,describe,art}
})()
