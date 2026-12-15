/* Arrival, comfort, previews and hand-back use the Studio shell and its access controls.
   A practice PIN is only held in the current view. No credentials are saved or transmitted. */
window.Life=(()=>{
  'use strict'
  const state=new WeakMap()
  function local(c){
    if(!state.has(c.day))state.set(c.day,{p:{},pin:'',note:'',setup:false,tool:'rest',breath:false,topic:'sound',picked:false,placed:false,preview:{}})
    return state.get(c.day)
  }
  const age=(c,a,b,t)=>c.age==='early'?a:c.age==='teen'?t:b
  const btn=(cmd,html,cls='soft',v='',aria='',extra='')=>b('life-'+cmd,html,cls,v,aria,extra)
  const wit=(name,word,size=24)=>icon(name,size)+'<span>'+esc(word)+'</span>'
  const row=(...items)=>'<div class="lf-row">'+items.join('')+'</div>'
  const action=(cmd,word,glyph,cls='soft',v='')=>btn(cmd,wit(glyph,word),cls,v)
  const go=(place,word,glyph='play',cls='primary')=>action('go',word,glyph,cls,place)
  const selected=(yes)=>yes?icon('check',21):''
  const status=(line)=>'<p class="lf-status" role="status">'+esc(line)+'</p>'
  const back=(word='Go back')=>action('back',word,'replay')
  const slab=(body,extra='')=>'<section class="panel lf-slab '+extra+'">'+body+'</section>'
  const shell=(page,body)=>'<main class="wrap lf lf-'+page+'">'+body+'</main>'
  const head=(c,title,line,figure='')=>'<div class="lf-head">'+figure+'<div class="hello g2greeting"><h1 id="focushead" tabindex="-1">'+c.caption(title)+'</h1> <p class="intro">'+c.caption(line)+'</p></div>'+c.replay+'</div>'
  const persona=(c,id,pose='idle')=>c.age==='teen'?'':bot(id,pose)
  const tutorIds=c=>Object.keys(c.lessons).filter(id=>roster[id]&&c.lessons[id].tutor===id)
  const profileIcon=(c,sz)=>c.age==='teen'?icon('people',sz):c.pic('world.mover',sz)
  const cap=c=>Math.max(1,Number(c.amount)||99)
  const chunk=(c,label,items,max,maker,cls,text='More')=>{
    const s=local(c),n=Math.min(cap(c),max)
    const start=(s.p[label]||0)>=items.length?0:s.p[label]||0
    const result=items.slice(start,start+n).map(maker).join('')
    const more=items.length>n?btn('more',wit(start+n<items.length?'down':'replay',start+n<items.length?text:'Show first again'),'soft lf-more',label+'|'+(start+n<items.length?start+n:0)):''
    return '<div data-lf-group="'+label+'" class="lf-group"><div class="lf-grid '+cls+'" style="--lf-count:'+Math.max(1,Math.min(items.length-start,n))+'">'+result+'</div>'+more+'</div>'
  }
  const adviser=c=>c.profile?.method||'tap'
  const methods={
    tap:['Pick then place','hand','Choose the leaf. Then choose the box.'],
    drag:['Drag','path','Move the leaf into the box. You can also pick it up first.'],
    keyboard:['Keyboard','review','Use Tab to move. Press Enter to choose.'],
    scan:['One switch','settings','Press to move. Hold to choose.'],
    gaze:['Eye gaze','eye','Use your gaze device to select the leaf and the box.']
  }
  function practice(c){
    const s=local(c)
    const text=s.ask?'Keep the leaf here?':s.placed?'You moved the leaf.':s.picked?'Choose the box.':s.pickNote||'Put the leaf in the box.'
    const first=s.placed||s.ask?'':btn('leaf',icon('leaf',38)+'<span>Leaf</span>','soft lf-leaf','','Pick up the leaf','data-pick '+pressed(s.picked))
    const second=s.placed||s.ask?'<span class="lf-box lf-result">'+icon('leaf',38)+icon('check',20)+'</span>':btn('box',icon('gallery',36)+'<span>Box</span>','soft lf-box','','Put the leaf in the box','data-drop')
    return '<div class="lf-example">'+status(text)+row(...(cap(c)===1?[s.picked?second:first||second]:[first,second]))+
        (s.ask?row(action('keep','Keep it','check','primary'),action('reset','Change it','replay')):s.placed?row(action('reset','Try again','replay')):'')+'</div>'
  }
  function signin(c){
    const name=esc(c.name),teen=c.age==='teen'
    const line=age(c,'Pick your picture.','Choose your picture to sign in.','Choose your profile to sign in.')
    return shell('signin','<section class="hero lf-sign">'+
      (teen?'<div class="scenery teen-cover">'+icon('lock',138)+'</div>':'<div class="scenery">'+backdrop(c.world)+'</div>')+
      '<div class="hcopy">'+persona(c,'nova')+head(c,age(c,'Hi, '+c.name+'!','Welcome, '+c.name+'!','Welcome back, '+c.name+'.'),line)+
      btn('profile','<span class="lf-avatar">'+profileIcon(c,48)+'</span><span>'+name+'</span>','primary go lf-profile','normal','Sign in as '+c.name)+'</div></section>'+
      row(action('profile','Set up my Studio','settings','soft','setup'),action('adult',age(c,'Find my picture','My picture is missing','Use another profile'),'people','outline')))
  }
  function pin(c){
    const s=local(c),n=s.pin.length
    const info=s.note||(n===4?'Choose Sign in.':'Use the practice PIN.')
    const d=k=>btn('digit',String(k),'soft lf-num',k,String(k))
    const pad=[1,2,3,4,5,6,7,8,9,0]
    const clear=btn('digit',icon('replay',25)+'<span>Clear</span>','soft lf-padword','clear','Clear PIN')
    const del=btn('digit','<svg width="26" height="24" aria-hidden="true" viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M10 4h16v16H10L2 12zM20 12h-8"/></svg><span>Delete</span>','soft lf-padword','erase','Delete last number')
    const grid=cap(c)>=10?'<div class="lf-grid lf-pad">'+pad.slice(0,9).map(d).join('')+del+d(0)+clear+'</div>':chunk(c,'numbers',pad,10,d,'lf-pagedpad','More numbers')+row(del,clear)
    const hint='1, 2, 3, 4.'
    return shell('pin',slab(head(c,age(c,'My PIN','Enter your PIN','Enter your PIN'),info+' '+hint,'<span class="lf-id">'+profileIcon(c,52)+'</span>')+
       '<div class="lf-code" role="status"><span class="sr">'+n+' numbers entered.</span>'+[0,1,2,3].map(i=>'<span class="lf-slot'+(i<n?' filled':'')+'" aria-hidden="true"></span>').join('')+'</div>'+grid+
       row(go('signin','Go back','replay','soft'),action('digit','Sign in','lock','primary','enter')),'lf-pin-card'))
  }
  function interests(c){
    const names=cat.packs
    const deck=chunk(c,'world',Object.keys(names),c.age==='early'?4:6,k=>{
      const on=k===c.world
      return btn('theme',backdrop(k,'lf-land')+'<span class="lf-label">'+selected(on)+esc(names[k])+'</span>','soft lf-world',k,names[k],pressed(on))
    },'lf-worlds','More worlds')
    return shell('interests',head(c,age(c,'My world','Choose your world','Choose a theme'),age(c,'Pick a picture.','Choose a picture you like. You can change it later.','Choose the setting for your activities. You can change it later.'),persona(c,'nova'))+
      slab(deck+row('<span class="lf-choice">'+icon('check')+esc(names[c.world])+'</span>',go('meet',age(c,'Next','Meet my tutors','Meet my tutors'),'people'))))
  }
  function meet(c){
    const ids=tutorIds(c),s=local(c)
    const focus=ids.includes(s.focus)?s.focus:ids[0]||'nova'
    const deck=chunk(c,'tutors',ids,4,id=>{
      const who=c.lessons[id].identity,on=focus===id
      return btn('meet',(c.age==='teen'?c.pic(c.cover(id,true),55):bot(id,on?'pointing':'idle'))+'<b>'+selected(on)+esc(who.name)+'</b><small>'+esc(who.subject)+'</small>','soft lf-person',id,who.name+'. '+who.subject,pressed(on))
    },'lf-people','More tutors')
    const t=roster[focus],who=c.lessons[focus]?.identity||t
    const line=c.age==='teen'?who.name+' · '+who.room+'. '+(c.lessons[focus]?.goal||t.promise):'I’m '+who.name+'. '+t.promise
    return shell('meet',head(c,age(c,'My tutors','Meet your tutors','Your tutors'),age(c,'Pick a tutor.','Choose a tutor to hear their introduction.','Select a tutor to hear about their subject.'))+
      slab(deck+'<div class="lf-quote"><p id="lf-intro" role="status">'+c.caption(line)+'</p>'+btn('intro',icon('sound'),'listen','','Hear '+who.name)+'</div>'+
      row(go('interests','My world','gallery','soft'),go('preferences','Next'))))
  }
  const showMethod=(c,method)=>method==='scan'&&c.profile?.method!=='scan'?'Your adult can turn on switch control. You can still try the buttons.':methods[method][2]
  function preferences(c){
    const s=local(c),key=s.pref||c.day.preferredInput||adviser(c)
    const deck=chunk(c,'methods',Object.keys(methods),5,k=>btn('method',icon(methods[k][1],32)+'<span>'+esc(methods[k][0])+'</span>'+selected(k===key),'soft lf-tech',k,'',pressed(k===key)),'lf-methods','More ways')
    return shell('preferences',head(c,age(c,'How I answer','How do you like to answer?','Your preferred input method'),age(c,'Try a way.','Try the tools. You can show your choice to your adult.','Try an input method. Your adult can update your settings.'))+
      slab(deck+'<div class="lf-demo"><p id="lf-method" role="status">'+c.caption(showMethod(c,key))+'</p>'+practice(c)+'</div>'+
      row(go('meet','My tutors','people','soft'),action('discover',age(c,'Explore','Start Discovery','Start Discovery'),'play','primary'))))
  }
  const topics={
    sound:['Read aloud','sound',{on:'On',off:'Off'}],
    speed:['Reading speed','clock',{'0.75':'Slower','1':'Usual','1.2':'Faster'}],
    size:['Text size','book',{regular:'Usual',large:'Larger',xl:'Largest'}],
    font:['Reading font','review',{standard:'Usual',readable:'More space'}],
    calm:['Calm mode','calm',{on:'On',off:'Off'}],
    method:['How I answer','hand',Object.fromEntries(Object.entries(methods).map(([k,x])=>[k,x[0]]))],
    confirm:['Ask before I send','check',{on:'Ask me',off:'Send once'}],
    amount:['Choices at once','gallery',{'1':'One','2':'Two','3':'Three','4':'Four',all:'All'}],
    symbols:['Words and symbols','review',{on:'With symbols',off:'Words only'}],
    output:['Talk board voice','sound',{on:'Speak',off:'Show only'}],
    home:['Simple Home','home',{on:'One activity',off:'Full Home'}]
  }
  const value=(id,c)=>id==='sound'?(c.soundOn?'on':'off'):id==='calm'?(c.calm?'on':'off'):c.profile?.[id]||Object.keys(topics[id][2])[0]
  const reading='I can see the path beside the trees.'
  function example(c,topic,k){
    const s=local(c),on=k==='on'
    const words=(line,extra='',language='en')=>'<span id="lf-sample" class="lf-sample '+extra+'" lang="'+language+'">'+c.caption(line)+'</span>'
    const hear=btn('sample',icon('sound',26),'listen','','Hear this example')
    switch(topic){
      case 'speed':return row(words(reading),hear)
      case 'sound':return row(words(on?'I can hear the words.':'I can read the words.'),on?hear:icon('mute',32))+action('setSound',on?'Read to me now':'Stop reading aloud',on?'sound':'mute')
      case 'size':return words(reading,'lf-'+k)
      case 'font':return words(reading,'lf-'+k)
      case 'calm':return '<div class="lf-quietpic '+(on?'lf-soften':'')+'">'+backdrop(c.world,'lf-land')+'</div>'+action('setTone',on?'Use calm mode':'Use usual colours','calm')
      case 'method':return words(showMethod(c,k))+practice(c)
      case 'confirm':return words(on?'You can check before you finish.':'Your leaf goes straight into the box.')+practice(c)
      case 'amount':{
        const a=[1,2,3,4,5],size=Number(k)||5,ix=(s.start||0)%5
        return row(...a.slice(ix,ix+size).map(n=>'<span class="lf-piece">'+icon('leaf',24)+n+'</span>'))+(size<5?action('nextPieces',ix+size<5?'More pieces':'Show first again','gallery','soft',(ix+size)%5===0||ix+size>5?0:ix+size):'')
      }
      case 'symbols':return row(on?'<span class="lf-symbol" lang="en">licensed symbol set (Mulberry)</span>':'',words('I need a break.'))
      case 'output':{
        const es=c.profile?.lang==='es'
        return row(words(es?'Necesito ayuda.':'I need help.','',es?'es':'en'),on?hear:icon('mute',32))
      }
      case 'home':return '<div class="lf-mini"><span>'+icon('book')+'Next up</span>'+(on?'':'<span>'+icon('path')+'Today’s plan</span><span>'+icon('people')+'My tutors</span>')+'</div>'
    }
  }
  function supports(c){
    const s=local(c),id=s.topic,chosen=topics[id],current=value(id,c),view=s.preview[id]||current
    const nav=chunk(c,'tools',Object.keys(topics),6,k=>{
       const [title,glyph,options]=topics[k]
       return btn('topic',icon(glyph,24)+'<span>'+esc(title)+'<small>'+esc(options[value(k,c)])+'</small></span>'+selected(k===id),'soft lf-topic',k,'',pressed(k===id))
    },'lf-topics','More supports')
    const values=chunk(c,'values',Object.keys(chosen[2]),5,k=>btn('value',selected(view===k)+esc(chosen[2][k]),'soft',k,'',pressed(view===k)),'lf-values','More choices')
    return shell('supports',head(c,'My supports',age(c,'Try a tool.','Try a tool. Your adult can change your settings.','Preview a setting. Your adult manages your saved preferences.'))+
      '<div class="lf-settings">'+slab(nav,'lf-list')+
      slab('<h2 id="lf-preview-title" tabindex="-1">'+icon(chosen[1])+esc(chosen[0])+'</h2><p class="lf-use">Now · '+esc(chosen[2][current])+'</p>'+values+
        '<div class="lf-test"><h3>Preview</h3>'+example(c,id,view)+'</div>'+
        (id==='method'&&c.day.preferredInput?'<p>You chose '+esc(methods[c.day.preferredInput][0])+'. Show this to your adult.</p>':'')+
        row(back('Done'),go('exit','Leave My Studio','lock','outline')),'lf-panel')+'</div>')
  }
  const calmTools={
    rest:['Rest','calm','Stay here as long as you like.'],
    breathe:['Breathe','leaf','Breathe in when you are ready.'],
    look:['Look','eye','Find something near you. Notice its shape.']
  }
  function calmroom(c){
    const s=local(c),t=calmTools[s.tool]
    const text=s.tool==='breathe'&&s.breath?'Breathe out when you are ready.':t[2]
    const nav=chunk(c,'calm',Object.keys(calmTools),3,k=>btn('tool',wit(calmTools[k][1],calmTools[k][0])+selected(k===s.tool),'soft',k,'',pressed(k===s.tool)),'lf-tools','More tools')
    return shell('calmroom',head(c,age(c,'Calm','Calm corner','Quiet space'),text)+
      slab('<div class="lf-rest" role="status">'+icon(t[1],s.tool==='breathe'&&s.breath?65:95)+'<b>'+esc(t[0])+'</b>'+
      (s.tool==='breathe'?btn('breath',s.breath?'Breathe in':'Breathe out','soft'):'')+'</div>'+nav+
      row(back('Go back'),c.calm?'':action('quiet','Keep calm mode','calm','outline'))))
  }
  function compact(c,page){
    const pages={
      checkin:['Are you OK?',age(c,'You can rest.','You can keep going or take a break.','Continue when you are ready. You can also pause.'),'heart',row(action('back','Keep going','play','primary'),action('pause','Take a break','pause'))],
      exit:['Leave My Studio?',age(c,'You can come back.','Your work stays here while this tab is open.','You can return to your work in this tab.'),'bookmark',row(action('back','Stay here','replay'),action('leave','Leave','lock','primary'))],
      handback:[age(c,'All done','You are done','Session ended'),age(c,'Give this to your adult.','Please give the device to your adult.','Please return this device to your adult.'),'adult',row(go('signin','Sign in','lock','outline'))]
    }
    const [title,line,mark,actions]=pages[page]
    return shell(page,slab('<div class="lf-emblem">'+icon(mark,60)+'</div>'+head(c,title,line)+actions,'lf-compact'))
  }
  const views={signin,pin,interests,meet,preferences,supports,calmroom,checkin:compact,exit:compact,handback:compact}
  const support={
    signin:['Look for your picture.','Choose the picture beside your name.','If it is missing, choose Get my adult.'],
    pin:['Use the practice PIN.','Choose 1, then 2, then 3, then 4.','Choose Sign in. You can clear the numbers and try again.'],
    interests:['Look at the pictures.','Choose a world you like.','Use More worlds to see more pictures.'],
    meet:['Choose a tutor.','Listen to the words or read them.','Choose Next when you are ready.'],
    preferences:['Try moving the leaf.','Choose the leaf first.','Choose the box to put the leaf inside.'],
    supports:['Choose a tool.','Try a choice in Preview.','Show your adult which choice you like.'],
    calmroom:['You have time.','You can stay here and rest.','Choose Go back when you are ready.'],
    checkin:['You can pause.','Choose Take a break if you want to rest.'],
    exit:['Choose Stay here to keep working.','Choose Leave if you are done.'],
    handback:['Give the device to your adult.','Choose Sign in if you want to come back.']
  }
  let livePin=null
  function html(page,c){
    const s=local(c)
    if(page!=='pin'){s.pin='';s.note='';livePin=null}
    if(page==='pin')livePin=c
    return views[page](c,page)
  }
  function say(id,force=false,rate){
    const el=document.querySelector(id)
    if(el)speak(el,el.lang||'en',force,rate)
  }
  function fresh(s){
    s.pickNote='';s.picked=false;s.placed=false;s.ask=false
  }
  function focus(selector){
    const el=document.querySelector(selector)
    if(el){el.focus({preventScroll:true});el.scrollIntoView?.({block:'nearest'})}
  }
  function digit(c,k){
    const s=local(c)
    s.note=''
    if(k==='enter'){
      if(s.pin==='1234'){
        s.pin='';livePin=null
        const start=s.setup||(!c.day.setupComplete&&(c.first||c.mode==='first'))
        s.setup=false
        return c.go(start?'interests':'home')
      }
      if(s.pin.length===4){s.pin='';s.note='Try the practice PIN again.'}
      else s.note='Enter four numbers.'
      c.redraw();c.notify(s.note+' 1, 2, 3, 4.');say('.lf-pin .g2greeting')
      return
    }
    if(k==='erase')s.pin=s.pin.slice(0,-1)
    else if(k==='clear')s.pin=''
    else if(/^\d$/.test(String(k))&&s.pin.length<4)s.pin+=String(k)
    c.redraw()
    c.notify(s.pin.length===4?'Choose Sign in.':s.pin.length+' numbers entered.')
  }
  function act(cmd,v,c){
    const s=local(c)
    switch(cmd){
      case 'go':s.pin='';s.note='';return c.go(v)
      case 'back':return c.back?c.back():c.go('home')
      case 'profile':s.setup=v==='setup';s.pin='';s.note='';return c.go('pin')
      case 'digit':return digit(c,v)
      case 'adult':return c.show('adult')
      case 'pause':return c.show('break')
      case 'leave':s.pin='';s.setup=false;s.preview={};fresh(s);c.save();return c.go('handback')
      case 'theme':c.day.world=v;c.save();c.redraw();return c.notify(cat.packs[v]+' selected.')
      case 'more':{
        const [key,start]=v.split('|')
        s.p[key]=Number(start)
        c.redraw()
        focus('[data-lf-group="'+key+'"] button')
        return
      }
      case 'meet':s.focus=v;c.redraw();return say('#lf-intro')
      case 'intro':return say('#lf-intro',true)
      case 'method':s.pref=v;fresh(s);c.redraw();return say('#lf-method')
      case 'discover':
        c.day.preferredInput=s.pref||c.day.preferredInput||adviser(c)
        c.day.setupComplete=true
        c.save();return c.go('discovery')
      case 'topic':
        s.topic=v;s.p.values=0;s.start=0;fresh(s);c.redraw()
        focus('#lf-preview-title')
        return c.notify(topics[v][0]+' preview.')
      case 'value':
        s.preview[s.topic]=v;s.start=0;fresh(s);c.redraw()
        if(s.topic==='speed'||(s.topic==='sound'&&v==='on'))return say('#lf-sample',true,s.topic==='speed'?v:undefined)
        if(s.topic==='output'&&v==='on')return say('#lf-sample',true)
        return c.notify(topics[s.topic][2][v]+' preview.')
      case 'sample':return say('#lf-sample',true,s.topic==='speed'?s.preview.speed:undefined)
      case 'setTone':c.tone((s.preview.calm||value('calm',c))==='on');return c.redraw()
      case 'setSound':{
        const on=(s.preview.sound||value('sound',c))==='on'
        c.sound(on);c.redraw();if(on)say('#lf-sample',true)
        return
      }
      case 'nextPieces':s.start=Number(v);return c.redraw()
      case 'leaf':s.picked=!s.picked;s.pickNote='';c.redraw();if(s.picked)focus('[data-cmd="life-box"]');return
      case 'box':
        if(!s.picked){s.pickNote='Choose the leaf first.';c.redraw();focus('[data-cmd="life-leaf"]');return}
        s.ask=c.page==='supports'&&s.topic==='confirm'&&(s.preview.confirm||value('confirm',c))==='on'
        s.placed=!s.ask;s.picked=false;c.redraw();focus(s.ask?'[data-cmd="life-keep"]':'[data-cmd="life-reset"]');return
      case 'keep':s.ask=false;s.placed=true;c.redraw();focus('[data-cmd="life-reset"]');return
      case 'reset':fresh(s);c.redraw();focus('[data-cmd="life-leaf"]');return
      case 'tool':s.tool=v;s.breath=false;c.redraw();return say('.lf-calmroom .g2greeting')
      case 'breath':s.breath=!s.breath;c.redraw();return say('.lf-calmroom .g2greeting')
      case 'quiet':c.tone(true);return c.back?c.back():c.go('home')
    }
  }
  if(typeof document!=='undefined')document.addEventListener('keydown',e=>{
    if(!livePin||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.repeat||!e.target.closest?.('.lf-pin')||document.querySelector('dialog[open]'))return
    const k=/^[0-9]$/.test(e.key)?e.key:e.key==='Backspace'?'erase':e.key==='Enter'&&!e.target.closest('button')?'enter':null
    if(k){const atHeading=e.target.id==='focushead';e.preventDefault();digit(livePin,k);if(atHeading&&livePin)focus('.lf-pin #focushead')}
  })
  return {html,act,hints:page=>support[page]||null,has:page=>Object.hasOwn(views,page),pages:Object.keys(views)}
})()
