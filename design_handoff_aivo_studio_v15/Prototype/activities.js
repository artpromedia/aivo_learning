/* Each activity receives a JSON beat. Content is assembled here, outside the renderer. */
const STUDIO_WORLDS = {
  Trains: {
    place:'train station', trip:'train ride', view:'a train', noise:'A train whistles.', short:'The station is loud.',
    idea:'A station helps people travel.', parts:['A station','helps people','travel.'],
    details:['Signs show the way to the train.','Benches give riders a place to rest.'],
    extra:'The train is blue.', subject:'station', key:'train', pictured:'train'
  },
  Ocean: {
    place:'beach', trip:'boat ride', view:'a sailboat', noise:'A wave crashes.', short:'The waves are loud.',
    idea:'A reef shelters many animals.', parts:['A reef','shelters','many animals.'],
    details:['Small fish hide in the coral.','Crabs rest under the rocks.'],
    extra:'The boat is blue.', subject:'reef', key:'fish', pictured:'boat'
  },
  Space: {
    place:'space center', trip:'space tour', view:'a rocket', noise:'A rocket lifts off.', short:'The launch is loud.',
    idea:'Space suits protect astronauts.', parts:['Space suits','protect','astronauts.'],
    details:['Helmets keep air inside the suit.','Gloves protect hands from the cold.'],
    extra:'The rocket is white.', subject:'space suit', key:'air', pictured:'rocket'
  },
  Dinosaurs: {
    place:'dinosaur museum', trip:'museum trip', view:'a dinosaur', noise:'A model dinosaur roars.', short:'The model is loud.',
    idea:'Fossils tell us about dinosaurs.', parts:['Fossils','tell us','about dinosaurs.'],
    details:['Footprints show how dinosaurs walked.','Teeth show what dinosaurs ate.'],
    extra:'The museum is big.', subject:'fossil', key:'teeth', pictured:'dino'
  }
};
function lessonFor(id, world='Trains', age='middle') {
  const w=STUDIO_WORLDS[world] || STUDIO_WORLDS.Trains;
  const early=age==='early', teen=age==='teen';
  const phases=['hook','model','guided','independent','stretch_or_support','show'];
  let i=0;
  const beat=(primitive,line,config,successRule,visual,partial,model)=>({
    phase:phases[i++],primitive,config:{...config,register:age,art:w.pictured},line,successRule,
    hints:['Take your time. I can wait.',visual,partial,model]
  });
  const preview={
    nova:{earlyTitle:'Share lunch',teenTitle:'Unit fractions',art:3,product:'My fourths',greeting:'Let’s get ready for our '+w.trip+'.',alt:'A sandwich to share on a '+w.trip+'.',...(world==='Trains'?{scene:'picnic.webp'}:{})},
    sage:{earlyTitle:'Big idea',teenTitle:'Main idea and details',art:1,product:'My main idea',greeting:'Let’s read about the '+w.subject+'.',alt:'A book with one sentence highlighted.'},
    harmony:{earlyTitle:'Feel calm',teenTitle:'My calming strategies',art:2,product:'My calm plan',greeting:'Let’s make a plan for our '+w.trip+'.',alt:'A heart resting on a cloud.'}
  }[id];
  const spec=(title,minutes,code,goal,scoring,beats)=>({tutor:id,skill:{code,goal},title:early?preview.earlyTitle:teen?preview.teenTitle:title,minutes,ageRegister:age,world,preview,scoring,beats});
  const build=(pieces,prompt)=>({pieces,prompt});
  const correct=value=>({kind:'value',value});
  const order=indices=>({kind:'order',indices});
  const notice=indices=>({kind:'highlight',indices});
  const even=n=>({kind:'distribution',counts:Array(n).fill(1)});
  const tryIt=(count=1)=>({kind:'participation',count});
  const two=['Ari','Kai'], four=[...two,'Zoe','Sam'];
  const picnic=early?'Let’s share lunch.':`We packed one sandwich for our ${w.trip}.`;
  const cut=(n)=>({prompt:early?`Make ${n} equal parts.`:`Cut the sandwich into ${n} equal parts.`,object:'sandwich',choices:[2,3,4]});
  const share=(names)=>({prompt:early?'Give each person one piece.':'Share the pieces equally.',pieces:names.map((_,j)=>`Piece ${j+1}`),groups:names,object:'sandwich'});
  if(id==='nova') return spec('Share a sandwich',7,'3.NF.A.1','Show one fourth of a whole.','standard',[
    beat('Splitter',picnic+' Two people will share it.',cut(2),correct(2),'Look for two pieces of the same size.','One cut in the middle makes two equal parts.','Here are two equal halves.'),
    beat('Sharer','I cut two halves. Give one to Ari and one to Kai.',share(two),even(2),'Choose a piece. Then choose a person.','Give the first half to Ari. Who still needs one?','Ari has one half. Kai has one half.'),
    beat('Splitter',early?'Four people will share this one.':'Four people want to share another sandwich. Each needs the same amount.',cut(4),correct(4),'Count the sections in each picture.','Two halves can each be cut in half again.','Four equal pieces make four fourths.'),
    beat('Sharer',early?'One fourth for each person.':'Give each person one fourth of the sandwich.',share(four),even(4),'Look for a person with no piece.','Give Ari one piece. Share the other three.','Everyone has one of the four equal parts.'),
    beat('LinePlacer','The whole line is one sandwich. Where is one fourth?',{prompt:early?'Place ¼ on the line.':'Place one fourth on the line.',labels:['0','¼','½','¾','1'],token:'¼',tokenLabel:'One fourth',unit:'fourths'},correct(1),'Start at zero. Look at the four equal spaces.','One space from zero is one fourth.','One fourth is the first mark after zero.'),
    beat('TeachBack',early?'Tell Kai about one fourth.':'Kai asks, “Can any small piece be one fourth?”',
      {...build(['equal parts.','One fourth is','one of four'],'Explain one fourth to Kai.'),friend:'Kai',question:'What is one fourth?',object:'sandwich'},
      {kind:'explain',indices:[1,2,0],openResponse:'adult_review'},'Start with “One fourth is”.','One fourth is one of four …','One fourth is one of four equal parts.')
  ]);
  if(id==='sage') {
    const [d1,d2]=w.details, m=w.idea;
    const main={prompt:early?'Find the big idea.':'Mark the sentence that tells the main idea.',sentences:[d1,m,d2],limit:1};
    const shortIntro=early?'What is this mostly about?':`Read about the ${w.subject}. What is the main idea?`;
    return spec('Find the main idea',6,'RI.3.2','Find the main idea and details that support it.','standard',[
      beat('Highlighter',shortIntro,main,notice([1]),'Look for a sentence about the whole passage.','The first sentence gives one example. Look at the next one.',m),
      beat('Builder','I found the main idea. Build that sentence with me.',build([w.parts[2],w.parts[0],w.parts[1]],early?'Build the idea.':'Put the words in order.'),order([1,2,0]),`Start with “${w.parts[0]}”.`,`${w.parts[0]} ${w.parts[1]} …`,m),
      beat('Highlighter',early?'Find two details.':'Two sentences help explain the main idea. Mark both.',{prompt:early?'Mark two details.':'Mark the two supporting details.',sentences:[m,d1,d2],limit:2},notice([1,2]),'Look for two examples.','Here is one example. '+d1,d1+' '+d2),
      beat('Sorter','Which sentence gives the main idea? Which give details?',{prompt:early?'Sort the sentences.':'Put each sentence in a group.',pieces:[d2,d1,m],groups:['Main idea','Detail']},{kind:'groups',indices:[1,1,0]},'Choose a sentence. Then choose a group.','The first sentence is one detail.','The two details explain this idea. '+m),
      beat('Highlighter',early?'Which detail fits?':`Find a detail that supports this idea. ${m}`,{prompt:'Choose one supporting detail.',context:m,sentences:[w.extra,d2],limit:1},notice([1]),'Read the idea again.','The first sentence is about something else.',d2),
      beat('TeachBack',early?'Tell Ari the main idea.':'Ari remembers one detail. Tell Ari what the whole passage is about.',{...build([w.parts[1],w.parts[2],w.parts[0]],'Tell Ari the main idea.'),friend:'Ari',question:'What is the passage mostly about?',context:d1+' '+d2},{kind:'explain',indices:[2,0,1],openResponse:'adult_review'},`Start with “${w.parts[0]}”.`,`${w.parts[0]} ${w.parts[1]} …`,m)
    ]);
  }
  const scene=(prompt,story,choices,pics)=>({prompt,story,choices,pics,character:'Ari'});
  const feel=scene('How might Ari feel?',w.noise,['Worried','Excited','Calm','Not sure'],['worried','excited','calm','unsure']);
  const actions=['Cover my ears','Ask for help','Find a quiet place','Take a slow breath'];
  const pics=['ears','hand','quiet','breath'];
  const plan=(prompt,count)=>({prompt,pieces:actions,pics,slots:count});
  return spec('Make a calm plan',5,'SEL.SM.1','Notice a feeling and choose what could help.','gentle',[
    beat('SceneChoice',early?w.short:`Ari is at the ${w.place}. ${w.noise}`,feel,tryIt(),'Notice Ari’s face.','Ari might feel worried. Other feelings fit, too.','Worried is one possibility. You can change it.'),
    beat('SceneChoice','Ari says, “That was loud.” What could help?',scene('Choose an idea for Ari.',w.short,actions,pics),tryIt(),'Look for something Ari can do now.','Ari could cover their ears.','Covering your ears is one choice.'),
    beat('SceneChoice',early?'What could you say?':'Ari wants someone nearby to help. What could Ari say?',scene('Choose words for Ari.','Ari wants support.',['“Stay with me.”','“I need quiet.”','“Can we go?”'],['hand','quiet','leave']),tryIt(),'Think about what Ari needs.','Ari can ask someone to stay.','“Stay with me” is one way to ask.'),
    beat('Sequencer','Try two things that might help Ari. You choose the order.',plan('Choose two steps for Ari.',2),tryIt(2),'Pick one idea for each space.','Ari could cover their ears first.','Ari could cover their ears and then ask for help.'),
    beat('SceneChoice',early?'What helps you?':'People like different kinds of support. What might help you?',scene('Choose something you might like.',w.short,actions,pics),tryIt(),'Think about a sound you hear.','Some people like a quiet place.','Here is one option. Choose what feels useful to you.'),
    beat('Sequencer',teen?'Choose two strategies to keep on your plan.':'Make your own plan. You can change it any time.',plan('Pick two steps for your plan.',2),tryIt(2),'Choose one step to try first.','You could start by finding a quiet place.','Here is one plan. You can change either step.')
  ]);
}
const LESSONS=Object.fromEntries(['nova','sage','harmony'].map(k=>[k,lessonFor(k,'Trains','middle')]));
const actEsc = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function modelAnswer(beat){
  const {config:c,successRule:r,primitive:p}=beat;
  switch(r.kind){
    case 'value':return {value:r.value};
    case 'distribution':return {assigned:r.counts.flatMap((n,i)=>Array(n).fill(i))};
    case 'groups':return {assigned:r.indices.slice()};
    case 'highlight':return {marks:r.indices.slice()};
    case 'explain':case 'order':return {slots:r.indices.slice(),...(r.kind==='explain'?{mode:'pieces'}:{})};
    case 'participation':return p==='SceneChoice'?{value:0}:{slots:c.pieces.map((_,i)=>i).slice(0,r.count)};
  }
  return {};
}
function answerLabel(beat,a={}){
  const c=beat.config,p=beat.primitive;
  if(p==='TeachBack' && ['text','voice'].includes(a.mode))return String(a.text||'').trim();
  if(p==='Splitter')return a.value!=null?`${a.value} equal parts`:'';
  if(p==='SceneChoice')return c.choices[a.value]||'';
  if(p==='LinePlacer')return c.labels[a.value]||'';
  if(p==='Highlighter')return (a.marks||[]).map(i=>c.sentences[i]).join(' ');
  if(p==='Sharer'||p==='Sorter')return (a.assigned||[]).map((g,i)=>g!=null?`${c.pieces[i]} → ${c.groups[g]}`:'').filter(Boolean).join(' · ');
  return (a.slots||[]).filter(v=>v!=null).map(i=>c.pieces[i]).join(p==='Sequencer'?' · ':' ');
}
function evaluateBeat(beat,a={},level=0){
  const {config:c,successRule:r,primitive:p}=beat;
  const eq=(a,b)=>Array.isArray(a)&&a.length===b.length&&b.every((v,i)=>a[i]===v);
  const filled=(arr,n)=>Array.from({length:n},(_,i)=>arr?.[i]).every(v=>Number.isInteger(v));
  let ready=false,met=false,review=false;
  switch(r.kind){
    case 'value':ready=a.value!=null;met=ready&&a.value===r.value;break;
    case 'participation':ready=met=p==='SceneChoice'?c.choices[a.value]!=null:filled(a.slots,r.count);break;
    case 'distribution':ready=filled(a.assigned,c.pieces.length);met=ready&&r.counts.every((n,j)=>a.assigned.filter(g=>g===j).length===n);break;
    case 'groups':ready=filled(a.assigned,c.pieces.length);met=ready&&eq(a.assigned,r.indices);break;
    case 'highlight':ready=a.marks?.length===r.indices.length;met=ready&&eq([...a.marks].sort((a,b)=>a-b),r.indices);break;
    case 'explain':case 'order':
      if(r.kind==='explain'&&['text','voice'].includes(a.mode)){
        ready=met=!!String(a.text||'').trim();review=ready;
      } else {ready=filled(a.slots,r.indices.length);met=ready&&eq(a.slots,r.indices)}
  }
  return {ready,met,what:answerLabel(beat,a),support:level>=4?'modelled':level>=2?'prompted':'independent',...(review?{review:'adult_review'}:{})};
}
function activityEvent(action,value,answer={},beat){
  let a={...answer};
  const c=beat.config,p=beat.primitive;
  if(action==='p-drag'){
    let pair; try{pair=JSON.parse(value)}catch{return a}
    const [source,target]=pair;
    if(['Splitter','SceneChoice','LinePlacer','Highlighter'].includes(p)){
      return activityEvent(p==='Highlighter'?'p-mark':'p-value',target,a,beat);
    }
    if(!Number.isInteger(+source)||!c.pieces[+source])return a;
    return activityEvent('p-target',target,{...a,pick:+source},beat);
  }
  const j=Number(value);
  switch(action){
    case 'p-reset':return {};
    case 'p-value':a.value=j;delete a.tool;break;
    case 'p-tool':a.tool=!a.tool;break;
    case 'p-mode':a.mode=value;break;
    case 'p-text':a.text=value;if(!['text','voice'].includes(a.mode))a.mode='text';break;
    case 'p-mark':{
      let m=(a.marks||[]).slice();a.marks=m.includes(j)?m.filter(k=>k!==j):[...m.slice(Math.max(0,m.length-c.limit+1)),j];delete a.tool;break;
    }
    case 'p-source':a.pick=a.pick===j?null:j;break;
    case 'p-target':{
      const grouped=p==='Sorter'||p==='Sharer', n=grouped?c.pieces.length:(c.slots||c.pieces.length);
      const field=grouped?'assigned':'slots';
      let arr=Array.from({length:n},(_,i)=>a[field]?.[i]??null);
      if(grouped){
        if(c.groups[j]==null)return a;
        let src=a.pick??arr.indexOf(null);
        if(src>=0)arr[src]=j;
        else {let last=arr.lastIndexOf(j);if(last>=0)arr[last]=null}
      }else{
        if(j<0||j>=n)return a;
        if(a.pick!=null){
          let prev=arr.indexOf(a.pick);if(prev>=0)arr[prev]=arr[j];arr[j]=a.pick;
        }else if(arr[j]!=null)arr[j]=null;
        else return a;
      }
      a[field]=arr;a.pick=null;break;
    }
  }
  return a;
}

/* Visual manipulatives are drawn from their quantities, so cuts and marks stay exact. */
function actSvg(body,vb='0 0 48 48',cls='ac-glyph',label=''){
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="${vb}" ${label?`role="img" aria-label="${actEsc(label)}"`:'aria-hidden="true"'} fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
}
function actSandwich(n=1,{small=false,one=false,focus=-1}={}){
  const width=one?140:520, height=one?128:142;
  const gap=one?0:12,len=(width-(n-1)*gap)/n;
  const nodes=Array.from({length:n},(_,i)=>{
    const w=len,x=i*(w+gap),radius=Math.min(24,w*.2),start=radius;
    let segments=Math.max(2,Math.round(w/27)),step=(w-6)/segments;
    const green=Array.from({length:segments},(_,j)=>`q ${step/2} ${j%2?12:16} ${step} 0`).join(' ');
    const seeds=Array.from({length:Math.floor(w/27)},(_,k)=>`<path d="M${16+k*27} ${k%2?36:26}l5 -2" stroke="#FFF3C9" stroke-width="3.8"/>`).join('');
    const seams=Array.from({length:Math.max(1,Math.floor(w/72))},(_,k)=>`<path d="M${w*(k+1)/(Math.max(1,Math.floor(w/72))+1)-7} 36l9 -13" stroke="#D68A34" stroke-width="6" opacity=".55"/>`).join('');
    return `<g transform="translate(${x},4)">
    ${i===focus?`<rect x="-5" y="0" width="${w+10}" height="122" rx="20" stroke="var(--accent)" stroke-width="4" fill="var(--tint)"/>`:''}
    <rect x="3" y="89" width="${w-6}" height="26" rx="13" fill="#DA7929"/>
    <rect x="2" y="83" width="${w-4}" height="25" rx="12" fill="#F5AD51"/>
    <rect x="3" y="79" width="${w-6}" height="14" rx="6" fill="#FFE1A4"/>
    <path d="M5 66H${w-5}v16h-7l-12 11-23-11H5z" fill="#FFCA35" stroke="#DE941F" stroke-width="2"/>
    <rect x="3" y="60" width="${w-6}" height="14" rx="7" fill="#B64835"/>
    <rect x="2" y="58" width="${w-4}" height="11" rx="5" fill="#FA6C4C"/>
    <path d="M3 55${green}L${w-4} 43H4Z" fill="#84BC43" stroke="#4F8E31" stroke-width="4"/>
    <path d="M5 51${green}" stroke="#A4CE55" stroke-width="6"/>
    <path d="M1 42 Q1 7 ${start+6} 7 H${w-radius-6} Q${w-1} 7 ${w-1} 42 Q${w-1} 55 ${w-12} 55 H12 Q1 55 1 42Z" fill="#D77A28"/>
    <path d="M1 39 Q1 5 ${start+6} 5 H${w-radius-6} Q${w-1} 5 ${w-1} 39 Q${w-1} 48 ${w-12} 48 H12 Q1 48 1 39Z" fill="#F7B354"/>
    <path d="M9 27Q13 11 ${start+6} 11H${w-radius-6}Q${w-16} 11 ${w-11} 24" stroke="#FFD98C" stroke-width="7"/>
    ${seams}${seeds}</g>`;
  }).join('');
  return actSvg(`<ellipse cx="${width/2}" cy="114" rx="${width/2}" ry="10" fill="#694110" opacity=".12"/>${nodes}`,`-8 0 ${width+16} ${height}`,small?'ac-mini-food':'ac-food',one?'A sandwich piece':n===1?'One whole sandwich':`Sandwich in ${n} equal parts`);
}
function actFigure(n=0,mood='calm'){
  const [skin,hair,shirt]=[['#AF6941','#382739','#467EB5'],['#F3B485','#402E26','#D17A3D'],['#805037','#392F4B','#7962BD'],['#F4C591','#8A5328','#29846C']][n%4];
  const faces={worried:'M20 31Q24 27 28 31',excited:'M18 28Q24 37 30 28Z',calm:'M20 29Q24 33 28 29',unsure:'M21 31L27 29'};
  return actSvg(`<path d="M6 47Q7 34 24 34T42 47Z" fill="${shirt}"/><rect x="20" y="30" width="8" height="10" rx="4" fill="${skin}"/>
  <circle cx="24" cy="19" r="17" fill="${hair}"/><circle cx="9" cy="23" r="4" fill="${skin}"/><circle cx="39" cy="23" r="4" fill="${skin}"/><rect x="10" y="8" width="28" height="28" rx="13" fill="${skin}"/>
  ${n%2? `<path d="M7 21Q3 0 27 3Q42 4 41 21Q35 20 27 11Q18 19 7 21Z" fill="${hair}"/>` : `<g fill="${hair}"><circle cx="12" cy="12" r="7"/><circle cx="18" cy="8" r="7"/><circle cx="27" cy="8" r="7"/><circle cx="35" cy="12" r="7"/></g>`}
  <path d="M17.5 22v1.6M30.5 22v1.6" stroke="#2D2231" stroke-width="3"/>
  ${mood==='worried'?'<path d="M14 18l5 -2m10 0 5 2" stroke="#2D2231" stroke-width="1.6"/>':''}
  <path d="${faces[mood]||faces.calm}" stroke="#342438" stroke-width="1.7" fill="${mood==='excited'?'#fff':'none'}"/>`,'0 0 48 48','ac-face');
}
function actGlyph(k){
  const artwork={
    breath:'<path d="M4 17h25a6 6 0 1 0-6-6M5 25h33a6 6 0 0 0 0-12M9 33h18a5 5 0 1 1-5 5"/>',
    hand:'<path d="M14 25V11a3 3 0 1 1 6 0v10V7a3 3 0 0 1 6 0v14V10a3 3 0 0 1 6 0v13-8a3 3 0 1 1 6 0v14a13 13 0 0 1-23 9L5 24q-2-4 3-5l6 6Z"/>',
    ears:'<path d="M7 28v-7a17 17 0 0 1 34 0v7"/><rect x="5" y="22" width="11" height="18" rx="5"/><rect x="32" y="22" width="11" height="18" rx="5"/>',
    quiet:'<path d="M39 5C11 6 6 18 9 30s29 14 30-25ZM5 43l23-24M16 32V22m6 4h10"/>',
    leave:'<path d="M5 43h38M10 43V9l19-5v39M29 10h9v33M22 25v2"/>',
    cut:'<circle cx="11" cy="12" r="7"/><circle cx="11" cy="36" r="7"/><path d="M16 17l26 23M16 31 42 8"/>',
    highlight:'<path d="m6 33 7-7 9 9-7 7H6Zm7-7L33 5q2-2 4 0l6 6q2 2 0 4L22 35ZM26 42h16"/>',
    voice:'<rect x="17" y="4" width="14" height="25" rx="7"/><path d="M10 22a14 14 0 0 0 28 0M24 36v7M17 43h14"/>',
    pieces:'<rect x="4" y="8" width="17" height="13" rx="3"/><rect x="27" y="8" width="17" height="13" rx="3"/><rect x="10" y="27" width="28" height="13" rx="3"/>',
    text:'<path d="M7 14V7h34v7M24 7v34M16 41h16"/>',
    check:'<path d="m7 24 11 11L41 12"/>',
    reset:'<path d="M8 19a17 17 0 1 1 1 14M7 7v13h13"/>'
  };
  if(['worried','excited','calm','unsure'].includes(k))return actFigure(0,k);
  return actSvg(`<g stroke="currentColor" stroke-width="3.3">${artwork[k]||artwork.pieces}</g>`);
}
function actScene(art,mood='worried'){
  const prop={
    train:'<path d="M14 110h185" stroke="#506D80" stroke-width="5"/><rect x="0" y="45" width="180" height="56" rx="16" fill="#4177B5"/><rect x="0" y="83" width="179" height="9" fill="#F3B953"/><g fill="#E8F5FF"><rect x="14" y="55" width="30" height="19" rx="4"/><rect x="53" y="55" width="30" height="19" rx="4"/><rect x="92" y="55" width="30" height="19" rx="4"/><rect x="131" y="55" width="36" height="19" rx="4"/></g><g fill="#324056"><circle cx="32" cy="101" r="9"/><circle cx="138" cy="101" r="9"/></g>',
    rocket:'<path d="M0 108H205V0H0Z" fill="#567A9E"/><g fill="#F4DB96"><circle cx="52" cy="23" r="3"/><circle cx="21" cy="46" r="4"/><circle cx="136" cy="33" r="3"/></g><g transform="rotate(32,90,55)"><path d="M75 75 87 110 100 75" fill="#F4A844"/><path d="M76 40 57 85l30-13 30 13-19-45" fill="#CD655A"/><path d="M87 4Q58 24 75 75H99Q116 24 87 4Z" fill="white"/><circle cx="87" cy="37" r="11" fill="#508EAC"/></g>',
    boat:'<path d="M0 65q32 20 67 0t67 0 67 0v48H0Z" fill="#58ACCC"/><path d="M40 70h100l-20 22H60Z" fill="#B46741"/><path d="M86 68V8L49 62H119L93 22V68Z" fill="white" stroke="#6C8888" stroke-width="3"/>',
    dino:'<path d="M9 64q20 16 40-4Q74 24 104 60q12 4 14-31Q125 6 150 20q8 20-12 16-2 49-28 51v16H97V88H64v15H51V84Q26 85 9 64Z" fill="#489474"/><circle cx="140" cy="25" r="3" fill="#253650"/><g fill="#306754"><circle cx="69" cy="60" r="5"/><circle cx="89" cy="68" r="6"/></g>'};
  return `<div class="ac-scene">${actSvg(`<rect width="320" height="116" fill="#DCEFF8"/><circle cx="286" cy="25" r="17" fill="#F9D489"/><path d="M0 90Q147 30 220 73T320 70V116H0Z" fill="#B7D6A4"/><path d="M0 105Q146 75 320 99V116H0Z" fill="#84AE86"/>${prop[art]||prop.train}<g stroke="#66557A" stroke-width="4"><path d="M166 29l8 7m-7 10h12m-12 10 7-4"/></g>`,'0 0 320 116','ac-scape')}${actFigure(0,mood)}</div>`;
}
function actWhole(c,n,opts={}){
  if(c.object==='sandwich')return actSandwich(n,opts);
  const div=Math.max(1,n),wide=480,unit=wide/div;
  const pieces=Array.from({length:div},(_,i)=>`<rect x="${i*unit+2}" y="4" width="${Math.max(1,unit-4)}" height="80" rx="6" fill="${opts.focus===i?'var(--accent)':'var(--tint)'}" stroke="var(--accent)" stroke-width="2"/>`).join('');
  return actSvg(pieces,'0 0 480 88',opts.small?'ac-mini-food':'ac-food',`${c.object||'Whole'} in ${div} equal parts`);
}
function activityHTML(beat,a={},level=0){
  const {primitive:p,config:c,successRule:r}=beat, h=actEsc, early=c.register==='early';
  const btn=(action,v,content,cls='',opt={})=>`<button type="button" class="ac-btn ${cls}${opt.cue?' ac-cue':''}" data-act="p-${action}" data-val="${h(v)}"${opt.label?` aria-label="${h(opt.label)}"`:''}${opt.drag?` data-drag="${h(v)}"`:''}${opt.drop?` data-drop="${h(v)}"`:''}${opt.pressed!=null?` aria-pressed="${!!opt.pressed}"`:''}>${content}</button>`;
  const tool=(pic,label)=>btn('tool','tool',pic+`<span>${h(label)}</span>`,'ac-tool',{pressed:!!a.tool,drag:true});
  const column=(n,cls,body)=>`<div class="ac-grid ${cls} ac-cols-${n}" style="--ac-count:${n}">${body}</div>`;
  const cue=level===2||level===3;
  const any=!!(a.pick!=null||a.value!=null||a.text||a.assigned?.some(v=>v!=null)||a.marks?.length||a.slots?.some(v=>v!=null));
  const note=txt=>`<p class="ac-note">${h(txt)}</p>`;
  let body='',detail='',hint='';
  if(p==='Splitter'){
    body=`<div class="ac-board">${actWhole(c,a.value||1)}</div>
    <div class="ac-options">${tool(actGlyph('cut'),early?'Cut':'Cut tool')}
      ${column(c.choices.length,'ac-cuts',c.choices.map((n,i)=>btn('value',n,
        `<span class="ac-cut-preview" aria-hidden="true">${'<i></i>'.repeat(n)}</span><span>${n}${early?'':' parts'}</span>`,
        'ac-cut',{pressed:a.value===n,drop:true,cue:cue&&(level===2||n===r.value),label:`${n} equal parts`})).join(''))}
    </div>`;
    detail=a.value?`You made ${a.value} equal parts.`:early?'Choose a picture.':'Choose how many pieces to make.';
    if(level===3)hint=actWhole(c,Math.max(1,Math.floor(r.value/2)),{small:true});
  }
  if(p==='Sharer'||p==='Sorter'){
    const food=p==='Sharer', give=a.assigned||[], pick=a.pick;
    const source=c.pieces.map((s,i)=>{
      const group=give[i]!=null?c.groups[give[i]]:'', img=food?actWhole(c,1,{small:true,one:true}):'';
      return btn('source',i,`${img}<span>${h(food?group||s:s)}</span>${group&&!food?`<small>${h(group)}</small>`:''}`,'ac-piece'+(group?' ac-used':''),{drag:true,label:group?`${s}, with ${group}. Choose to move.`:s,pressed:pick===i,cue:cue&&pick==null&&i===c.pieces.findIndex((_,k)=>give[k]==null)});
    }).join('');
    const targets=c.groups.map((g,i)=>{
      const count=give.filter(v=>v===i).length, showTarget=pick!=null&&level===3&&(food?!count:r.indices[pick]===i);
      return btn('target',i,`${food?actFigure(i):''}<span>${h(g)}</span><span class="ac-amount">${count}${early?'':food?(count===1?' piece':' pieces'):(count===1?' card':' cards')}</span>`,'ac-bin'+(count?' ac-taken':''),{drop:true,label:`${g}, ${count} ${food?(count===1?'piece':'pieces'):(count===1?'card':'cards')}. ${pick==null?'Choose a piece to move.':'Place here.'}`,cue:showTarget||cue&&pick!=null&&level===2});
    }).join('');
    body=column(c.pieces.length,food?'ac-sharing':'ac-sorting',source)+column(c.groups.length,'ac-bins',targets);
    detail=pick!=null?(food?'Now choose a person.':'Now choose a group.'):give.filter(v=>v!=null).length===c.pieces.length?'Choose a piece to move it.':food?'Choose a piece. Then choose a person.':'Choose a sentence. Then choose a group.';
    if(level===3)hint=food?`${actWhole(c,1,{small:true,one:true})}<span>${h(c.groups[0])}</span>`:`<span>${h(c.pieces[0])} • ${h(c.groups[r.indices[0]])}</span>`;
  }
  if(p==='LinePlacer'){
    const ticks=c.labels.map((v,i)=>{
      const chosen=a.value===i,edge=i===0||i===c.labels.length-1, label=c.tickLabels?.[i]||(edge?v:`${i} of ${c.labels.length-1} spaces from ${c.labels[0]}`);
      return btn('value',i,`<span class="ac-mark">${chosen?h(c.token):edge||c.showLabels?h(v):'<i></i>'}</span>`,'ac-tick',{pressed:chosen,drop:true,label,cue:cue&&(level===2?i===0:i===r.value)}).replace('class="ac-btn',`style="--pos:${i/(c.labels.length-1)*100}%" class="ac-btn`);
    }).join('');
    body=`<div class="ac-line-token">${tool(`<strong>${h(c.token)}</strong>`,c.tokenLabel||c.token)}</div><div class="ac-scale"><div class="ac-rail" style="--ac-ticks:${c.labels.length}">${ticks}</div></div>`;
    detail=a.value!=null?`You chose ${c.labels[a.value]}.`:'Choose a mark on the line.';
    if(level===3)hint=`<span class="ac-part-bar">${c.labels.slice(1).map((_,i)=>`<i class="${i<r.value?'ac-shown':''}"></i>`).join('')}</span>`;
  }
  if(p==='Highlighter'){
    const marks=a.marks||[];
    body=`${c.context?`<p class="ac-context">${h(c.context)}</p>`:''}<div class="ac-reading">${tool(actGlyph('highlight'),early?'Mark':'Highlighter')}
    <div class="ac-passage">${c.sentences.map((s,i)=>btn('mark',i,`<span class="ac-check">${marks.includes(i)?actGlyph('check'):''}</span><span>${s.split(/(\s+)/).map(str=>str.trim()?'<span class="passage-word">'+h(str)+'</span>':str).join('')}</span>`,'ac-sentence',{drop:true,pressed:marks.includes(i),cue:cue&&(level===2||i===r.indices[0])})).join('')}</div></div>`;
    detail=`${marks.length} of ${c.limit} marked. `+(marks.length?'Choose a marked sentence to clear it.':'Choose a sentence.');
    if(level===3)hint=`<span>${h(c.sentences[r.indices[0]].split(' ').slice(0,3).join(' '))} …</span>`;
  }
  if(p==='SceneChoice'){
    const hasMood=c.pics.includes('worried'),mood=hasMood&&a.value!=null?c.pics[a.value]:'worried';
    body=`<div class="ac-story">${actScene(c.art,mood)}<div>${tool(actFigure(0,mood),c.character)}<p>${h(c.story)}</p></div></div>`+
      column(c.choices.length,'ac-choices',c.choices.map((s,i)=>btn('value',i,`${actGlyph(c.pics[i])}<span>${h(s)}</span>`,'ac-choice',{pressed:a.value===i,drop:true,cue:cue&&(level===2||i===0)})).join(''));
    detail=a.value!=null?'You can keep this choice or change it.':'Choose what feels right to you.';
    if(level===3)hint=actGlyph(c.pics[0])+`<span>${h(c.choices[0])}</span>`;
  }
  if(['Builder','TeachBack','Sequencer'].includes(p)){
    const teach=p==='TeachBack',steps=p==='Sequencer',mode=a.mode||'pieces',size=c.slots||c.pieces.length;
    if(teach){
      body=`<div class="ac-friend">${actFigure(c.friend==='Kai'?1:0,'unsure')}<span>${h(c.question)}</span></div>
      ${c.context?`<p class="ac-context">${h(c.context)}</p>`:''}`+
      column(3,'ac-modes',[['pieces','Pieces'],['voice','Speak'],['text','Type']].map(([key,txt])=>btn('mode',key,actGlyph(key)+`<span>${txt}</span>`,'ac-mode',{pressed:mode===key})).join(''));
      if(mode!=='pieces'){
        body+=`<div class="ac-record">${mode==='voice'?btn('voice','voice',actGlyph('voice')+'<span>Speak now</span>','ac-speak'):''}
          <label for="ac-explanation">${mode==='voice'?'Check or change your words.':'Your words'}</label>
          <textarea id="ac-explanation" data-act="p-text" rows="3" maxlength="600" spellcheck="true">${h(a.text)}</textarea></div>`;
        detail='Your adult can read your explanation.';
      }
    }
    if(!teach||mode==='pieces'){
      const slots=a.slots||[], picked=a.pick;
      const bank=c.pieces.map((s,i)=>btn('source',i,`${c.pics?actGlyph(c.pics[i]):''}<span>${h(s)}</span>${slots.includes(i)?`<small>In ${slots.indexOf(i)+1}</small>`:''}`,'ac-piece'+(slots.includes(i)?' ac-used':''),{pressed:picked===i,drag:true,cue:cue&&picked==null&&(level===2||i===(r.indices||[0])[0])})).join('');
      const spaces=Array.from({length:size},(_,i)=>{
        const k=slots[i],label=k==null?`Space ${i+1}. ${picked==null?'Choose a piece first.':'Place here.'}`:`Space ${i+1}. ${c.pieces[k]}. ${picked==null?'Choose to remove.':'Replace here.'}`;
        return btn('target',i,`<span class="ac-number">${i+1}</span>${k!=null?`<span>${h(c.pieces[k])}</span>`:''}`,'ac-slot'+(k!=null?' ac-taken':''),{label,drop:true,cue:cue&&picked!=null&&(level===2||i===(r.indices?.indexOf(picked)??0))});
      }).join('');
      body+=column(c.pieces.length,steps?'ac-steps':'ac-bank',bank)+column(size,'ac-slots',spaces);
      detail=picked!=null?'Now choose a numbered space.':slots.filter(v=>v!=null).length===size?'Choose a filled space to remove a piece.':steps?'Choose an idea. Then choose a number.':'Choose a piece. Then choose a number.';
    }
    if(level===3)hint=`<span class="ac-number">1</span><span>${h(c.pieces[(r.indices||[0])[0]])}</span>`;
  }
  return `<section class="ac-wrap ac-${p} ac-${c.register}" aria-label="${h(c.prompt)}"><div class="ac-inner">
    <h3 class="ac-prompt">${h(c.prompt)}</h3>
    ${hint?`<div class="ac-model"><b>Example</b>${hint}</div>`:''}
    ${body}
    <div class="ac-detail">${note(detail)}${any&&p!=='TeachBack'?btn('reset','reset',actGlyph('reset')+'<span>Reset</span>','ac-reset'):''}</div>
    </div></section>`;
}
function workHTML(beat,answer={}){
  const c=beat.config, h=actEsc;
  const value=answerLabel(beat,answer);
  let art='';
  if(['Splitter','Sharer','LinePlacer'].includes(beat.primitive)||c.object==='sandwich'){
    art=actWhole(c,beat.primitive==='Splitter'?(answer.value||1):c.groups?.length||4,{small:true,focus:beat.primitive==='TeachBack'?0:-1});
  }else if(beat.primitive==='Sequencer'){
    art=(answer.slots||[]).filter(v=>v!=null).map(v=>actGlyph(c.pics[v])).join('');
  }else if(beat.primitive==='SceneChoice'){
    art=actGlyph(c.pics[answer.value]||'calm');
  }else{
    art=actSvg('<rect x="5" y="3" width="38" height="42" rx="5" fill="#fff" stroke="#518473" stroke-width="2"/><path d="M12 13H36M12 32H32" stroke="#7F9992" stroke-width="3"/><rect x="9" y="18" width="31" height="8" rx="3" fill="#A4E2BB"/><path d="M12 22H36" stroke="#256049" stroke-width="2"/>');
  }
  return `<div class="ac-work"><div class="ac-work-art">${art}</div>${value?`<span>${h(value)}</span>`:''}</div>`;
}
