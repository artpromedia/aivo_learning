/* The coverage view shares the demo's surface catalogue. All controls affect links only. */
(() => {
  const host = document.getElementById('coverageTable');
  if (!host) return;
  const surfaces = Object.entries(catalogue);
  const groups = [...new Set(surfaces.map(([, item]) => item.group))];
  const escapeText = value => String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
  const choices = {
    group: ['Group', {all: 'All groups', ...Object.fromEntries(groups.map(group => [group, group]))}],
    age: ['Age', {early: 'Early · 5–7', middle: 'Middle · 8–11', teen: 'Teen · 12+'}],
    state: ['State', {normal: 'Normal', first: 'First visit', done: 'All done', loading: 'Loading', error: 'Error', offline: 'Offline', calm: 'Calm mode'}],
    frame: ['Device', {web: 'Web', wide: 'Tablet landscape', tall: 'Tablet portrait', phone: 'Phone'}],
    support: ['Support', {off: 'Standard', on: 'High support'}]
  };
  const defaults = {group:'all', age:'middle', state:'normal', frame:'web', support:'off'};
  const additions = [
    ['App navigation', 'Home, Plan, Tutors and My work pair pictures with words. Plan includes teacher tasks and practice. Settings contains Leave My Studio and All supports and previews.'],
    ['Shared support controls', 'Calm, Get my adult and Talk stay available in the app and during activities. The Talk board pairs symbols with short phrases. High support presents fewer choices at once.'],
    ['Picture sign-in and keypad', 'Alex’s picture opens the practice keypad. Each digit fills a hidden slot. Undo removes one entry. A mismatch allows another try. The demo PIN is 1234.'],
    ['Support preview', 'A sample shows changes to text size and the readable font. Speech speed changes the spoken example. Switch users can select Space or F8 and adjust the hold time or use a separate Choose action.'],
    ['Homework intake', 'A learner can type a problem or select a photo. The preview stays separate from the tutor’s guidance. The tutor helps with one step at a time.'],
    ['Teacher label', 'The same “From my teacher” label identifies classwork and quizzes. Both use the Studio stage.'],
    ['Project canvas', 'A learner can build freely, leave a draft and return. The draft indicator distinguishes unfinished work from a completed piece.'],
    ['Work detail and keepsakes', 'A shelf item opens its own preview and download action. The collection recognizes effort, including work completed with help.'],
    ['Help request status', 'Sending, sent, queued and nobody available have separate messages. The local help card gives the learner a way to ask someone nearby. These are simulated states.'],
    ['Hand-back screen', 'A separate exit confirmation leads to a hand-back screen that hides the learner’s work and details.']
  ];
  const changes = [
    ['Moving between activities', 'The lesson path only describes one lesson. Four destinations connect the rest of the app. They step back when the Studio opens.'],
    ['Short visits', 'A six-beat path can imply extra work during a short check. Discovery, entry and review reuse the stage without item counters. Start on Home opens the entry activity before the lesson.'],
    ['Access across contexts', 'A learner may need symbols or a different input method before a lesson starts. Shared support controls, a preview and switch options extend beyond the lesson footer.'],
    ['Work across visits', 'A completion scene only shows finished work. Draft status, a shelf detail view and a download action also cover creating, resuming and keeping work.']
  ];
  const list = items => '<dl class="cv-list">' + items.map(([name, text]) =>
    '<div><dt>' + escapeText(name) + '</dt><dd>' + escapeText(text) + '</dd></div>').join('') + '</dl>';
  const filters = Object.entries(choices).map(([key, [label, options]]) =>
    '<label>' + label + '<select id="cv-' + key + '" aria-controls="cv-rows">' +
    Object.entries(options).map(([value, text]) => '<option value="' + escapeText(value) + '"' +
      (defaults[key] === value ? ' selected' : '') + '>' + escapeText(text) + '</option>').join('') + '</select></label>'
  ).join('');
  host.innerHTML =
    '<h3>From Studio to the learner app</h3>' +
    '<p>The measurements above describe the approved Studio v1. This section documents the additions in the learner prototype.</p>' +
    '<details><summary>Where the original design needed to change</summary>' + list(changes) + '</details>' +
    '<details><summary>Additional components and their states</summary>' + list(additions) + '</details>' +
    '<h3>Preview any screen</h3>' +
    '<p>Each screen name opens a new tab with your selected settings. Choose Teen for a direct preview of any screen at age 12 and up. “Both” means the same support screen opens from either shell.</p>' +
    '<p class="ds-note">For a full visit, open Sign in and use Alex’s practice PIN, 1234. Stay in that tab to keep the same session. Drafts use session storage. A selected photo lasts only on the current page. Offline behavior and adult requests are simulated. No messages are sent.</p>' +
    '<div class="cv-controls" role="group" aria-label="Screen preview settings">' + filters + '</div>' +
    '<div class="cv-tools"><p id="cv-count" role="status" aria-atomic="true"></p>' +
    '<button type="button" class="outline" id="cv-teen">Show all in Teen</button>' +
    '<button type="button" class="outline" id="cv-reset">Reset views</button></div>' +
    '<table class="cv-table" aria-label="Learner screens and components"><thead><tr>' +
    '<th scope="col">Screen preview</th><th scope="col">Shell</th><th scope="col">Reused components</th><th scope="col">New component</th>' +
    '</tr></thead><tbody id="cv-rows"></tbody></table>';
  const get = key => host.querySelector('#cv-' + key);
  const controls = Object.keys(choices).map(get);
  function refresh() {
    const selection = Object.fromEntries(Object.keys(choices).map(key => [key, get(key).value]));
    const {group, age, state, frame, support} = selection;
    const filtered = surfaces.filter(([, item]) => group === 'all' || item.group === group);
    const description = ['age','state','frame','support'].map(key => choices[key][1][selection[key]]).join(' · ');
    get('count').textContent = filtered.length + ' of ' + surfaces.length + ' screens · ' + description;
    get('rows').innerHTML = filtered.map(([screen, item]) => {
      const params = new URLSearchParams({screen, age, state, frame});
      if (support === 'on') params.set('support', 'on');
      const label = item.name + ', ' + description + ', opens in a new tab';
      return '<tr><th scope="row"><a target="_blank" rel="noopener" href="learner/?' +
        escapeText(params.toString()) + '" aria-label="' + escapeText(label) + '">' +
        '<span>' + escapeText(item.group) + '</span><strong>' + escapeText(item.name) + ' <i aria-hidden="true">↗</i></strong></a></th>' +
        '<td data-label="Shell">' + escapeText(item.shell) + '</td>' +
        '<td data-label="Reused components">' + escapeText(item.reuse) + '</td>' +
        '<td data-label="New component">' + escapeText(item.added) + '</td></tr>';
    }).join('');
  }
  controls.forEach(control => control.addEventListener('change', refresh));
  get('teen').addEventListener('click', () => {
    get('group').value = 'all';
    get('age').value = 'teen';
    refresh();
  });
  get('reset').addEventListener('click', () => {
    Object.entries(defaults).forEach(([key, value]) => { get(key).value = value; });
    refresh();
  });
  refresh();
})();
