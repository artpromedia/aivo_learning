'use strict'
let previewLabel='',journey='',worldOverride='',wordLang='en',fromPage='home',pathTutor='nova'
const arrival=['signin','pin','interests','meet','preferences','handback']
const planIds=()=>day?.plan||['nova','sage','harmony']
function productId(l){return l.brief?l.steps.at(-1).id:l.steps.at(-1).scene.source||'s7'}
function journeyMode(){
 if(!journey)return
 day=blank()
 if(journey==='science')day.plan=['spark','nova','sage']
 if(journey==='homework')day.plan=['sage','nova','harmony']
}
const goSmart=k=>{if(keys.includes(k)||k==='homework')return launch(k,false);if(k==='handback')cancel();go(k)}
const backSmart=()=>{let dest=fromPage;if(dest==='complete'&&!doneItem)dest='home';if(keys.includes(dest)&&!day.runs[dest])dest='home';if(dest===current)dest='home';if(current==='pin'||current==='handback')dest='signin';goSmart(dest)}
function moreCtx(){
 return {day,profile,mode,plan:planIds(),allTutors:keys.filter(k=>k===data[k].tutor),go:goSmart,back:backSmart,show,links:moreLinks,redraw:()=>render('local'),pref:(id,v)=>{profile[id]=v},tone:v=>quiet=v,sound:v=>sound=v,soundOn:sound}
}
function shortHead(l){
 return '<div class="briefhead">'+(l.teacher?'<b>'+icon('book')+' From my teacher · '+(current==='quiz'?'Quiz':'Classwork')+'</b>':'')+'<h2>'+esc(l.title)+'</h2></div>'
}
function moreLinks(pg){return '';
 const groups={plan:[['entry','Before a lesson','spark'],['discovery','Discovery Adventure','path'],['review','Try it again','replay'],['classwork','Classwork','book'],['quiz','Quiz from my teacher','bookmark'],['project','My project','gallery'],['enrich','Make something','bulb'],['voice','Voice practice','sound']],work:[['rewards',age==='teen'?'Recognition':'My collection','heart'],['project','My project','gallery']]}
 if(!groups[pg])return ''
 return '<div class="morelinks">'+groups[pg].map(([id,l,i])=>b('visit',label(i,(day.runs[id]?'Continue · ':'')+l),'outline',id)).join('')+'</div>'
}
function tutorPath(){
 const id=pathTutor,t=data[id],ids=keys.filter(k=>data[k].tutor===id&&!data[k].brief)
 const first=ids.find(k=>!day.done.includes(k))
 const row=(k,i)=>{const w=day.works.find(w=>w.tutor===k),d=data[k],done=day.done.includes(k)&&w
 const state=done?'Done':day.runs[k]?'Continue':k===first?'Now':'Later'
 return '<li>'+b(done?'work':'visit','<span>'+pic(cover(k,true),62)+'</span><span><b>'+esc(d.title)+'</b><small>'+esc(d.goal)+'</small></span><strong>'+state+'</strong>','pathCard',done?w.id:k)+'</li>'}
 return '<main class="wrap added">'+(age==='teen'?'':bot(id))+'<h1 id="focushead" tabindex="-1">'+esc(t.identity.name)+' · '+esc(t.identity.room)+'</h1><p class="g2greeting">'+words(roster[id].promise)+'</p>'+replayButton()+'<ol class="pathList">'+ids.map(row).join('')+'</ol>'+b('page',label('people','All tutors'),'soft','tutors')+'</main>'
}
function recognition(){
 const works=[...day.works],traces=Object.entries(day.runs).filter(([,r])=>r.results.length||r.summary)
 const cards=works.map(w=>b('work',pic(w.type==='homework'?'kit.steps.card':cover(w.tutor,true),78)+'<b>'+esc(w.title)+'</b><small>'+esc(w.type==='homework'?'You saved your own steps.':w.summary)+'</small>','keepCard',w.id))
 for(const [key,r] of traces)cards.push(b('visit',pic(cover(key,true),74)+'<b>'+esc(data[key].title)+'</b><small>'+esc(r.summary||'You started this activity.')+'</small>','keepCard',key))
 let msg=cards.length?'You can keep work you tried or finished.':'Work you try will appear here.'
 return '<main class="wrap added"><h1 tabindex="-1" id="focushead">'+(age==='teen'?'Recognition':'My collection')+'</h1><p class="g2greeting">'+words(msg)+'</p>'+replayButton()+'<div class="rewardGrid">'+cards.join('')+'</div>'+b('page','My work','soft','work')+'</main>'
}
function outside(ctx){
 if(window.Life?.has(current))return Life.html(current,ctx)
 if(current==='tutorpath')return tutorPath()
 if(current==='rewards')return recognition()
 return Home.html(ctx)
}
function afterPaint(ctx){
 const id=active()?data[current].tutor:current==='homework'?hwView.tutor:recommend()
 const art=frame.querySelectorAll('.bot img')
 for(const node of art){
 const alt=node.closest('[data-cmd]')?.dataset.v
 const who=roster[alt]||roster[id];if(who?.hue)node.style.filter='hue-rotate('+who.hue+'deg)'
 }
 if(!staging&&!inside()&&mode==='finished'&&['interests','meet','preferences','supports','checkin','calmroom','exit','handback','pin','signin','tutorpath'].includes(current)){
 const note={interests:'Your world is ready.',meet:'You met the tutors.',preferences:'You chose how to take part.',supports:'You finished the preview.',checkin:'Your check-in is complete.',calmroom:'You can rest here.',exit:'Your work is here.',handback:'You finished this visit.',pin:'You finished the practice PIN.',signin:'You finished signing in.',tutorpath:'You finished this path.'}
 frame.querySelector('main')?.insertAdjacentHTML('afterbegin','<p class="notice">'+esc(note[current])+'</p>')
 }
}
function adultMessage(){
 const msgs={sending:'Sending your message. You can show it to someone now.',sent:'An adult received your message.',queued:'Your message is waiting. No adult has received it yet.',nobody:'No adult is available here. Show this screen to someone nearby.'}
 if(!msgs[mode])return ''
 return '<div class="notice">Example only. No message was sent.</div><div id="say">'+esc(phrase===null?'I need help.':cfg.board[profile.lang][phrase])+'</div><p>'+msgs[mode]+'</p>'+b('back','Go back','primary')
}
let priorDownload=''
function downloadWork(id){
 const item=day.works.find(w=>w.id===id);if(!item)return
 const figure=art(item),html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(item.title)+'</title><style>body{max-width:780px;margin:4% auto;padding:5%;font:20px/1.55 system-ui;color:#262134;overflow-wrap:anywhere}img,button{display:none}svg{max-width:100%;height:auto}svg.savedSketch{display:block;width:90%}.pr-art,.pr-cell{display:flex;flex-wrap:wrap;gap:12px}.pr-cell{padding:10px;border:1px solid #73648e;border-radius:14px}.pr-on,mark{background:#e1f6e5}.hw-shape{display:grid;grid-template-columns:repeat(3,56px)}.hw-shape i{border:1px solid;padding:26px}.hw-mark{background:#7957c1}@media print{*{print-color-adjust:exact}}</style><main><h1>'+esc(item.title)+'</h1><p>'+esc(item.summary)+'</p>'+figure+'<p>Aivo Learning · My work</p></main></html>'
 if(priorDownload)URL.revokeObjectURL(priorDownload)
 priorDownload=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
 const filename=item.title.replace(/[^a-z0-9]+/gi,'-')+'.html'
 return '<a class="workdl" href="'+esc(priorDownload)+'" download="'+esc(filename)+'">'+label('gallery','Download my work')+'</a>'
}
function moreActions(cmd,v){
 if(cmd.startsWith('life-')){Life.act(cmd.slice(5),v,getCtx());return true}
 switch(cmd){
 case 'signBack':go('signin');break
 case 'pathTo':pathTutor=v;go('tutorpath');break
 case 'visit':goSmart(v);break
 case 'tools':go('supports');break
 case 'room':quiet=true;go('calmroom');break
 case 'leave':go('exit');break
 case 'checkin':go('checkin');break

 case 'end':show('break');break
 default:return false
 }
 return true
}
let selectedWork=''
const preLogin=()=>arrival.includes(current)||(['calmroom','exit','supports','checkin'].includes(current)&&arrival.includes(fromPage))
function stateCopy(s){
 const t=statuses[s]
 if(!t||inside()||!['error','loading','offline'].includes(s))return t
 const title=({signin:'sign-in',pin:'the practice PIN',interests:'your interests',meet:'your tutors',preferences:'learning choices',home:'Home',tutors:'your tutors',tutorpath:'this path',work:'My work',plan:'your plan',checkin:'the check-in',exit:'the exit screen',handback:'the hand-back screen',rewards:'your collection',supports:'your supports',calmroom:'Calm corner',adult:'adult help',board:'the Talk board',settings:'your settings',downloads:'your download',portfolio:'your work',world:'your worlds',break:'your break',end:'your break',stuck:'help',completion:'your work'})[previewLabel||current]||'this page'
 if(s==='loading')return ['Opening '+title,'You can open this example now.','Continue','load']
 if(s==='error')return ['This did not open','Try opening '+title+' again.','Try again','load']
 return ['You are offline',preLogin()?'You can use the practice screen here.':'You can open '+title+' on this device.','Continue','load']
}
