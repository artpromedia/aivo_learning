// Self-contained preview interactions. All decisions, sort order and filters reset on reload.
(() => {
 const $ = selector => document.querySelector(selector)
 const review = $('.ad-review')
 if (review) {
   let approve = false
   const message = $('.ad-confirmtext')
   function show(part) {
     for (const name of ['choice','confirm','decided']) $('.ad-'+name).hidden = part !== name
     $('.ad-'+part+' '+(part==='choice'?'button':'h3')).focus()
   }
   review.addEventListener('click',event=>{
     const act = event.target.closest('[data-ad]')?.dataset.ad
     if (act === 'approve' || act === 'decline') {
       approve = act === 'approve'
       message.textContent = approve ? message.dataset.approve : 'Decline the proposed change and keep the current settings?'
       show('confirm')
     }
     if (act === 'back') show('choice')
     if (act === 'final') {
       $('.ad-decided h3').textContent = approve ? 'Approval preview' : 'Decline preview'
       show('decided')
     }
   })
 }
 const state = $('#ad-state')
 if (!state) return
 const form = $('#ad-form'), search = $('[data-filter]'), table = $('#roster-table')
 const rows = Array.from(table.querySelectorAll('tbody tr:not(.ad-tstate)'))
 const text = {empty:'No roster records are available.', error:'Couldn’t load this roster. The other reports are still available.', loading:'Loading the roster…', offline:'Reconnect to check roster access.'}
 function render(){
    const value = state.value
    table.dataset.state = value==='error' ? 'unavailable' : value
    const query = search ? search.value.toLocaleLowerCase().trim() : ''
    if(search)search.disabled = value !== 'ready'
    let total=0
    for(const row of rows){
      row.hidden = value !== 'ready' || !row.querySelector('th span:last-child').textContent.toLocaleLowerCase().includes(query)
      if(!row.hidden)total++
    }
    $('.ad-tstate').hidden = total>0
    $('.ad-empty').textContent = total ? '' : text[value] || 'No learners match this search.'
    $('.ad-count').textContent = query && total ? total+' matching '+(total===1?'learner':'learners') : ''
    if(search)form.querySelector('[type=submit]').disabled = value !== 'ready'
 }
 function sort(by,dir){
   const cell = by==='name' ? 0 : 1
   const content = row => row.children[cell].querySelector('span:last-child').textContent
   const body=table.tBodies[0]
   for(const row of rows.slice().sort((a,b)=>content(a).localeCompare(content(b),'en',{numeric:true})*(dir==='asc'?1:-1)))body.insertBefore(row,$('.ad-tstate'))
 }
 state.addEventListener('change',render)
 search?.addEventListener('input',render)
 $('[data-ad=restore]').addEventListener('click',()=>{
    state.value='ready'
    if(search)search.value=''
    render()
    ;(search || state).focus()
 })
 const outcome = form.querySelector('[role=status]')
 form.addEventListener('submit',event=>{
   event.preventDefault()
   const data = new FormData(form)
   if (search) {
      sort(data.get('sort'),data.get('dir'))
      outcome.textContent='Applied to this preview only.'
   } else {
      const n=data.get('windowDays')
      outcome.textContent=n==='30'?'This preview already shows 30 days.': 'A new report would request '+n+' '+(n==='1'?'day.':'days.')+' The sample still shows 30 days. Nothing has been sent.'
   }
 })
 form.addEventListener('reset',()=>{
    if(search)sort('name','asc')
    outcome.textContent='Default settings restored.'
 })
 render()
})()
