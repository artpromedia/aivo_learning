// Fictional records. Page state lasts only for the current preview.
(() => {
  const icon = name => window.icon(name);
  const pill = (text, tone) => window.pill(text, tone);
  const stamp = source => '<p class="sub p-source">' + source + ' · Dec 11, 2026 at 09:12</p>';
  const date = offset => new Date(Date.UTC(2026, 11, 11 + offset)).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
  });

  // Active IEPs with a review date. The district read does not include an assignee.
  const reviews = [-15,-10,-8,-5,-3,-1,0,1,3,4,5,5,6,7,10,11,12,13,16,18,21,25,27,30]
    .map((days, i) => ({
      id: 'IEP-' + (2418 + (i * 7) % 29), days, date: date(days),
      group: days < 0 ? 'overdue' : days <= 7 ? 'week' : 'later'
    }));
  const windows = [
    ['all', 'All reviews', 'file'], ['overdue', 'Overdue', 'alert'],
    ['week', 'Next 7 days', 'clock'], ['later', 'In 8–30 days', 'calendar']
  ];
  const inWindow = (row, key) => key === 'all' || row.group === key;
  const queue = () => `
    <div class="p-page" id="p-queue">
      <div class="p-tiles" role="group" aria-label="Filter by review date">
        ${windows.map(([key, label, glyph]) => `
          <button type="button" class="card p-tile" data-window="${key}" aria-pressed="${key === 'all'}" aria-controls="p-reviews">
            <span class="p-symbol">${icon(glyph)}</span>
            <span>${label}</span>
            <strong>${reviews.filter(r => inWindow(r, key)).length}</strong>
          </button>`).join('')}
      </div>
      <section class="card" id="p-reviews" aria-labelledby="p-queue-title">
        <div class="p-tools">
          <div><h2 id="p-queue-title">Annual plan reviews</h2>${stamp('District IEP register')}</div>
          <div class="p-tools">
            <label class="p-search">${icon('search')}
              <input id="p-find" type="search" aria-label="Search by plan ID or date" placeholder="Plan ID or date">
            </label>
            <select aria-label="Order by review date" id="p-order">
              <option value="asc">Earliest first</option><option value="desc">Latest first</option>
            </select>
          </div>
        </div>
        <p class="p-notice sub">${icon('lock')}<span>The register omits review owners. Learner details are restricted.</span></p>
        <table class="p-table" role="table" aria-label="Annual review deadlines">
          <thead role="rowgroup"><tr role="row">${['Plan','Review date','Owner','Status'].map(name =>
            `<th scope="col" role="columnheader">${name}</th>`).join('')}</tr></thead>
          <tbody role="rowgroup" id="p-list"></tbody>
        </table>
        <p id="p-empty" hidden>No matching plans. Try another ID or date.</p>
        <div class="p-pagination">
          <span id="p-results" role="status"></span>
          <div class="p-actions">
            <button type="button" class="btn" id="p-clear" hidden>Clear filters</button>
            <button type="button" class="btn" id="p-prev">Previous</button>
            <button type="button" class="btn" id="p-next">Next</button>
          </div>
        </div>
      </section>
    </div>`;

  function initQueue() {
    const doc = document.getElementById('p-queue');
    const $ = name => doc.querySelector('#p-' + name);
    const tiles = Array.from(doc.querySelectorAll('[data-window]'));
    let selected = new URLSearchParams(location.search).get('status');
    if (!windows.some(([key]) => key === selected)) selected = 'all';
    let start = 0;
    const size = 6;
    function update(pageStart = 0) {
      start = pageStart;
      const query = $('find').value.toLowerCase().trim();
      const rows = reviews.filter(r => inWindow(r, selected) &&
        (r.id + ' ' + r.date).toLowerCase().includes(query));
      if ($('order').value === 'desc') rows.reverse();
      tiles.forEach(t => t.setAttribute('aria-pressed', String(t.dataset.window === selected)));
      $('list').innerHTML = rows.slice(start, start + size).map(r => `
        <tr role="row">
          <th scope="row" role="rowheader"><span class="p-plan">${icon('file')}${r.id}</span></th>
          <td role="cell"><span class="p-mobile-label" aria-hidden="true">Review date</span>${r.date}</td>
          <td role="cell"><span class="p-mobile-label" aria-hidden="true">Owner</span>Unavailable</td>
          <td role="cell"><span class="p-mobile-label" aria-hidden="true">Status</span>
            ${r.days < 0 ? pill('Overdue','bad') : r.days === 0 ? pill('Due today','warn') :
              r.days <= 7 ? pill('Due soon','warn') : pill('Upcoming','')}</td>
        </tr>`).join('');
      $('empty').hidden = Boolean(rows.length);
      $('results').textContent = rows.length ? `${start + 1}–${Math.min(start + size, rows.length)} of ${rows.length} reviews` : 'No results';
      $('clear').hidden = !query && selected === 'all';
      // Keep the active pagination button focusable when reaching a boundary.
      $('prev').setAttribute('aria-disabled', String(!start));
      $('next').setAttribute('aria-disabled', String(start + size >= rows.length));
    }
    tiles.forEach(t => t.onclick = () => { selected = t.dataset.window; update(); });
    $('find').oninput = $('order').onchange = () => update();
    $('clear').onclick = () => { $('find').value = ''; selected = 'all'; update(); $('find').focus(); };
    for (const [id, step] of [['prev', -size], ['next', size]]) {
      $(id).onclick = () => {
        if ($(id).getAttribute('aria-disabled') !== 'true') update(start + step);
      };
    }
    update();
  }

  // Operator transitions only. Review outcomes require a separate authorized review.
  const stages = ['Planning', 'Launching', 'Active', 'In review'];
  const nextStage = [1, 2, 3, 2];
  const schools = [
    ['Willow Park', 0, 29], ['Pine Creek', 0, 32], ['Lakeshore', 0, 41],
    ['Birch Hill', 1, 5], ['Westhaven', 1, 12], ['Brookfield', 1, 18],
    ['Maple Ridge', 2, 1], ['Cedar Grove', 2, 14], ['Riverside', 2, 19], ['Oak Falls', 2, 21],
    ['Northgate', 3, -3], ['East Meadow', 3, 0]
  ];
  const pipeline = () => `
    <div id="p-rollout" class="p-page">
      <section class="p-tools p-scope">
        <div><h2>Lakeview District · ${schools.length} schools</h2>${stamp('School deployments')}</div>
        <button type="button" id="p-reset" class="btn">Reset board</button>
      </section>
      <div class="p-board"></div>
      <p class="sub">Moves apply only to this preview. Only a formal review can change a school’s rollout terms.</p>
      <div class="p-live" role="status"></div>
    </div>`;

  function initPipeline() {
    const root = document.querySelector('#p-rollout');
    const board = root.querySelector('.p-board');
    const live = root.querySelector('.p-live');
    let positions = schools.map(row => row[1]);
    function draw() {
      board.innerHTML = stages.map((stage, idx) => {
        const list = schools.map(([name,,days], id) => ({ name, days, id })).filter(s => positions[s.id] === idx);
        return `<section class="p-column" aria-labelledby="p-col-${idx}">
          <h3 id="p-col-${idx}">${stage}<span>${list.length}</span></h3>
          ${list.length ? list.map(({ name, days, id }) => `
            <article class="card p-school">
              <div class="p-name">${icon('school')}<h4>${name}</h4></div>
              <div class="p-team sub">${icon('users')}${id < 6 ? 'Implementation' : 'Customer success'}</div>
              ${days < 0 ? pill('Overdue', 'bad') : days === 0 ? pill('Due today', 'warn') :
                days <= 7 ? pill('Due soon','warn') : pill('Scheduled','')}
              <p>Review · ${date(days)}</p>
              <details>
                <summary aria-label="Move to another stage for ${name}" data-school="${id}">Move to ${icon('down')}</summary>
                <button type="button" data-move="${id}" aria-label="Move ${name} to ${stages[nextStage[idx]]}">
                  ${icon('arrow')}${stages[nextStage[idx]]}</button>
              </details>
            </article>`).join('') : '<p class="p-no-schools">No schools at this stage.</p>'}
        </section>`;
      }).join('');
    }
    board.onclick = event => {
      const button = event.target.closest('[data-move]');
      if (!button) return;
      const id = Number(button.dataset.move);
      positions[id] = nextStage[positions[id]];
      draw();
      board.querySelector(`[data-school="${id}"]`).focus();
      live.textContent = `${schools[id][0]} moved to ${stages[positions[id]]}.`;
    };
    board.onkeydown = event => {
      const menu = event.target.closest('details[open]');
      if (event.key === 'Escape' && menu) {
        event.stopPropagation();
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    };
    root.querySelector('#p-reset').onclick = () => {
      positions = schools.map(row => row[1]);
      draw();
      live.textContent = 'Original school stages restored.';
    };
    draw();
  }

  const categories = [
    ['Email notifications', 'Send district updates by email.', true],
    ['Invitation emails', 'Email new staff when they receive an invitation.', true],
    ['Baseline updates', 'Notify the district when a baseline changes.', true],
    ['Weekly reports', 'Send a summary of district activity each week.', false],
    ['Provisioning and email failures', 'Flag failed account setup or message delivery.', true]
  ];
  const tabs = ['Notifications', 'Branding', 'Privacy'];
  const row = (title, note, control) => `<div class="p-row">
    <div><h3>${title}</h3><p>${note}</p></div>${control}</div>`;
  const footer = `<div class="p-footer">
    <p class="sub" role="status">Changes last until you reload this sample.</p>
    <div class="p-actions">
      <button class="btn" type="reset">Cancel</button>
      <button class="btn primary" type="submit">Save changes</button>
    </div></div>`;
  const settings = () => `
    <section id="p-settings" class="card p-page">
      <div role="tablist" aria-label="District settings" class="p-tabs">
        ${tabs.map((name, i) => `
          <button type="button" role="tab" aria-selected="${!i}" tabindex="${i ? -1 : 0}"
            id="p-tab-${i}" aria-controls="p-panel-${i}">${name}</button>`).join('')}
      </div>
      ${[
        `<form>
          <h2>Notification preferences</h2>${stamp('District settings')}
          ${categories.map(([name, note, on], i) => row(`<label for="p-pref-${i}">${name}</label>`, note,
            `<label class="p-switch"><input type="checkbox" role="switch" id="p-pref-${i}" ${on ? 'checked' : ''}>
              <span aria-hidden="true"></span><span aria-hidden="true"></span></label>`)).join('')}
          ${footer}
        </form>`,
        `<form>
          <h2>District branding</h2>${stamp('District settings')}
          ${row('<label for="p-brand">Display name</label>', 'Shown on district pages.',
            '<input type="text" id="p-brand" value="Lakeview District" maxlength="65" required>')}
          ${row('<label for="p-colour">Primary colour</label>', 'Used for the district’s branding.',
            '<div class="p-actions"><output for="p-colour">#7C3AED</output><input type="color" id="p-colour" value="#7c3aed"></div>')}
          ${footer}
        </form>`,
        `<h2>Privacy and reporting</h2>${stamp('District settings')}
          ${row('Learner details', 'District reports show aggregate figures. Individual records stay closed.', pill('Off', ''))}
          <p class="p-notice">${icon('lock')}<span>This preview cannot change access to learner records.</span></p>`
      ].map((body, i) => `<div role="tabpanel" tabindex="0" id="p-panel-${i}" aria-labelledby="p-tab-${i}" ${i ? 'hidden' : ''}>${body}</div>`).join('')}
    </section>`;

  function initSettings() {
    const panel = document.getElementById('p-settings');
    const controls = Array.from(panel.querySelectorAll('[role=tab]'));
    const select = i => controls.forEach((tab, j) => {
      tab.setAttribute('aria-selected', String(i === j));
      tab.tabIndex = i === j ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = i !== j;
      if (i === j) tab.focus();
    });
    controls.forEach((tab, i) => {
      tab.onclick = () => select(i);
      tab.onkeydown = event => {
        const count = controls.length;
        const next = { ArrowRight: (i + 1) % count, ArrowLeft: (i + count - 1) % count, Home: 0, End: count - 1 }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        select(next);
      };
    });
    panel.querySelectorAll('form').forEach(form => {
      const status = form.querySelector('[role=status]');
      const colour = form.querySelector('[type=color]');
      const swatch = () => {
        if (colour) form.querySelector('output').value = colour.value.toUpperCase();
      };
      form.oninput = () => {
        status.textContent = 'Unsaved changes in this sample.';
        swatch();
      };
      form.onsubmit = event => {
        event.preventDefault();
        form.querySelectorAll('input').forEach(input => {
          if (input.type === 'checkbox') input.defaultChecked = input.checked;
          else input.defaultValue = input.value;
        });
        status.textContent = 'Saved in this sample until you reload.';
      };
      form.onreset = () => {
        status.textContent = 'Last saved settings restored.';
        queueMicrotask(swatch);
      };
    });
  }

  window.patterns = { queue, pipeline, settings, init(page) {
    ({ queue: initQueue, pipeline: initPipeline, settings: initSettings })[page]?.();
  }};
})();
