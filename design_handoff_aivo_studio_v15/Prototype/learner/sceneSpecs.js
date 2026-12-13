/* Short Studio experiences. These objects contain only lesson content and policy.
   The shared shell owns rendering, response input, confirmation and navigation. */
function journeySpec(key, age='middle', world='Trains', ctx={}) {
  const choose = (early,middle,teen) => age==='early' ? early : age==='teen' ? teen : middle;
  const w=STUDIO_WORLDS[world] || STUDIO_WORLDS.Trains;
  const nova=lessonFor('nova',world,age), sage=lessonFor('sage',world,age), harmony=lessonFor('harmony',world,age);
  const wait=choose('I can wait.','Take your time. I can wait.','Take as much time as you need.');
  const step=(phase,primitive,line,prompt,config,successRule,hints) => ({
    phase,primitive,line,config:{...config,prompt,register:age,art:w.pictured},successRule,hints:[wait,...hints]
  });
  const reuse=(beat,phase,line,prompt,patch={},support) => step(phase,beat.primitive,line,prompt,
    {...beat.config,...patch},beat.successRule,support||beat.hints.slice(1));
  const make=(tutor,title,goal,product,minutes,beats,opts={})=>{
    const teacher=key==='classwork'||key==='quiz';
    const assessment=['discovery','entry','quiz'].includes(key);
    const acceptAttempt=assessment||!!opts.open;
    const art={nova:3,sage:1,harmony:2,echo:0}[tutor];
    const model=key==='homework'?'process':assessment?'sample':'full';
    return {
      key,tutor,title,skill:{code:'studio.'+key+'.'+tutor,goal},ageRegister:age,world,minutes,
      preview:{earlyTitle:title,teenTitle:title,art,product,greeting:beats[0].line,alt:opts.alt||goal},
      scoring:acceptAttempt?'gentle':'standard',assessment,origin:teacher?'teacher':'studio',
      policy:{counter:false,acceptAttempt,model,maxHint:assessment?2:4,keepAttempt:assessment||key==='homework'},
      beats
    };
  };
  const one=()=>({kind:'participation',count:1});
  const detail={
    Trains:['The sign points to the train.','The bench is by the door.','sign','the train'],
    Ocean:['A crab hides under a rock.','A boat passes the beach.','crab','the crab'],
    Space:['A rocket lifts off.','The crew watches from a room.','rocket','the rocket'],
    Dinosaurs:['A footprint shows three toes.','A museum guide holds a map.','footprint','the footprint']
  }[world]||['The sign points to the train.','The bench is by the door.','sign','the train'];
  const mark=(phase,line,prompt,first=true)=>step(phase,'Highlighter',line,prompt,
    {sentences:first?detail.slice(0,2):[detail[1],detail[0]],limit:1},
    {kind:'highlight',indices:[first?0:1]},
    ['Look at both lines.','Find the word “'+detail[2]+'”.','Here is one sentence about '+detail[3]+'.']);
  const act=(line,prompt)=>step('hook','SceneChoice',line,prompt,
    {character:'Ari',story:w.short,choices:['Ask for help','Find a quiet place','Cover my ears'],pics:['hand','quiet','ears']},
    one(),['Look at the pictures.','The hand means asking for help.','Ari could ask for help. You can choose another action.']);

  if(key==='discovery'){
    return make('nova',choose('Discovery Adventure','Discovery Adventure','Discovery'),
      'Try sharing, reading and communicating.','My discovery choices',4,[
        reuse(nova.beats[0],'hook',
          choose('Two people share lunch.','Two friends packed lunch for a '+w.trip+'.','Two people are sharing lunch on a '+w.trip+'.'),
          choose('Make two equal pieces.','Split lunch into two equal pieces.','Divide the sandwich into two equal portions.'),
          {choices:[2,3]},['Look at the pieces in each picture.','Each person needs a piece the same size.','Try a cut. You can change it.']),
        mark('guided',choose('Look for “'+detail[2]+'”.','We can write about our '+w.trip+'.','You are making notes about a '+w.trip+'.'),
          choose('Mark the line.','Mark the line about '+detail[3]+'.','Highlight the sentence about '+detail[3]+'.')),
        act(choose(w.noise,'Ari is at the '+w.place+'. '+w.noise,'Ari hears a loud sound at the '+w.place+'.'),
          choose('Help Ari.','Show what Ari could do.','Choose an action that could help Ari.'))
      ]);
  }
  if(key==='entry'){
    const id=['nova','sage','harmony'].includes(ctx.id)?ctx.id:'nova';
    const start=choose('Start here','Before we start','Warm-up');
    const content={
      nova:reuse(nova.beats[1],'hook',
        choose('Ari and Kai need lunch.','Ari and Kai have two sandwich pieces.','Ari and Kai are sharing lunch.'),
        choose('Give each person a piece.','Give each person one piece.','Divide the pieces equally.')),
      sage:mark('hook',choose('Find “'+detail[2]+'”.','Here are two notes from our '+w.trip+'.','Scan the notes about the '+w.trip+'.'),
        choose('Mark the line.','Mark the sentence about '+detail[3]+'.','Highlight the line that mentions '+detail[3]+'.'),false),
      harmony:act(choose('It is loud here.','Ari says the sound is too loud.','Ari wants less noise at the '+w.place+'.'),
        choose('Choose some help.','Choose something Ari could try.','Choose a response for Ari.'))
    }[id];
    return make(id,start,content.config.prompt,choose('My start','My first step','Warm-up'),1,[content]);
  }
  if(key==='recall'){
    return make('nova',choose('Four parts','Remember fourths','Review unit fractions'),
      'Show one fourth in two ways.','My fraction line',2,[
        reuse(nova.beats[2],'hook',
          choose('Remember four equal parts?','Do you still remember how to make fourths?','Do you still remember how to divide a whole into fourths?'),
          choose('Make four equal pieces.','Make four equal pieces for lunch.','Cut the sandwich into fourths.')),
        reuse(nova.beats[4],'show',
          choose('Show one piece.','One of those four pieces is one fourth.','Represent one of those portions on the number line.'),
          choose('Put ¼ on the line.','Move ¼ to its mark.','Place ¼ between 0 and 1.'))
      ]);
  }
  if(key==='homework'){
    const problem=typeof ctx.problem==='string'?ctx.problem.trim():'';
    const goal=choose('Plan your work.','Make a plan for this problem.','Plan an approach to your assignment.');
    const bits=choose(['a clue.','I will mark'],['what I know.','I will mark'],['the information I have.','I will identify']);
    return make('sage',choose('My homework','Homework help','Homework support'),goal,'My homework plan',4,[
      step('guided','Sequencer',
        choose('You choose what comes first.','Look at your work. Choose two things to try.','Use your assignment to decide where to begin.'),
        choose('Make a plan.','Put two steps in order.','Arrange two steps for your plan.'),
        {pieces:choose(['Read','Mark a clue','Draw','Ask'],['Read the task','Mark a clue','Draw a picture','Ask for help'],['Read the instructions','Mark key details','Sketch a model','Ask for clarification']),
          pics:['text','highlight','pieces','hand'],slots:2},
        {kind:'participation',count:2},
        ['Look at the action pictures.','You could start by reading the task.','One plan is to read the task and mark a detail.']),
      step('show','TeachBack',
        choose('Show Kai your first step.','Tell Kai how you will start. You can use pieces.','Describe your first step in your own words or use the pieces.'),
        choose('Show your plan.','Show how you could start.','Explain how you will begin.'),
        {friend:'Kai',question:choose('What comes first?','How will you start?','What is your first step?'),context:problem,
          pieces:bits,pics:['highlight','hand']},
        {kind:'explain',indices:[1,0],openResponse:'adult_review'},
        ['Think about what you know already.','You can name a detail you noticed.',bits[1]+' '+bits[0]])
    ],{open:true});
  }
  if(key==='classwork'){
    return make('sage',choose('Find the idea','Main idea and details','Reading for evidence'),
      'Connect a main idea to supporting details.','My reading notes',4,[
        reuse(sage.beats[0],'hook',
          choose('Your teacher sent this.','Your teacher shared a passage about the '+w.subject+'.','Your teacher assigned this passage about the '+w.subject+'.'),
          choose('Mark the big idea.','Highlight the main idea.','Mark the central claim.')),
        reuse(sage.beats[3],'show',
          choose('Put each line where it fits.','One sentence tells the main idea. The others give details.','Separate the central claim from its supporting details.'),
          choose('Sort the lines.','Sort the sentences into groups.','Group each sentence by its role.'))
      ]);
  }
  if(key==='quiz'){
    return make('nova',choose('Sharing equally','Equal parts','Fractions on a number line'),
      'Show how a half looks in two forms.','My halves',2,[
        reuse(nova.beats[0],'independent',
          choose('Your teacher sent this.','Your teacher asks you to share lunch equally.','Your teacher asked you to represent halves.'),
          choose('Make two equal pieces.','Cut the sandwich in half.','Divide the sandwich into halves.'),
          {},['Look at how each cut changes the sandwich.','You can change your cut.','Choose one picture to show your work.']),
        step('show','LinePlacer',
          choose('Show half.','The line shows one whole sandwich.','Represent one half on a line from zero to one.'),
          choose('Move ½ to the line.','Place ½ on the number line.','Place ½ at its value.'),
          {labels:['0','¼','½','¾','1'],token:'½',tokenLabel:'One half',unit:'fourths'},
          {kind:'value',value:2},['Look at the spaces on the line.','The line goes from zero to one.','Choose a mark to place the fraction.'])
      ]);
  }
  if(key==='echo'){
    const sentence=(phase,line,prompt,question,begin,end,images)=>step(phase,'TeachBack',line,prompt,
      {friend:'Kai',question,pieces:[end,begin],pics:[images[1],images[0]]},
      {kind:'explain',indices:[1,0],openResponse:'adult_review'},
      ['Use the pictures, type or speak.','Start with “'+begin+'”.',begin+' '+end]);
    return make('echo',choose('My words','Ask for help','Communication practice'),
      'Practice asking for support in your own way.','My messages',3,[
        sentence('hook',choose('Pictures work too.','Use pictures, speech or text. You can change your message.','Use symbols, text or speech to make a request.'),
          choose('Ask for help.','Make a message asking for help.','Request help with a task.'),
          choose('Need help?','How can I help?','What support would you like?'),
          choose('Help','I need','I need'),choose('please.','help.','some assistance.'),['hand','calm']),
        sentence('show',choose('Kai spoke fast.','Kai spoke quickly. Ask Kai to say it again.','You missed a direction. Ask Kai to repeat it.'),
          choose('Ask Kai to repeat.','Ask to hear it again.','Request a repeat.'),
          choose('Again?','What do you need me to do?','What would you like me to repeat?'),
          choose('Again,','Please','Please'),choose('please.','say it again.','repeat the last direction.'),['hand','reset'])
      ],{open:true});
  }
  throw new Error('Unknown Studio experience');
}
