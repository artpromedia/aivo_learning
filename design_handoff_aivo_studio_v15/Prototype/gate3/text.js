(()=>{
'use strict'
const by=id=>document.getElementById(id),value=id=>by(id).value,esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let data,active=null
const sample=(key,l)=>data.strings[key][l],mark=(t,l)=>'<span class="labtext" lang="'+l+'">'+tokens(t,l)+'</span>'
function tokens(t,l){
 let units
 if(typeof Intl.Segmenter==='function')units=[...new Intl.Segmenter(l,{granularity:'word'}).segment(t)]
 else units=[...t.matchAll(/\s+|[^\s]+/gu)].map(m=>({segment:m[0],index:m.index,isWordLike:!!m[0].trim()}))
 return units.map(w=>w.isWordLike?'<span data-index="'+w.index+'">'+esc(w.segment)+'</span>':esc(w.segment)).join('')
}
function preview(f,t,l){
 const uid=value('tutor'),tutor=roster[uid],age=value('age'),pose=value('pose').toLowerCase(),teen=age==='teen'
 const person=teen?'':bot(uid,pose).replace('<img ','<img style="filter:hue-rotate('+(tutor.hue||0)+'deg)" '),label=mark(t,l),style=f.style
 const wrapper=(inner,extra='')=>'<div class="panel" data-style="'+style+'" '+extra+'>'+inner+'</div>'
 if(style==='coach')return '<div class="coach">'+person+'<div class="speech"><div class="speaker"><bdi>'+tutor.name+'</bdi></div>'+label+'</div></div>'
 if(style==='path')return '<ol class="path">'+['start','watch','together','turn','extra','show'].map((k,n)=>'<li class="'+(n===2?'current':n<2?'past':'')+'"><span>'+(n<2?icon('check',19):n+1)+'</span><b>'+(n===2?label:esc(sample(k,l)))+'</b></li>').join('')+'</ol>'
 if(['friend','name','subject','greeting','resume','done'].includes(style))return wrapper(person+label)
 if(['next','plan','shelf','world'].includes(style))return wrapper((teen?icon('book',36):'<img src="prop'+(style==='world'?0:style==='plan'?1:3)+'.webp" width="62" alt="">')+label)
 if(['piece','unit','marker'].includes(style))return wrapper('<span class="scaleArt" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'+label)
 if(style==='board')return wrapper('<span class="slot" lang="en" dir="ltr">licensed symbol set (Mulberry)</span>'+label)
 if(style==='input')return wrapper(label,'role="region" tabindex="0" aria-label="Scrollable text sample"')
 const pict={duration:'clock',nav:'home',primary:'check',support:'pause',room:'book',hint:'bulb',settings:'settings',status:'bookmark',tile:'hand',photo:'gallery',state:'path',scene:'calm',sort:'review',feedback:'eye',model:'play',open:'book'}[style]
 return wrapper((pict?icon(pict,30):'')+label)
}
function stop(){
 const previous=active;active=null
 if(previous){window.speechSynthesis?.cancel();previous.button.setAttribute('aria-pressed','false');previous.button.setAttribute('aria-label',previous.label);previous.button.innerHTML=icon('sound');previous.frame.querySelectorAll('.lit').forEach(el=>el.classList.remove('lit'))}
}
function read(button){
 const same=active?.button===button;stop()
 if(same){by('voice').textContent='Playback stopped.';return}
 const frame=button.closest('.specimen').querySelector('.frame'),el=frame.querySelector('.labtext'),language=el.lang,locale=data.locales[language]
 const synth=window.speechSynthesis
 const unavailable='No '+locale.name+' voice is available here. The caption is still visible.'
 if(!synth||!window.SpeechSynthesisUtterance){by('voice').textContent=unavailable;return}
 const voices=synth.getVoices(),matching=voices.filter(v=>v.lang.toLowerCase().split(/[-_]/)[0]===language)
 if(voices.length&&!matching.length){by('voice').textContent=unavailable;return}
 const speech=new SpeechSynthesisUtterance(el.textContent)
 speech.lang=locale.voice;speech.rate=+value('rate')
 if(matching.length)speech.voice=matching.find(v=>v.lang===locale.voice)||matching[0]
 const words=[...el.querySelectorAll('[data-index]')]
 active={frame,button,speech,label:button.getAttribute('aria-label')}
 button.innerHTML=icon('pause');button.setAttribute('aria-label','Stop reading');button.setAttribute('aria-pressed','true')
 let heard=false,previous=null
 by('voice').textContent='Requesting the '+locale.name+' voice on this device.'
 speech.onstart=()=>{if(active?.speech===speech)by('voice').textContent='Reading '+locale.name+' at '+value('rate')+'×.'}
 speech.onboundary=event=>{
 if(active?.speech!==speech||event.name==='sentence')return
 const word=words.filter(w=>+w.dataset.index<=event.charIndex).pop()
 if(!word)return
 heard=true;previous?.classList.remove('lit');word.classList.add('lit');previous=word
 if(el.parentElement.dataset.style==='input'){const area=el.parentElement,offset=word.getBoundingClientRect().top-area.getBoundingClientRect().top;if(offset>area.clientHeight-45||offset<0)area.scrollTop+=offset-40}
 }
 speech.onend=()=>{if(active?.speech!==speech)return;stop();by('voice').textContent=heard?'Playback finished.':'Playback finished. This voice did not report word positions.'}
 speech.onerror=()=>{if(active?.speech!==speech)return;stop();by('voice').textContent=unavailable}
 try{synth.speak(speech)}catch{stop();by('voice').textContent=unavailable}
}
function render(){
 stop()
 const f=data.fields.find(t=>t.id===value('field')),lang=value('lang'),age=value('age'),tutor=roster[value('tutor')],key=age==='middle'?'typical':age
 const mid=f[key]===f.short?f.typical:f[key]
 const samples=[['Short',lang,sample(f.short,lang)],['Typical',lang,sample(mid,lang)],['At the limit','en',f.limit],['Right to left','ar',sample(mid,'ar')]]
 by('count').textContent=f.max.toLocaleString('en-US')+' characters maximum'
 by('fieldHeading').textContent=f.name
 by('rule').textContent=data.targets[age]+' '+f.targets[age].rule
 by('voice').textContent='Select a speaker to hear the sample. Playback uses the voices available on this device.'
 by('samples').className=value('width')==='394'?'phoneGrid':''
 by('samples').innerHTML=samples.map(([title,l,t])=>{
 const spec=data.locales[l]
 return '<article class="specimen"><div class="bar"><div><h3>'+title+'</h3><small><bdi>'+spec.name+'</bdi> · '+[...t].length+' / '+f.max+'</small></div><button class="round" aria-label="Read '+title.toLowerCase()+' sample" aria-pressed="false">'+icon('sound')+'</button></div><div class="frame" lang="'+l+'" dir="'+spec.direction+'" data-age="'+age+'" style="--sample-width:'+value('width')+'px;--scale:'+value('scale')+';--accent:'+tutor.ink+';--brand:'+tutor.color+';--tint:'+tutor.tint+'"><div class="inside">'+preview(f,t,l)+'</div></div></article>'}).join('')
}
function init(d){
 data=d
 by('field').innerHTML=d.fields.map(f=>'<option value="'+f.id+'">'+esc(f.name)+'</option>').join('')
 by('lang').innerHTML=Object.entries(d.locales).map(([k,v])=>'<option value="'+k+'" lang="'+k+'">'+esc(v.name)+'</option>').join('')
 by('limits').innerHTML='<div class="tablewrap" tabindex="0" role="region" aria-label="Field names and text limits"><table><thead><tr><th>Component</th><th>Fields</th><th>Max.</th><th>Early</th><th>Middle</th><th>Teen</th></tr></thead><tbody>'+d.fields.map(f=>'<tr><th scope="row">'+esc(f.name)+'</th><td>'+f.paths.map(p=>'<code>'+esc(p)+'</code>').join('')+'</td><td>'+f.max+'</td>'+['early','middle','teen'].map(a=>'<td>'+({entry:'Learner’s words',source:'Curriculum text',name:'Name as entered'}[f.kind]||{early:'K–1 · 6 words',middle:'2–4 · 12 words',teen:'5–7 · 16 words'}[a])+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 by('options').onchange=render
 by('samples').onclick=e=>{const btn=e.target.closest('button');if(btn)read(btn)}
 window.addEventListener('pagehide',stop)
 render()
}
Promise.all(['text','roster'].map(k=>fetch('gate3/'+k+'.json').then(r=>r.json()))).then(([t,others])=>{Object.assign(roster,others);for(let [k,v] of Object.entries(others))by('tutor').add(new Option(v.name,k));init(t)}).catch(e=>{console.error(e);by('fieldHeading').textContent='Examples could not load.';by('samples').innerHTML='<a class="action" href="gate3/text.html">Try again</a>'})
})()
