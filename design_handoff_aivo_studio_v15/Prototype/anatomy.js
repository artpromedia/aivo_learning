/* Reviewer-only design notes. Diagrams are static illustrations, never controls. */
function anatomyHTML() {
  const art = (bg, body, label) => `<svg class="an-vignette" viewBox="0 0 248 112" role="img" aria-label="${label}" xmlns="http://www.w3.org/2000/svg" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect width="248" height="112" rx="17" fill="${bg}"/>${body}</svg>`;
  const label = (x, y, str, size=15, color='#35294e', weight=700) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="inherit" font-weight="${weight}" font-size="${size}" fill="${color}">${str}</text>`;
  const bread = (x, y, z, flip) => `<g transform="translate(${x},${y}) scale(${flip ? -z:z} ${z})" stroke="#925329" stroke-width="2.2">
    <path d="M0 14H76V34H16Q0 34 0 19Z" fill="#f4a853"/>
    <path d="M3 18H76V26H10Q3 26 3 18Z" fill="#ef7b51"/>
    <path d="M1 12H76V20Q70 25 64 21T51 21T38 21T25 21T12 21Q-3 25 1 12Z" fill="#92ca68" stroke="#46753e"/>
    <path d="M0 13Q2-5 25-5H76V15H4Q0 15 0 13Z" fill="#ffcf73"/>
    <path d="m18 4 4 3M33 2l4 3m13-2 4 3m11-3 3 2" stroke="#fff3c3" stroke-width="3.5"/>
    </g>`;
  const face = (x,y,skin,hair,style) => `<g transform="translate(${x},${y})">
    <circle r="18" fill="${skin}" stroke="${hair}" stroke-width="2"/>
    <path fill="${hair}" d="${style ? 'M-18 0C-27-23 0-26 7-19C23-21 23-4 18 2L13-7L7-5L3-9L-2-5L-10-8Z' : 'M-18 0C-23-24 17-28 19-4L18 1L11-7L2-8L-2-12Q-5-5-14-5L-17 0Z'}"/>
    <path stroke="#3e2740" stroke-width="3" d="M-6-1V1M6-1V1"/>
    <path stroke="#3e2740" stroke-width="2" d="M-4 6Q0 10 4 6"/>
    </g>`;
  const activities = [
    ['Splitter','Cut a whole into equal parts.',
      art('#fff2d9',`${bread(42,45,1,false)}${bread(206,45,1,true)}
      <path d="M124 22V93" stroke="#6d4c8b" stroke-width="3" stroke-dasharray="4 6"/><path d="m118 18 6 6 6-6" stroke="#6d4c8b" stroke-width="3"/>`,'A sandwich split into two equal halves.')],
    ['Sharer','Give each person a share.',
      art('#f1ebff',`${face(75,36,'#b76f48','#422942',true)}${face(173,36,'#f7c99b','#734036',false)}
      <ellipse cx="75" cy="85" rx="40" ry="8" fill="#cfc1ef"/><ellipse cx="173" cy="85" rx="40" ry="8" fill="#cfc1ef"/>
      ${bread(47,62,.73,false)}${bread(201,62,.73,true)}`,'Two people each have half a sandwich.')],
    ['LinePlacer','Place a value or an event on a line.',
      art('#e8f4ff',`<path stroke="#32466d" stroke-width="3" d="M34 63H214M34 55V71M79 58V68M124 55V71M169 58V68M214 55V71"/>
      <circle cx="124" cy="63" r="8.5" fill="#6042b5" stroke="white" stroke-width="3"/>
      <path d="M106 12H142Q150 12 150 20V34Q150 42 142 42H130L124 49L118 42H106Q98 42 98 34V20Q98 12 106 12Z" fill="#6240b2"/>
      ${label(124,34,'½',21,'white')}${label(34,92,'0')}${label(214,92,'1')}`,'One half is marked midway between zero and one.')],
    ['Builder','Combine pieces to make a word, sentence or structure.',
      art('#fff3d9',`<g stroke="#c9801d" stroke-width="2.7"><circle cx="124" cy="27" r="11" fill="#ffce59"/><path d="M124 7v4m0 32v4m-20-20h4m32 0h4m-34-14 3 3m22 22 3 3m-28 0 3-3m22-22 3-3"/></g>
      ${['s','u','n'].map((v,i)=>`<rect x="${57+i*46}" y="57" width="42" height="39" rx="8" fill="#e4c084"/><rect x="${57+i*46}" y="53" width="42" height="39" rx="8" fill="white" stroke="#a16d2e" stroke-width="2"/>${label(78+i*46,80,v,25)}`).join('')}`,'Three letter tiles form the word sun.')],
    ['Sorter','Move items into groups that fit.',
      art('#e7f7ef',`<g stroke-width="2"><rect x="28" y="22" width="90" height="68" rx="13" stroke="#428671" fill="#fff"/><rect x="130" y="22" width="90" height="68" rx="13" stroke="#7952b9" fill="#fff"/>
      <circle cx="56" cy="56" r="13" fill="#81d2b5" stroke="#216952"/><circle cx="90" cy="56" r="13" fill="#81d2b5" stroke="#216952"/>
      <path d="M157 42 171 68H143ZM193 42 207 68H179Z" fill="#c6a6ff" stroke="#6245a0"/></g>`,'Circles are grouped together, separate from triangles.')],
    ['Sequencer','Put steps or events in order.',
      art('#f2eefe',`${[0,1,2].map((n)=>`<g transform="translate(${26+68*n} 16)"><rect width="60" height="81" rx="11" fill="white" stroke="#baabdf" stroke-width="1.7"/>
      <path d="M10 51H50" stroke="#896345" stroke-width="4"/><ellipse cx="30" cy="46" rx="7" ry="4.5" transform="rotate(-25 30 46)" fill="#b47945"/>
      ${n? `<path d="M30 45V${n===1?34:17}" stroke="#32715c" stroke-width="2.8"/><path d="M30 40Q13 40 14 26Q30 26 30 40Z" fill="#58b48a"/><path d="M30 34Q30 20 46 21Q46 33 30 34Z" fill="#328763"/>`:''}
      ${n===2?'<path d="M30 24Q17 24 18 13Q30 13 30 24Z" fill="#328763"/><path d="M30 18Q30 7 42 8Q42 18 30 18Z" fill="#64b582"/>':''}
      ${label(30,72,n+1,15,'#614497')}</g>`).join('')}`,'Three steps show a seed growing into a plant.')],
    ['Highlighter','Mark words, sentences or parts of a picture.',
      art('#e7f7ef',`<rect x="39" y="15" width="170" height="82" rx="9" fill="#fff" stroke="#6c9d8f" stroke-width="1.8"/>
      <path d="M56 33H184M56 80H143" stroke="#adc1be" stroke-width="5"/><rect x="50" y="44" width="148" height="24" rx="4" fill="#ffe496"/>
      ${label(124,61,'Trains carry goods.',14,'#2d4542')}`,'One sentence is highlighted in a passage.')],
    ['SceneChoice','Choose what to do in a situation.',
      art('#f2eefe',`<path d="M32 88Q33 67 61 67T90 88Z" fill="#a58bd9"/>${face(61,46,'#bd805a','#392c44',false)}
      <path d="M96 56H112Q119 56 119 49V36Q119 29 128 29H141M112 56Q119 56 119 63V76Q119 83 128 83H141" stroke="#8d75ba" stroke-width="2.6"/>
      <g fill="#fff" stroke="#7959b6" stroke-width="2"><rect x="144" y="9" width="65" height="41" rx="10"/><rect x="144" y="62" width="65" height="41" rx="10"/></g>
      <path d="M161 33V29A15 15 0 0 1 191 29V33M161 30V37H166V30ZM191 30V37H186V30Z" stroke="#6544a2" stroke-width="3"/>
      <path d="M164 71H188Q193 71 193 76V85Q193 90 188 90H176L170 95V90H164Q159 90 159 85V76Q159 71 164 71Z" stroke="#6544a2" stroke-width="2.2" fill="#e2d4ff"/>
      <path d="M169 81h.1m6.9 0h.1m6.9 0h.1" stroke="#6544a2" stroke-width="3.4"/>`,'A child can put on headphones or talk to someone.')],
    ['TeachBack','Explain by arranging pieces, speaking or typing.',
      art('#e8f4ff',`${face(50,69,'#f2b68c','#624233',true)}
      <path d="M96 15H209Q220 15 220 26V72Q220 83 209 83H99L78 92L85 76V26Q85 15 96 15Z" fill="#fff" stroke="#6687ad" stroke-width="2"/>
      <path d="M150 29A15 15 0 0 0 150 59Z" stroke="#5641a4" stroke-width="1.6" fill="#b89bee"/><path d="M155 29A15 15 0 0 1 155 59Z" stroke="#5641a4" stroke-width="1.6" fill="#efe8ff"/>${label(153,74,'Two equal parts',13)}`,'A child explains a picture divided into two equal parts.')]
  ];
  const demos = [
    ['Nova','Math','Share a sandwich equally.','nova'],
    ['Sage','Reading and writing','Find the main idea in a passage.','sage'],
    ['Harmony','Feelings and SEL','Choose a calming strategy.','harmony']
  ].map(([name,subject,example,id])=>[name,subject,example,[...new Set(LESSONS[id].beats.map(b=>b.primitive))]]);
  const proposed = [
    ['Spark','Science','Predict what a seed needs to grow.',['SceneChoice','Sorter','Sequencer']],
    ['Chrono','Social studies','Place events on a timeline.',['LinePlacer','Sequencer','Highlighter']],
    ['Pixel','Coding','Arrange commands to reach a goal.',['Builder','Sequencer','TeachBack']],
    ['Echo','Speech','Combine sounds to form a word.',['Builder','Sorter','TeachBack']],
    ['Atlas','Geography','Find landforms on a map.',['Highlighter','Sorter','TeachBack']],
    ['Cadence','Music','Build a pattern of beats and rests.',['Builder','Sequencer','Splitter']],
    ['Vigor','PE','Put a warm-up routine in order.',['Sequencer','SceneChoice','TeachBack']],
    ['Lingua','World languages','Choose a greeting and build a reply.',['SceneChoice','Builder','TeachBack']],
    ['Forge','Engineering','Assemble a circuit and explain it.',['Builder','Sequencer','TeachBack']],
    ['Compass','Executive function and life skills','Plan what to pack for school.',['Sorter','Sequencer','SceneChoice']],
    ['Muse','Art','Find shapes and make a collage.',['Highlighter','Sorter','Builder']]
  ];
  const rows = list=>list.map(([name,subject,example,primitives])=>`<tr><th scope="row"><strong>${name}</strong><span>${subject}</span></th><td>${example}</td><td><span class="an-mobilelabel">Activities</span>${primitives.join(', ')}</td></tr>`).join('');
  const fields = [
    ['tutor','The tutor ID selects a name, subject, colors, promise and character art.'],
    ['skill','A skill code and a goal in the learner’s words.'],
    ['title · minutes','The lesson name and a time estimate for planning.'],
    ['ageRegister','Early, middle or teen controls the amount and style of text.'],
    ['preview','The world illustration, greeting, activity picture and shelf label for this lesson.'],
    ['world','The learner’s theme supplies the setting, objects and vocabulary.'],
    ['scoring','Standard checks a rule. Gentle records a try and accepts every feeling.'],
    ['beats[]','Each step sets a phase, activity, configuration, tutor line, success rule and four hints.']
  ];
  return `<section class="anatomy" aria-labelledby="an-title">
    <h1 id="an-title" tabindex="-1">Shell anatomy</h1>
    <p class="an-intro">Learners can change subjects and still find help, hear directions and answer in the same places.</p>
    <div class="an-top">
      <div class="an-frameblock">
        <h2>What stays in place</h2>
        <figure class="an-diagram">
          <div class="an-head"><strong>Header</strong><span>Logo, tutor, subject, promise, sound, settings and adult view</span>
          <div class="an-path" aria-hidden="true">${[1,2,3,4,5,6].map(n=>`<i>${n}</i>`).join('')}</div></div>
          <div class="an-middle"><div class="an-guide"><strong>Tutor panel</strong><div class="an-robot" aria-hidden="true">${bot('nova','idle')}</div><span>Speech and highlighted captions</span></div>
          <div class="an-stage"><strong>Stage</strong>${activities[0][2]}<span>One activity at a time</span></div></div>
          <div class="an-foot"><strong>Footer</strong><span>Break, help and one primary action</span></div>
        </figure>
        <p class="an-note"><strong>Six steps.</strong> Hook, model, guided practice, independent practice, stretch or support, then show what you learned.</p>
      </div>
      <div><h2>LessonSpec fields</h2>
        <dl class="an-fields">${fields.map(([field,desc])=>`<div><dt><code>${field}</code></dt><dd>${desc}</dd></div>`).join('')}</dl>
      </div>
    </div>
    <section class="an-shared"><h2>How the shell supports a response</h2>
      <div class="an-three">
        <div><h3>Choose a method</h3><p>Drag an item or tap it and then its destination. You can also use a keyboard or scan with one switch. Confirm before submitting. Calm mode reduces distractions.</p></div>
        <div><h3>Ask for support</h3><p>Wait as long as you need. Ask for a visual cue, a partial model or a full example. No clock advances the lesson.</p></div>
        <div><h3>Keep the work</h3><p>The adult view distinguishes independent, prompted and modelled work. The completion scene returns the finished work to the shelf.</p></div>
      </div>
    </section>
    <section class="an-part"><h2>Interaction library</h2><p>Each primitive mounts in the stage and takes its content from the current step.</p>
      <div class="an-grid">${activities.map(([title,desc,pic])=>`<figure>${pic}<figcaption><h3>${title}</h3><p>${desc}</p></figcaption></figure>`).join('')}</div>
      <div class="an-result"><h3>One result format</h3><p><code>ready</code> tells the shell when it can ask for confirmation. <code>what</code> describes the response. <code>met</code> records whether it meets the step’s rule. <code>support</code> records the assistance used. A typed or spoken explanation adds <code>review</code> so an adult can assess its meaning.</p></div>
    </section>
    <section class="an-part"><h2>What changed across lessons</h2>
      <div class="an-lessons">
        <div><h3>Nova</h3><p>The sandwich, number of shares, recipients, target fractions and hints moved into step data. The shell handles progress and completion for every subject.</p></div>
        <div><h3>Sage</h3><p>Reading needs selectable sentences and a way to distinguish the main point from a detail. Add <code>passage.segments</code> with stable IDs and read-aloud boundaries so a selection survives a change in text size or voice.</p></div>
        <div><h3>Harmony</h3><p>The gentle rule checks participation and marks each step as tried. Add an <code>evidencePolicy</code> to let a learner keep a feeling private while still saving a strategy. Offer an explicit choice to skip disclosure.</p></div>
      </div>
    </section>
    <section class="an-part"><h2>Activities by tutor</h2>
      <p>The first three rows reflect the lessons in this prototype. The other eleven are proposed uses of the same library.</p>
      <table class="an-map" aria-label="Suitable interaction primitives for each of the 14 tutors">
       <thead><tr><th scope="col">Tutor and subject</th><th scope="col">Example task</th><th scope="col">Primitives</th></tr></thead>
       <tbody><tr class="an-group"><th scope="rowgroup" colspan="3">In this prototype</th></tr>${rows(demos)}</tbody>
       <tbody><tr class="an-group"><th scope="rowgroup" colspan="3">Suggested lessons</th></tr>${rows(proposed)}</tbody>
      </table>
    </section>
  </section>`;
}
