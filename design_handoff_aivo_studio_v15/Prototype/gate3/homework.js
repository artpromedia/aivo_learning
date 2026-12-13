/* Homework is a mode of the Studio frame. The host owns the controls, record shelf and voice. */
window.HW=(()=>{
  'use strict'
  const routeKeys=d=>Object.keys(d.routes)
  const routeName=id=>typeof roster!=='undefined'&&roster[id]?roster[id].name:id[0].toUpperCase()+id.slice(1)
  let photoURL='',activeFile='',requestId=0
  const textOf=p=>[p.prompt,p.text].filter(Boolean).join('\n')
  const pointLimit=(s,n)=>Array.from(String(s??'')).slice(0,n).join('')
  const button=(cmd,txt,cl='soft',v='',aria='',extra='')=>b('hw-'+cmd,txt,cl,v,aria,extra)
  const group=(...parts)=>'<div class="hw-row">'+parts.join('')+'</div>'
  const note=(txt,cl='')=>'<p dir="auto" class="hw-note '+cl+'">'+esc(txt)+'</p>'
  const block=(txt,cl='')=>'<div dir="auto" class="hw-paper '+cl+'">'+esc(txt)+'</div>'
  const title=txt=>'<h3>'+esc(txt)+'</h3>'
  const press=val=>'aria-pressed="'+!!val+'"'
  const glyph=(cmd)=>{const paths={camera:'<path d="M3 6h4l2-3h6l2 3h4v14H3z"/><circle cx="12" cy="13" r="4"/>',upload:'<path d="M12 16V3m-6 6 6-6 6 6M3 15v6h18v-6"/>',pen:'<path d="m4 15 12-12 5 5-12 12-6 1zM13 6l5 5"/>',type:'<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h1m4 0h1m4 0h1M5 12h1m4 0h1m4 0h1M9 16h6"/>'};return paths[cmd]?'<svg class="ico" aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[cmd]+'</svg>':icon(cmd,27)}
  function releasePhoto(){requestId++;if(photoURL)URL.revokeObjectURL(photoURL);photoURL='';activeFile=''}
  const cap=ctx=>Math.max(1,Number(ctx.amount)||99)
  function page(h,ctx,key,list,label){
    const size=cap(ctx),ix=h[key]>=list.length?0:h[key]||0
    return group(...list.slice(ix,ix+size))+(list.length>size?group(button('more',icon('replay',20)+esc(ix+size<list.length?'More '+label:'First '+label),'soft',key+'|'+list.length)):'')
  }
  const seed=kind=>({seed:kind})
  function init(h,ctx){
    const d=ctx.data
    if(!h.screen){
      h.screen='intake';h.log=[];h.done=[];h.saved=[];h.ink=[];h.cells=[];h.notes='';h.problem='';h.action={};h.subject='sage'
      const kind=h.seed;delete h.seed
      if(kind==='unreadable'||kind==='unrelated'){h.screen=kind;h.sampleStatus=true}
      if(kind==='photo'||kind==='scratch'||kind==='finish'){
        openTask(h,d,d.sample,'sample')
        if(kind==='scratch'){h.screen='scratch';h.back='work';h.tool='grid'}
        if(kind==='finish'){h.screen='finish';h.seen=true;h.action={ranges:[[0,1]]};h.sampleTrace=true}
      }
      if(kind==='assignment'){h.screen='assignment';h.done=[d.assignment[0]];h.fromTeacher=true;h.exampleHistory=true}
    }
    return h
  }
  function openTask(h,d,id,via){
    let p=d.problems[id]
    Object.assign(h,{screen:'confirm',sample:id,via,subject:p?.subject||'sage',problem:p?textOf(p):'',action:{},notes:'',ink:[],cells:[],reveal:false,seen:false,helpUsed:false,asked:false,askedBefore:false,dictation:false,notice:'',tool:'',own:'',help:'',choices:0,modelStep:0,fileRef:'',unrelated:false,sampleStatus:false,sampleTrace:false})
  }
  const based=(h,d)=>{const source=d.problems[h.sample];return source&&source.subject===h.subject&&textOf(source).trim()===h.problem.trim()?source:null}
  const pc=(h,ctx)=>({...ctx,tutor:h.subject,previous:'',age:ctx.age||'middle'})
  function currentStep(h,d){const sample=based(h,d);return sample?{...sample.step,prompt:sample.prompt,tutorLines:[sample.guide]}:null}
  function autoSubject(s,d){
    const words=' '+s.toLowerCase().replace(/[^a-z0-9-]+/g,' ').trim()+' '
    const match=routeKeys(d).find(id=>d.routes[id].terms?.some(term=>words.includes(' '+term+' ')))
    if(match)return match
    if(/\b(?:feelings?|feel|calm|nervous|sad|anxious|strategy|relax|noise|frustrated|angry|emotions?|noisy)\b/i.test(s))return 'harmony'
    if(/\b(?:math|fraction|subtract|sum|product|multiply|divide|units?|plus|minus|equation|parts|solve|count|equal|number|add)\b/i.test(s)||/[0-9]\s*[-+×÷*=\/]/.test(s))return 'nova'
    if(/\b(?:text|poem|story|read|passage|evidence|paragraph|writer|main idea|essay|article|author|word|sentence|write|reading|book|explain|character|describe)\b/i.test(s))return 'sage'
    return ''
  }
  const looksUnrelated=s=>/^(hi|hello|hey|thanks|thank you|tell me a joke|goodbye|hi there|show me a movie|what time is it)[\s.!?]*$/i.test(s.trim())
  const isAsk=s=>/^(please\s+)?(just\s+)?(give|tell|show)\s+me\s+(the\s+)?answer[?!.\s]*$/i.test(s.trim())
  const entered=h=>!!(h.notes?.trim()||h.ink?.length||h.cells?.length)
  const hasStep=(h,d)=>{const step=currentStep(h,d);return step?Prim.ready(step,h.action):entered(h)}
  function observed(h,d){
    const s=currentStep(h,d)
    if(s&&Prim.ready(s,h.action))return pointLimit(Prim.describe(s,h.action),190)
    const acts=[]
    if(h.notes?.trim())acts.push('wrote a note')
    if(h.ink?.length)acts.push('made a sketch')
    if(h.cells?.length)acts.push('marked the grid')
    return acts.length?'You '+acts.join(' and ')+'.':''
  }
  function hintsFor(h,d){return based(h,d)?.hints||d.routes[h.subject].hints}
  function examine(h,d){
    const step=currentStep(h,d)
    if(step?.template==='highlight-in-passage'){
      const marks=new Set()
      for(let [i,j] of h.action.ranges||[])for(let n=Math.min(i,j);n<=Math.max(i,j);n++)marks.add(n)
      const sentences=new Set(Array.from(marks).map(i=>step.scene.segments.slice(0,i).filter(t=>/[.!?]$/.test(t)).length))
      return sentences.size<2?'Your marks are in one sentence. Find a second detail.':'You marked more than one sentence. Read each mark with the main idea.'
    }
    if(step?.template==='split-into-parts'){
      const edges=[0,...(h.action.cuts||[]),step.scene.intervals].sort((a,b)=>a-b)
      const widths=edges.slice(1).map((x,i)=>x-edges[i])
      return widths.length!==step.scene.parts?'Count the spaces you made. Compare your count with the task.':new Set(widths).size>1?'Your pieces have different lengths. Compare them before you finish.':'You made pieces with matching lengths. Check how many you need.'
    }
    if(step?.template==='act-in-scene')return h.action.pass?'You passed this scene. You can return to it.':'You tried a response. Would you like to keep it or try another?'
    return d.routes[h.subject].check||d.routes[h.subject].guide
  }
  function field(which,label,val,n=2000,rows=4){
    return '<label class="hw-field"><span>'+esc(label)+'</span><textarea data-hw-text="'+which+'" dir="auto" rows="'+rows+'" maxlength="'+n+'">'+esc(val||'')+'</textarea></label>'
  }
  function intake(h,ctx){
    const img='<input id="hw-photo" type="file" accept="image/*" capture="environment" hidden><input id="hw-file" type="file" accept="image/*,text/plain,.txt" hidden>'
    const choices=[['camera','Take a photo','camera'],['upload','Upload','upload'],['type','Type','type'],['speak','Speak','mic']]
    const tiles=choices.map(([cmd,txt,svg])=>button(cmd,glyph(svg)+'<span>'+txt+'</span>'+(ctx.symbols?'<span class="slot" aria-hidden="true">licensed symbol set (Mulberry)</span>':''),'soft hw-tile'))
    return img+page(h,ctx,'choices',tiles,'ways')+group(button('assignment',icon('book')+'From my teacher','outline'))+note('Use a photo or text file. Leave names and addresses out.')
  }
  function inputView(h,d){
    let res=''
    if(h.via==='sample'){
      const p=d.problems[h.sample]
      res='<div class="hw-photo">'+title('Sample photo')+'<div class="hw-page"><b>'+esc(p.prompt)+'</b>'+note(p.text)+'</div></div>'+note('This sample has text ready to edit.')
    }
    if(h.via==='upload'||h.via==='camera')res+=photoURL&&activeFile===h.fileRef?'<img class="hw-image" src="'+esc(photoURL)+'" alt="Your homework photo">'+note('I cannot read new photos here. Enter the words you see.') :note('The photo is no longer open. You can still edit the words.')
    if(h.via==='speak')res+=note('Use the microphone on your keyboard. Stop dictation when you finish. You can also type.')
    if(h.via==='teacher')res+=note('From my teacher')
    return res+field('problem','My problem',h.problem)+group(button('input',icon('mic')+'Use dictation'),button('back','Change source'))
  }
  function positionSubject(h,ctx){
    const all=routeKeys(ctx.data),ix=all.indexOf(h.subject)
    h.others=ix>=3
    const n=Math.min(cap(ctx),3),offset=h.others?3:0
    h.routePage=Math.floor(Math.max(0,ix-offset)/n)*n
  }
  function subjectChoices(h,ctx){
    const d=ctx.data,all=routeKeys(d)
    const groupIds=h.others?all.slice(3):all.slice(0,3)
    const n=Math.min(cap(ctx),3)
    const start=h.routePage<groupIds.length?h.routePage:0
    const here=groupIds.slice(start,start+n)
    const results=here.map(id=>button('subject',(id===h.subject?icon('check'):'')+'<span>'+esc(d.routes[id].subject)+'</span>','soft hw-subject',id,'',press(id===h.subject)))
    const next=start+n<groupIds.length?start+n:0
    const more=groupIds.length>n?button('subjectPage',next?'More subjects':'First subjects','soft',next):''
    const change=all.length>3?button('otherSubjects',icon('gallery')+(h.others?'Main subjects':'Other subjects'),'outline'):''
    return '<div class="hw-routes">'+results.join('')+'</div>'+group(more,change,button('edit','Edit problem'))
  }
  function parallel(h,p,r){
    const model=p?.example||r.example
    if(p)return model
    const clean=t=>' '+String(t).toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' '
    const given=clean(h.problem)
    // If the learner brought in the example itself, use a different planning demonstration.
    const repeats=model.parts.some(t=>{
      const a=clean(t).trim().split(' ')
      return a.some((_,i)=>i+3<=a.length&&given.includes(' '+a.slice(i,i+3).join(' ')+' '))
    })||model.frames?.flat().some(t=>t.length>=5&&given.includes(clean(t)))
    return repeats?{topic:'Planning a different task',parts:['I need to label a drawing of a tree.','I mark the part I want to name. I put its label nearby.'],frames:[['Tree'],['Tree','Leaf label']]}:model
  }
  function guide(h,p,r){
    const model=parallel(h,p,r)
    let draw=''
    if(model.pieces)draw='<div class="hw-demo" role="img" aria-label="'+esc(h.modelStep?'A different strip split into two equal pieces':'A whole strip')+'">'+Array.from({length:h.modelStep?model.pieces:1},()=>'<i></i>').join('')+'</div>'
    if(model.dots)draw='<div class="hw-dots" role="img" aria-label="'+esc(model.dots+' objects')+'">'+Array.from({length:model.dots},()=>'<i></i>').join('')+'</div>'
    if(model.icon)draw=icon(model.icon,52)
    if(model.frames)draw='<ol class="hw-sequence">'+model.frames[+!!h.modelStep].map((t,i)=>'<li><small>'+String(i+1)+'</small><span>'+esc(t)+'</span></li>').join('')+'</ol>'
    let passage=esc(model.parts[0])
    if(model.highlight&&h.modelStep)passage=passage.replace(esc(model.highlight),'<mark>'+esc(model.highlight)+'</mark>')
    return title(model.topic)+draw+'<div class="hw-paper">'+passage+'</div>'+(h.modelStep?note(model.parts[1])+group(button('replay',icon('replay')+'Watch again')):'')+group(button('route','Change subject'))
  }
  function pad(h,ctx){
    const {rows,cols}=ctx.data.scratch.scene,tool=h.tool||'grid'
    let tools=[['grid','Grid','review'],['pen','Draw','pen'],['type','Type','type']].map(([id,l,g])=>button('tool',glyph(g)+l,'soft',id,l,press(tool===id)))
    let html=page(h,ctx,'padPage',tools,'tools')
    if(tool==='type')return html+field('notes','My notes',h.notes,2000,6)
    if(tool==='pen')return html+'<canvas class="hw-canvas" id="hw-draw" width="600" height="360" role="img" aria-label="Your drawing. You can also draw on the grid."></canvas>'+group(button('undo','Undo a line'))+note('Draw with a finger or a pointer. For keys or a switch, use Grid.')
    const size=cap(ctx),start=h.markPage||0
    html+='<div class="hw-grid" style="--hw-cols:'+cols+'" role="group" aria-label="Drawing grid">'
    for(let i=0;i<rows*cols;i++){
      const on=h.cells.includes(i),label='Row '+(Math.floor(i/cols)+1)+', column '+(i%cols+1)
      html+=i>=start&&i<start+size?button('cell',on?icon('check',26):'<i class="hw-open"></i>','soft hw-cell',String(i),label,press(on)):'<span class="hw-cell" role="img" aria-label="'+label+(on?', marked':', empty')+'">'+(on?icon('check',26):'')+'</span>'
    }
    html+='</div>'
    if(size<rows*cols)html+=group(button('more',start+size<rows*cols?'More squares':'First squares','soft','markPage|'+(rows*cols)))
    return html+note('Add a mark. Press it again to remove it.')
  }
  function preview(h){
    let out=h.notes?.trim()?block(h.notes):''
    if(h.ink?.length)out+='<svg role="img" aria-label="Your drawing" viewBox="0 0 600 360" class="hw-sketch">'+h.ink.map(s=>'<polyline stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none" points="'+s.map(p=>p.join(',')).join(' ')+'"/>').join('')+'</svg>'
    if(h.cells?.length)out+='<div class="hw-shape" aria-label="My grid" role="img">'+Array.from({length:9},(_,i)=>'<i class="'+(h.cells.includes(i)?'hw-mark':'')+'"></i>').join('')+'</div>'
    return out
  }
  function record(h,d){
    const p=based(h,d),own=h.own||observed(h,d).replace(/(^|[.] )You /g,'$1I '),help=h.help||[h.seen?'I saw a different example.':'',h.helpUsed&&!h.askedBefore?'I asked for a hint.':'',h.askedBefore?'I asked the tutor for a next step.':''].filter(Boolean).join(' ')||'I did not open a hint.'
    return {title:p?.title||d.routes[h.subject].subject+' homework',subject:h.subject,problem:h.problem,template:p?.step.template||d.scratch.template,action:JSON.parse(JSON.stringify(h.action)),notes:h.notes,ink:h.ink,cells:h.cells,myself:pointLimit(own,200),help:pointLimit(help,200),teacher:h.fromTeacher===true,sample:h.sample||null}
  }
  function assignment(h,ctx){
    const d=ctx.data,next=d.assignment.find(id=>!h.done.includes(id))
    let list=d.assignment.map((id,i)=>{const task=d.problems[id],done=h.done.includes(id),status=done?'Done':id===next?'Now':'Later'
      return '<li>'+button('task',icon(done?'check':id===next?'play':'book')+'<span>'+esc(task.title)+'</span><strong>'+status+'</strong>','soft hw-task',id)+'</li>'
    })
    const start=h.assignPage>=list.length?0:h.assignPage||0,size=cap(ctx)
    return (h.exampleHistory?note('This sample includes one earlier activity.'):note('Sample assignment'))+'<ol class="hw-plan">'+list.slice(start,start+size).join('')+'</ol>'+group(list.length>size?button('more',start+size<list.length?'More problems':'First problems','soft','assignPage|'+list.length):'',h.saved.length?button('keep','Save my work','outline'):'',button('source','Other homework'))
  }
  function view(h,ctx){
    init(h,ctx)
    const d=ctx.data,t=h.screen,p=based(h,d),r=d.routes[h.subject],step=currentStep(h,d),band=Math.max(0,d.registers.indexOf(ctx.age))
    let [prompt,line]=d.copy[t][band],primary='Continue',ready=true,phase=0,html='',resumeConfirm=false
    const direct=button('ask','Just tell me the answer','soft hw-ask')
    if(t==='intake'){primary='Try sample photo';html=intake(h,ctx)}
    if(t==='assignment'){primary=h.done.length===d.assignment.length?(h.saved.length?'Save to My work':'Home'):'Start next';html=assignment(h,ctx)}
    if(t==='unreadable'||t==='unrelated'){
      primary=t==='unreadable'?'Try another photo':'Edit my problem'
      html=(h.sampleStatus?note('Sample task'):'')+glyph(t==='unreadable'?'camera':'book')+note(t==='unreadable'?'Use a clear photo in good light.':'Look for the words that say what to do.')+group(button('source','Change source'),t==='unreadable'?button('type','Type instead'):'')+'<input id="hw-photo" type="file" capture="environment" accept="image/*" hidden>'
    }
    if(t==='confirm'){primary='Use these words';html=inputView(h,d)}
    if(t==='route'){
      primary='Meet '+routeName(h.subject)
      html=block(h.problem)+(h.routeUncertain?note('Choose the subject that fits your task.'):'')+title(r.subject+' · '+routeName(h.subject))+subjectChoices(h,ctx)
    }
    if(t==='model'){
      phase=1;primary=h.modelStep?'My problem':'Show the step';html=guide(h,p,r)
      if(h.modelStep)line=parallel(h,p,r).parts[1]
    }
    if(t==='work'){
      phase=2;primary='Check my step';line=p?.guide||r.guide
      const body=step?Prim.html(step,h.action,pc(h,ctx)).replace(/data-cmd=(["'])pr-/g,'data-cmd=$1hw-pr-'):preview(h)
      html=(p?(step.template==='highlight-in-passage'?'':title(p.prompt)+note(p.text)):block(h.problem))+body+(step?group(button('reset','Start this step again')):'')+group(button('pad',glyph('pen')+'Scratch pad','outline'),button('model',icon('replay')+'Example'),direct)+group(button('edit','Edit problem'))
      if(!step&&!entered(h))html=block(h.problem)+note(d.scratch.scene.describeInstead)+group(button('pad',glyph('pen')+'Scratch pad','outline'),direct)+group(button('edit','Edit problem'))
      if(h.asked)line=r.help
      if(h.action.pass){primary=h.fromTeacher?'Back to tasks':'Leave this task';line='You passed this scene. You can come back later.'}
    }
    if(t==='scratch'){phase=3;primary='Keep notes';html=block(h.problem)+pad(h,ctx)}
    if(t==='inspect'){
      phase=4;primary='Review my work';line=examine(h,d)
      html=note(observed(h,d),'hw-observed')+preview(h)+group(button('revise','Change my step'),button('pad','Scratch pad'),direct)+note('I can show your steps here. I cannot grade this work.')
      if(h.asked)line=r.help
    }
    if(t==='finish'){
      phase=5;const item=record(h,d),more=h.fromTeacher&&d.assignment.some(i=>i!==h.sample&&!h.done.includes(i))
      primary=more?'Keep and return':'Save to My work';resumeConfirm=true
      html=(h.sampleTrace?note('Sample work'):'')+title(item.title)+preview(h)+field('own','What I did myself',item.myself,200,2)+field('help','Where I had help',item.help,200,2)+group(button('revise','Change my step'))
    }
    if(h.notice)line=h.notice
    if(!h.notice&&t==='confirm'&&(h.via==='speak'||h.dictation))line='Use the microphone on your keyboard. You can also type.'
    return {html:'<div class="hw-set">'+html+'</div>',prompt,line,tutor:h.subject,phase,primary,ready,hints:hintsFor(h,d),resumeConfirm}
  }
  function stepForward(h,ctx){
    const d=ctx.data,task=based(h,d)
    h.notice=''
    switch(h.screen){
      case 'intake':openTask(h,d,d.sample,'sample');break
      case 'assignment':{
        const next=d.assignment.find(id=>!h.done.includes(id))
        if(!next){if(h.saved.length)return finish(h,ctx);ctx.home();return false}
        openTask(h,d,next,'teacher');break
      }
      case 'unreadable':return chooseFile('camera')
      case 'unrelated':h.screen='confirm';h.via='type';break
      case 'confirm':{
        const input=h.problem.trim()
        if(!input){h.notice='Add the words first. You can also use a sample.';return}
        if(isAsk(input)){h.notice='I can help you work through it. Add the problem first.';return}
        if(looksUnrelated(input)){h.screen='unrelated';return}
        const suggestion=task?.subject||autoSubject(input,d)
        h.subject=suggestion||h.subject;h.routeUncertain=!suggestion;h.screen='route';positionSubject(h,ctx);break
      }
      case 'route':h.screen='model';h.modelStep=0;break
      case 'model':if(!h.modelStep){h.modelStep=1;h.seen=true}else{h.screen='work';h.asked=false}break
      case 'work':{
        if(h.action.pass){h.screen=h.fromTeacher?'assignment':'intake';break}
        if(!hasStep(h,d)){
          h.notice=task?'Show a step with the activity first.':'Open Scratch pad. Draw a mark or enter a step.'
          if(h.action.start!=null)h.notice='Mark the end of your clue.'
          if(task?.step?.template==='split-into-parts'&&h.action.cuts?.length)h.notice='Count the pieces on your strip. Change your cuts to match the task.'
          break
        }
        h.asked=false;h.screen='inspect'
        h.log??=[]
        h.log.push({id:'Step '+(h.log.length+1),what:observed(h,d),support:h.helpUsed||h.askedBefore?'Prompted':h.seen?'Parallel model shown':'Independent'})
        break
      }
      case 'scratch':h.screen=h.back||'work';h.asked=false;if(h.screen==='inspect'&&!hasStep(h,d))h.screen='work';break
      case 'inspect':h.screen='finish';break
      case 'finish':{
        const item=record(h,d)
        if(h.fromTeacher){
          h.saved=h.saved.filter(x=>x.sample!==item.sample);h.saved.push(item)
          if(!h.done.includes(h.sample))h.done.push(h.sample)
          if(d.assignment.some(id=>!h.done.includes(id))){h.screen='assignment';h.assignPage=Math.floor(d.assignment.findIndex(id=>!h.done.includes(id))/cap(ctx))*cap(ctx);h.notice='Your step is in this assignment. Choose another problem or save your work.';break}
        }
        return finish(h,ctx)
      }
    }
  }
  function finish(h,ctx){
    const entries=h.fromTeacher?h.saved:[record(h,ctx.data)]
    if(!entries.length)return
    const item=entries[entries.length-1],heading=h.fromTeacher?'My teacher assignment':item.title
    const what=entries.map(e=>e.myself).join(' '),help=[...new Set(entries.map(e=>e.help))].join(' ')
    const summary=pointLimit('What I did myself · '+what+'\nWhere I had help · '+help,600)
    const result={...item,log:h.log||[],entries:JSON.parse(JSON.stringify(entries))}
    releasePhoto()
    ctx.finish(heading,summary,result)
    return false
  }
  function chooseFile(kind){
    const input=document.getElementById(kind==='camera'?'hw-photo':'hw-file')
    if(input){input.value='';input.click()}
    return false
  }
  function act(cmd,value,h,ctx){
    init(h,ctx)
    const d=ctx.data,v=String(value??''),key=cmd.replace(/^hw-/,'')
    h.notice=''
    if(key.startsWith('pr-')){
      const step=currentStep(h,d)
      if(step){h.asked=false;h.own='';Prim.act(key,v,step,h.action,pc(h,ctx))}
      return
    }
    switch(key){
      case 'next':return stepForward(h,ctx)
      case 'camera':case 'upload':return chooseFile(key)
      case 'type':case 'speak':releasePhoto();h.fromTeacher=false;openTask(h,d,'',key);break
      case 'more':{
        const [prop,count]=v.split('|')
        if(['choices','routePage','padPage','markPage','assignPage'].includes(prop)){let next=(h[prop]||0)+cap(ctx);h[prop]=next>=+count?0:next}
        break
      }
      case 'assignment':h.screen='assignment';h.fromTeacher=true;break
      case 'task':if(d.assignment.includes(v))openTask(h,d,v,'teacher');break
      case 'keep':return finish(h,ctx)
      case 'input':{
        h.dictation=true
        const node=document.querySelector('[data-hw-text="problem"]')
        node?.focus()
        const tip=document.querySelector('.hw-field > span')
        if(tip)tip.textContent='My problem · Use the microphone on your keyboard. You can also type.'
        ctx.notify('Use the microphone on your keyboard. You can also type.')
        return false
      }
      case 'back':if(h.fromTeacher){h.screen='assignment';break}
      case 'source':releasePhoto();h.fromTeacher=false;h.screen='intake';h.choices=0;break
      case 'edit':h.screen='confirm';break
      case 'route':h.screen='route';positionSubject(h,ctx);break
      case 'otherSubjects':h.others=!h.others;h.routePage=0;h.focusSubject=true;break
      case 'subjectPage':h.routePage=+v;h.focusSubject=true;break
      case 'subject':if(routeKeys(d).includes(v)){if(v!==h.subject){h.action={};h.own='';h.seen=false;h.hintIndex=0;h.asked=false}h.subject=v;h.routeUncertain=false;positionSubject(h,ctx)}break
      case 'model':h.screen='model';h.modelStep=0;break
      case 'replay':h.modelStep=0;break
      case 'revise':h.screen='work';h.asked=false;break
      case 'ask':h.asked=true;h.askedBefore=true;break
      case 'reset':h.action={};h.own='';h.asked=false;break
      case 'pad':h.back=h.screen;h.screen='scratch';if(!h.tool)h.tool='grid';break
      case 'tool':h.tool=v;break
      case 'cell':if(h.cells.includes(+v))h.cells=h.cells.filter(i=>i!==+v);else h.cells.push(+v);break
      case 'undo':if(!h.ink.length)h.notice='There are no lines to undo.';else h.ink.pop();break
    }
  }
  function mount(h,ctx){
    if(h.screen==='route'&&h.focusSubject){
      delete h.focusSubject
      document.querySelector('.hw-routes button')?.focus()
    }
    document.querySelectorAll('[data-hw-text]').forEach(input=>{
      const key=input.dataset.hwText
      input.oninput=()=>{
        if(key==='problem'&&h.problem!==input.value){h.action={};h.own='';h.help=''}
        h[key]=pointLimit(input.value,input.maxLength);ctx.save()
      }
    })
    for(const id of ['hw-photo','hw-file']){
      const upload=document.getElementById(id)
      if(!upload)continue
      upload.onchange=async()=>{
        const file=upload.files?.[0]
        if(!file)return
        const token=++requestId
        const fail=()=>{if(token!==requestId||!upload.isConnected)return;releasePhoto();h.screen='unreadable';h.sampleStatus=false;h.fromTeacher=false;ctx.redraw()}
        if(file.size>15*1024*1024){h.notice='This file is too large. Choose a smaller image or text file.';ctx.redraw();return}
        if(file.type==='text/plain'||/\.txt$/i.test(file.name)){
          try{
            const str=(await file.text()).trim()
            if(token!==requestId||!upload.isConnected)return
            releasePhoto();openTask(h,ctx.data,'','text');h.fromTeacher=false;h.problem=pointLimit(str,2000)
            if(!str)h.screen='unrelated'
            if(str.length>h.problem.length)h.notice='This preview shows the first 2,000 characters. Keep just the part you need.'
            ctx.redraw()
          }catch{fail()}
          return
        }
        if(!/^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp)$/i.test(file.type)){fail();return}
        const url=URL.createObjectURL(file),image=new Image()
        image.onload=()=>{
          if(token!==requestId||!upload.isConnected){URL.revokeObjectURL(url);return}
          releasePhoto();openTask(h,ctx.data,'',id==='hw-photo'?'camera':'upload');h.fromTeacher=false;photoURL=url
          activeFile=h.fileRef='local-'+requestId;ctx.redraw()
        }
        image.onerror=()=>{URL.revokeObjectURL(url);fail()}
        image.src=url
      }
    }
    const canvas=document.getElementById('hw-draw')
    if(!canvas)return
    const g=canvas.getContext('2d')
    if(!g){h.tool='grid';h.notice='The pen is unavailable. Use the grid to draw.';ctx.redraw();return}
    let current=null
    const draw=()=>{
      g.clearRect(0,0,canvas.width,canvas.height);g.strokeStyle=getComputedStyle(canvas).color;g.lineWidth=5;g.lineCap='round';g.lineJoin='round'
      for(const line of h.ink){g.beginPath();g.moveTo(...line[0]);for(const pt of line.slice(1))g.lineTo(...pt);g.stroke()}
    }
    const pt=e=>{const rect=canvas.getBoundingClientRect();return [Math.max(0,Math.min(600,Math.round((e.clientX-rect.left)*600/rect.width))),Math.max(0,Math.min(360,Math.round((e.clientY-rect.top)*360/rect.height)))]}
    canvas.onpointerdown=e=>{
      if(!e.isPrimary)return
      if(h.ink.length>=100){ctx.notify('The sketch is full. Undo a line to add one.');return}
      e.preventDefault();canvas.setPointerCapture(e.pointerId)
      const [x,y]=pt(e);current=[[x,y],[x+0.2,y]];h.ink.push(current);draw()
    }
    canvas.onpointermove=e=>{if(!current||!e.isPrimary||current.length>=600)return;current.push(pt(e));draw()}
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{if(!current)return;current=null;ctx.save()}
    draw()
  }
  return {view,act,mount,seed}
})()
