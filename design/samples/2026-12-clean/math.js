// This preview keeps drafts and drawings in the current document. It never grades them.
(() => {
  const $ = s => document.querySelector(s)
  if ($('#sample').hidden) return
  const ar = document.documentElement.lang === 'ar'
  const text = (en, arabic) => ar ? arabic : en
  const query = new URLSearchParams(location.search)
  if (!ar && query.get('register')==='teen') {
    $('.math-shell').classList.add('math-teen')
    const back = new URL($('.exit-link').href)
    back.pathname=back.pathname.replace(/lesson[.]html$/, 'teen-lesson.html')
    back.searchParams.set('scene',query.get('scene')==='space'?'space':'sound')
    $('.exit-link').href=back.href
  }
  const normalize = s => s.replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/٫/g, '.').replace(/-/g, '−')
  const display = s => ar ? s.replace(/[0-9]/g, c => '٠١٢٣٤٥٦٧٨٩'[c]).replace(/\./g, '٫') : s
  const answer = $('#answer'), live = $('#math-live')
  const points = Array.from(document.querySelectorAll('[data-point]'))
  const line = $('#line-area'), padArea = $('#pad-area')
  const narrow = window.matchMedia('(max-width:759px)')
  let openTool = null
  function renderTools(){
    for (const [section, toggle] of [[line,$('#line-toggle')], [padArea,$('#pad-toggle')]]) {
      section.hidden = narrow.matches && openTool !== section
      toggle.setAttribute('aria-expanded',String(!section.hidden))
    }
  }
  function toggleTool(section) {
    openTool = openTool === section ? null : section
    renderTools()
  }
  $('#line-toggle').onclick = () => toggleTool(line)
  $('#pad-toggle').onclick = () => toggleTool(padArea)
  narrow.addEventListener('change',renderTools)
  renderTools()

  // An ordinal can be selected without dragging. Both locales use a 0 → 1 axis.
  let range = null, selectedPoint = null
  function changed() {
    selectedPoint = null
    answer.placeholder = ''
    live.removeAttribute('data-announce')
    answer.removeAttribute('aria-invalid')
    const value = normalize(answer.value.trim())
    points.forEach(b=>b.setAttribute('aria-pressed','false'))
    live.textContent = value.includes('□') ? text('Fill both boxes. Use / to move to the bottom number.','أكمل المربعين. استخدم / للانتقال إلى المقام.') : ''
  }
  points.forEach((button,idx) => {
    button.onclick = () => {
      range = null
      answer.value = ''
      changed()
      selectedPoint = button
      button.setAttribute('aria-pressed','true')
      answer.placeholder = button.getAttribute('aria-label')
      live.textContent = text('Chosen mark · ','العلامة المختارة · ') + answer.placeholder
      live.dataset.announce = ''
    }
    button.addEventListener('keydown',e => {
      const to = {ArrowRight:idx+1,ArrowLeft:idx-1,Home:0,End:3}[e.key]
      if(points[to]) {e.preventDefault(); points[to].focus()}
    })
  })
  for(const event of ['focus','pointerup','keyup','input','select']) answer.addEventListener(event,()=>{
    if (document.activeElement===answer) range=null
  })
  answer.addEventListener('input',()=>{
    const start = answer.selectionStart, end = answer.selectionEnd
    if(!answer.value.includes('□')) {
      answer.value = display(normalize(answer.value))
      answer.setSelectionRange(start,end)
    }
    changed()
  })
  function position(start,end=start){range=[start,end];answer.setSelectionRange(start,end)}
  // Keep focus on the operated key for keyboard and switch users.
  function keypress(key){
    live.removeAttribute('data-announce')
    let value = answer.value
    let [start,end] = range || [answer.selectionStart,answer.selectionEnd]
    if (key === 'backspace') {
      if (start === end) start = Math.max(0,start-1)
      if (value.includes('□') && (value.slice(start,end).includes('□') || value.slice(start,end)==='/')) {
        value = value.replace('□/□','').replace('□/','').replace('/□','')
        answer.value = value
        position(Math.min(value.length,start))
      } else {answer.setRangeText('',start,end,'end'); position(start)}
    } else if (key === 'fraction') {
      if (!value.trim()) {
        answer.value = '□/□'
        position(0,1)
      } else if (/^[−]?\d+$/.test(normalize(value))) {
        answer.value = value + '/□'
        position(value.length+1,value.length+2)
      } else {
        const slot = value.indexOf('□')
        if(slot >= 0) position(slot,slot+1)
        else {live.textContent = text('Start with a whole number or clear the field.','ابدأ بعدد صحيح أو امسح الحقل.');return}
      }
    } else if (key==='/' && value.endsWith('/□') && !value.startsWith('□')){
      position(value.length-1,value.length)
      live.textContent = text('Enter the bottom number.','اكتب المقام.')
      return
    } else {
      if (value[start]==='□' && start===end) end++
      if (value.length >= answer.maxLength && start===end) {
        live.textContent = text('There’s no more room. Erase a character to continue.','لا توجد مساحة إضافية. احذف حرفاً للمتابعة.')
        return
      }
      answer.setRangeText(display(key),start,end,'end')
      position(start+1)
    }
    changed()
    if (!live.textContent) {live.dataset.announce = ''; live.textContent = answer.value || text('Answer cleared.','حُذفت الإجابة.')}
  }
  $('#keypad').addEventListener('click',event=>{
    const button = event.target.closest('[data-key]')
    if (button) keypress(button.dataset.key)
  })
  answer.addEventListener('keydown',event=>{
    if(!answer.value.includes('□') || event.ctrlKey || event.metaKey || event.altKey) return
    if(event.key==='/' || event.key==='Backspace' || /^[\d٠-٩]$/.test(event.key)) {
      event.preventDefault()
      keypress(event.key==='Backspace'?'backspace':event.key)
    }
  })

  // A local confirmation only. Formatting checks neither identify nor reveal a correct answer.
  const review = $('#confirm')
  const copy = $('#confirm-copy'), defaultCopy = copy.textContent
  $('#keypad').addEventListener('submit',event=>{
    event.preventDefault()
    const val = normalize(answer.value.trim())
    const number = '(?:[0-9]+(?:[.][0-9]+)?|[.][0-9]+)'
    const term = '(?:−?'+number+'|[(]−?'+number+'[)])'
    const expression = new RegExp('^−?(?:'+term+'(?:/'+term+')?|[(]'+term+'/'+term+'[)])$')
    if (!selectedPoint && (!expression.test(val) || val.startsWith('−−') || /\/[(]?−?0*(?:[.]0*)?[)]?$/.test(val))) {
      live.removeAttribute('data-announce')
      live.textContent = !val ? text('Type a number or tap the line.','اكتب عدداً أو اختر نقطة على الخط.') :
        text('Use a number or a fraction with a nonzero bottom number.','اكتب عدداً أو كسراً مقامه لا يساوي صفراً.')
      answer.setAttribute('aria-invalid','true')
      answer.focus()
      const slot=answer.value.indexOf('□')
      if (slot>=0) position(slot,slot+1)
      return
    }
    $('#review-value').textContent = selectedPoint ? answer.placeholder : display(val)
    $('#review-value').dir = selectedPoint ? 'auto' : 'ltr'
    copy.textContent = defaultCopy
    $('#confirm-answer').hidden = false
    review.showModal()
  })
  $('#confirm-answer').onclick = () => {
    copy.textContent = text('Your choice is on this page only. Nothing was sent or scored.','إجابتك على هذه الصفحة فقط. لم تُرسل ولم تُقيّم.')
    $('#confirm-answer').hidden = true
    $('#edit-answer').focus()
  }
  $('#edit-answer').onclick = () => {review.close(); if (selectedPoint && !line.hidden) selectedPoint.focus(); else answer.focus()}
  const inkConfirm = $('#ink-confirm')
  $('#try-ink').onclick = () => inkConfirm.showModal()
  $('#return-pad').onclick = () => inkConfirm.close()
  $('#type-answer').onclick = () => {
    inkConfirm.close()
    openTool = null
    renderTools()
    answer.focus()
  }

  // SVG screen-matrix inversion matches the rendered pad, including browser zoom.
  const pad = $('#pad'), ink = $('#ink'), undo = $('#undo-ink'), clear = $('#clear-ink')
  let active = null, path = null
  function point(e) {
    const p = new DOMPoint(e.clientX,e.clientY).matrixTransform(pad.getScreenCTM().inverse())
    return [Math.max(0,Math.min(640,p.x)),Math.max(0,Math.min(266,p.y))].map(v=>v.toFixed(2)).join(' ')
  }
  function updateInkActions(){
    undo.disabled = clear.disabled = !ink.childElementCount
  }
  pad.addEventListener('pointerdown', e => {
    if (active!==null || e.button!==0 || !e.isPrimary) return
    active = e.pointerId
    pad.setPointerCapture(active)
    path = document.createElementNS('http://www.w3.org/2000/svg','path')
    path.setAttribute('d','M'+point(e)+'l0.01 0')
    path.setAttribute('vector-effect','non-scaling-stroke')
    ink.append(path)
    updateInkActions()
  })
  function draw(e) {
    if (active!==e.pointerId) return
    path.setAttribute('d',path.getAttribute('d')+'L'+point(e))
  }
  pad.addEventListener('pointermove',draw)
  pad.addEventListener('pointerup',e=>{draw(e);if(active===e.pointerId)active=null})
  for(const event of ['lostpointercapture','pointercancel'])pad.addEventListener(event,e=>{if(active===e.pointerId)active=null})
  undo.onclick = () => {ink.lastElementChild?.remove(); updateInkActions()}
  clear.onclick = () => {ink.replaceChildren(); updateInkActions()}
})()
