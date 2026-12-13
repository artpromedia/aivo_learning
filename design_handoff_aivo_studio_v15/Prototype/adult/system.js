(() => {
  'use strict';
  const icon = (name, size = 20) => window.ico(name, size);
  const sample = {
    en: {
      sides: ['Learner', 'Adult'], tabs: ['Did it alone', 'With a prompt', 'Shown how'],
      age: 'Alex · Age 10 · Middle', evidence: 'Recorded in Studio', speaker: 'Sage', topic: 'Our robot at the school fair',
      subject: 'Sage · Reading and Writing', response: 'Alex’s work', help: 'Support used', group: 'Compare recorded steps',
      samples: [
        ['What did the team build?', 'Mark both parts of the sentence that names the project.', 'We built a robot for the school fair.', 'Jo put on the wheels. I added a small speaker.', 'Alex identified the team’s project.', 'Alex marked both parts of the sentence without a prompt.'],
        ['Test the robot.', 'Mark the whole sentence that shows how the robot moved after the repair.', 'The robot drove in a straight line.', 'Our robot kept turning left. Jo found a loose wheel. She fixed the wheel.', 'Alex found the detail that showed the repair worked.', 'Sage gave a cue. “Look for the path the robot took after Jo fixed the wheel.”'],
        ['Build the next paragraph.', 'Start with the main idea. Then place the two steps in order.', 'We packed our robot for the trip.', 'First, we lined a box with foam. Then we set the robot on the foam.', 'Alex put the main idea before the two packing steps.', 'Sage showed a complete example about setting up a table. Alex then arranged the robot report.']
      ]
    },
    ar: {
      sides: ['المتعلّم', 'الشخص البالغ'], tabs: ['بشكل مستقل', 'مع تلميح', 'بعد عرض مثال'],
      age: 'أليكس · ١٠ سنوات · الفئة الوسطى', evidence: 'سجّله الاستوديو', speaker: 'سيج', topic: 'روبوتنا في المعرض المدرسي',
      subject: 'سيج · القراءة والكتابة', response: 'عمل أليكس', help: 'الدعم المستخدم', group: 'مقارنة خطوات الدرس المسجّلة',
      samples: [
        ['ماذا صنع الفريق؟', 'حدّد جزأي الجملة التي تذكر اسم المشروع.', 'صنعنا روبوتًا للمعرض المدرسي.', 'ركّبت جو العجلات. وأضفتُ مكبّر صوت صغيرًا.', 'حدّد أليكس مشروع الفريق.', 'حدّد أليكس جزأي الجملة دون تلميح.'],
        ['اختبر الروبوت.', 'حدّد الجملة الكاملة التي توضّح كيف تحرّك الروبوت بعد الإصلاح.', 'تحرّك الروبوت في خط مستقيم.', 'كان روبوتنا ينعطف دائمًا إلى اليسار. وجدت جو عجلة غير محكمة. فأصلحتها.', 'وجد أليكس التفصيل الذي دلّ على نجاح الإصلاح.', 'قدّم سيج تلميحًا. «ابحث عن المسار الذي سلكه الروبوت بعد أن أصلحت جو العجلة.»'],
        ['كوّن الفقرة التالية.', 'ابدأ بالفكرة الرئيسية. ثم رتّب الخطوتين.', 'جهّزنا روبوتنا للرحلة.', 'أولًا، بطّنّا صندوقًا بالإسفنج. ثم وضعنا الروبوت على الإسفنج.', 'وضع أليكس الفكرة الرئيسية قبل خطوتي التعبئة.', 'عرض سيج مثالًا كاملًا عن تجهيز طاولة. ثم رتّب أليكس تقرير الروبوت.']
      ]
    }
  };
  // These excerpts correspond to s2, s4 and s5 of the approved workshop visit.
  function pair(language, index) {
    const t = sample[language];
    const [title, line, marked, rest, outcome, help] = t.samples[index];
    const response = index === 2 ? marked + ' ' + rest : marked;
    const passage = index === 2
      ? '<ol class="cmpOrder">' + response.split(/(?<=\.)\s+/).map(v => '<li>' + v + '</li>').join('') + '</ol>'
      : '<p class="cmpPassage">' + (index === 1 ? rest + ' ' : '') + '<mark>' + marked + '</mark>' + (index === 0 ? ' ' + rest : '') + '</p>';
    return `<article class="cmpLesson">
      <div class="cmpEyeline">${icon('book-open')}<strong>${t.sides[0]}</strong><span>${t.age}</span></div>
      <div class="cmpSpeech"><img src="../bot1.webp" alt="" width="92" height="92"><div><strong>${t.speaker}</strong><p>${line}</p></div></div>
      <h2>${title}</h2>${passage}
    </article>
    <article class="cmpReport">
      <div class="cmpEyeline">${icon('user-round')}<strong>${t.sides[1]}</strong><span>${t.evidence}</span></div>
      <p class="cmpSubject">${t.subject}</p>
      <h2>${t.topic}</h2>
      <p class="cmpOutcome">${outcome}</p>
      <div class="cmpResponse"><strong>${t.response}</strong><p>${response}</p></div>
      <div class="cmpSupport"><strong>${t.help}</strong><span>${t.tabs[index]}</span></div>
      <p>${help}</p>
    </article>`;
  }

  // Each row names the learner parts retained, the new information and the states that those parts must expose.
  const additions = [
    ['Access', 'Role and learner switcher', 'Adults need to know whose information is open and which role they are using.', 'IdentityHeader, AppNavigation, PictureTile', 'Active role, permitted learners, current learner, up to five destinations, notifications, messages, help and account.', 'One learner, many learners, switching, access ended. Clear the previous learner’s information before showing the next.'],
    ['Access', 'Learner snapshot', 'A short summary helps an adult decide what needs attention today.', 'Panel, StatusCard, NextUp', 'Whose week, current wellbeing information, what they learned and one action for the adult. Name the source and date.', 'First visit, updated, waiting for information, action needed. Missing signals never mean the learner is fine.'],
    ['Access', 'Team and access history', 'A family needs to know who has access, what they can see and when it ends.', 'PictureTile, Modal, ConfirmAction', 'Person, relationship, scope, start and end dates, authorizer and dated changes. Show only actions the current adult may take.', 'Invited, active, paused, removed or expired. Review the scope before inviting, pausing or removing someone.'],
    ['Learning', 'What they learned', 'Adults need to distinguish a new skill from one remembered later or recovered after a gap.', 'ActionRecord, SelectedMark, Panel', 'Skill, date, task and support. Keep “did it alone”, “with a prompt” and “shown how” separate. Give each chart a sentence and an equivalent table.', 'Learned, remembered later, regained after a gap, not measured yet. A demonstration alone provides no evidence of independent performance.'],
    ['Learning', 'Work viewer and replay', 'A finished piece alone cannot show which help the learner used.', 'WorkShelf, ArtifactDetail, BeatPath, SupportLadder', 'Learner’s saved work, exact recorded scene, step, response and highest support used. Keep the adult explanation outside the learner preview.', 'Opening, viewing, earlier or later step, unavailable recording. Never invent a missing step.'],
    ['Learning', 'Working level and goal', 'A learner may work on different skills in each subject while keeping the same age-appropriate presentation.', 'Panel, TutorPath, StatusCard', 'Subject, current skill and working level, grade-level goal, next teaching step and review date. The authorized adult sees both levels.', 'Available, not measured yet, awaiting review. A level never appears on the learner’s screen.'],
    ['Learning', 'Adult observation', 'A person’s account provides context that a lesson cannot measure.', 'TextField, SelectedMark, ConfirmAction', 'Goal, date, observer, what happened and who can read the report. Keep “Reported by” separate from “Recorded in Studio”.', 'Draft, review, saved, correction needed. Show both sources when they disagree.'],
    ['Supports', 'Supports editor and learner preview', 'Adults need to see how a change affects this learner before they decide.', 'SettingsDialog, SupportPreview, WorldPicker, ResponsePager', 'Name who can change each option. Preview the number of choices, symbols, simplified home, speech output, confirmation, calm mode, response method, read-aloud speed, text size, readable font and interest world.', 'View only, preview, revert, propose, review, confirm or waiting. A preview never changes a live setting.'],
    ['Supports', 'Talk board setup', 'The learner may communicate in a different language from the lesson.', 'TalkBoard, SymbolFrame, SpeakControl', 'Messages, order, language, output and learner preview. Provide move controls for people who do not drag. Keep a non-speaking route.', 'Selecting, reordering, preview, awaiting approval, saved. A message never counts as a lesson response.'],
    ['Supports', 'Topics to avoid', 'A permitted adult needs a private way to keep sensitive topics out of lessons.', 'TextField, Modal, ConfirmAction', 'Topic, scope and permitted editor. Display the wording only in the authorized editor. Keep sensitive labels out of previews and notifications.', 'Empty, draft, reviewing, saved, unavailable. Never promise filtering before it is confirmed.'],
    ['Decisions', 'AI proposal and named reviewer', 'A suggestion needs a person who can inspect the evidence and decide.', 'Panel, ActionRecord, ConfirmAction', 'Label the AI proposal. Show evidence, uncertainty, current and suggested values, named decision maker and what follows each choice.', 'Proposed, edited, declined, waiting, approved or applied. An approval alone does not prove the change took effect.'],
    ['Decisions', 'Review and confirmation', 'A person must understand the consequence before making a significant change.', 'Modal, ConfirmAction, Action', 'What changes, for whom, who will receive it and whether it can be undone. Apply to consent, signatures, exports, deletion, profile and plan changes.', 'Review, edit, cancel, confirm, pending, confirmed or failed. Give agreement and refusal equal prominence.'],
    ['Communication', 'Help alerts and protected routing', 'A team needs to see who received a request and whether someone responded.', 'GetMyAdult, CheckIn, StatusCard', 'Request type, time, recipients and acknowledgment. Distinguish asking for help, no response and feeling unwell. Route safety concerns only to the protected service.', 'Requested, queued, delivered, acknowledged, closed or nobody available. A queued request is never shown as delivered.'],
    ['Communication', 'Team messages', 'People need to know who can read a thread before they write.', 'TextField, Panel, SelectedMark', 'Learner context, permitted participants, visible audience, sender and time. Recheck the audience before sending.', 'Draft, sending, sent, queued, failed or access ended. Keep private details out of ordinary notifications.'],
    ['Communication', 'Reports, print and sharing', 'Adults need dated evidence they can read, print or share within their permissions.', 'ArtifactDetail, Panel, ConfirmAction', 'Weekly digest or progress report, date range, sources, support split, language, recipient and reviewed export scope. Give each chart a plain summary and a table.', 'Preparing, ready, print preview, review recipient, confirm, unavailable or failed. Omit fields outside the recipient’s access.'],
    ['Access', 'Adult status messages', 'An adult needs to know whether to wait, ask a person or try again.', 'StatusCard, Panel, Action', 'Known status, one next action and an owner when a decision is pending. Keep unavailable details out of denial messages.', 'First use, nothing yet, not measured yet, not permitted, loading, error, offline and waiting for someone else.'],
    ['Access', 'Language and reading preferences', 'Families need documents in their language. Professionals may need more detail on one screen.', 'SettingsDialog, TextField, SupportPreview', 'Language, reading direction, plain or professional wording and document availability. Keep the learner’s communication language separate.', 'Plain, professional, right-to-left, translation pending or unavailable. A denser view grants no additional access.']
  ];
  const color = [
    ['Ink', '#28233F'], ['Muted', '#5D5671'], ['Page', '#F9F8FE'], ['Surface', '#FFFFFF'], ['Line', '#E4E0EC'], ['Action', '#6331C8'], ['Focus', '#1649AD'], ['Sage', '#10B981'], ['Sage tint', '#ECFDF5'], ['Sage text', '#076748']
  ];
  const sizing = [
    ['Type', 'Fredoka headings. Nunito body at 16 px. Main title 2.42 rem, section title 1.6 rem.', 'Nunito. Page title 28/32 px, section 20/24 px, body 16 px and metadata 14 px.'],
    ['Touch targets', 'At least 64 × 64 px. Start is at least 206 × 68 px on larger screens.', 'Primary actions are 48 px tall. Compact controls are at least 44 × 44 px.'],
    ['Spacing', 'Home gap 24 px. Lesson gap 22 px. Panel padding 24 × 26 px.', '24 px between groups and 24 px inside a card on desktop. Narrow layouts use 16 px gaps and 15–20 px padding. Stack columns on narrow screens.'],
    ['Corners', '26 px panels, 18 px buttons and 22 px primary actions. Teen controls use 14 px corners.', '20 px cards use the learner plan row radius. Buttons use the 14 px teen radius.'],
    ['Depth and motion', 'Soft panel shadow. Buttons change color or shadow over 160 ms. Calm and reduced motion remove transitions.', 'White cards keep the same soft shadow and a visible border. No motion, celebration effects or performing characters.'],
    ['Focus and selection', '4 px blue outline with a 3 px white gap. The selected item keeps its label or mark.', 'Same 4 px #1649AD outline and 3 px offset. Keyboard focus and selection stay distinct.'],
    ['Tutor identity', 'The character, caption and lesson colors identify the tutor. The teen view omits decorative figures.', 'Name, subject and the same accessible accent identify the tutor. Character art stays inside the learner preview.']
  ];
  const rules = [
    ['shield-check','Who can see the information',[
      ['Parent', 'Manage the learner’s account within the parent’s verified authority. School and protected records still need the relevant permission.'],
      ['Caregiver', 'Show only the scope and dates granted by the parent. Exclude billing, consent and plan signatures. Diagnosis details require an explicit grant.'],
      ['Teacher', 'Show assigned learners and the minimum information needed to teach them. Include only the relevant supports and authorized plan sections.'],
      ['Therapist', 'Limit the view to the active assignment and permitted discipline. Access ends with the assignment.'],
      ['All roles', 'Deny access by default. Verify the relationship on the server. Omit restricted labels. Keep diagnoses and safety records out of lists, alerts, previews and email subjects.']
    ]],
    ['list-checks','Evidence and review',[
      ['Home', 'First show how the learner is doing. Then show what they learned and what needs the adult today. Name unknowns. Never infer wellbeing from activity.'],
      ['Sources', 'Keep measured work and adult reports separate. Use “Not measured yet” when evidence is missing. A blank chart or a zero would suggest a result.'],
      ['Decisions', 'AI may summarize evidence or draft a proposal. A named person reviews, edits, approves or declines. AI never decides eligibility, diagnosis or placement and never activates a plan, profile or accommodation.'],
      ['Consequences', 'Show the scope and effect first. Ask for a separate confirmation. Preserve the draft on return. Never treat a pending request as completed.']
    ]],
    ['languages','Writing, language and layout',[
      ['Writing', 'Use short sentences, everyday words and direct verbs. Define specialist terms on first use, such as individualized education program (IEP). Avoid blame, urgency, streaks and comparisons between learners.'],
      ['Translation', 'Translate whole messages, including accessible labels and status announcements. Offer legal and IEP documents in the parent’s language. Identify missing translations honestly.'],
      ['Reading direction', 'Mirror layout and directional controls for right-to-left languages. Preserve the logo. Isolate names, numbers and quoted work. The example above lets you compare both directions.'],
      ['Presentation', 'Parents and caregivers start on a phone. Teachers and therapists start on a desktop or tablet. Keep all permitted actions available on every device. Only professionals can select denser wording.'],
      ['Access', 'Use semantic headings, visible focus and complete keyboard controls. Label states in words. Describe each chart in a sentence and give the same data in a table with headers.']
    ]]
  ];
  const detail = (title, contents, className = '') => `<details class="${className}"><summary><span>${title}</span>${icon('chevron-down')}</summary>${contents}</details>`;
  const list = rows => '<dl>' + rows.map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('') + '</dl>';
  function buildInventory() {
    return additions.map(([group,name,reason,reuse,fields,states]) => detail(
      `<span class="cmpGroup">${group}</span><span class="cmpAddition"><strong>${name}</strong><span>${reason}</span></span>`,
      list([['Reuses', reuse],['Adult information', fields],['States and behavior', states]]), 'cmpItem'
    )).join('');
  }

  window.systemMount = function (root) {
    root.innerHTML = `<div class="compareLab">
      <div class="cmpIntro"><h1>Learner and adult design system</h1>
        <p>Alex is reading with Sage. Compare what Alex saw with the record an authorized adult can review.</p>
      </div>
      <section class="cmpDemo" aria-label="Compare learner and adult examples">
        <div class="cmpBar">
          <div class="cmpModes" role="group" aria-label="Compare recorded steps"></div>
          <label class="cmpLang">${icon('languages')}<span>Example</span><select aria-label="Example language"><option value="en">English</option><option value="ar" lang="ar">العربية</option></select></label>
        </div>
        <div class="cmpPair" aria-live="polite" aria-atomic="true"></div>
        <div class="cmpFoot"><span>Sample excerpts from Alex’s reading lesson.</span>
          <a href="../gate3b/view.html?visit=workshop&amp;open=sage&amp;frame=phone" target="_blank" rel="noopener">${icon('eye')}Open the learner lesson<span class="cmpSR"> in a new tab</span></a>
        </div>
      </section>
      <section class="cmpSection" aria-labelledby="cmpValues"><h2 id="cmpValues">Shared design values</h2>
        <p>Color and focus stay the same. Adult controls use less space so the work and its evidence fit together.</p>
        <div class="cmpBox">
          <ul class="cmpPalette">${color.map(([name,hex])=>`<li><span style="background:${hex}"></span><strong>${name}</strong><bdi>${hex}</bdi></li>`).join('')}</ul>
          ${detail('Compare type, size, spacing and behavior',`<div class="cmpSizing"><div class="cmpKey" aria-hidden="true"><b>Design value</b><b>Learner</b><b>Adult</b></div>${sizing.map(([k,l,a])=>`<div><strong>${k}</strong><p><b>Learner</b>${l}</p><p><b>Adult</b>${a}</p></div>`).join('')}</div>`)}
        </div>
      </section>
      <section class="cmpSection" aria-labelledby="cmpInventory"><h2 id="cmpInventory">Adult additions</h2>
        <p>Each addition builds on a learner component. Open a row to see what it reuses, which information it adds and how it behaves.</p>
        <div class="cmpFilter"><label>Group<select>${['All groups',...new Set(additions.map(row => row[0]))].map(group => `<option>${group}</option>`).join('')}</select></label><span class="cmpCount" role="status"></span><button type="button">Expand all</button></div>
        <div class="cmpBox cmpInventory">${buildInventory()}</div>
      </section>
      <section class="cmpSection" aria-labelledby="cmpGuidance"><h2 id="cmpGuidance">Rules for all four roles</h2>
        <div class="cmpBox cmpGuidance">${rules.map(([ic,name,rows])=>detail(icon(ic)+name,list(rows))).join('')}</div>
      </section>
    </div>`;
    const q = selector => root.querySelector('.compareLab ' + selector);
    const language = q('.cmpLang select'), modes = q('.cmpModes'), preview = q('.cmpPair');
    let choice = 1;
    function render(changeLanguage) {
      const lang = language.value, t = sample[lang];
      if (changeLanguage) {
        modes.lang = preview.lang = lang;
        modes.dir = preview.dir = lang === 'ar' ? 'rtl' : 'ltr';
        modes.setAttribute('aria-label',t.group);
        modes.innerHTML = t.tabs.map((tab,i) => `<button type="button" data-step="${i}">${icon('check',18)}${tab}</button>`).join('');
      }
      [...modes.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===choice)));
      preview.innerHTML = pair(lang, choice);
    }
    modes.onclick = event => {
      const button = event.target.closest('button[data-step]');
      if (button) { choice = Number(button.dataset.step); render(false); }
    };
    language.onchange = () => render(true);
    render(true);
    const items = [...q('.cmpInventory').children], filter = q('.cmpFilter select'), toggle = q('.cmpFilter button');
    const visible = () => items.filter(el=>!el.hidden);
    const update = () => {
      toggle.textContent = visible().every(el=>el.open) ? 'Collapse all' : 'Expand all';
      q('.cmpCount').textContent = visible().length + ' of ' + items.length + ' additions';
    };
    filter.onchange = () => { items.forEach((item,i) => item.hidden = !!filter.selectedIndex && filter.value !== additions[i][0]); update(); };
    toggle.onclick = () => { const next = !visible().every(el=>el.open); visible().forEach(el => el.open=next); update(); };
    items.forEach(el=>el.ontoggle=update);
    update();
  };
})();
