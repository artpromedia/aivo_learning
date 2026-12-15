
(() => {
  const ar = document.documentElement.lang.startsWith('ar');
  const locale = ar ? 'ar-EG' : 'en-US';
  const digits = n => n.toLocaleString(locale);
  const reveal = () => {
    const selected = document.getElementById(location.hash.slice(1));
    if (selected?.matches('details#messages,details#propose')) selected.open = true;
  };
  addEventListener('hashchange', reveal);
  reveal();
  document.querySelectorAll('a[href="#messages"],a[href="#propose"]').forEach(link =>
    link.addEventListener('click', () => {
      const target = document.getElementById(link.hash.slice(1));
      if (target?.matches('details')) target.open = true;
    })
  );
  document.querySelectorAll('[data-ed-tabs]').forEach(root => {
    const navs = [...root.querySelectorAll('[data-ed-nav]')];
    const links = navs.flatMap(nav => [...nav.querySelectorAll('a')]);
    const panes = [...root.querySelectorAll('[data-ed-pane]')];
    const role = root.querySelector('[data-ed-role]');
    const primary = document.querySelector('header .primary');
    const original = primary?.cloneNode(true);
    function updateShell() {
      if (!primary || !role || primary.dataset.edActive === role.value) return;
      const menu = role.value === 'teacher' ? original : root.querySelector('[data-ed-menu="' + role.value + '"]').content;
      primary.replaceChildren(...[...menu.children].map(node => node.cloneNode(true)));
      primary.dataset.edActive = role.value;
      const avatar = document.querySelector('header .tools .avatar');
      const context = document.querySelector('.page-title .context');
      const account = document.querySelector('.tools .pop a[href*="learner-record"]');
      if (avatar) avatar.textContent = {teacher:'NB', therapist:'KT', case:'JL'}[role.value];
      if (avatar) avatar.closest('summary').setAttribute('aria-label', (ar ? 'قائمة الحساب' : 'Account menu') + ' · ' + avatar.textContent);
      if (account) account.hash = role.value + '-overview';
      const title = role.selectedOptions[0].textContent.split(' · ')[0];
      if (context?.firstChild?.nodeType === Node.TEXT_NODE) context.firstChild.nodeValue = title;
      document.title = document.querySelector('h1').textContent + ' · ' + title;
    }
    const activate = () => {
      const chosen = links.find(link => link.hash === location.hash) || links[0];
      const nav = chosen.closest('[data-ed-nav]');
      if (role) role.value = nav.dataset.edNav;
      updateShell();
      const otherLanguage = document.querySelector('.switch-language');
      if (otherLanguage) otherLanguage.hash = chosen.hash;
      navs.forEach(item => { item.hidden = item !== nav; });
      links.forEach(link => {
        if (link === chosen) link.setAttribute('aria-current','page');
        else link.removeAttribute('aria-current');
      });
      panes.forEach(pane => { pane.hidden = pane.id !== chosen.hash.slice(1); });
    };
    function select(hash) {
      if (location.hash !== hash) history.pushState(null, '', hash);
      activate();
    }
    links.forEach(link => link.addEventListener('click', e => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      select(link.hash);
    }));
    role?.addEventListener('change', () => {
      const current = panes.find(pane => !pane.hidden);
      const tab = current.id.split('-').slice(1).join('-');
      select('#' + role.value + '-' + tab);
    });
    addEventListener('hashchange', activate);
    addEventListener('popstate', activate);
    activate();
  });
  document.querySelectorAll('[data-ed-roster]').forEach(root => {
    const search = root.querySelector('[data-ed-search]');
    const filter = root.querySelector('[data-ed-filter]');
    const sort = root.querySelector('[data-ed-sort]');
    const body = root.querySelector('tbody');
    const rows = [...body.rows];
    const clean = value => value.toLocaleLowerCase(locale).replace(/[.\s]/g,'');
    const refresh = () => {
      const order = [...rows];
      if (sort.value !== 'source') order.sort((a,b) =>
        a.dataset.initials.localeCompare(b.dataset.initials,locale) * (sort.value === 'asc' ? 1 : -1));
      order.forEach(row => {
        row.hidden = !clean(row.dataset.initials).includes(clean(search.value)) ||
                     (filter.value !== '' && filter.value !== row.dataset.focus);
        body.append(row);
      });
      const count = order.filter(row => !row.hidden).length;
      root.querySelector('[data-ed-count]').textContent = digits(count) + (ar ? ' من ' : ' of ') + digits(rows.length);
      root.querySelector('[data-ed-empty]').hidden = count !== 0;
    };
    search.addEventListener('input', refresh);
    [sort,filter].forEach(el => el.addEventListener('change', refresh));
    root.querySelector('[data-ed-reset]').addEventListener('click', () => {
      search.value = '';
      sort.selectedIndex = filter.selectedIndex = 0;
      refresh();
      search.focus();
    });
    refresh();
  });
  document.querySelectorAll('[data-ed-form]').forEach(form => {
    const status = form.querySelector('[role="status"]');
    const field = form.querySelector('textarea');
    field.addEventListener('input', () => {
      field.setCustomValidity('');
      status.textContent = ar ? 'تغييرات غير محفوظة' : 'Unsaved changes';
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!field.value.trim()) {
        field.setCustomValidity(ar ? 'اكتب نصًا قبل الحفظ.' : 'Add text before saving.');
        field.reportValidity();
        return;
      }
      status.textContent = form.dataset.saved;
    });
  });
  document.querySelectorAll('[data-ed-log]').forEach(root => {
    const events = root.querySelector('[data-ed-events]');
    const status = root.querySelector('[data-ed-result]');
    const undo = root.querySelector('[data-ed-undo]');
    const levels = [...root.querySelectorAll('[data-ed-level]')];
    const empty = status.textContent;
    const update = message => {
      const count = events.childElementCount;
      const attempts = events.querySelectorAll('[data-attempt]').length;
      undo.disabled = count === 0;
      status.textContent = !count ? empty : message + ' · ' +
        (ar ? 'المحاولات ' : 'Attempts ') + digits(attempts) + ' · ' +
        levels[3].textContent.trim() + ' ' + digits(count - attempts);
    };
    levels.forEach((button,index) => button.addEventListener('click', () => {
      const item = document.createElement('li');
      if (index !== 3) item.dataset.attempt = '';
      item.append(digits(events.childElementCount + 1), button.querySelector('.ed-level').cloneNode(true));
      events.append(item);
      update(button.textContent.trim());
    }));
    undo.addEventListener('click', () => {
      events.lastElementChild?.remove();
      update(ar ? 'تم التراجع' : 'Last entry removed');
      if (undo.disabled) levels[0].focus();
    });
  });
})();
