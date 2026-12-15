const el=id=>document.getElementById(id),put=(id,txt)=>el(id).innerHTML=txt;
const esc=actEsc;
function table(id,headers,rows){
 put(id,'<table class="'+(headers.length===3?'ds-tri':'')+'"><thead><tr>'+headers.map(v=>'<th scope="col">'+v+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr><th scope="row">'+row[0]+'</th>'+row.slice(1).map((t,i)=>'<td data-label="'+headers[i+1]+'">'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table>')
}
const swatches=arr=>arr.map(([role,val])=>'<div class="ds-paint"><i style="--paint:#'+val+'"></i><b>'+role+'</b><code>#'+val+'</code></div>').join('');
const group=(name,names)=>names.map((n,i)=>'<button data-'+name+'="'+i+'" aria-pressed="'+(i===0)+'">'+n+'</button>').join('');
const names=['Start','Watch','Together','Your turn','Practice','Show'];
function showPath(n=2,done='Done'){
 return '<ol class="path" aria-label="Six lesson steps">'+names.map((x,i)=>'<li class="'+(i<n?'past':i===n?'current':'')+'"><span>'+(i<n?icon('check',20):i+1)+'</span><b>'+(i<n?done:x)+'</b></li>').join('')+'</ol>'
}
put('trio',Object.keys(roster).map(id=>bot(id)).join(''));
put('paints',swatches([['Ink','28233F'],['Secondary','5D5671'],['Page','F9F8FE'],['Surface','FFFFFF'],['Border','E4E0EC'],['Focus','1649AD']]));
put('tutorColors',Object.entries(roster).map(([id,t])=>'<div class="ds-colors"><b>'+bot(id)+t.name+'</b>'+[t.color,t.tint,t.ink].map((c,i)=>'<div class="ds-color" style="--paint:'+c+';--fore:'+(i===1||(!i&&id==='sage')?'#1b1133':i===0&&id==='harmony'?'#0c0217':'#fff')+'"><span>'+['Brand','Tint','Action'][i]+'</span><code>'+c.toUpperCase()+'</code></div>').join('')+'</div>').join(''));
put('calmpaints',swatches([['Page','F5F6F6'],['Tint','EEF2F4'],['Accent','3E4E65'],['Brand','4C5C77']]));
put('ruler',[4,6,8,10,12,14,16,18,20,22,24,26,32].map(v=>'<span><i style="--amt:'+v+'px"></i><code>'+v+'</code></span>').join(''));
table('metrics',['Element','Exact approved values'],[
 ['Frame','Content width min(1260px, 100% − 8cqi). The home columns use a 24 px gap. Lesson columns use 22 px.'],
 ['Spacing','Header 12 px gap. Panels 24 px vertical and 26 px horizontal padding. Footer 13 px vertical padding plus the bottom safe area, with 14 px gaps. Stage padding clamp(20px, 3cqi, 44px).'],
 ['Corners','26 px panels and hero · 24 px speech · 22 px primary and soft actions · 20 px plan rows · 18 px general buttons · 17 px activities · 16 px shelf pictures · 28 px dialog · circular sound and settings.'],
 ['Touch','Minimum 64 × 64 px. Start is at least 206 × 68 px on wide screens. On phones its height is at least 64 px and it fills the card width. Number-line targets are 64 × 70 px.'],
 ['Card','1.5 px border #E4E0EC. Shadow <code>0 3px 0 rgba(49,33,84,.035), 0 6px 16px rgba(50,33,84,.025)</code>.'],
 ['Actions','Primary <code>0 4px 0 color-mix(in srgb, var(--accent) 78%, black)</code>. Soft <code>0 2px 3px #34295306</code>. Activity <code>0 3px 0 #33224D10</code>.'],
 ['Speech and dialog','Speech <code>0 4px 10px #30204A06</code>. Dialog <code>0 24px 80px #1B113D40</code>. Backdrop #21193A66.']
]);
put('exact',exactStyles());bindExactStyles();
put('mapbot',bot('nova'));put('mapart',actSandwich(2));put('pathdemo',showPath());put('tools',icon('sound')+icon('settings')+icon('adult'));
const notes={wide:'Over 960 px, the tutor sits beside the stage. The sketch shows the approved regions at reduced scale.',tall:'Portrait tablet stacks the tutor above the activity. A landscape tablet over 960 px uses the web arrangement.',phone:'On a phone, identity and promise move below the top row. The path stays above the tutor. The three lesson actions stay together.'};
el('mapnote').textContent=notes.wide;
table('breakpoints',['Frame width','Approved behavior'],[
 ['Above 1150 px','The header is at least 88 px high. Logo 126 px. The lesson grid is at most 1170 px. Tutor and stage share 29fr and 71fr, with a 225 px minimum tutor column. Stage height is at least 430 px. The sticky footer holds break, help and the primary action.'],
 ['≤ 1150 px','The wrap becomes 94%. Home uses a 1.65fr main column and a second column at least 332 px wide. Gaps reduce to 18 px. The lesson stays side by side.'],
 ['≤ 960 px','Wrap 92%. The logo is 108 px. Adult view uses an icon. The tutor moves above the stage with a 16 px gap. Tutor art is 112 px. Speech becomes 1.12rem. The stage is at least 300 px. The plan becomes three columns. Footer gaps shrink to 9 px.'],
 ['≤ 660 px','The header is at least 78 px. The 96 px logo stays beside controls. Tutor and promise move to a separate row. The tutor shrinks to 72 px. Speech is 1.03rem. Path markers reduce from 40 to 34 px. The footer gives each action a share of the width.'],
 ['≤ 500 px','Wrap 93%. Minimum header height 76 px. Logo 106 px. The home identity text hides. The world picker gets a row. Today’s plan stacks. Future beat labels hide. Start spans the card.'],
 ['≤ 365 px','Logo 88 px. Navigation width 97%. Greeting art 56 px. Tutor art 52 px. Stage padding 15 px vertically and 9 px horizontally. Footer action icons hide except for Design review.']
]);
const button=(cmd,label,css='outline',ico='')=>'<button type="button" class="'+css+'" data-sample="'+cmd+'">'+(ico?icon(ico):'')+label+'</button>';
put('actionSample',button('start','Start','primary','play')+button('secondary','Keep going')+button('change','Change it','soft')+'<button type="button" data-sample="toggle" aria-pressed="false" class="soft">Sound off</button><button disabled class="soft">I’m stuck</button>');
table('actionRules',['State','Behavior'],[
 ['Resting and hover','One filled action. Other actions use white or a tint. Hover adds a tint and 50% accent border. Primary hover combines 89% accent with black.'],
 ['Focus and press','A blue outline and white halo mark keyboard focus. A general press removes the base shadow. Later class-specific shadow rules can still win.'],
 ['Selected and cued','A selected activity adds an inset 2 px accent stroke and tint. A visual cue adds a 3 px dashed outline with a 2 px offset. A used piece is muted. Occupied targets switch from dashed to solid.'],
 ['Unavailable','A disabled button uses 55% opacity and the default pointer. Unavailable tutors are omitted. After confirmation, the activity is inert and the primary action becomes Next or Finish.']
]);
put('dsCards',['harmony','nova','sage'].map((id,i)=>'<div>'+prop(LESSONS[id].preview.art)+'<b>'+LESSONS[id].title+'</b><span class="status">'+['Done','Now','Later'][i]+'</span></div>').join(''));
put('pathcase',showPath());put('pathchoices',group('progress',['In progress','Complete','Tried']));
put('poses',['idle','thinking','pointing','pleased','encouraging'].map(n=>'<div class="ds-pose">'+bot('nova',n)+'<span>'+n[0].toUpperCase()+n.slice(1)+'</span></div>').join(''));
put('dsReplay',icon('sound',22));put('rungs',group('hint',['Wait','Visual cue','Partial model','Full model']));
function hintSample(i){
 const text=LESSONS.nova.beats[0].hints[i];
 put('dsBot',bot('nova',i===0?'thinking':'pointing'));put('dsLine',text.split(' ').map(w=>'<span>'+esc(w)+'</span>').join(' '));
 el('rungnote').textContent=['Wait until the learner asks again.','Point out where to look.','Show part of the process.','Show the complete example. The learner can edit it.'][i]
}
hintSample(0);
put('dialogSamples',button('break','I need a break','calmbtn','pause')+button('help','I’m stuck','soft','help')+button('settings','Settings','soft','settings')+button('confirm','Confirm')+button('finish','Completion'));
table('patternlist',['Component','Approved states and rules'],[
 ['Header and controls','Home or lesson identity. Sound on or muted. Settings closed or open. Adult view is a simulated entry. The logo returns home. A promise stays with each lesson.'],
 ['Tutor panel','Idle at entry. Thinking while waiting. Pointing during a clue or model. Pleased after a saved response. Encouraging for another try. The speech bubble has captions, replay and a highlighted word when available.'],
 ['Break and help','Break preserves work with Keep going or Save and go home. I’m stuck advances one rung per request. Calm corner can reduce stimulation. Get my adult shows a local request and can read it aloud.'],
 ['Settings','The current component is a centered dialog with four response methods, sound, calm, larger text and confirmation toggles. It opens over the frame, traps focus and supports Escape. There is no side drawer in the approved build.'],
 ['Submission','Incomplete work gets a prompt. Ready work can be changed or sent. A revision gets help. Confirmed work advances. Open speech or text goes to adult review. Harmony records participation.'],
 ['Completion and shelf','A pleased tutor shows the saved work. Back to My Studio updates the plan and shelf. The final day view has no Start button. First visit omits paused work and shows an empty shelf.'],
 ['Other reusable pieces','World picker, selectable tutor, tutor introduction, caption replay, saved-work card, support prompt, numbered destination, switch pad, and a local microphone permission prompt. Voice input can be edited or replaced with pieces or typing.']
]);
table('activityList',['Activity','Learner action'],[['Splitter','Divide one whole into equal parts.'],['Sharer','Hand pieces to people.'],['LinePlacer','Place a token on a line.'],['Builder','Fit pieces into spaces.'],['Sorter','Move cards into groups.'],['Sequencer','Arrange actions in order.'],['Highlighter','Mark evidence in a passage.'],['SceneChoice','Choose an action for a character.'],['TeachBack','Explain with pieces, speech or text.']]);
put('stateSample',[['gallery','Empty · approved','Your finished work will go here.',''],['book','Loading · proposed','I’m getting your work.',''],['help','Error · proposed','I could not open your work.','Try again'],['mute','Offline · proposed','You are offline. Open work saved on this device.','View saved work']].map(([i,n,t,b])=>'<div>'+icon(i,30)+'<strong>'+n+'</strong><p>'+t+'</p>'+(b?button('sampleState',b):'')+'<small>Calm and Get my adult stay available.</small></div>').join(''));
table('voiceAge',['Register','Words and speech','Visual differences'],[
 ['Early · 5–7','Tutor lines 3–12 words, up to 8 per sentence. Prompts 3–6 words. Voice 0.82×.','Larger plan pictures. Less subject metadata and saved-work text. Shorter titles. Prompts rely on the picture and voice.'],
 ['Middle · 8–11','Tutor lines 8–13 words, up to 9 per sentence. Prompts 4–8 words. Voice 0.93×.','Default Fredoka headings, Nunito body, labeled paths, subject names and saved-work excerpts.'],
 ['Teen · 12+','Same measured ranges and rate as middle. 68 of 72 lines match. All prompts and hints match.','Nunito headings at 850. Panel radius 15 px. General buttons use 14 px corners. Activity buttons use 11 px. Tutor max 120 px. Art at 68% saturation. Fewer scene faces. The cutting board loses its pattern.']
]);
put('ageExample',['early','middle','teen'].map((a,i)=>{const l=lessonFor('nova','Trains',a);return '<div data-age="'+a+'"><span class="ds-state">'+['Early','Middle','Teen'][i]+'</span><h3>'+l.title+'</h3><p>'+l.beats[0].line+'</p></div>'}).join(''));
table('methods',['Method','How it works'],[
 ['Drag','Move a tool or piece onto a target. Releasing away from a target leaves the response unchanged.'],
 ['Tap, then tap','Choose the object and then its destination. A direct mark or choice can take one tap.'],
 ['Keyboard','Tab or Shift + Tab moves focus. Enter or Space activates a control. Escape closes dialogs.'],
 ['One switch','A short Space or F8 press advances focus. Holding for at least 600 ms and releasing activates it. The on-screen pad mirrors this. There is no automatic advance or response deadline.'],
 ['Confirm and edit','Confirmation is on by default. Change it returns to the selection. Send records the response. Save is used for the feelings lesson.'],
 ['Text size','Larger text sets the root to 116% and the body to 1.2rem. Speech uses en-US. The approved version has no separate speed or font picker.']
]);
put('dsNavSample',[['home','Home'],['path','Plan'],['people','Tutors'],['gallery','My work']].map(([i,t])=>'<span class="ds-fake">'+icon(i)+t+'</span>').join(''));
Object.assign(icons,{yes:'<path d="M4 12 9.5 18 21 5" stroke-width="3"/>',no:'<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>',more:'<path d="M4 12h16M12 4v16"/>'});
put('aacSample',button('yes','Yes','soft','yes')+button('no','No','soft','no')+button('more','More','soft','more')+button('stop','Stop','soft','hand')+'<p class="ds-note" id="aacMsg" role="status">Choose a symbol to display its phrase.</p>');
table('decisions',['Area','Approved behavior or gap','Approved direction'],[
 ['Help access','Home has two direct tools. Lessons put them behind Break. Completion drops the footer. Most dialogs omit them.','Keep Calm and Get my adult one action away in the shell, completion and learner dialogs. Leave all three lesson actions in place.'],
 ['Private information','Adult view and Design review can expose evidence and success rules from the demo.','Separate the reviewer controls from the learner frame. Require verified adult access to evidence in a real app.'],
 ['Settings','The approved “drawer” is a centered dialog. There is no separate speed, font or live preview.','Keep the dialog. Add readable-font, speed and preview controls when the settings surface is approved.'],
 ['Teen voice and art','Most teen lines repeat the middle version. Robots and illustrated scenes are still shared.','Retain the approved geometry. Use direct subject language and optional, task-focused imagery for teens. Test with teens first.'],
 ['Small screens','Header logo widths step from 96 to 106 to 88 px. Some labels and footer symbols disappear at narrow widths.','Keep the existing logo steps. Preserve picture-plus-word support controls in the new shell and allow wrapping.'],
 ['Teen controls','General buttons have 14 px corners. Activity buttons have 11 px corners.','Retain both approved sizes. Apply 11 px to activities and 14 px to general controls. Keep round controls circular.'],
 ['Focus and selection','The activity sheet declares #1545A0 with a 4 px offset. The shared important rule wins. Some choices rely on fill and border.','Keep the effective 4 px #1649AD ring and 3 px offset. Add an explicit check, word or shape for selected responses.'],
 ['Speech','Salutation and prompts are spoken but not highlighted. An incomplete response may repeat the prompt. Two highlight colors are used. Calm initially mutes.','Match each spoken word to its visible text. Avoid duplicate prompts. Keep replay available and let a learner explicitly retain speech in calm mode.'],
 ['Switch use','Selection uses a fixed hold. A switch mapped to Space can conflict with typing.','Keep learner-paced scanning. Permit remapping, a configurable hold and an alternative to holding. Support dictation-free responses.'],
 ['Hints','Full models fill answers. This could disclose a homework solution.','Make hint permissions part of the task data. Use a different worked example for homework. Keep the learner’s attempt.'],
 ['Saving','A new artifact replaces an earlier one by the same tutor. Session storage ends with the tab.','Give every work item its own ID. Keep revisions and distinguish saved, pending and failed writes.'],
 ['Service states','There are no generic loading, error or offline cards. Get my adult only displays a local message.','Reuse the status card. Show a sent state only after an acknowledgment. Label every simulation.'],
 ['Assessment and communication','The original path is fixed at six. Some social choices are mostly text. There is no AAC board.','Use a counter-free scene for checks. Act with the character or a symbol. Keep communication separate from assessment and preserve all alternatives.']
]);
table('coverageTable',['Surface','Reused foundation','Proposed addition'],[
 ['Studio home','App shell · approved greeting, Next up, plan, tutor row and shelf','Four picture-and-word destinations. Each destination shows an existing home section.'],
 ['Nova, Sage and Harmony','Studio shell · same six beats, nine activities, hints, confirmation and results','Show two options per set. Keep every option reachable. Add symbols and a direct help strip.'],
 ['Completion','Studio shell · saved artifact, tutor and return action','Keep access to Calm, adult help and communication.'],
 ['Dialogs and safety','Both shells · centered dialogs, captions, voice and focus return','Shared access to help during a dialog. Local AAC demonstration.'],
 ['Empty and service states','Both shells · panel, heading and actions','Empty shelf retained. Loading, error and offline examples are component studies only.'],
 ['Remaining screens','Awaiting approval of the two shells','Arrival, new learning surfaces, portfolio, wellbeing and exit will be mapped individually after this review.']
]);
function sample(kind){
 const dialog=el('example'),b=LESSONS.nova.beats[0];
 const examples={
 break:['Take a break','Your work is saved. Rest here as long as you like.','Keep going',icon('calm',56)],
 help:['I’m stuck',b.hints[0],'Show a clue',bot('nova','thinking')],
 settings:['Settings','Tap, then tap · Sound on · Calm mode off · Larger text off · Ask before I send on','Done',icon('settings',40)],
 confirm:['Ready to share?','2 equal parts','Send',actSandwich(2)],
 finish:['You finished, Alex!','I saved your work in Things I made.','Back to My Studio',bot('nova','pleased')],
 sampleState:['Example state','This is a component sample. No work was sent or changed.','Close',icon('gallery',42)]
 };
 const [title,copy,label,art]=examples[kind];
 dialog.innerHTML='<div class="pophead"><h2 id="dsDialogTitle">'+title+'</h2><button class="round" aria-label="Close" data-close>'+icon('close')+'</button></div><div class="popbody"><small>Component example</small>'+art+'<p>'+copy+'</p></div><div class="actions"><button class="outline" data-close>'+(kind==='confirm'?'Change it':'Return')+'</button><button class="primary" data-close>'+label+'</button></div>';
 dialog.showModal();
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('button');if(!btn)return;
 const d=btn.dataset;
 if(d.layout||d.progress!=null||d.hint!=null){
  btn.parentElement.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
  if(d.layout){el('regionMap').dataset.layout=d.layout;el('mapnote').textContent=notes[d.layout]}
  if(d.progress!=null)put('pathcase',showPath(+d.progress?6:2,+d.progress===2?'Tried':'Done'));
  if(d.hint!=null){window.speechSynthesis?.cancel();hintSample(+d.hint)}
 }
 if('close' in d){el('example').close();return}
 if(btn.id==='dsReplay'){
  if(!('speechSynthesis' in window)){el('rungnote').textContent='Audio is unavailable in this browser. The caption is shown above.';return}
  speechSynthesis.cancel();const line=el('dsLine'),u=new SpeechSynthesisUtterance(line.textContent);u.rate=.93;u.lang='en-US';
  u.onboundary=ev=>{let i=0;for(const w of line.children){const j=i+w.textContent.length;w.classList.toggle('speaking',ev.charIndex>=i&&ev.charIndex<j);i=j+1}};
  u.onend=u.onerror=()=>line.querySelectorAll('span').forEach(w=>w.classList.remove('speaking'));speechSynthesis.speak(u)
 }
 if(d.sample){
  const k=d.sample;
  if(['start','secondary','change','toggle'].includes(k)){
   if(k==='toggle'){let on=btn.getAttribute('aria-pressed')!=='true';btn.setAttribute('aria-pressed',String(on));btn.textContent=on?'Sound on':'Sound off'}
   el('actionMsg').textContent='Sample selected · '+btn.textContent;return
  }
  if(['yes','no','more','stop'].includes(k)){el('aacMsg').textContent={yes:'Yes.',no:'No.',more:'I want more.',stop:'Please stop.'}[k];return}
  sample(k)
 }
});
const sections=[...document.querySelectorAll('main>section')];
function updateNav(){
 const active=sections.filter(e=>e.getBoundingClientRect().top<160).at(-1)||sections[0];
 document.querySelectorAll('.ds-menu a').forEach(a=>{if(a.hash==='#'+active.id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})
}
addEventListener('scroll',updateNav,{passive:true});updateNav()
