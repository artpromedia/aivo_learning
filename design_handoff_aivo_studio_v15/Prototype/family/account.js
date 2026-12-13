// Parent review only. The download is generated from the example fields below.
// No payment, consent, delivery or deletion service is connected.
(() => {
  'use strict'
  const rates = window.AIVO_PLANS
  const channels = ['In Aivo', 'In Aivo and by email', 'Off']
  const notices = [
    ['digest', 'Weekly learning report', 'A summary is ready to read.'],
    ['messages', 'Team messages', 'Someone sent you a message.'],
    ['plans', 'Plan reminders', 'A decision is ready for you.']
  ]
  const icon = (name, size = 20) => window.ico(name, size)
  const action = (key, label, symbol = '', style = '') =>
    `<button type="button" data-fa="${key}" class="${style}">${symbol ? icon(symbol, 19) : ''}${label}</button>`
  const title = (symbol, text) => `<div class="feature">${icon(symbol, 22)}<h2>${text}</h2></div>`
  const nav = (key, label, sub, symbol) => `<button type="button" class="fa-nav" data-fa="go-${key}">
    ${icon(symbol, 21)}<span><strong>${label}</strong><span class="subtle">${sub}</span></span>${icon('chevron-right', 18)}
  </button>`
  const tag = (label, symbol = 'info') => `<span class="pale">${icon(symbol, 16)}${label}</span>`
  const note = text => `<div class="noteBox fa-note">${icon('info', 19)}<p>${text}</p></div>`
  const controls = (...items) => `<div class="fa-actions">${items.join('')}</div>`
  const cancel = label => action('cancel', label || 'Cancel')
  const record = (label, text) => `<div><dt>${label}</dt><dd>${text}</dd></div>`
  const meta = rows => `<dl class="fa-facts">${rows.map(pair => record(...pair)).join('')}</dl>`
  const monthly = plan => `<bdi>${rates[plan].rate}</bdi> per learner`

  window.accountMount = (root, ctx) => {
    const { state, person, familyOnly, screen } = ctx
    if (!['Alex', 'Jordan'].includes(person) || !['account', 'privacy', 'resources'].includes(screen)) {
      root.replaceChildren()
      return
    }
    const saved = state.account ??= {}
    const prefs = saved.notices ??= { digest: 1, messages: 0, plans: 0 }
    const consent = () => state.aiConsent !== false
    const current = () => Object.hasOwn(rates, state.selectedPlan) ? state.selectedPlan : 'Aivo Premium'
    const starter = () => consent() ? 'Allowed in this example' : 'Not allowed in this example'
    const track = familyOnly ? 'Family only' : 'Family and school'
    const privacyLink = nav('privacy', 'Privacy and consent', 'Check records, download a copy or request deletion.', 'shield-check')
    const resourceLink = nav('resources', 'Family resources', 'Find a short guide or ask for help.', 'book-open')
    const inventory = [
      ['profile', 'Learner profile', `First name and learning setting. ${person} learns ${familyOnly ? 'with family support.' : 'at home and at school.'}`,
        { firstName: person, setting: track }],
      ['notifications', 'Your notifications', 'Your choices for reports, messages and plan reminders.',
        () => Object.fromEntries(notices.map(([id]) => [id, channels[prefs[id]]]))],
      ['permissions', 'AI consent', 'Your choice about AI help with learning.',
        () => ({ allowed: consent(), decidedBy: 'Maya Chen' })]
    ]
    const chosenRecords = new Set(inventory.map(([id]) => id))
    const settingsCard = () => `<section class="sheet fa-section">
      ${title('bell', 'Notifications')}
      <p class="subtle">Choose how you hear about ${person}. Emails only say there is an update.</p>
      <form data-fa-prefs>
        ${notices.map(([id, label, hint]) => `<label class="fa-setting">
          <span><strong>${label}</strong><span class="subtle">${hint}</span></span>
          <select name="${id}">${channels.map((channel, index) => `<option value="${index}"${prefs[id] === index ? ' selected' : ''}>${channel}</option>`).join('')}</select>
        </label>`).join('')}
        <p class="subtle fa-hint">Requests for an adult follow a separate route. These choices do not change who gets them.</p>
        <div class="fa-save"><button class="primary" type="submit">Save preferences</button><span role="status" data-fa-status></span></div>
      </form>
    </section>`
    const account = () => `<div class="dash">
      <div class="stack">
        <section class="sheet fa-section">
          ${title('notebook-text', 'Plan and billing')}
          <div class="fa-plan">
            <div><p class="eyebrow">Family plan · Example</p><h3>${current()}</h3><p>${monthly(current())}</p></div>
            ${action('plans', 'Change plan', 'sliders-horizontal')}
          </div>
          <p class="subtle">These are sample prices in US dollars. This preview cannot charge you.</p>
          <details class="fa-history"><summary>Payments and receipts</summary>
            <p>The preview has no bills or receipts. Your payment details stay private.</p>
            ${action('go-help', 'Get billing help', 'circle-help', 'linklike')}
          </details>
        </section>
        ${settingsCard()}
      </div>
      <div class="stack">
        <section class="sheet fa-section">
          <div class="inline"><span class="avatar" aria-hidden="true">MC</span><div><h2>Maya Chen</h2><p class="subtle">Parent · Family account</p></div></div>
          <div class="fa-navs">
            ${nav('start', 'Add a learner', 'Set up a separate learner profile.', 'circle-plus')}
            ${nav('team', 'Team and access', `See who can help ${person}.`, 'users')}
            ${privacyLink}
          </div>
        </section>
        <section class="sheet fa-section">${title('book-open', 'Help and resources')}
          <div class="fa-navs">${resourceLink}${nav('help', 'Contact support', 'Ask a question or report a problem.', 'message-square')}</div>
        </section>
      </div>
    </div>`
    const privacy = () => `<div class="dash">
      <div class="stack">
        <section class="sheet fa-section">
          ${title('folder-open', `Records for ${person}`)}
          <p>Choose what to include in your example file. Only ${person}’s records are selected here.</p>
          <fieldset class="fa-options"><legend class="sr">Choose information to export</legend>
            ${inventory.map(([id, label, text]) => `<label class="fa-choice"><input name="fa-record" type="checkbox" value="${id}"${chosenRecords.has(id) ? ' checked' : ''}>
              <span><strong>${label}</strong><span class="subtle">${text}</span></span></label>`).join('')}
          </fieldset>
          <p class="subtle">The file includes only the examples above. For a copy of work, support settings or plan documents, ask for help.</p>
          <div class="fa-save">${action('export', 'Review export', 'download', 'primary')}${action('go-help', 'Ask about records', '', 'linklike')}</div>
          <p role="alert" data-fa-error hidden></p>
        </section>
        <section class="sheet fa-section">
          ${title('files', 'Other information held')}
          <p class="subtle">Check the records you can see for this learner.</p>
          <div class="fa-navs">
            ${nav('supports', 'Learning supports', 'How lessons are shown and how responses work.', 'sliders-horizontal')}
            ${nav('plan', familyOnly ? 'Family plan' : 'Learning plan', familyOnly ? 'Goals and any plan you added from an outside provider.' : 'Goals, decisions and the documents shared with you.', 'file-text')}
            ${nav('team', 'People with access', 'Invitations and changes to access.', 'users')}
          </div>
        </section>
      </div>
      <div class="stack">
        <section class="sheet fa-section">
          ${title('shield-check', 'AI services')}
          ${tag(starter(), consent() ? 'check-circle-2' : 'pause')}
          <p>Artificial intelligence (AI) can use ${person}’s responses and support preferences to draft suggestions for you to review.</p>
          <p class="subtle">Withdrawing consent stops new AI suggestions. Earlier work stays available.</p>
          ${action('consent', consent() ? 'Review withdrawal' : 'Review AI consent')}
          ${saved.history?.length ? `<details class="fa-history"><summary>Consent history in this preview</summary><ol>${saved.history.map(item => `<li>${item} · Maya Chen</li>`).join('')}</ol></details>` : ''}
        </section>
        <section class="sheet fa-section">
          ${title('folder-closed', 'Delete learner data')}
          ${saved.deletion ? `${tag('Request previewed', 'file-check-2')}<p>No request was sent. No data was deleted.</p>` :
            `<p>This asks for a review of which family records can be deleted for ${person}. Your account and other learners stay in place.</p>`}
          ${action('delete', saved.deletion ? 'View example request' : 'Review deletion request')}
        </section>
        ${action('go-account', 'Back to account', 'circle-user')}
      </div>
    </div>`
    const resources = () => {
      const guides = [
        ['sliders-horizontal', 'Make lessons easier to use', `Change what ${person} sees or hears. The skill stays the same.`,
          ['Open Supports and choose one change.', 'Try the learner preview together.', `Ask ${person} what felt easier. Keep or undo the change.`], 'supports', 'Open supports'],
        ['users', 'Invite someone to help', 'Choose what a trusted adult can see and do.',
          ['Choose the person’s role.', 'Review access for this learner only.', 'Check the invitation before sending it. You can pause access later.'], 'team', 'Open team'],
        ['file-text', familyOnly ? 'Use a plan from outside school' : 'Prepare for a plan meeting',
          familyOnly ? 'Keep goals and supports from a provider in one place.' : 'Bring a question and an example of recent work.',
          familyOnly ? ['Open the family plan.', 'Choose the outside provider option.', 'Record the agreed goals and the help to use at home.'] :
            ['Choose a goal to discuss.', 'Compare work done alone with work done with help.', `Write down a question from ${person}.`], 'plan', 'Open plan'],
        ['clock', 'Plan for a break', 'Choose when to work and when to pause.',
          [`Ask ${person} when a break would help.`, 'Review your settings for home.', 'Keep the break control available during lessons.'], 'focus', 'Open focus settings']
      ]
      return `<div class="fa-guides">${guides.map(([symbol, heading, text, steps, link, label]) =>
        `<section class="sheet fa-section">${title(symbol, heading)}<p class="subtle">${text}</p>
          <ol>${steps.map(step => `<li>${step}</li>`).join('')}</ol>${action('go-' + link, label, symbol)}</section>`).join('')}
        <section class="sheet fa-guide-end"><h2>Need more help?</h2>${controls(action('go-account', 'Back to account'), action('go-help', 'Contact support', 'message-square', 'primary'))}</section>
      </div>`
    }
    root.innerHTML = '<div class="fa-area"><div data-fa-main></div><dialog aria-labelledby="fa-dialog-title"></dialog></div>'
    const area = root.querySelector('.fa-area')
    const main = area.querySelector('[data-fa-main]')
    const dialog = area.querySelector('dialog')
    const render = () => { main.innerHTML = ({ account, privacy, resources })[screen]() }
    let origin = ''
    let choice = current()
    const open = (heading, body) => {
      dialog.innerHTML = `<div class="titleline"><h2 tabindex="-1" id="fa-dialog-title">${heading}</h2>
        <button type="button" class="square quiet" data-fa="cancel" aria-label="Close dialog">${icon('x')}</button></div><div class="modalBody">${body}</div>`
      if (!dialog.open) dialog.showModal()
      dialog.querySelector('h2').focus()
      dialog.scrollTop = 0
    }
    dialog.addEventListener('close', () => {
      dialog.replaceChildren()
      const target = main.querySelector(`[data-fa="${origin}"]`)
      if (target) target.focus()
    })
    const finish = (heading, detail) => {
      render()
      open(heading, `<p>${detail}</p>${action('cancel', 'Done', '', 'primary')}`)
    }
    const plans = () => open('Choose a family plan', `
      <p>Compare example monthly prices in US dollars. No payment is needed here.</p>
      <fieldset class="fa-options"><legend class="sr">Family plan</legend>
        ${Object.keys(rates).map(name => `<label class="fa-choice">
          <input type="radio" name="fa-plan" value="${name}"${choice === name ? ' checked' : ''}>
          <span><strong>${name}${current() === name ? ' · Current example' : ''}</strong><span class="subtle">${monthly(name)}</span></span>
        </label>`).join('')}
      </fieldset>
      ${controls(cancel(), action('review-plan', 'Review change', '', 'primary'))}
    `)
    const reviewPlan = () => {
      choice = dialog.querySelector('input[name="fa-plan"]:checked').value
      if (choice === current()) return open('Keep your current plan?', `<p>${choice} is already selected. No change is needed.</p>${controls(action('back-plans', 'Choose another plan'), cancel('Keep this plan'))}`)
      open('Review the plan change', `
        ${meta([['Account', 'Maya Chen · Family'], ['Current example', current() + ' · ' + monthly(current())], ['New example', choice + ' · ' + monthly(choice)]])}
        ${note('This changes the preview only. Payment, renewal dates and access to lessons stay the same.')}
        ${controls(action('back-plans', 'Back'), action('apply-plan', 'Confirm example plan', '', 'primary'))}${cancel('Keep ' + current())}
      `)
    }
    const reviewExport = () => {
      const checked = [...main.querySelectorAll('input[name="fa-record"]:checked')].map(i => i.value)
      const error = main.querySelector('[data-fa-error]')
      error.hidden = checked.length > 0
      if (!checked.length) {
        error.textContent = 'Choose at least one record to download.'
        main.querySelector('input[name="fa-record"]').focus()
        return
      }
      const selected = inventory.filter(([id]) => checked.includes(id))
      const example = { example: true, records: Object.fromEntries(selected.map(([key, , , value]) => [key, typeof value === 'function' ? value() : value])) }
      const url = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(example, null, 2))
      open('Review your export', `
        ${meta([['Learner', person], ['Included', selected.map(([, label]) => label).join(' · ')], ['Destination', 'This device · JSON example file']])}
        <p>Anyone who can open the file can read it. Keep it on a private device. No copy goes to your team.</p>
        ${controls(cancel('Back'), `<a class="asbtn primary" href="${url}" download="aivo-example.json" data-fa-download>${icon('download', 18)}Confirm download</a>`)}
      `)
    }
    const reviewDecision = (deleting, spanish = false) => {
      const withdrawing = consent()
      const english = deleting
        ? [`Review deletion for ${person}`, `Maya Chen would ask Aivo to review ${person}’s family profile, saved work and support settings for deletion. Nothing is erased when you make a request.`,
           `A reviewer would explain which records must stay and why. ${familyOnly ? 'Copies held by an outside provider are separate.' : 'The school manages its own copies.'} Deleted records cannot be restored. You can export a copy first.`, 'Cancel', 'Confirm example request']
        : withdrawing
          ? ['Review withdrawal', `Maya Chen would withdraw permission for AI to use ${person}’s responses and support preferences to suggest changes.`, 'New AI suggestions would stop. Earlier work would remain. You can give permission again later.', 'Keep consent', 'Withdraw consent']
          : ['Review AI consent', `Maya Chen would allow AI to use ${person}’s responses and support preferences to draft suggestions. You decide which changes to make.`, 'You can withdraw permission later. This choice does not give anyone else access to the learner’s records.', 'Keep AI off', 'Give consent']
      const translated = deleting
        ? [`Revisar la eliminación de datos de ${person}`, `Maya Chen pediría a Aivo que revisara el perfil familiar, los trabajos y los apoyos de ${person} para su eliminación. La solicitud no borra ningún dato.`,
           `Una persona explicaría qué registros deben conservarse y por qué. ${familyOnly ? 'El proveedor externo gestiona sus propias copias.' : 'La escuela gestiona sus propias copias.'} Los datos eliminados no se pueden recuperar. Puedes descargar una copia primero.`, 'Cancelar', 'Confirmar solicitud de ejemplo']
        : withdrawing
          ? ['Revisar el retiro del permiso', `Maya Chen retiraría el permiso para que la inteligencia artificial (IA) use las respuestas y preferencias de apoyo de ${person} para proponer cambios.`, 'La IA dejaría de proponer cambios. Los trabajos anteriores se conservarían. Puedes volver a dar permiso.', 'Mantener el permiso', 'Retirar el permiso']
          : ['Revisar el permiso de IA', `Maya Chen permitiría que la inteligencia artificial (IA) usara las respuestas y preferencias de apoyo de ${person} para proponer cambios. Tú decides qué cambios hacer.`, 'Puedes retirar el permiso más adelante. Nadie más recibe acceso a los registros.', 'Mantener la IA desactivada', 'Dar permiso']
      const [heading, what, next, back, yes] = spanish ? translated : english
      const key = deleting ? 'delete' : 'consent'
      const lang = spanish ? 'es' : 'en'
      open(`<span lang="${lang}">${heading}</span>`, `
        <div class="fa-read" lang="${lang}" dir="ltr">
          <button type="button" class="linklike" data-fa="${key}-${spanish ? 'en' : 'es'}" lang="${spanish ? 'en' : 'es'}">${icon('languages')} ${spanish ? 'Read in English' : 'Leer en español'}</button>
          <p>${what}</p><p>${next}</p>
          ${note(spanish ? 'Ejemplo de diseño. No se envía ninguna solicitud ni se modifica una cuenta real.' : 'Design example. No request will be sent. No live account will change.')}
          ${saved.deletion && deleting ? cancel(spanish ? 'Cerrar' : 'Close') : controls(cancel(back), action('confirm-' + key, yes))}
        </div>`)
    }
    area.addEventListener('submit', event => {
      if (!event.target.matches('[data-fa-prefs]')) return
      event.preventDefault()
      const form = event.target
      for (const [id] of notices) prefs[id] = Number(form.elements.namedItem(id).value)
      form.querySelector('[data-fa-status]').textContent = 'Saved in this preview.'
    })
    area.addEventListener('change', event => {
      if (event.target.matches('[data-fa-prefs] select')) main.querySelector('[data-fa-status]').textContent = 'Changes not saved yet.'
      if (event.target.name === 'fa-record') {
        if (event.target.checked) chosenRecords.add(event.target.value)
        else chosenRecords.delete(event.target.value)
        main.querySelector('[data-fa-error]').hidden = true
      }
      if (event.target.name === 'fa-plan') choice = event.target.value
    })
    area.addEventListener('click', event => {
      if (event.target.closest('[data-fa-download]')) {
        dialog.close()
        return
      }
      const key = event.target.closest('[data-fa]')?.dataset.fa
      if (!key) return
      if (key.startsWith('go-')) return ctx.go(key.slice(3))
      if (!dialog.open) origin = key
      switch (key) {
        case 'cancel': return dialog.close()
        case 'plans': choice = current(); return plans()
        case 'back-plans': return plans()
        case 'review-plan': return reviewPlan()
        case 'apply-plan':
          state.selectedPlan = choice
          main.querySelector('.fa-plan h3').textContent = choice
          main.querySelector('.fa-plan p:last-child').innerHTML = monthly(choice)
          return open('Example plan updated', `<p>${choice} is selected for this preview. You have not been charged.</p>${action('cancel', 'Done', '', 'primary')}`)
        case 'export': return reviewExport()
        case 'delete': case 'delete-en': case 'delete-es':
        case 'consent': case 'consent-en': case 'consent-es':
          return reviewDecision(key.startsWith('delete'), key.endsWith('-es'))
        case 'confirm-delete':
          saved.deletion = true
          return finish('Request previewed', `A real request would need review. Nothing was sent. ${person}’s data is unchanged.`)
        case 'confirm-consent':
          state.aiConsent = !consent()
          ;(saved.history ??= []).push(consent() ? 'Permission given' : 'Permission withdrawn')
          return finish(consent() ? 'Consent given in this preview' : 'Consent withdrawn in this preview', `You changed the example for ${person}. No real consent or lesson has changed.`)
      }
    })
    render()
  }
})()
